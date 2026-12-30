import * as THREE from "three";

/**
 * Anéis de poeira no chão: um pool pequeno de discos que crescem e somem. Só escala e opacidade mudam, e com
 * "reduzir movimento" ligado nada é criado. Usado no pouso de quedas e no impulso de pulo.
 */
export class Poeira {
  private readonly pool: { mesh: THREE.Mesh; age: number; life: number; size: number; live: boolean }[] = [];
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly geo: THREE.RingGeometry;
  private readonly off: boolean;

  constructor(scene: THREE.Scene, n = 10) {
    this.off = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.geo = new THREE.RingGeometry(0.55, 1, 28).rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({ color: "#e8dcc8", transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(this.geo, this.mat.clone());
      mesh.visible = false; mesh.renderOrder = 2; scene.add(mesh);
      this.pool.push({ mesh, age: 0, life: 0.5, size: 1, live: false });
    }
  }

  /** `power` de 0 a 1: queda forte levanta um anel grande e demorado; pulo leve, um pequeno. */
  spawn(x: number, y: number, z: number, power: number) {
    if (this.off) return;
    const d = this.pool.find((p) => !p.live) ?? this.pool[0];
    d.live = true; d.age = 0; d.life = 0.35 + power * 0.35; d.size = 0.9 + power * 2.2;
    d.mesh.position.set(x, y + 0.04, z); d.mesh.visible = true;
  }

  update(dt: number) {
    for (const d of this.pool) {
      if (!d.live) continue;
      d.age += dt;
      const k = d.age / d.life;
      if (k >= 1) { d.live = false; d.mesh.visible = false; continue; }
      d.mesh.scale.setScalar(d.size * (0.35 + 0.65 * (1 - (1 - k) * (1 - k))));
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k);
    }
  }

  dispose(scene: THREE.Scene) {
    for (const d of this.pool) { scene.remove(d.mesh); (d.mesh.material as THREE.Material).dispose(); }
    this.geo.dispose(); this.mat.dispose();
  }
}
