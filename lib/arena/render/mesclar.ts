import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Keep } from "./PracaVelha";

/**
 * Junta várias geometrias num só mesh (uma chamada de desenho por material). Os cenários montam centenas de caixas e colunas;
 * sem isso o celular pagaria uma chamada por peça.
 */
export function makeMerger(scene: THREE.Scene, keep: Keep) {
  return (geos: THREE.BufferGeometry[], mat: THREE.Material, shadow = true) => {
    if (!geos.length) return;
    const merged = keep(mergeGeometries(geos)!);
    geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = shadow; mesh.receiveShadow = true; scene.add(mesh);
  };
}
