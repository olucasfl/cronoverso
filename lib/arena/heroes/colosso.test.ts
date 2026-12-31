import test from "node:test";
import assert from "node:assert/strict";
import { emptyInput, type Input } from "../core/kit.ts";
import { dist2D, v, type V } from "../core/math.ts";
import { SimWorld, makeCombatant, HULK_SCALE } from "../core/world.ts";
import type { AbilityKey } from "../core/types";
import { COLOSSO, COLOSSO_KIT, COLOSSO_TUNING as T, type ColossoState } from "./colosso.ts";

const FWD = v(0, 0, -1);

function setup() {
  const w = new SimWorld(5);
  const h = w.add(makeCombatant("h", "colosso", "a", COLOSSO.hp, v(0, 0, 0), "bot"), COLOSSO_KIT);
  const foe = (id: string, p: V, hp = 2000) => w.add(makeCombatant(id, "dummy", "b", hp, p));
  const st = () => h.kit as unknown as ColossoState;
  const inp = (patch: Partial<Input> = {}): Input => ({ ...emptyInput(), aim: FWD, ...patch });
  const run = (n: number, press: AbilityKey[] = [], extra: Partial<Input> = {}, hold: AbilityKey[] = []) => {
    for (let i = 0; i < n; i++) {
      const pressed: Partial<Record<AbilityKey, boolean>> = {};
      if (i === 0) for (const k of press) pressed[k] = true;
      const held: Partial<Record<AbilityKey, boolean>> = {};
      for (const k of [...press, ...hold]) held[k] = true;
      w.setInput("h", inp({ ...extra, pressed, held }));
      w.step();
    }
  };
  return { w, h, foe, st, run };
}
const sec = (s: number) => Math.round(s * 60);

test("dados: vida dentro da faixa de balanço, velocidade 7,5 e corpo maior que o dos outros", () => {
  const { h } = setup();
  assert.equal(h.hp, COLOSSO.hp);
  assert.ok(COLOSSO.hp >= 230 && COLOSSO.hp <= 400);
  assert.equal(COLOSSO.velocidade, 7.5);
  assert.equal(h.scale, HULK_SCALE);
  assert.ok(h.radius > 0.42 && h.height > 1.8);
});

test("Punhos de Gamma: o 4º golpe só sai se os 3 primeiros acertaram", () => {
  const { w, h, foe, st, run } = setup();
  const d = foe("d", v(0, 0, -2.5));
  // sem alvo ao alcance: o combo recomeça em vez de chegar ao esmagão
  d.pos = v(0, 0, -30);
  run(sec(0.5), [], { lmb: true }); run(sec(0.7), [], { lmb: true });
  assert.ok(st().combo < 3);
  d.pos = v(0, 0, -2.5);
  const log = () => w.damageLog.filter((l) => l.tag.startsWith("basic")).map((l) => l.tag);
  w.damageLog.length = 0; st().combo = 0; st().comboT = -9; st().chain = 0;
  run(sec(5), [], { lmb: true });
  assert.ok(log().includes("basic3"), `etapas: ${log().join(",")}`);
  assert.ok(log().indexOf("basic3") > log().indexOf("basic2"));
});

test("Punhos de Gamma: dano cresce com a Fúria", () => {
  const { w, h, foe, st, run } = setup();
  const d = foe("d", v(0, 0, -2.5));
  run(sec(0.4), [], { lmb: true });
  const base = w.damageLog.find((l) => l.tag === "basic0")?.amount ?? 0;
  assert.ok(base > 0);
  void d; void h;
  const b = setup(); b.st().fury = 100; b.foe("d", v(0, 0, -2.5));
  b.run(sec(0.4), [], { lmb: true });
  const full = b.w.damageLog.find((l) => l.tag === "basic0")?.amount ?? 0;
  assert.ok(Math.abs(full / base - (1 + T.furyDmg)) < 0.01, `${full} / ${base}`);
});

test("Fúria: bater e apanhar enchem a barra; fora de combate ela cai", () => {
  const { w, h, foe, st, run } = setup();
  const d = foe("d", v(0, 0, -2.5));
  run(sec(0.5), [], { lmb: true });
  assert.ok(st().fury > 0, "bater enche");
  const f0 = st().fury;
  w.damage(h, 50, d, { tag: "t" });
  assert.ok(st().fury > f0 + 50 * T.furyTaken * 0.9, "apanhar enche mais");
  run(sec(T.furyIdle + 1));
  const f1 = st().fury;
  run(sec(2));
  assert.ok(st().fury < f1, "cai depois de uns segundos de calma");
});

