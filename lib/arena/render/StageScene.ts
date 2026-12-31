import * as THREE from "three";

/**
 * Cenário do lobby: céu azul-aço com horizonte quente, plataforma metálica clara, colunas monumentais,
 * arco luminoso ao fundo e névoa baixa iluminada. Tudo com geometria simples e poucos draw calls.
 */
export interface Stage {
  scene: THREE.Scene;
  env: THREE.Texture;
  accentMats: THREE.MeshBasicMaterial[];
  rims: THREE.DirectionalLight[];
  title: THREE.Mesh;
  setTitle(text: string): void;
  update(dt: number, t: number): void;
  dispose(): void;
}

const SKY_VERT = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uSun;
void main(){
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.32, h));
  c = mix(c, uTop, smoothstep(0.28, 0.95, h));
  float s = max(dot(normalize(vDir), normalize(uSun)), 0.0);
  c += vec3(1.0, 0.78, 0.5) * (pow(s, 90.0) * 1.4 + pow(s, 8.0) * 0.28);
  c += vec3(1.0, 0.62, 0.38) * exp(-abs(vDir.y) * 7.0) * 0.22;      // faixa quente no horizonte
  gl_FragColor = vec4(c, 1.0);
}`;

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x2a5e9c) }, uMid: { value: new THREE.Color(0x7fb0e0) },
      uHor: { value: new THREE.Color(0xffc9a0) }, uSun: { value: new THREE.Vector3(0.55, 0.28, -0.8) },
    },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
  });
}

function mistTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 38; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 30 + Math.random() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(255,255,255,0.22)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildStage(renderer: THREE.WebGLRenderer, platformRadius = 5.2): Stage {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xa9c4e2, 0.016);
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(o: T): T => { disposables.push(o); return o; };

  // Céu (e a mesma imagem vira o mapa de ambiente dos reflexos).
  const sky = new THREE.Mesh(track(new THREE.SphereGeometry(120, 32, 16)), track(skyMaterial()));
  scene.add(sky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(sky.geometry, sky.material));
  const envRT = pmrem.fromScene(envScene, 0.03);
  const env = envRT.texture;
  scene.environment = env;
  scene.environmentIntensity = 0.95;

  // Luz: hemisfério, sol quente com sombra 1024 e duas luzes de contorno (cor do herói).
  scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x9a7a60, 1.0));
  const sun = new THREE.DirectionalLight(0xfff0dc, 3.4);
  sun.position.set(4.5, 7, 5.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2, near: 1, far: 20 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const rimL = new THREE.DirectionalLight(0xffffff, 4.2); rimL.position.set(-5, 3.5, -4.5); scene.add(rimL);
  const rimR = new THREE.DirectionalLight(0xffffff, 3.2); rimR.position.set(5.5, 2.5, -4); scene.add(rimR);

  const accentMats: THREE.MeshBasicMaterial[] = [];
  const accentMat = (opacity = 1) => { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: opacity < 1, opacity }); accentMats.push(m); return track(m); };

  // Plataforma metálica clara com anéis luminosos e marcas radiais.
  const metal = track(new THREE.MeshStandardMaterial({ color: 0xd3dae6, metalness: 0.65, roughness: 0.32 }));
  const plat = new THREE.Mesh(track(new THREE.CylinderGeometry(platformRadius, platformRadius + 0.3, 0.5, 72)), metal);
  plat.position.y = -0.25; plat.receiveShadow = true; scene.add(plat);
  const trim = new THREE.Mesh(track(new THREE.TorusGeometry(platformRadius + 0.05, 0.07, 8, 96)), accentMat());
  trim.rotation.x = Math.PI / 2; trim.position.y = 0.01; scene.add(trim);
  for (const [r0, r1, o] of [[1.5, 1.56, 1], [2.9, 2.94, 0.55], [4.3, 4.34, 0.35]] as const) {
    const ring = new THREE.Mesh(track(new THREE.RingGeometry(r0, r1, 96)), accentMat(o));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; scene.add(ring);
  }
  const ticks = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.05, 0.01, 0.28)), accentMat(0.7), 72);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    pos.set(Math.cos(a) * 3.6, 0.013, Math.sin(a) * 3.6);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
    m4.compose(pos, q, sc); ticks.setMatrixAt(i, m4);
  }
  scene.add(ticks);

  // Colunas monumentais em arco atrás do herói, cada uma com um filete luminoso.
  const stone = track(new THREE.MeshStandardMaterial({ color: 0xe4e9f1, roughness: 0.55, metalness: 0.1 }));
  const colGeo = track(new THREE.CylinderGeometry(0.9, 1.05, 1, 20));
  const N = 11;
  const cols = new THREE.InstancedMesh(colGeo, stone, N);
  const strips = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.08, 1, 0.08)), accentMat(0.9), N);
  for (let i = 0; i < N; i++) {
    const a = THREE.MathUtils.degToRad(-100 + (i / (N - 1)) * 200) ;   // arco de -100° a +100° visto de cima, centrado em -Z
    const r = 14 + (i % 2) * 2.2;
    const h = 20 + ((i * 7) % 5) * 3;
    const x = Math.sin(a) * r, z = -Math.cos(a) * r;
    pos.set(x, h / 2 - 0.5, z); q.identity(); sc.set(1, h, 1);
    m4.compose(pos, q, sc); cols.setMatrixAt(i, m4);
    pos.set(x * 0.94, h / 2 - 0.5, z * 0.94 + 0.9 * Math.sign(z)); sc.set(1, h * 0.96, 1);
    m4.compose(pos, q, sc); strips.setMatrixAt(i, m4);
  }
  cols.castShadow = false;
  scene.add(cols, strips);
  // Arco luminoso ao fundo, como um portal monumental.
  const halo = new THREE.Mesh(track(new THREE.TorusGeometry(9.5, 0.22, 10, 128)), track(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false })));
  halo.position.set(0, 9, -21); scene.add(halo);
  const halo2 = new THREE.Mesh(track(new THREE.TorusGeometry(12.5, 0.1, 8, 128)), accentMat(0.6));
  halo2.position.set(0, 9, -22); scene.add(halo2);

  // Horizonte distante: caixas de várias alturas na neblina.
  const city = new THREE.InstancedMesh(track(new THREE.BoxGeometry(1, 1, 1)), track(new THREE.MeshStandardMaterial({ color: 0x8ea6c4, roughness: 0.8 })), 60);
  for (let i = 0; i < 60; i++) {
    const a = THREE.MathUtils.degToRad(-130 + (i / 59) * 260);
    const r = 46 + (i % 3) * 8, h = 6 + ((i * 13) % 9) * 3.4, w = 2.2 + ((i * 5) % 4);
    pos.set(Math.sin(a) * r, h / 2 - 1, -Math.cos(a) * r); q.identity(); sc.set(w, h, w);
    m4.compose(pos, q, sc); city.setMatrixAt(i, m4);
  }
  scene.add(city);

  // Névoa baixa iluminada: três planos com textura de nuvem, girando devagar.
  const mistTex = track(mistTexture());
  mistTex.repeat.set(3, 3);
  const mists: THREE.Mesh[] = [];
  for (const [y, op, s] of [[0.12, 0.5, 1], [0.5, 0.32, -0.7], [1.0, 0.18, 0.5]] as const) {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(46, 46)), track(new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: op, depthWrite: false, color: 0xfff1e0, fog: false, toneMapped: false })));
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.userData.s = s; mists.push(m); scene.add(m);
  }

  // Nome do herói em letras enormes, translúcidas, atrás do personagem.
  const tc = document.createElement("canvas"); tc.width = 2048; tc.height = 512;
  const titleTex = track(new THREE.CanvasTexture(tc)); titleTex.colorSpace = THREE.SRGBColorSpace;
  const title = new THREE.Mesh(track(new THREE.PlaneGeometry(13, 3.25)), track(new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, depthWrite: false, fog: false, toneMapped: false })));
  title.position.set(0, 2.5, -4.2); scene.add(title);
  const setTitle = (text: string) => {
    title.visible = !!text; // texto vazio = sem letreiro (o lobby não usa mais)
    if (!text) return;
    const g = tc.getContext("2d")!;
    g.clearRect(0, 0, 2048, 512);
    let size = 460;
    g.font = `italic 900 ${size}px "Saira Condensed", "Arial Narrow", sans-serif`;
    const w = g.measureText(text.toUpperCase()).width;
    if (w > 1960) { size = Math.floor(size * 1960 / w); g.font = `italic 900 ${size}px "Saira Condensed", "Arial Narrow", sans-serif`; }
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "rgba(255,255,255,0.16)"; g.fillText(text.toUpperCase(), 1024, 270);
    g.lineWidth = 7; g.strokeStyle = "rgba(255,255,255,0.6)"; g.strokeText(text.toUpperCase(), 1024, 270);
    titleTex.needsUpdate = true;
  };

  return {
    scene, env, accentMats, rims: [rimL, rimR], title, setTitle,
    update(dt, t) {
      for (const m of mists) { m.rotation.z += dt * 0.012 * (m.userData.s as number); (m.material as THREE.MeshBasicMaterial).map!.offset.x = Math.sin(t * 0.05) * 0.05; }
      halo.rotation.z = t * 0.02;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
      envRT.dispose(); pmrem.dispose();
    },
  };
}
