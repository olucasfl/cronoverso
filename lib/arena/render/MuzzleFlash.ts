import * as THREE from "three";

/** Clarão curto na mão/arma quando o herói dispara. Pool pequeno de sprites aditivos; só escala e opacidade mudam. */
export class MuzzleFlash {
  private pool: { s: THREE.Sprite; age: number; life: number; size: number; live: boolean }[] = [];
  private tex: THREE.CanvasTexture;
  private off: boolean;
  constructor(scene: THREE.Scene, n = 8) {
    this.off = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d")!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,0.7)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    // pontas da estrela: dão a cara de clarão e não de bolha
    x.globalCompositeOperation = "lighter"; x.fillStyle = "rgba(255,255,255,0.8)";
    x.fillRect(30, 2, 4, 60); x.fillRect(2, 30, 60, 4);
    this.tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      s.visible = false; s.renderOrder = 6; scene.add(s);
      this.pool.push({ s, age: 0, life: 0.09, size: 0.6, live: false });
    }
  }
  fire(pos: THREE.Vector3, color: THREE.ColorRepresentation, size = 0.7) {
    if (this.off) return;
    const p = this.pool.find((q) => !q.live) ?? this.pool[0];
    p.live = true; p.age = 0; p.life = 0.1; p.size = size;
    p.s.position.copy(pos); (p.s.material as THREE.SpriteMaterial).color.set(color); p.s.visible = true;
    p.s.material.rotation = Math.random() * Math.PI;
  }
  update(dt: number) {
    for (const p of this.pool) {
      if (!p.live) continue;
      p.age += dt; const k = p.age / p.life;
      if (k >= 1) { p.live = false; p.s.visible = false; continue; }
      p.s.scale.setScalar(p.size * (0.6 + 0.8 * k));
      (p.s.material as THREE.SpriteMaterial).opacity = (1 - k) * 0.95;
    }
  }
  dispose(scene: THREE.Scene) { for (const p of this.pool) { scene.remove(p.s); p.s.material.dispose(); } this.tex.dispose(); }
}
