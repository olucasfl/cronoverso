"use client";

import { useEffect, useRef } from "react";

/** Portal 3D original: anéis girando sobre um campo de partículas. Carrega o three.js só quando aparece. */
export function Portal() {
  const alvo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const caixa = alvo.current;
    if (!caixa) return;
    let parar = () => {};
    let cancelado = false;

    (async () => {
      const THREE = await import("three");
      if (cancelado) return;
      let desenho;
      try {
        desenho = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      } catch {
        return; // sem WebGL: fica só o fundo
      }
      const cena = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
      camera.position.z = 9;
      desenho.setPixelRatio(Math.min(devicePixelRatio, 2));
      caixa.appendChild(desenho.domElement);

      const grupo = new THREE.Group();
      const aneis = [["#e8262f", 3.1], ["#ffd21f", 2.4], ["#fffdf6", 1.7]].map(([cor, raio]) => {
        const anel = new THREE.Mesh(
          new THREE.TorusGeometry(raio as number, 0.13, 16, 120),
          new THREE.MeshBasicMaterial({ color: cor as string }),
        );
        // Contorno de gibi: o mesmo anel, mais grosso e preto, visto por dentro.
        anel.add(new THREE.Mesh(
          new THREE.TorusGeometry(raio as number, 0.21, 16, 120),
          new THREE.MeshBasicMaterial({ color: "#141218", side: THREE.BackSide }),
        ));
        grupo.add(anel);
        return anel;
      });
      const nucleo = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.6, 1),
        new THREE.MeshBasicMaterial({ color: "#ffd21f" }),
      );
      const pontos = new Float32Array(900 * 3).map(() => (Math.random() - 0.5) * 12);
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute("position", new THREE.BufferAttribute(pontos, 3));
      const poeira = new THREE.Points(geometria, new THREE.PointsMaterial({ color: "#fffdf6", size: 0.07 }));
      nucleo.add(new THREE.LineSegments(new THREE.EdgesGeometry(nucleo.geometry), new THREE.LineBasicMaterial({ color: "#141218" })));
      grupo.add(nucleo);
      cena.add(grupo, poeira);

      const mira = { x: 0, y: 0 };
      const mover = (e: PointerEvent) => {
        mira.x = e.clientX / innerWidth - 0.5;
        mira.y = e.clientY / innerHeight - 0.5;
      };
      let impulso = 0;
      const acelerar = () => (impulso = 0.12);
      const medir = () => {
        const { clientWidth: w, clientHeight: h } = caixa;
        desenho.setSize(w, h);
        camera.aspect = w / Math.max(h, 1);
        camera.updateProjectionMatrix();
      };
      const observador = new ResizeObserver(medir);
      observador.observe(caixa);
      medir();
      addEventListener("pointermove", mover);
      caixa.addEventListener("pointerdown", acelerar);

      const parado = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let tempo = 0;
      const quadro = () => {
        tempo += 0.006 + impulso;
        impulso *= 0.95;
        aneis.forEach((a, i) => a.rotation.set(tempo * (i + 1) * 0.55, tempo * (4 - i) * 0.4, 0));
        nucleo.rotation.set(tempo, tempo * 1.4, 0);
        poeira.rotation.y = tempo * 0.12;
        grupo.rotation.x += (mira.y * 0.8 - grupo.rotation.x) * 0.05;
        grupo.rotation.y += (mira.x * 0.8 - grupo.rotation.y) * 0.05;
        desenho.render(cena, camera);
      };
      if (parado) quadro();
      else desenho.setAnimationLoop(quadro);

      parar = () => {
        desenho.setAnimationLoop(null);
        observador.disconnect();
        removeEventListener("pointermove", mover);
        caixa.removeEventListener("pointerdown", acelerar);
        cena.traverse((o) => {
          const m = o as InstanceType<typeof THREE.Mesh>;
          m.geometry?.dispose();
          (m.material as InstanceType<typeof THREE.Material> | undefined)?.dispose();
        });
        desenho.dispose();
        desenho.domElement.remove();
      };
    })();

    return () => { cancelado = true; parar(); };
  }, []);

  return <div ref={alvo} className="portal" aria-hidden="true" />;
}
