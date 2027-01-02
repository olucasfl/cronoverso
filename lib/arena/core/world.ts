import { dirSpeedFactor } from "./dirSpeed.ts";
import { ABILITY_KEYS } from "./abilityKeys.ts";
import { MELEE, MELEE_HALF, MELEE_HITSTOP_MS, MELEE_RECOVER, MELEE_WINDOW } from "./melee.ts";
import { ULT_CHARGE } from "./constants.ts";
import { BODY, DT, GRAVITY } from "./constants.ts";
import { bodyBlocked, ceilingAt, emptyTerrain, groundAt, groundUnder, padAt, pushOut, segmentFirstHit, solidAt, STEP, type Terrain } from "./terrain.ts";
import type { Combatant, DamageOpts, FxEvent, HeroKit, Input, Projectile, ProjectileSpec, Team, World } from "./kit.ts";
import { emptyInput } from "./kit.ts";
import { add, clamp, dist, dist2D, distToSegment, dot, flat, len, makeRng, norm, scale, sub, v, yawDir, yawOf, type V } from "./math.ts";
import type { HeroId } from "./types";

export const ARENA_RADIUS = 32;
/** Magnetismo sutil: cone de ~4°, alcance e quanto o disparo pode virar por segundo (rad/s). */
export const MAGNET = { cone: Math.cos((4 * Math.PI) / 180), range: 45, rate: 0.5 } as const;

export interface Stat { kills: number; deaths: number; assists: number; damage: number; blocked: number; heal: number }
export interface Obstacle { x: number; z: number; r: number; h?: number }
/** Limites retangulares do mundo (mapas de malha): paredes invisíveis nos quatro lados e o teto de voo. */
export interface WorldBounds { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number }
/** Maior deslocamento por sub-passo da física fina: abaixo da espessura da parede mais fina do mapa (25 cm) e do degrau. */
const SUBSTEP = 0.2;

/** Tamanho do Hulk em relação aos outros heróis. */
export const HULK_SCALE = 1.3;
/** Optimus Prime: um pouco maior que os outros (a ideia é não passar muito deles). */
export const OPTIMUS_SCALE = 1.1;
/** Quanto o modelo de cada herói nasce maior que o padrão (a simulação e o visual usam o mesmo fator). */
export const heroScale = (hero: string): number => (hero === "colosso" ? HULK_SCALE : hero === "optimus" ? OPTIMUS_SCALE : 1);
export function makeCombatant(id: string, hero: HeroId | "dummy", team: Team, hp: number, pos: V = v(), ctrl: Combatant["ctrl"] = "dummy"): Combatant {
  const cd = {} as Combatant["cd"];
  for (const k of ABILITY_KEYS) cd[k] = 0;
  const big = heroScale(hero); // Hulk e Optimus são maiores que os outros: o corpo e o visual crescem juntos
  return {
    id, team, hero, pos: { ...pos }, vel: v(), yaw: 0, radius: BODY.radius * big, height: BODY.height * big, ...(big !== 1 ? { scale: big } : {}),
    hp, maxHp: hp, alive: true, grounded: true, cd, ult: 0, status: {}, gravityScale: 1, moveLock: false, kit: {}, ctrl,
  };
}

interface Timer { at: number; fn: (w: World) => void }

/** Simulação determinística a 60 Hz: física simples, dano, status, projéteis e eventos para a camada visual. */
/** Estados de controle de grupo: a investida imparável do Capitão os ignora. */
const CC_STATUS = new Set(["stun", "root", "slow", "flightLock"]);

export class SimWorld implements World {
  time = 0; dt = DT;
  combatants: Combatant[] = [];
  projectiles: Projectile[] = [];
  events: FxEvent[] = [];
  /** Registro de dano para testes e placar. */
  damageLog: { source: string; target: string; amount: number; tag: string }[] = [];
  private kits = new Map<string, HeroKit>();
  private inputs = new Map<string, Input>();
  private timers: Timer[] = [];
  private nextProj = 1;
  rng: () => number;
  /** Pilares e muretas redondas: empurram quem encosta. */
  obstacles: Obstacle[] = [];
  terrain: Terrain = emptyTerrain();
  arenaRadius = ARENA_RADIUS;
  /** Mapas de malha (milhares de caixas): limites retangulares, sub-passos, teto e rede de segurança contra enterrar. */
  bounds: WorldBounds | null = null;
  /** Onde o corpo esteve livre pela última vez (rede de segurança). */
  private safe = new WeakMap<Combatant, V>();
  /** Ponto de reaparecimento de emergência: o primeiro ponto de nascimento válido do mapa. */
  fallbackSpawn: V | null = null;
  /** Quantas vezes a rede de segurança precisou recolocar um corpo (nos testes de física tem de ficar em zero). */
  rescues = 0;
  /** Quadros seguidos caindo depressa sem sair do lugar (corpo espetado numa quina onde o chão não o segura). */
  private fallStuck = new Map<Combatant, number>();
  stats = new Map<string, Stat>();
  /** Quem feriu cada alvo e quando: quem ajudou nos últimos 6 s antes da morte ganha a assistência (não entra no quem-matou). */
  private recentHits = new Map<string, Map<string, number>>();
  /** Quanto cada ponto de dano causado carrega de Ultimate. */
  ultPerDamage = ULT_CHARGE.perDamage;

