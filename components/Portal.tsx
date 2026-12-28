"use client";

import { useEffect, useRef } from "react";

/** Reator 3D ao vivo: anéis de metal com reflexo de estúdio. O three.js só carrega aqui. */
export function Portal() {
  const alvo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const caixa = alvo.current;
    if (!caixa) return;
    let parar = () => {};
    let cancelado = false;

    (async () => {
      const [THREE, { RoomEnvironment }] = await Promise.all([
        import("three"),
        import("three/examples/jsm/environments/RoomEnvironment.js"),
      ]);
      if (cancelado) return;
      let desenho: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        desenho = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      } catch {
        return; // sem WebGL: fica só o fundo
      }
      desenho.toneMapping = THREE.ACESFilmicToneMapping;
      desenho.setPixelRatio(Math.min(devicePixelRatio, 2));
      caixa.appendChild(desenho.domElement);

      const cena = new THREE.Scene();
      const gerador = new THREE.PMREMGenerator(desenho);
      cena.environment = gerador.fromScene(new RoomEnvironment(), 0.04).texture;
      cena.environmentIntensity = 0.5;
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.z = 10;

      const metal = (color: string, roughness: number) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness });
      const luz = (color: string) => new THREE.MeshStandardMaterial({ color: "#000", emissive: color, emissiveIntensity: 1.8 });
      const grupo = new THREE.Group();
      const giratorios = [
        [3.1, 0.24, metal("#9aa1ab", 0.28)],
        [2.55, 0.05, luz("#ff2b45")],
        [2.1, 0.2, metal("#8f1020", 0.3)],
        [1.45, 0.14, metal("#c99a3b", 0.25)],
        [1.0, 0.04, luz("#7fe7ff")],
      ].map(([raio, grossura, material]) => {
        const anel = new THREE.Mesh(
          new THREE.TorusGeometry(raio as number, grossura as number, 32, 180),
          material as InstanceType<typeof THREE.MeshStandardMaterial>,
        );
        grupo.add(anel);
        return anel;
      });
      const nucleo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), luz("#bff4ff"));
      grupo.add(nucleo);

      const pontos = new Float32Array(600 * 3).map(() => (Math.random() - 0.5) * 14);
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute("position", new THREE.BufferAttribute(pontos, 3));
      const poeira = new THREE.Points(geometria, new THREE.PointsMaterial({ color: "#aeb8c8", size: 0.03 }));

      const chave = new THREE.PointLight("#fff1dd", 90, 30);
      chave.position.set(-4, 4, 5);
      const recorte = new THREE.PointLight("#e8262f", 80, 30);
      recorte.position.set(4, -2, 1);
      cena.add(grupo, poeira, chave, recorte);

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

      let tempo = 0.6;
      const quadro = () => {
        tempo += 0.004 + impulso;
        impulso *= 0.95;
        giratorios.forEach((a, i) => a.rotation.set(Math.sin(tempo * (0.5 + i * 0.22)) * (0.25 + i * 0.3), tempo * (i % 2 ? -0.35 : 0.3) * i, 0));
        nucleo.rotation.set(tempo, tempo * 1.4, 0);
        poeira.rotation.y = tempo * 0.08;
        grupo.rotation.x += (mira.y * 0.7 - grupo.rotation.x) * 0.05;
        grupo.rotation.y += (mira.x * 0.9 - 0.35 - grupo.rotation.y) * 0.05;
        desenho.render(cena, camera);
      };
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) quadro();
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
        gerador.dispose();
        desenho.dispose();
        desenho.domElement.remove();
      };
    })();

    return () => {
      cancelado = true;
      parar();
    };
  }, []);

  return <div ref={alvo} className="portal" aria-hidden="true" />;
}
