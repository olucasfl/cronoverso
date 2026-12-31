import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { MapLayout } from "../core/maps";
import type { Keep } from "./PracaVelha";

/**
 * Cidade Fruzer (duelo, 2v2 e todos contra todos): a malha da cidade de baixo poliedro, já dividida em blocos de ~28 m pelo
 * tools/mapa/convert.mjs. O desenho usa os blocos como estão (o three só desenha os que a câmera vê); a colisão não vem daqui,
 * é a de lib/arena/core/mapas/fruzer.data.ts.
 */
export const FRUZER_URL = "/models/arena/mapas/fruzer/fruzer.glb";
export const FRUZER_THEME = {
  top: "#4d94e6", mid: "#9cc8f0", low: "#eaf3fb", fog: "#c9dcee", fogDensity: 0.0028,
  floor: "#7d8b6c", line: "#ffb02e", accent: "#ff7d26", exposure: 1.0,
  sun: "#fff1d6", sunI: 2.5, hemiSky: "#d4e4ff", hemiGround: "#9d9380", hemiI: 1.25, rim: "#a9c0ff",
};

let loading: Promise<THREE.Object3D> | null = null;
/** Baixa a cidade uma vez só e a guarda: o lobby e a partida reaproveitam a mesma malha na GPU. */
export function loadFruzer(): Promise<THREE.Object3D> {
  loading ??= new GLTFLoader().loadAsync(FRUZER_URL).then((g) => {
    const atlas = new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide }); // faces de caixas de telhado ficaram de fora na conversão: sem isso a caixa fica aberta
    const glass = new THREE.MeshLambertMaterial({ color: "#7fb4e0", transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, flatShading: true });
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const src = m.material as THREE.MeshStandardMaterial;
      if (src.name === "LowPolyFPS_Glass") { m.material = glass; m.renderOrder = 2; m.receiveShadow = false; }
      else { if (src.map && !atlas.map) { atlas.map = src.map; atlas.map.colorSpace = THREE.SRGBColorSpace; atlas.map.anisotropy = 4; } m.material = atlas; m.receiveShadow = true; }
      m.castShadow = false; // sombra só dos corpos em movimento: mais barato e o sol é fixo
      // o arquivo guarda posições em int16 normalizado (KHR_mesh_quantization) com min/max [-1,1]: o GLTFLoader reescala esse limite de novo e o bloco ficava com
      // uma esfera de ~1 mm no centro, então o three o descartava assim que o CENTRO saía da tela (metade da cidade piscando). Recalcula pelos vértices.
      m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
      m.matrixAutoUpdate = false; m.updateMatrix();
    });
    return g.scene;
  });
  return loading;
}

/** Monta o cenário: chão, e a cidade assim que o arquivo chega (o desenho começa sem ela; ninguém colide com o arquivo). */
export function buildFruzer(scene: THREE.Scene, map: MapLayout, keep: Keep): void {
  const B = map.bounds;
  // chão largo sob as ruas (as ruas do modelo ficam a poucos cm dele)
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2)), keep(new THREE.MeshLambertMaterial({ color: FRUZER_THEME.floor })));
  ground.position.set(B ? (B.minX + B.maxX) / 2 : 0, -0.14, B ? (B.minZ + B.maxZ) / 2 : 0); ground.receiveShadow = true;
  scene.add(ground);
  const holder = new THREE.Group(); holder.name = "fruzer"; scene.add(holder);
  loadFruzer().then((city) => { if (holder.parent) holder.add(cloneShared(city)); }).catch(() => undefined);
}

/** Cópia que compartilha geometrias e materiais (a malha de verdade fica na GPU uma vez só). */
function cloneShared(root: THREE.Object3D): THREE.Object3D {
  const g = new THREE.Group();
  for (const c of root.children) {
    const m = c as THREE.Mesh, n = new THREE.Mesh(m.geometry, m.material);
    n.name = m.name; n.position.copy(m.position); n.quaternion.copy(m.quaternion); n.scale.copy(m.scale); n.renderOrder = m.renderOrder; n.receiveShadow = m.receiveShadow; n.castShadow = false;
    n.matrixAutoUpdate = false; n.updateMatrix(); g.add(n);
  }
  return g;
}