  constructor(seed = 1) { this.rng = makeRng(seed); }

  add(c: Combatant, kit?: HeroKit) {
    this.combatants.push(c);
    if (kit) { this.kits.set(c.id, kit); kit.init(c); }
    this.inputs.set(c.id, emptyInput());
    this.stats.set(c.id, { kills: 0, deaths: 0, assists: 0, damage: 0, blocked: 0, heal: 0 });
    return c;
  }
  setInput(id: string, input: Input) { this.inputs.set(id, input); }
  /** Última entrada do combatente (só leitura; a camada visual usa a mira para inclinar o tronco). */
  inputOf(id: string): Input | undefined { return this.inputs.get(id); }
  kitOf(c: Combatant) { return this.kits.get(c.id); }
  setKit(c: Combatant, kit: HeroKit) { this.kits.set(c.id, kit); kit.init(c); }
  remove(id: string) { this.combatants = this.combatants.filter((c) => c.id !== id); this.kits.delete(id); this.inputs.delete(id); }

  enemiesOf(c: Combatant) { return this.combatants.filter((o) => o.alive && o !== c && (c.team === "solo" || o.team === "solo" ? true : o.team !== c.team)); }
  alliesOf(c: Combatant) { return this.combatants.filter((o) => o.alive && o !== c && c.team !== "solo" && o.team === c.team); }

  applyStatus(t: Combatant, name: string, seconds: number, value = 1) {
    // "unstoppable" (investida da Liberdade Inabalável): imune a controle de grupo
    if (CC_STATUS.has(name) && this.hasStatus(t, "unstoppable")) return;
    const cur = t.status[name];
    if (cur && cur.until > this.time + seconds && cur.value >= value) return;
    t.status[name] = { until: this.time + seconds, value };
  }
  hasStatus(c: Combatant, name: string) { const s = c.status[name]; return !!s && s.until > this.time; }
  statusValue(c: Combatant, name: string, fallback = 0) { return this.hasStatus(c, name) ? c.status[name].value : fallback; }
  clearStatus(c: Combatant, name: string) { delete c.status[name]; }

  /**
   * Vida bônus (a faixa azul da barra): absorve dano antes da vida de verdade, some com o tempo e nunca passa de `cap`.
   * `decay` = quanto perde por segundo; sem `decay`, vale inteira até `seconds`. Quem dá mais por cima soma até o teto.
   */
  giveBonus(t: Combatant, amount: number, o: { seconds?: number; cap?: number; decay?: number } = {}) {
    if (!t.alive || amount <= 0) return;
    const value = Math.min(o.cap ?? 150, this.statusValue(t, "tempHp", 0) + amount);
    t.status.tempHp = { until: this.time + (o.seconds ?? 8), value, decay: o.decay ?? 0 };
  }
  bonusOf(t: Combatant) { return this.statusValue(t, "tempHp", 0); }