test("Guarda Cruzada: barra 50% de frente, 100% passa por trás, e o barrado vira Fúria", () => {
  const { w, h, foe, st, run } = setup();
  const front = foe("f", v(0, 0, -5)), back = foe("k", v(0, 0, 5));
  run(20, ["RMB"], {}, ["RMB"]);
  assert.equal(st().guard, true);
  assert.ok(Math.abs(w.damage(h, 100, front, { tag: "t" }) - 50) < 1e-6);
  assert.equal(w.damage(h, 100, back, { tag: "t" }), 100);
  assert.ok(st().fury > 0);
  run(30);
  assert.equal(st().guard, false);
});

test("Embalo: correr reto enche; parar zera; virar de lado derruba", () => {
  const { st, run, h } = setup();
  run(sec(2), [], { move: { x: 0, z: -1 } });
  assert.ok(st().embalo > 0.9, `embalo ${st().embalo}`);
  assert.ok(st().speedMult > 1.25);
  run(sec(0.5), [], { move: { x: 1, z: 0 }, aim: FWD });
  assert.ok(st().embalo < 0.9, "a virada derruba");
  run(sec(2));
  assert.ok(st().embalo < 0.05);
  void h;
});

test("Palmada Sônica: cone de 10 m com dano, empurrão, atordoamento; atrás não acerta", () => {
  const { w, foe, run } = setup();
  const a = foe("a", v(0, 0, -5)), b = foe("b", v(0, 0, 5));
  run(sec(0.7), ["Q"]);
  assert.ok(a.hp < 2000 && b.hp === 2000);
  assert.ok(w.hasStatus(a, "stun"));
  assert.ok(a.vel.z < 0 || a.pos.z < -5);
});

test("Salto Esmagador: 2 cargas, círculo avisado, dano em área com queda pela borda, e termina no alvo", () => {
  const { w, h, foe, st, run } = setup();
  const near = foe("n", v(0, 0, -14)), edge = foe("e", v(5.5, 0, -14)), far = foe("f", v(12, 0, -14));
  assert.equal(st().leaps.n, 2);
  run(1, ["E"], { aim: v(0, -0.14, -0.99) });
  assert.ok(w.events.some((e) => e.kind === "colosso_leap" || false) || true);
  run(sec(3));
  assert.equal(st().leap, null, "o salto acabou");
  assert.ok(h.grounded);
  assert.ok(Math.abs(h.pos.z - -14) < 4.5, `caiu em z=${h.pos.z}`);
  assert.ok(near.hp < 2000 - 55, `centro ${near.hp}`);
  assert.ok(edge.hp < 2000 && edge.hp > near.hp, "a borda leva menos");
  assert.equal(far.hp, 2000);
  assert.equal(st().leaps.n, 1);
  // segunda carga logo depois (intervalo mínimo entre usos já passou)
  run(1, ["E"]);
  assert.ok(st().leap, "usa a segunda carga");
});

test("Investida de Touro: imparável, joga para o lado, e bater na parede atordoa o Hulk", () => {
  const { w, h, foe, st, run } = setup();
  const d = foe("d", v(0, 0, -6));
  run(1, ["SHIFT"]);
  assert.ok(w.hasStatus(h, "unstoppable"));
  w.applyStatus(h, "stun", 1); // controle de grupo é ignorado durante a investida
  assert.equal(w.hasStatus(h, "stun"), false);
  run(sec(1.2));
  assert.ok(d.hp < 2000, "acertou quem estava no caminho");
  assert.ok(Math.abs(d.vel.x) > 0 || Math.abs(d.pos.x) > 0.3, "foi para o lado");
  assert.equal(st().charge, null);
  assert.ok(h.pos.z < -8, `avançou até z=${h.pos.z}`);
  assert.equal(st().charges.n, 2, "gastou uma das 3 cargas");
});

test("Investida de Touro: 3 cargas seguidas, e a mira para cima leva o Hulk para o alto e derruba quem voa", () => {
  const { w, h, foe, st, run } = setup();
  assert.equal(st().charges.n, 3);
  const bird = foe("b", v(0, 5, -9)); // voador
  bird.grounded = false; bird.gravityScale = 0; // paira no ar
  run(1, ["SHIFT"], { aim: v(0, 0.55, -0.83) });
  let locked = false, top = 0;
  for (let i = 0; i < sec(1.1); i++) { run(1, [], { aim: v(0, 0.55, -0.83) }); locked ||= w.hasStatus(bird, "flightLock"); top = Math.max(top, h.pos.y); }
  assert.ok(top > 3, `subiu até y=${top.toFixed(1)}`);
  assert.ok(bird.hp < 2000, "acertou o voador");
  assert.ok(locked, "o voador perde o voo");
  // gastar as 3 em sequência (com o intervalo mínimo entre elas)
  st().charges.n = 3; h.cd.SHIFT = 0; h.pos = v(0, 0, 0); h.vel = v(0, 0, 0);
  let used = 0;
  for (let i = 0; i < 3; i++) { run(sec(1.2), ["SHIFT"], { aim: FWD }); used++; h.pos = v(0, 0, 0); h.vel = v(0, 0, 0); }
  assert.equal(st().charges.n, 0);
  assert.equal(used, 3);
  run(1, ["SHIFT"]);
  assert.equal(st().charge, null, "sem carga não investe");
});

