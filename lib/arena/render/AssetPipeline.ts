import { loadFruzer } from "./CidadeFruzer";
import { bumpDe, mapaDeZonas, mapaEmissivo } from "./pbr";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { BODY } from "../core/constants";
import { heroScale } from "../core/world";
import type { HeroDefinition, HeroId } from "../core/types";
import { HEROES, HERO_ORDER } from "../heroes";
import { ClipLayer } from "./ClipLayer";
import { attachAnimator, loadClipLib, type Animator } from "./Animator";

const SHIELD_URL = "/models/arena/escudo.glb";

/** Tamanho aproximado de cada arquivo, só para pesar a barra de progresso (os bytes reais vêm do loader). */
const WEIGHT: Record<string, number> = {
  "/models/arena/armadura.glb": 768_000,
  "/models/arena/colosso.glb": 760_000,
  "/models/arena/optimus.glb": 980_000,
  "/models/arena/tecelao.glb": 4_900_000,
  "/models/arena/bastiao.glb": 810_000,
  "/models/arena/estrondo.glb": 820_000,
  [SHIELD_URL]: 80_000,
};

export interface LoadProgress { fraction: number; label: string }

const cache = new Map<string, Promise<GLTF>>();
const loaded = new Map<string, number>();

function loadGlb(url: string, onTick: () => void): Promise<GLTF> {
  let p = cache.get(url);
  if (!p) {
    p = new GLTFLoader().loadAsync(url, (e) => {
      loaded.set(url, e.lengthComputable ? e.loaded : Math.min(e.loaded, WEIGHT[url] ?? e.loaded));
      onTick();
    }).then((g) => { loaded.set(url, WEIGHT[url] ?? 1); onTick(); return g; });
    cache.set(url, p);
  }
  return p;
}

/** Carrega os 4 heróis e o escudo (uma vez só) com progresso real em bytes. */
export async function preloadAll(onProgress: (p: LoadProgress) => void): Promise<void> {
  const urls = [...HERO_ORDER.map((id) => HEROES[id].glb), SHIELD_URL];
  const total = urls.reduce((s, u) => s + (WEIGHT[u] ?? 1), 0);
  let heroesDone = 0;
  const tick = () => {
    const got = urls.reduce((s, u) => s + Math.min(loaded.get(u) ?? 0, WEIGHT[u] ?? 1), 0);
    onProgress({ fraction: got / total, label: heroesDone < HERO_ORDER.length ? "Carregando armaduras..." : "Preparando arena..." });
  };
  loadClipLib().catch(() => undefined);
  // a Cidade Fruzer (duelo, 2v2, todos contra todos) vem junto: quando a partida monta a cena o arquivo já está na memória
  await Promise.all([loadFruzer().catch(() => undefined), ...urls.map((u) => loadGlb(u, tick).then(() => { if (u !== SHIELD_URL) heroesDone++; tick(); }))]);
}

export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Acha o osso pelo nome normalizado: exato, ou o padrão seguido só de números (ids que o Blender põe no fim). */
export function findBone(bones: Map<string, THREE.Bone>, pattern: string): THREE.Bone | undefined {
  const exact = bones.get(pattern);
  if (exact) return exact;
  for (const [n, b] of bones) if (n.startsWith(pattern) && /^\d+$/.test(n.slice(pattern.length))) return b;
  return undefined;
}

export interface ResolvedRig {
  hips?: THREE.Bone; spine: THREE.Bone[]; head?: THREE.Bone;
  upperArmL?: THREE.Bone; foreArmL?: THREE.Bone; handL?: THREE.Bone;
  upperArmR?: THREE.Bone; foreArmR?: THREE.Bone; handR?: THREE.Bone;
  thighL?: THREE.Bone; calfL?: THREE.Bone; footL?: THREE.Bone; toeL?: THREE.Bone;
  thighR?: THREE.Bone; calfR?: THREE.Bone; footR?: THREE.Bone; toeR?: THREE.Bone;
}

export interface HeroInstance {
  def: HeroDefinition;
  /** Grupo raiz: gire o `pivot` para virar o herói; o modelo dentro já está em 1,80 m, pés em Y=0, frente em +Z. */
  pivot: THREE.Group;
  model: THREE.Object3D;
  scale: number;
  rig: ResolvedRig;
  bones: Map<string, THREE.Bone>;
  skinned: THREE.SkinnedMesh[];
  /** Escudo do Bastião (nó ShieldMesh) e martelo do Estrondo (nó Mjolnir), soltos do corpo para se esconderem num instante. */
  shield?: THREE.Object3D;
  hammer?: THREE.Object3D;
  /** Clipes embutidos no GLB (o Homem-Aranha traz o balanço); sem clipes, `layer` fica vazio. */
  layer: ClipLayer;
  /** Animações do Mixamo religadas a este esqueleto (ausente se `clips.json` não carregou: aí vale a pose procedural). */
  anim?: Animator;
  dispose(): void;
}

function skinnedBox(root: THREE.Object3D, skip?: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o === skip || !(o as THREE.SkinnedMesh).isSkinnedMesh) return;
    const sm = o as THREE.SkinnedMesh;
    sm.skeleton.update();
    sm.computeBoundingBox();
    tmp.copy(sm.boundingBox!).applyMatrix4(sm.matrixWorld);
    box.union(tmp);
  });
  return box;
}