  /** >0 enquanto um projétil está atualizando ou acertando: todo dano causado aí dentro é "à distância". */
  private projDepth = 0;
  damage(target: Combatant, amount: number, source: Combatant, opts: DamageOpts = {}) {
    if (!target.alive || amount <= 0) return 0;
    if (opts.ranged === undefined && this.projDepth > 0) opts = { ...opts, ranged: true };
    if (this.hasStatus(target, "intangible") && !opts.pierce) { this.stat(target).blocked += amount; return 0; }
    let shield = false, back = false;
    let final = amount * (source !== target ? this.statusValue(source, "dmgBoost", 1) : 1);
    if (!opts.pierce) {
      const kit = this.kits.get(target.id);
      const before = final;
      if (kit?.mitigate) final = kit.mitigate(target, final, source, this, opts);
      if (target.cls === "tank") { if (final < before) shield = true; else back = true; }
      final *= 1 - clamp(this.statusValue(target, "dmgReduce", 0), 0, 0.95);
    }
    final = Math.max(0, final);
    // Vida extra temporária (Formação do Capitão, Escudo Eterno): absorve antes da vida de verdade.
    if (final > 0 && !opts.pierce && this.hasStatus(target, "tempHp")) {
      const st = target.status.tempHp, soak = Math.min(st.value, final);
      st.value -= soak; final -= soak;
      if (st.value <= 0) delete target.status.tempHp;
    }
    if (final < amount) {
      this.stat(target).blocked += amount - final;
      // Quem defende bem carrega a Ultimate: só conta o que a defesa do botão direito barrou.
      if (!opts.pierce && target !== source && this.kits.get(target.id)?.guarding?.(target)) target.ult = clamp(target.ult + (amount - final) * ULT_CHARGE.perBlocked, 0, 100);
    }
    if (final <= 0) return 0;
    target.hp = Math.max(0, target.hp - final);
    if (opts.knockback && !this.hasStatus(target, "unstoppable")) { target.vel = add(target.vel, opts.knockback); target.grounded = false; }
    source.ult = clamp(source.ult + final * this.ultPerDamage, 0, 100);
    if (source !== target) { this.stat(source).damage += final; let m = this.recentHits.get(target.id); if (!m) this.recentHits.set(target.id, (m = new Map())); m.set(source.id, this.time); }
    this.damageLog.push({ source: source.id, target: target.id, amount: final, tag: opts.tag ?? "" });
    this.kits.get(source.id)?.onHit?.(source, target, final, this, opts);
    this.fx("hit", source, { target: target.id, amount: final, tag: opts.tag ?? "", at: { ...target.pos }, shield, back });
    if (target.hp <= 0) { if (source !== target && source.ctrl !== "dummy" && !source.cls) source.ult = clamp(source.ult + ULT_CHARGE.kill, 0, 100); target.alive = false; this.stat(target).deaths++; this.creditAssists(target, source); if (source !== target) this.stat(source).kills++; this.fx("death", target, { by: source.id, tag: opts.tag ?? "" }); }
    return final;
  }
  private creditAssists(target: Combatant, killer: Combatant) {
    const m = this.recentHits.get(target.id); if (!m) return;
    for (const [sid, t] of m) { if (sid === killer.id || sid === target.id || this.time - t > 6) continue; const c = this.combatants.find((x) => x.id === sid); if (c) this.stat(c).assists++; }
    this.recentHits.delete(target.id);
  }
  stat(c: Combatant): Stat { let s = this.stats.get(c.id); if (!s) { s = { kills: 0, deaths: 0, assists: 0, damage: 0, blocked: 0, heal: 0 }; this.stats.set(c.id, s); } return s; }
  heal(t: Combatant, amount: number) { const b = t.hp; t.hp = Math.min(t.maxHp, t.hp + amount); this.stat(t).heal += t.hp - b; }