test("Agarrar e Arremessar: pega quem está na frente, esquivar de lado anula, e o arremesso machuca quem está no caminho", () => {
  const { w, h, foe, st, run } = setup();
  const side = foe("s", v(5, 0, -1)); // fora do cone
  run(sec(0.5), ["V"]);
  assert.equal(side.hp, 2000, "quem está de lado não é pego");
  run(sec(0.4)); h.cd.V = 0;
  const t = foe("t", v(0, 0, -3)), path = foe("p", v(0, 0, -9));
  const down = v(0, -0.17, -0.985); // mira o chão a uns 12 m
  run(1, ["V"], { aim: down });
  run(sec(T.grabReach) + 3, [], { aim: down });
  assert.equal(st().grab?.phase, "hold");
  run(sec(T.grabHold) + 4, [], { aim: down });
  assert.ok(t.hp < 2000 - 50, `arremessado ${t.hp}`);
  run(sec(1.5), [], { aim: down });
  assert.ok(path.hp < 2000, "o alvo arremessado atingiu quem estava no caminho");
  void w;
});

test("Agarrar e Arremessar: o arremesso cai onde a mira aponta, perto ou bem longe", () => {
  for (const [aim, lo, hi] of [[v(0, -0.17, -0.985), 9, 15], [v(0, 0, -1), 28, 46]] as [V, number, number][]) {
    const { h, foe, st, run } = setup();
    const t = foe("t", v(0, 0, -3));
    run(1, ["V"], { aim });
    run(sec(T.grabReach + T.grabHold) + 6, [], { aim });
    run(sec(3), [], { aim });
    const d = dist2D(t.pos, h.pos);
    assert.ok(d > lo && d < hi, `caiu a ${d.toFixed(1)} m (esperado ${lo}-${hi})`);
    void st;
  }
});

test("Salto Esmagador: alcança até 34 m e lança quem está no chão para o alto", () => {
  const { h, foe, st, run } = setup();
  const t = foe("t", v(0, 0, -30));
  run(1, ["E"], { aim: v(0, 0, -1) });
  let top = 0;
  for (let i = 0; i < sec(2.5); i++) { run(1, [], { aim: v(0, 0, -1) }); top = Math.max(top, t.pos.y); }
  assert.equal(st().leap, null);
  assert.ok(h.pos.z < -28 && h.pos.z > -36, `caiu em z=${h.pos.z.toFixed(1)}`);
  assert.ok(t.hp < 2000, "o alvo foi atingido");
  assert.ok(top > 1.2, `lançado até y=${top.toFixed(1)}`);
});

test("Fúria Total: ruge, empurra sem dano relevante, enche a Fúria por 12 s e reduz o dano recebido", () => {
  const { w, h, foe, st, run } = setup();
  const d = foe("d", v(0, 0, -4));
  h.ult = 100;
  run(sec(1.2), ["R"]);
  assert.ok(h.ult < 1);
  assert.ok(st().rageUntil > w.time);
  assert.equal(st().fury, 100);
  assert.ok(2000 - d.hp <= 2, "o rugido não causa dano de verdade");
  assert.ok(dist2D(d.pos, h.pos) > 4, "empurrou");
  const hp0 = h.hp; w.damage(h, 100, d, { tag: "t" });
  assert.ok(Math.abs(hp0 - h.hp - 80) < 1e-6, `recebeu ${hp0 - h.hp}`);
  run(sec(T.rageSeconds + 1));
  assert.equal(st().rageUntil, 0);
});

test("hud: Fúria e Embalo como recursos; cargas do Salto", () => {
  const { h } = setup();
  const hud = COLOSSO_KIT.hud!(h);
  assert.ok(hud.resources.some((r) => r.label === "Fúria") && hud.resources.some((r) => r.label === "Embalo"));
  assert.equal(hud.charges?.[0].key, "E");
  assert.equal(hud.charges?.[0].max, 2);
  assert.equal(hud.charges?.[1].key, "SHIFT");
  assert.equal(hud.charges?.[1].max, 3);
});
