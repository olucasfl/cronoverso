import * as THREE from "three";
import type { Combatant } from "../core/kit";

const CAP = 40;

/** Inimigos comuns da Horda: 3 InstancedMesh (um por classe), então 40 inimigos custam só 3 chamadas de desenho. */
export class Minions {
  private scout: THREE.InstancedMesh;
  private gunner: THREE.InstancedMesh;
  private tank: THREE.InstancedMesh;
  private plate: THREE.InstancedMesh;
  private dsp: { dispose(): void }[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, "YXZ");
  private col = new THREE.Color();

  constructor(parent: THREE.Object3D) {
    const mk = (geo: THREE.BufferGeometry, color: string, emissive: string, rough = 0.5, metal = 0.3) => {
      const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.5, roughness: rough, metalness: metal });
      const im = new THREE.InstancedMesh(geo, mat, CAP); im.castShadow = true; im.frustumCulled = false; im.count = 0;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
      parent.add(im); this.dsp.push(geo, mat, im); return im;
    };
    this.scout = mk(new THREE.CapsuleGeometry(0.4, 0.8, 4, 10), "#ff7a2f", "#a02c00");
    this.gunner = mk(new THREE.OctahedronGeometry(0.62, 0), "#b14cff", "#5a14b0", 0.3, 0.6);
    this.tank = mk(new THREE.BoxGeometry(1.2, 2.2, 0.9), "#59647a", "#1b2a55", 0.55, 0.7);
    this.plate = mk(new THREE.BoxGeometry(1.5, 1.7, 0.16), "#9fb4d8", "#2f5bff", 0.3, 0.9);
  }

  update(list: Combatant[], t: number) {
    let a = 0, b = 0, c = 0;
    for (const o of list) {
      if (!o.alive || !o.cls) continue;
      const hp = Math.max(0, Math.min(1, o.hp / o.maxHp));
      this.col.setRGB(0.55 + 0.45 * hp, 0.55 + 0.45 * hp, 0.55 + 0.45 * hp);
      this.q.setFromEuler(this.e.set(0, o.yaw + Math.PI, 0));
      this.s.set(1, 1, 1);
      if (o.cls === "scout" && a < CAP) {
        this.p.set(o.pos.x, o.pos.y + 0.8, o.pos.z); this.m.compose(this.p, this.q, this.s); this.scout.setMatrixAt(a, this.m); this.scout.setColorAt(a, this.col); a++;
      } else if (o.cls === "gunner" && b < CAP) {
        this.p.set(o.pos.x, o.pos.y + 0.9 + Math.sin(t * 2 + o.pos.x) * 0.12, o.pos.z); this.q.setFromEuler(this.e.set(0, t * 1.6, 0)); this.m.compose(this.p, this.q, this.s); this.gunner.setMatrixAt(b, this.m); this.gunner.setColorAt(b, this.col); b++;
      } else if (o.cls === "tank" && c < CAP) {
        this.p.set(o.pos.x, o.pos.y + 1.1, o.pos.z); this.m.compose(this.p, this.q, this.s); this.tank.setMatrixAt(c, this.m); this.tank.setColorAt(c, this.col);
        // placa do escudo na frente (direção do olhar)
        const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
        this.p.set(o.pos.x + fx * 0.75, o.pos.y + 1.1, o.pos.z + fz * 0.75); this.m.compose(this.p, this.q, this.s); this.plate.setMatrixAt(c, this.m); this.plate.setColorAt(c, this.col); c++;
      }
    }
    this.scout.count = a; this.gunner.count = b; this.tank.count = c; this.plate.count = c;
    for (const im of [this.scout, this.gunner, this.tank, this.plate]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }

  dispose() { for (const d of this.dsp) d.dispose(); }
}