function tuneMaterials(def: HeroDefinition, root: THREE.Object3D, maxAniso: number) {
  const seen = new Map<THREE.Material, THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const out = mats.map((m) => {
      let c = seen.get(m);
      if (!c) { c = m.clone(); seen.set(m, c); }
      let std = c as THREE.MeshStandardMaterial;
      if (std.map) std.map.anisotropy = maxAniso;
      const t = def.materiais[c.name];
      if (t?.clearcoat !== undefined && std.isMeshStandardMaterial) {
        const phys = (std as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial ? (std as THREE.MeshPhysicalMaterial) : new THREE.MeshPhysicalMaterial();
        // MeshPhysicalMaterial.copy exige uma fonte física (lê sheenColor etc.): copia só a parte padrão
        if (phys !== std) { THREE.MeshStandardMaterial.prototype.copy.call(phys, std); phys.name = std.name; }
        phys.clearcoat = t.clearcoat; phys.clearcoatRoughness = t.clearcoatRoughness ?? 0.2; std = phys; c = phys; seen.set(m, c);
      }
      if (t && std.isMeshStandardMaterial) {
        if (t.metalness !== undefined) std.metalness = t.metalness;
        if (t.roughness !== undefined) std.roughness = t.roughness;
        if (t.envMap !== undefined) std.envMapIntensity = t.envMap;
        if (t.emissive) { std.emissive = new THREE.Color(t.emissive); std.emissiveIntensity = t.emissiveIntensity ?? 1; if (std.map && !std.emissiveMap) std.emissiveMap = (t.emissivaQuando && mapaEmissivo(std.map, t.emissivaQuando)) || std.map; }
        if (t.boost) std.color.multiplyScalar(t.boost);
        if (t.zonas && std.map) {
          const zm = mapaDeZonas(std.map, t.zonas, { metalness: t.metalness ?? std.metalness, roughness: t.roughness ?? std.roughness });
          if (zm) { std.roughnessMap = zm.orm; std.metalnessMap = zm.orm; std.roughness = 1; std.metalness = 1; if (zm.albedo) std.map = zm.albedo; }
        } else if (t.metalness !== undefined || t.roughness !== undefined) { std.roughnessMap = null; std.metalnessMap = null; }
        if (t.trama) { std.bumpMap = bumpDe(t.trama); std.bumpScale = t.tramaForca ?? 1; }
      }
      return c;
    });
    mesh.material = Array.isArray(mesh.material) ? out : out[0];
  });
}

export async function instantiateHero(id: HeroId, maxAniso = 4): Promise<HeroInstance> {
  const def = HEROES[id];
  await loadClipLib().catch(() => undefined);
  const gltf = await loadGlb(def.glb, () => {});
  const model = cloneSkinned(gltf.scene);
  const pivot = new THREE.Group();
  pivot.name = `hero-${id}`;
  pivot.add(model);

  // O martelo do Estrondo vem como nó solto no GLB; sai do corpo para ser posto na mão.
  let hammer: THREE.Object3D | undefined;
  const mj = model.getObjectByName("Mjolnir");
  if (mj) hammer = mj;

  const box = skinnedBox(model, hammer);
  const k = (BODY.height * heroScale(id)) / (box.max.y - box.min.y); // o Hulk e o Optimus já nascem maiores (a simulação usa o mesmo fator)
  model.scale.setScalar(k);
  const box2 = skinnedBox(model, hammer);
  model.position.set(-(box2.min.x + box2.max.x) / 2, -box2.min.y, -(box2.min.z + box2.max.z) / 2);
  model.updateMatrixWorld(true);

  if (hammer) { hammer.removeFromParent(); hammer.scale.setScalar(k); pivot.add(hammer); }

  tuneMaterials(def, pivot, maxAniso);

  const bones = new Map<string, THREE.Bone>();
  const skinned: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(norm(o.name), o as THREE.Bone);
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh);
  });

  const r = def.rig;
  const f = (p: string) => findBone(bones, p);
  const rig: ResolvedRig = {
    hips: f(r.hips), spine: r.spine.map(f).filter((b): b is THREE.Bone => !!b), head: f(r.head),
    upperArmL: f(r.upperArmL), foreArmL: f(r.foreArmL), handL: f(r.handL),
    upperArmR: f(r.upperArmR), foreArmR: f(r.foreArmR), handR: f(r.handR),
    thighL: f(r.thighL), calfL: f(r.calfL), footL: f(r.footL), toeL: f(r.toeL),
    thighR: f(r.thighR), calfR: f(r.calfR), footR: f(r.footR), toeR: f(r.toeR),
  };

  let shield: THREE.Object3D | undefined;
  if (id === "bastiao") {
    const sg = await loadGlb(SHIELD_URL, () => {});
    shield = cloneSkinned(sg.scene).getObjectByName("ShieldMesh") ?? undefined;
    if (shield) {
      shield.removeFromParent();
      tuneMaterials(def, shield, maxAniso);
      pivot.add(shield);
    }
  }

  const result: HeroInstance = {
    def, pivot, model, scale: k, rig, bones, skinned, shield, hammer,
    layer: new ClipLayer(model, gltf.animations, { positions: id === "optimus" }),
    dispose() {
      pivot.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((x) => x.dispose());
      });
      result.anim?.dispose();
    },
  };
  attachAnimator(result); // com os ossos ainda na pose de repouso (é dela que sai o retarget)
  return result;
}
