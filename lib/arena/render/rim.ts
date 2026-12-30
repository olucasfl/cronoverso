import * as THREE from "three";

/**
 * Luz de contorno (fresnel) nos heróis: a borda do corpo ganha um brilho na cor do time, então o personagem nunca some contra
 * parede clara ou piso do mesmo tom. Clona os materiais (os do modelo podem ser compartilhados entre instâncias).
 */
export function applyRim(model: THREE.Object3D, color: THREE.ColorRepresentation, strength = 0.55): { setColor(c: THREE.ColorRepresentation): void; dispose(): void } {
  const uniforms = { uRim: { value: new THREE.Color(color) }, uRimK: { value: strength } };
  const made: THREE.Material[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const swap = (mt: THREE.Material) => {
      if (!(mt as THREE.MeshStandardMaterial).isMeshStandardMaterial) return mt;
      const c = mt.clone();
      c.onBeforeCompile = (sh) => {
        sh.uniforms.uRim = uniforms.uRim; sh.uniforms.uRimK = uniforms.uRimK;
        sh.fragmentShader = "uniform vec3 uRim; uniform float uRimK;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n totalEmissiveRadiance += uRim * uRimK * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);");
      };
      c.customProgramCacheKey = () => "rim1";
      c.needsUpdate = true; made.push(c);
      return c;
    };
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
  });
  return { setColor: (c) => uniforms.uRim.value.set(c), dispose: () => { for (const m of made) m.dispose(); } };
}

/** Cor do contorno: aliado azul-ciano, inimigo vermelho-vivo, todos contra todos dourado. */
export function rimColor(self: string, mine: string, me = false): string {
  if (me) return "#6fd6ff";
  if (self === "solo" || mine === "solo") return "#ffd25a";
  return self === mine ? "#5fc8ff" : "#ff5a4a";
}
