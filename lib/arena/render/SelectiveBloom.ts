import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

/**
 * Bloom seletivo (técnica do exemplo oficial do three): só o que brilha de verdade (efeitos aditivos: raios, energia, fios,
 * olhos emissivos marcados) vai para a passada de bloom; o resto é pintado de preto nela. Assim o céu claro e o piso não "estouram".
 * Custa uma segunda passada de cena, por isso só liga na qualidade padrão.
 */
const BLOOM_LAYER = 1;
/** Brilho contido: só energia forte brilha; fios e brancos comuns (a teia) ficam naturais. */
export const BLOOM = { strength: 0.35, radius: 0.25, threshold: 0.88 } as const;
const mix = {
  uniforms: { baseTexture: { value: null as THREE.Texture | null }, bloomTexture: { value: null as THREE.Texture | null } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: "uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv; void main(){ gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }",
};

export class SelectiveBloom {
  private bloomComposer: EffectComposer; private finalComposer: EffectComposer; private pass: UnrealBloomPass;
  private layer = new THREE.Layers();
  private dark = new THREE.MeshBasicMaterial({ color: 0x000000 });
  private saved = new Map<THREE.Object3D, THREE.Material | THREE.Material[]>();
  private frame = 0;
  private bg: THREE.Scene["background"] = null;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera, w: number, h: number) {
    this.layer.set(BLOOM_LAYER);
    this.bloomComposer = new EffectComposer(renderer);
    this.bloomComposer.renderToScreen = false;
    this.bloomComposer.addPass(new RenderPass(scene, camera));
    this.pass = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    this.bloomComposer.addPass(this.pass);
    this.finalComposer = new EffectComposer(renderer);
    this.finalComposer.addPass(new RenderPass(scene, camera));
    const m = new ShaderPass(new THREE.ShaderMaterial({ uniforms: { baseTexture: { value: null }, bloomTexture: { value: this.bloomComposer.renderTarget2.texture } }, vertexShader: mix.vertexShader, fragmentShader: mix.fragmentShader }), "baseTexture");
    m.needsSwap = true;
    this.finalComposer.addPass(m);
    this.finalComposer.addPass(new OutputPass());
    this.setSize(w, h);
  }

  setSize(w: number, h: number) {
    const pr = this.renderer.getPixelRatio();
    this.bloomComposer.setPixelRatio(pr); this.finalComposer.setPixelRatio(pr);
    // o bloom roda em metade da resolução: borrão não precisa de mais
    this.bloomComposer.setSize(w / 2, h / 2); this.finalComposer.setSize(w, h);
    this.pass.resolution.set(w / 2, h / 2);
  }

  /** Marca como "brilhante" tudo que usa mistura aditiva (os efeitos dos heróis). Barato: roda a cada 20 quadros. */
  private flag() {
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m) return;
      const add = Array.isArray(m) ? m.some((x) => x.blending === THREE.AdditiveBlending) : m.blending === THREE.AdditiveBlending;
      if (add) o.layers.enable(BLOOM_LAYER); else if (o.layers.isEnabled(BLOOM_LAYER)) o.layers.disable(BLOOM_LAYER);
    });
  }

  render() {
    if (this.frame++ % 20 === 0) this.flag();
    const scene = this.scene;
    this.bg = scene.background; scene.background = null;
    const fog = scene.fog; scene.fog = null;
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if ((mesh.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) && !this.layer.test(o.layers) && o.visible) { this.saved.set(o, mesh.material); mesh.material = this.dark; }
    });
    this.bloomComposer.render();
    for (const [o, m] of this.saved) (o as THREE.Mesh).material = m;
    this.saved.clear();
    scene.background = this.bg; scene.fog = fog;
    this.finalComposer.render();
  }

  dispose() { this.bloomComposer.dispose(); this.finalComposer.dispose(); this.dark.dispose(); }
}
