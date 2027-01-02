import * as THREE from "three";
import { TREINO_ZONAS } from "../core/treino-zonas.ts";

/** Estações do Treino na cena: disco colorido no chão (onde mora cada tipo de inimigo) e uma placa suspensa com o nome e a dica. */
export function buildTreinoZonas(scene: THREE.Scene) {
  const root = new THREE.Group(); root.name = "treino-zonas"; scene.add(root);
  const keep: { dispose(): void }[] = [];
  for (const z of TREINO_ZONAS) {
    const col = new THREE.Color(z.cor);
    if (z.disco) {
      const fillG = new THREE.CircleGeometry(z.r, 48).rotateX(-Math.PI / 2), fillM = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const fill = new THREE.Mesh(fillG, fillM); fill.position.set(z.x, 0.04, z.z); fill.renderOrder = 1; root.add(fill);
      const ringG = new THREE.RingGeometry(z.r - 0.22, z.r, 64).rotateX(-Math.PI / 2), ringM = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const ring = new THREE.Mesh(ringG, ringM); ring.position.set(z.x, 0.05, z.z); ring.renderOrder = 1; root.add(ring);
      const inG = new THREE.RingGeometry(z.r * 0.55 - 0.08, z.r * 0.55, 48).rotateX(-Math.PI / 2), inM = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const inner = new THREE.Mesh(inG, inM); inner.position.set(z.x, 0.05, z.z); inner.renderOrder = 1; root.add(inner);
      keep.push(fillG, fillM, ringG, ringM, inG, inM);
      // facho de luz: as zonas ficam a 50 m ou mais, e o facho mostra de longe onde cada uma começa
      const beamG = new THREE.CylinderGeometry(0.45, 0.45, 46, 10, 1, true), beamM = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(beamG, beamM); beam.position.set(z.x, 23, z.z); beam.renderOrder = 1; root.add(beam);
      keep.push(beamG, beamM);
    }
    // placa
    const c = document.createElement("canvas"); c.width = 768; c.height = 192; const x = c.getContext("2d")!;
    x.fillStyle = "rgba(8,12,22,0.82)"; x.fillRect(0, 0, 768, 192);
    x.fillStyle = z.cor; x.fillRect(0, 0, 14, 192); x.fillRect(0, 176, 768, 16);
    x.fillStyle = "#ffffff"; x.font = "900 italic 78px 'Saira Condensed', 'Arial Narrow', sans-serif"; x.textBaseline = "alphabetic"; x.fillText(z.nome.toUpperCase(), 40, 100);
    x.fillStyle = "#b9c4dc"; x.font = "600 34px 'Rajdhani', 'Arial Narrow', sans-serif"; x.fillText(z.dica, 40, 148, 700);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    const sp = new THREE.Sprite(mat); const far = Math.hypot(z.x, z.z - 14) > 30, k = far ? 1.7 : 1; sp.scale.set(6.4 * k, 1.6 * k, 1); sp.position.set(z.x, z.id === "tiro" || z.id === "percurso" ? 9.5 : far ? 9 : 6.6, z.z); // as distantes são maiores para ler do pátio sp.renderOrder = 10; root.add(sp);
    keep.push(tex, mat);
  }
  return { dispose() { scene.remove(root); for (const k of keep) k.dispose(); } };
}
