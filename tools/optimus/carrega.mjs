// Carrega o glTF do "Transformers Eternal War Optimus Prime" (CC-BY 4.0, OrangeSauceu) sem texturas, só com a geometria e as animações.
globalThis.window ??= { innerWidth: 1, innerHeight: 1 };
globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class {};
globalThis.document ??= { createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {}, set src(_v) {}, get src() { return ""; } }), createElement: () => ({ style: {}, getContext: () => null }) };
import fs from "node:fs";
import path from "node:path";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function carregaGltf(arquivo) {
  const G = JSON.parse(fs.readFileSync(arquivo, "utf8"));
  delete G.images; delete G.textures; delete G.samplers;
  G.materials = G.materials.map((m) => ({ name: m.name, pbrMetallicRoughness: {} }));
  G.buffers[0].uri = "data:application/octet-stream;base64," + fs.readFileSync(path.join(path.dirname(arquivo), "scene.bin")).toString("base64");
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(JSON.stringify(G), "", res, rej));
  gltf.scene.updateMatrixWorld(true);
  return gltf;
}