  private valid(owner: Combatant, o: Combatant) { return o.alive && this.enemiesOf(owner).includes(o); }
  inCircle(owner: Combatant, center: V, radius: number) {
    return this.enemiesOf(owner).filter((o) => dist2D(o.pos, center) <= radius + o.radius && center.y <= o.pos.y + o.height + 1.5 && center.y >= o.pos.y - 2);
  }
  inCone(owner: Combatant, origin: V, dir: V, range: number, halfAngle: number) {
    const d = flat(dir);
    return this.enemiesOf(owner).filter((o) => {
      const to = sub(o.pos, origin); const dd = Math.hypot(to.x, to.z);
      if (dd > range + o.radius) return false;
      if (dd < 0.01) return true;
      return Math.acos(clamp(dot(flat(to), d), -1, 1)) <= halfAngle + Math.atan2(o.radius, dd);
    });
  }
  /** Fim real de um tiro instantâneo de `a` até `b`: para na primeira parede, laje, rampa ou pilar. */
  rayEnd(a: V, b: V): { end: V; blocked: boolean } {
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.25));
    for (let i = 1; i <= n; i++) {
      const k = i / n, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k;
      const hit = solidAt(this.terrain, x, y, z) || this.obstacles.some((o) => y < (o.h ?? 4.4) && Math.hypot(x - o.x, z - o.z) < o.r) || y < 0;
      if (hit) { const j = Math.max(0, (i - 1) / n); return { end: v(a.x + (b.x - a.x) * j, a.y + (b.y - a.y) * j, a.z + (b.z - a.z) * j), blocked: true }; }
    }
    return { end: b, blocked: false };
  }
  inCapsule(owner: Combatant, a: V, b: V, radius: number) {
    return this.enemiesOf(owner).filter((o) => distToSegment(add(o.pos, v(0, o.height / 2, 0)), a, b) <= radius + o.radius);
  }

  spawnProjectile(s: ProjectileSpec) {
    const p: Projectile = { id: this.nextProj++, owner: s.owner, tag: s.tag, pos: { ...s.pos }, vel: { ...s.vel }, radius: s.radius, life: s.life, gravity: s.gravity ?? 0, hit: new Set(), data: s.data ?? {}, onHit: s.onHit, onExpire: s.onExpire, onUpdate: s.onUpdate, dead: false };
    this.projectiles.push(p);
    this.fx("projectile", s.owner, { id: p.id, tag: s.tag });
    return p;
  }
  schedule(seconds: number, fn: (w: World) => void) { this.timers.push({ at: this.time + seconds, fn }); }
  fx(kind: string, owner: Combatant, data: Record<string, unknown> = {}) { this.events.push({ kind, t: this.time, owner: owner.id, data }); }

  /** Esvazia os eventos visuais acumulados (a camada de render chama a cada quadro). */
  drainEvents() { const e = this.events; this.events = []; return e; }

  step() {
    this.time += this.dt;
    for (const c of this.combatants) {
      if (!c.alive) continue;
      for (const k of ABILITY_KEYS) if (c.cd[k] > 0) c.cd[k] = Math.max(0, c.cd[k] - this.dt);
      if (c.ctrl !== "dummy" && !c.cls) c.ult = clamp(c.ult + ULT_CHARGE.perSecond * this.dt, 0, 100);
      const bonus = c.status.tempHp;
      if (bonus?.decay && bonus.until > this.time) { bonus.value -= bonus.decay * this.dt; if (bonus.value <= 0) delete c.status.tempHp; }
      const ult0 = c.ult;
      const input = this.stepMelee(c, this.inputs.get(c.id) ?? emptyInput());
      this.kits.get(c.id)?.update(c, input, this);
      // a Ultimate gasta a barra toda dentro da atualização do kit: avisa a HUD (nome na tela, alerta para os inimigos) sem cada kit precisar emitir
      if (ult0 >= 99.9 && c.ult < ult0 - 50 && c.ctrl !== "dummy" && !c.cls) this.fx("ultUsed", c, { hero: c.hero });
      this.physics(c, input);
    }
    this.separateBodies();
    for (const p of this.projectiles) this.stepProjectile(p);
    this.projectiles = this.projectiles.filter((p) => !p.dead);
    const due = this.timers.filter((t) => t.at <= this.time);
    this.timers = this.timers.filter((t) => t.at > this.time);
    for (const t of due) t.fn(this);
  }

  /**
   * Golpe rápido universal (F). Começa na hora, acerta o cone frontal durante `MELEE_WINDOW` (cada alvo uma vez) e, enquanto dura,
   * esconde o clique do botão esquerdo do kit: o disparo primário não sai e a resposta é imediata. Habilidades continuam livres.
   */
  private stepMelee(c: Combatant, input: Input): Input {
    if ((c.meleeCd ?? 0) > 0) c.meleeCd = Math.max(0, (c.meleeCd ?? 0) - this.dt);
    if (!c.melee && input.melee && c.hero !== "dummy" && !c.cls && (c.meleeCd ?? 0) <= 0 && !c.moveLock && !this.hasStatus(c, "stun") && !this.hasStatus(c, "intangible")) {
      const spec = MELEE[c.hero];
      const f = flat(input.aim), dir = len(f) > 1e-6 ? norm(f) : yawDir(c.yaw);
      c.meleeCd = spec.cd; c.meleeN = (c.meleeN ?? 0) + 1;
      c.melee = { until: this.time + MELEE_WINDOW, dir, hit: [], n: c.meleeN };
      c.yaw = yawOf(dir);
      this.fx("meleeSwing", c, { dir, n: c.meleeN });
    }
    const m = c.melee;
    if (!m) return (c.meleeFree ?? 0) > this.time ? { ...input, lmb: false, lmbPressed: false } : input;
    const spec = MELEE[c.hero as HeroId];
    for (const t of this.inCone(c, c.pos, m.dir, spec.range, MELEE_HALF)) {
      if (m.hit.includes(t.id)) continue;
      m.hit.push(t.id);
      let kb = spec.knock > 0 ? scale(norm(sub(t.pos, c.pos)), spec.knock) : undefined;
      let dmg = spec.dmg;
      if (spec.airBonus && !c.grounded) { dmg *= spec.airBonus; kb = add(kb ?? v(0, 0, 0), v(0, -5, 0)); } // golpe aéreo: mais forte e derruba um pouco
      if (spec.entangledBonus && this.hasStatus(t, "entangled")) { dmg += spec.entangledBonus; this.clearStatus(t, "entangled"); this.clearStatus(t, "slow"); this.fx("webPop", c, { at: add(t.pos, v(0, t.height * 0.5, 0)) }); }
      this.damage(t, dmg, c, { tag: "melee", knockback: kb });
      this.fx("meleeHit", c, { target: t.id, at: add(t.pos, v(0, t.height * 0.55, 0)) });
      this.fx("hitstop", c, { ms: MELEE_HITSTOP_MS });
    }
    if (this.time >= m.until) { c.melee = undefined; c.meleeFree = this.time + MELEE_RECOVER; }
    return { ...input, lmb: false, lmbPressed: false };
  }

  private physics(c: Combatant, input: Input) {
    const stunned = this.hasStatus(c, "stun");
    const rooted = this.hasStatus(c, "root") || stunned;
    if (!c.moveLock) {
      const speed = BODY.walk * (c.ctrl === "dummy" ? 0 : this.speedMult(c)) * (this.hasStatus(c, "slow") ? 1 - clamp(this.statusValue(c, "slow", 0.5), 0, 1) : 1);
      // a simulação nunca confia no tamanho do vetor: diagonal ou entrada adulterada não passam de velocidade 1 (cliente e servidor concordam)
      const mx = Number.isFinite(input.move.x) ? input.move.x : 0, mz = Number.isFinite(input.move.z) ? input.move.z : 0, mm = Math.hypot(mx, mz), mk = mm > 1 ? 1 / mm : 1;
      const dk = dirSpeedFactor(mx, mz, input.aim.x, input.aim.z); // frente 100%, lado 92%, ré 85%
      const want = rooted ? { x: 0, z: 0 } : { x: mx * mk * speed * dk, z: mz * mk * speed * dk };
      const acc = c.grounded ? BODY.accel : BODY.accel * 0.35;
      const dvx = want.x - c.vel.x, dvz = want.z - c.vel.z;
      const dl = Math.hypot(dvx, dvz), maxd = (Math.hypot(want.x, want.z) > 0 ? acc : BODY.decel) * this.dt;
      const padFlight = !c.grounded && this.hasStatus(c, "padFlight"); // no arco do jump-pad o corpo segue a trajetória
      if (dl > 1e-6 && !padFlight) { const k = Math.min(1, maxd / dl); c.vel.x += dvx * k; c.vel.z += dvz * k; }
      if (input.jumpPressed && c.grounded && !rooted) { c.vel.y = BODY.jump; c.grounded = false; }
      c.vel.y -= GRAVITY * c.gravityScale * this.dt;
    }
    const wasGrounded = c.grounded;
    if (this.bounds) this.moveFine(c, wasGrounded);
    else {
      c.pos = add(c.pos, scale(c.vel, this.dt));
      this.clampToWorld(c); // paredes primeiro, para a altura do chão ser a do lugar onde o corpo realmente está
      this.settle(c, wasGrounded);
      this.clampToWorld(c);
    }
    const mv = Math.hypot(input.aim.x, input.aim.z);
    if (mv > 0.01 && c.ctrl !== "dummy") c.yaw = yawOf(input.aim);
  }
  /** Chão sob o corpo: gruda nele, ou o deixa no ar; passa por jump-pad. */
  private settle(c: Combatant, wasGrounded: boolean) {
    const feet = wasGrounded ? c.pos.y : c.pos.y - 0.05, g = this.bounds ? groundUnder(this.terrain, c.pos.x, c.pos.z, c.radius, feet) : groundAt(this.terrain, c.pos.x, c.pos.z, feet);
    if (c.pos.y <= g || (wasGrounded && c.vel.y <= 0 && c.pos.y - g < STEP)) { c.pos.y = g; if (c.vel.y < 0) { c.vel.y = 0; this.clearStatus(c, "padFlight"); } c.grounded = true; } else c.grounded = false;
    if (c.grounded && c.ctrl !== "dummy") {
      const pad = padAt(this.terrain, c.pos.x, c.pos.z);
      if (pad) { this.applyStatus(c, "padFlight", 3); c.vel.y = pad.vy; c.vel.x = pad.vx; c.vel.z = pad.vz; c.grounded = false; this.fx("jumppad", c, { at: { x: pad.x, y: 0, z: pad.z } }); }
    }
  }

  /**
   * Movimento dos mapas de malha: o deslocamento do quadro é dividido em sub-passos de no máximo 20 cm, então nem investida, queda nem
   * empurrão atravessam uma parede de 25 cm ou uma laje fina. Cada sub-passo bate a cabeça no teto, resolve paredes e acha o chão.
   */
  private moveFine(c: Combatant, wasGrounded: boolean) {
    const b = this.bounds as WorldBounds;
    if (![c.pos.x, c.pos.y, c.pos.z, c.vel.x, c.vel.y, c.vel.z].every(Number.isFinite)) this.rescue(c);
    const sp = Math.hypot(c.vel.x, c.vel.y, c.vel.z), n = Math.min(12, Math.max(1, Math.ceil((sp * this.dt) / SUBSTEP))), dt = this.dt / n;
    let grounded = wasGrounded; const yStart = c.pos.y;
    for (let i = 0; i < n; i++) {
      const y0 = c.pos.y, px = c.pos.x, pz = c.pos.z, free = !bodyBlocked(this.terrain, c.pos, c.radius, c.height);
      c.pos.x += c.vel.x * dt; c.pos.y += c.vel.y * dt; c.pos.z += c.vel.z * dt;
      if (c.vel.y > 0) { const ceil = ceilingAt(this.terrain, c.pos.x, c.pos.z, c.radius, y0 + c.height, c.pos.y + c.height); if (ceil !== undefined) { c.pos.y = ceil - c.height - 0.002; c.vel.y = 0; } }
      if (c.pos.y + c.height > b.maxY) { c.pos.y = b.maxY - c.height; if (c.vel.y > 0) c.vel.y = 0; }
      this.clampToWorld(c);
      this.settle(c, grounded);
      grounded = c.grounded;
      this.clampToWorld(c);
      if (free && bodyBlocked(this.terrain, c.pos, c.radius, c.height)) { this.unwedge(c, px, y0, pz); grounded = c.grounded; }
    }
    // rede de segurança: caindo a mais de 20 m/s sem descer um milímetro por 0,5 s = espetado numa quina; volta a um chão livre perto dali
    if (!c.grounded && c.vel.y < -20 && Math.abs(c.pos.y - yStart) < 0.005) {
      const k = (this.fallStuck.get(c) ?? 0) + 1;
      if (k >= 30) { this.fallStuck.delete(c); this.rescues++; c.pos = { ...this.standAt(c.pos.x, c.pos.z) }; c.vel = v(); c.grounded = true; }
      else this.fallStuck.set(c, k);
    } else if (this.fallStuck.size) this.fallStuck.delete(c);
    this.keepSafe(c);
  }

  /**
   * O sub-passo terminou com o corpo preso entre duas quinas (um vão mais estreito que ele: duas muretas a 75 cm uma da outra,
   * por exemplo), onde o empurrão de uma caixa joga o corpo para dentro da outra. Em vez de teletransportar, o movimento que
   * levou até ali é desfeito: primeiro só o eixo que entrou no vão, depois os dois. É o "deslizar" de qualquer jogo de tiro.
   */
  private unwedge(c: Combatant, px: number, py: number, pz: number) {
    const nx = c.pos.x, ny = c.pos.y, nz = c.pos.z, t = this.terrain;
    const tries: [number, number, number, boolean, boolean][] = [[nx, ny, pz, false, true], [px, ny, nz, true, false], [px, ny, pz, true, true], [px, py, pz, true, true]];
    for (const [x, y, z, cutX, cutZ] of tries) {
      const p = { x, y, z }; pushOut(t, p, c.radius, c.height);
      if (bodyBlocked(t, p, c.radius, c.height)) continue;
      c.pos = p; if (cutX) c.vel.x = 0; if (cutZ) c.vel.z = 0;
      this.settle(c, c.grounded);
      return;
    }
  }

  /** Chão livre perto de (x,z) para quem cai do céu ou se teletransporta: nunca dentro de parede, nunca fora do mundo. */
  standAt(x: number, z: number): V {
    const b = this.bounds, t = this.terrain, rad = BODY.radius;
    if (!b) return v(x, 0, z);
    for (let r = 0; r <= 14; r += 0.5) for (let k = 0, n = r === 0 ? 1 : 16; k < n; k++) {
      const a = (k / n) * Math.PI * 2, px = clamp(x + Math.cos(a) * r, b.minX + rad, b.maxX - rad), pz = clamp(z + Math.sin(a) * r, b.minZ + rad, b.maxZ - rad), y = groundAt(t, px, pz, 0);
      if (!bodyBlocked(t, { x: px, y, z: pz }, rad, 2.2)) return v(px, y, pz);
    }
    return { ...(this.fallbackSpawn ?? v(0, 0, 0)) };
  }

  /** Rede de segurança: se algo (teleporte de herói, empurrão em quina) deixar o corpo enterrado ou fora do mundo, ele volta a um ponto livre. */
  private keepSafe(c: Combatant) {
    const b = this.bounds as WorldBounds;
    const ok = Number.isFinite(c.pos.x + c.pos.y + c.pos.z) && c.pos.x >= b.minX && c.pos.x <= b.maxX && c.pos.z >= b.minZ && c.pos.z <= b.maxZ && c.pos.y >= -0.01 && !bodyBlocked(this.terrain, c.pos, c.radius, c.height);
    if (ok) { const s = this.safe.get(c); if (s) { s.x = c.pos.x; s.y = c.pos.y; s.z = c.pos.z; } else this.safe.set(c, { ...c.pos }); return; }
    this.rescue(c);
  }
  private rescue(c: Combatant) {
    this.rescues++;
    const b = this.bounds as WorldBounds, t = this.terrain;
    const bad = !Number.isFinite(c.pos.x + c.pos.y + c.pos.z);
    const px = bad ? 0 : clamp(c.pos.x, b.minX + c.radius, b.maxX - c.radius), pz = bad ? 0 : clamp(c.pos.z, b.minZ + c.radius, b.maxZ - c.radius);
    if (!bad) for (let r = 0.5; r <= 14; r += 0.5) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, x = clamp(px + Math.cos(a) * r, b.minX + c.radius, b.maxX - c.radius), z = clamp(pz + Math.sin(a) * r, b.minZ + c.radius, b.maxZ - c.radius);
      for (const y of [Math.max(0, Math.min(c.pos.y, b.maxY - c.height)), groundAt(t, x, z, c.pos.y)]) {
        const p = { x, y, z };
        if (!bodyBlocked(t, p, c.radius, c.height) && groundAt(t, x, z, y) <= y + STEP) { c.pos = p; c.vel = v(); c.grounded = false; return; }
      }
    }
    const s = this.safe.get(c) ?? this.fallbackSpawn ?? v(0, 0, 0);
    c.pos = { ...s }; c.vel = v(); c.grounded = false;
  }

  /** Mantém o corpo dentro da arena e fora dos pilares. */
  private clampToWorld(c: Combatant) {
    const b = this.bounds;
    if (b) { c.pos.x = clamp(c.pos.x, b.minX + c.radius, b.maxX - c.radius); c.pos.z = clamp(c.pos.z, b.minZ + c.radius, b.maxZ - c.radius); }
    else { const r = Math.hypot(c.pos.x, c.pos.z); if (r > this.arenaRadius) { c.pos.x *= this.arenaRadius / r; c.pos.z *= this.arenaRadius / r; } }
    pushOut(this.terrain, c.pos, c.radius, c.height);
    if (b) { pushOut(this.terrain, c.pos, c.radius, c.height); pushOut(this.terrain, c.pos, c.radius, c.height); } // quina entre duas caixas: mais duas passadas
    for (const o of this.obstacles) {
      const dx = c.pos.x - o.x, dz = c.pos.z - o.z, d = Math.hypot(dx, dz), min = o.r + c.radius;
      if (d < min && c.pos.y < (o.h ?? 4.4) - 0.2) { const k = d > 1e-6 ? min / d : 1; c.pos.x = o.x + (d > 1e-6 ? dx * k : min); c.pos.z = o.z + (d > 1e-6 ? dz * k : 0); }
    }
  }

  /**
   * Colisão entre corpos: duas cápsulas nunca ocupam o mesmo lugar (distância mínima = soma dos raios, 0,84 m).
   * Boneco de treino não se move; quem está numa investida (moveLock) é "pesado" e empurra o outro em vez de parar.
   */
  private separateBodies() {
    const list = this.combatants.filter((c) => c.alive);
    /** Mobilidade na separação: 0 = parado, 1 = cede normalmente. */
    const weight = (c: Combatant) => (c.ctrl === "dummy" && !c.cls ? 0 : c.moveLock ? 0.12 : 1);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i], b = list[j];
          if (Math.abs(a.pos.y - b.pos.y) > Math.min(a.height, b.height) * 0.9) continue; // um voa por cima do outro
          if ((a.moveLock && b.ctrl === "dummy" && !b.cls) || (b.moveLock && a.ctrl === "dummy" && !a.cls)) continue; // investida atravessa boneco de treino
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
          const min = a.radius + b.radius, d2 = dx * dx + dz * dz;
          if (d2 >= min * min) continue;
          const wa = weight(a), wb = weight(b);
          const tot = wa + wb;
          if (tot <= 0) continue;
          const d = Math.sqrt(d2);
          const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0; // empate exato: empurra no eixo x
          const push = min - d;
          // quanto mais móvel, mais cede; boneco (0) fica parado e quem investe (0,12) quase não recua
          const ma = wa / tot, mb = wb / tot;
          a.pos.x -= nx * push * ma; a.pos.z -= nz * push * ma;
          b.pos.x += nx * push * mb; b.pos.z += nz * push * mb;
        }
      }
    }
    for (const c of list) if (weight(c) > 0) { this.clampToWorld(c); if (this.bounds) this.keepSafe(c); }
  }
  private speedMult(c: Combatant) { return (this.kits.has(c.id) ? (c.kit.speedMult as number | undefined) ?? 1 : 1) * this.statusValue(c, "haste", 1); }

  /** Magnetismo de mira: disparo de jogador humano que passa a poucos graus de um inimigo curva um pouco na direção dele (só o ângulo, nunca a velocidade). */
  /** Preferência local do jogador (Opções > Controles). Só afeta tiros do jogador local; bots e jogadores remotos seguem a regra do mapa. */
  magnetismoLocal = true;
  private magnetize(p: Projectile) {
    const o = p.owner;
    if (o.ctrl === "player" && !this.magnetismoLocal) return;
    if ((o.ctrl !== "player" && o.ctrl !== "remote") || p.gravity !== 0 || (p.tag !== "basic" && p.tag !== "Q")) return;
    const sp = len(p.vel); if (sp < 1e-3) return;
    const dir = scale(p.vel, 1 / sp);
    let best: V | null = null, bestCos = MAGNET.cone;
    for (const t of this.enemiesOf(o)) {
      if (p.hit.has(t.id) || this.hasStatus(t, "intangible")) continue;
      const to = sub(add(t.pos, v(0, t.height * 0.55, 0)), p.pos), d = len(to);
      if (d < 1.5 || d > MAGNET.range) continue;
      const u = scale(to, 1 / d), c = dot(u, dir);
      if (c > bestCos) { bestCos = c; best = u; }
    }
    if (!best) return;
    const ang = Math.acos(Math.min(1, bestCos));
    const step = Math.min(ang, MAGNET.rate * this.dt);
    if (ang < 1e-4 || step <= 0) return;
    const perp = norm(sub(best, scale(dir, bestCos)));
    const nd = add(scale(dir, Math.cos(step)), scale(perp, Math.sin(step)));
    p.vel = scale(nd, sp);
  }

  private stepProjectile(p: Projectile) {
    this.magnetize(p);
    this.projDepth++;
    try { p.onUpdate?.(p, this.dt, this); } finally { this.projDepth--; }
    p.vel.y -= p.gravity * this.dt;
    const from = this.bounds ? { ...p.pos } : null;
    p.pos = add(p.pos, scale(p.vel, this.dt));
    p.life -= this.dt;
    if (from && this.bounds) { // mapas de malha: o tiro é um segmento, nunca atravessa uma parede fina; o impacto fica na parede
      const f = segmentFirstHit(this.terrain, from.x, from.y, from.z, p.pos.x, p.pos.y, p.pos.z);
      const b = this.bounds;
      if (f < Infinity) { p.pos = { x: from.x + (p.pos.x - from.x) * Math.max(0, f - 0.01), y: from.y + (p.pos.y - from.y) * Math.max(0, f - 0.01), z: from.z + (p.pos.z - from.z) * Math.max(0, f - 0.01) }; p.life = 0; }
      else if (p.pos.x < b.minX - 2 || p.pos.x > b.maxX + 2 || p.pos.z < b.minZ - 2 || p.pos.z > b.maxZ + 2 || p.pos.y > b.maxY + 4 || p.pos.y < -4) p.life = 0;
    }
    for (const t of this.enemiesOf(p.owner)) {
      if (p.hit.has(t.id)) continue;
      const mid = add(t.pos, v(0, t.height / 2, 0));
      if (dist(mid, p.pos) <= p.radius + t.radius + t.height * 0.3) {
        p.hit.add(t.id);
        let stop: boolean | void = false;
        this.projDepth++;
        try { stop = p.onHit?.(t, p, this); } finally { this.projDepth--; }
        if (stop) { p.dead = true; break; }
      }
    }
    if (p.pos.y < 0 && p.gravity > 0) { p.life = 0; }
    if (!p.dead && (solidAt(this.terrain, p.pos.x, p.pos.y, p.pos.z) || this.obstacles.some((o) => p.pos.y < (o.h ?? 4.4) && Math.hypot(p.pos.x - o.x, p.pos.z - o.z) < o.r))) p.life = 0;
    if (!p.dead && p.life <= 0) { p.dead = true; p.onExpire?.(p, this); }
  }
}

export { len, norm, yawDir };
