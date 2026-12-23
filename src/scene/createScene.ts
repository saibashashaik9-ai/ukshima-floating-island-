import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface SceneState {
  lanterns: boolean[];
  lighthouse: boolean;
}
export interface SceneHandlers {
  onState: (s: SceneState) => void;
  onHover: (label: string | null) => void;
}

const TOP = 0.3; // height of the island's grassy surface

/* ------------------------------------------------------------------ */
/* helpers                                                            */
/* ------------------------------------------------------------------ */
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20260);
const rr = (a: number, b: number) => a + (b - a) * rng();
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};

function noise3(x: number, y: number, z: number) {
  return (
    Math.sin(x * 1.7 + y * 0.9) * Math.cos(z * 1.3 - y * 1.1) * 0.5 +
    Math.sin(x * 3.1 + z * 2.7 + y * 1.9) * 0.3 +
    Math.sin(y * 4.3 + x * 1.1 - z * 2.3) * 0.2
  );
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    const x = 128 + (rng() - 0.5) * 120;
    const y = 128 + (rng() - 0.5) * 50;
    const r = 40 + rng() * 40;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function moonTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,245,1)');
  gr.addColorStop(0.42, 'rgba(250,250,235,1)');
  gr.addColorStop(0.46, 'rgba(210,225,255,0.35)');
  gr.addColorStop(1, 'rgba(170,190,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `rgba(150,160,180,${0.12 + rng() * 0.12})`;
    g.beginPath();
    g.arc(128 + (rng() - 0.5) * 80, 128 + (rng() - 0.5) * 80, 6 + rng() * 14, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function box(
  w: number, h: number, d: number, mat: THREE.Material,
  x: number, y: number, z: number, parent: THREE.Object3D,
) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function cyl(
  rt: number, rb: number, h: number, seg: number, mat: THREE.Material,
  x: number, y: number, z: number, parent: THREE.Object3D,
) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const std = (color: number, rough = 0.85, flat = false) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, flatShading: flat });

/* ------------------------------------------------------------------ */
/* main                                                               */
/* ------------------------------------------------------------------ */
export function createScene(container: HTMLElement, handlers: SceneHandlers) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);
  const dom = renderer.domElement;
  dom.style.display = 'block';
  dom.style.touchAction = 'none';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 1500);
  camera.position.set(9.5, 5.5, 13);

  const controls = new OrbitControls(camera, dom);
  controls.target.set(0, -1.2, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 7;
  controls.maxDistance = 34;
  controls.maxPolarAngle = Math.PI * 0.6;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;
  let resumeTimer: number | undefined;
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    window.clearTimeout(resumeTimer);
  });
  controls.addEventListener('end', () => {
    window.clearTimeout(resumeTimer);
    resumeTimer = window.setTimeout(() => (controls.autoRotate = true), 5000);
  });

  const glowTex = glowTexture();
  const uTime = { value: 0 };
  const pxRatio = renderer.getPixelRatio();

  /* ---------------------------- sky ------------------------------- */
  const sunDir = new THREE.Vector3(-0.9, 0.2, -0.35).normalize();
  const moonDir = new THREE.Vector3(0.5, 0.55, -0.65).normalize();

  const skyGroup = new THREE.Group();
  scene.add(skyGroup);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uNight: { value: 0 },
      uSun: { value: sunDir.clone() },
      dHor: { value: new THREE.Color(0xff9a6a) },
      dMid: { value: new THREE.Color(0xc2577f) },
      dTop: { value: new THREE.Color(0x3d3074) },
      nHor: { value: new THREE.Color(0x26366f) },
      nMid: { value: new THREE.Color(0x111a44) },
      nTop: { value: new THREE.Color(0x03051a) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; uniform vec3 uSun;
      uniform vec3 dHor, dMid, dTop, nHor, nMid, nTop;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 dusk  = mix(mix(dHor, dMid, smoothstep(0.0, 0.22, h)), dTop, smoothstep(0.15, 0.85, h));
        vec3 night = mix(mix(nHor, nMid, smoothstep(0.0, 0.22, h)), nTop, smoothstep(0.15, 0.85, h));
        vec3 col = mix(dusk, night, uNight);
        float s = max(dot(d, uSun), 0.0);
        float day = 1.0 - uNight;
        col += vec3(1.0,0.5,0.25) * pow(s, 6.0) * 0.55 * day;
        col += vec3(1.0,0.8,0.55) * pow(s, 60.0) * 0.8 * day;
        col += vec3(1.0,0.95,0.8) * smoothstep(0.9993, 0.9998, s) * 1.6 * day;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  skyGroup.add(sky);

  // stars
  const STAR_N = 1400;
  const starPos = new Float32Array(STAR_N * 3);
  const starSize = new Float32Array(STAR_N);
  const starPhase = new Float32Array(STAR_N);
  for (let i = 0; i < STAR_N; i++) {
    const u = rng() * Math.PI * 2;
    const y = Math.pow(rng(), 0.8) * 1.05 - 0.08;
    const r = Math.sqrt(Math.max(0, 1 - Math.min(y, 1) ** 2));
    starPos[i * 3] = Math.cos(u) * r * 400;
    starPos[i * 3 + 1] = y * 400;
    starPos[i * 3 + 2] = Math.sin(u) * r * 400;
    starSize[i] = 1 + Math.pow(rng(), 3) * 2.8;
    starPhase[i] = rng() * 6.28;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uNight: { value: 0 }, uTime, uPx: { value: pxRatio } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute float aPhase;
      uniform float uNight; uniform float uTime; uniform float uPx;
      varying float vA;
      void main(){
        float tw = 0.65 + 0.35 * sin(uTime * (0.8 + aSize * 0.5) + aPhase);
        vA = smoothstep(0.35, 1.0, uNight) * tw;
        gl_PointSize = aSize * uPx;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA;
        gl_FragColor = vec4(vec3(0.85,0.92,1.0), a);
        #include <colorspace_fragment>
      }`,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -5;
  stars.frustumCulled = false;
  skyGroup.add(stars);

  // moon
  const moonMat = new THREE.SpriteMaterial({
    map: moonTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false,
  });
  const moon = new THREE.Sprite(moonMat);
  moon.scale.setScalar(44);
  moon.position.copy(moonDir).multiplyScalar(380);
  moon.renderOrder = -4;
  skyGroup.add(moon);
  const moonHaloMat = new THREE.SpriteMaterial({
    map: glowTex, color: 0x9db8ff, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.scale.setScalar(190);
  moonHalo.position.copy(moon.position);
  moonHalo.renderOrder = -4;
  skyGroup.add(moonHalo);

  /* --------------------------- lights ----------------------------- */
  const hemi = new THREE.HemisphereLight(0xffb199, 0x6b4a6e, 1.0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffa664, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -11; sc.right = 11; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 60;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 4;
  scene.add(sun);

  const duskHemiSky = new THREE.Color(0xffb199), nightHemiSky = new THREE.Color(0x5368b5);
  const duskHemiGnd = new THREE.Color(0x6b4a6e), nightHemiGnd = new THREE.Color(0x1a2040);
  const duskSun = new THREE.Color(0xffa664), nightSun = new THREE.Color(0x9db4ff);

  /* --------------------------- island ----------------------------- */
  const island = new THREE.Group();
  scene.add(island);

  const clickables: THREE.Object3D[] = [];

  // rocky body with moss
  {
    const prof: [number, number][] = [
      [0, -8.6], [0.6, -7.9], [1.4, -7.0], [2.3, -5.9], [3.3, -4.7], [4.3, -3.5],
      [5.1, -2.3], [5.7, -1.3], [6.1, -0.6], [6.3, -0.15], [6.4, TOP - 0.12],
      [6.2, TOP], [5.2, TOP], [4.0, TOP], [2.8, TOP], [1.4, TOP], [0, TOP],
    ];
    const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 80);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const mossA = new THREE.Color(0x4d8a38), mossB = new THREE.Color(0x86b64c), mossC = new THREE.Color(0x2f6a35);
    const rockA = new THREE.Color(0x76675a), rockB = new THREE.Color(0x3b3844), rockC = new THREE.Color(0x8a7a68);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const a = Math.atan2(z, x);
      const edge = 0.09 * Math.sin(3 * a + 1.1) + 0.06 * Math.sin(5 * a + 2.3) + 0.035 * Math.sin(9 * a + 0.4);
      const n = noise3(x, y, z);
      const rocky = y < TOP - 0.2;
      let k = 1 + edge;
      if (rocky) {
        k += n * 0.1;
        y += noise3(z * 1.3, x * 0.7, y) * 0.22;
      }
      if (r > 0.001) { x *= k; z *= k; }
      pos.setXYZ(i, x, y, z);
      // colour: moss cap that drips down irregularly
      const mossLine = -0.3 - (0.5 + 0.5 * Math.sin(a * 7 + n * 3)) * 0.9 - (0.5 + 0.5 * Math.sin(a * 13)) * 0.3;
      const t = smooth((y - mossLine) / 0.5);
      const rock = c.clone().copy(rockA).lerp(rockB, clamp01(-y / 8)).lerp(rockC, clamp01(n * 0.5 + 0.2) * 0.5);
      const moss = new THREE.Color().copy(mossA).lerp(mossB, clamp01(n * 0.6 + 0.4)).lerp(mossC, clamp01(-n * 0.6));
      rock.lerp(moss, t);
      col[i * 3] = rock.r; col[i * 3 + 1] = rock.g; col[i * 3 + 2] = rock.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }),
    );
    island.add(mesh);
  }

  // exclusion zones for decoration
  const zones = [
    { x: 0, z: 4.3, r: 1.7 }, // torii
    { x: 0, z: -1.2, r: 2.5 }, // tea house
    { x: 0, z: 2.0, r: 0.8 }, // path
    { x: -3.3, z: -2.2, r: 1.0 }, // lighthouse
    { x: -1.5, z: 2.7, r: 0.5 }, { x: 1.5, z: 2.7, r: 0.5 }, { x: 2.9, z: 0.7, r: 0.5 },
    { x: -2.8, z: 1.5, r: 1.3 }, // pond
    { x: 3.4, z: -1.8, r: 0.7 }, // tree trunk
  ];
  const free = (x: number, z: number, pad: number) => zones.every((q) => Math.hypot(x - q.x, z - q.z) > q.r + pad);
  const randomSpot = (maxR: number, pad: number) => {
    for (let i = 0; i < 40; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * maxR;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (free(x, z, pad)) return { x, z };
    }
    return null;
  };

  // moss mounds
  {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
    const count = 46;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    let n = 0;
    for (let i = 0; i < count; i++) {
      const p = randomSpot(5.1, 0.1);
      if (!p) continue;
      const s = rr(0.25, 0.7);
      d.position.set(p.x, TOP - 0.03, p.z);
      d.scale.set(s, s * rr(0.25, 0.45), s * rr(0.8, 1.2));
      d.rotation.y = rng() * 6;
      d.updateMatrix();
      inst.setMatrixAt(n, d.matrix);
      c.setHSL(rr(0.24, 0.34), rr(0.45, 0.6), rr(0.26, 0.4));
      inst.setColorAt(n, c);
      n++;
    }
    inst.count = n;
    island.add(inst);
  }

  // swaying grass
  {
    const blade = new THREE.ConeGeometry(0.045, 0.42, 3);
    blade.translate(0, 0.21, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader =
        'uniform float uTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `vec3 transformed = vec3(position);
           float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.3;
           float hh = max(position.y, 0.0);
           transformed.x += sin(uTime * 1.6 + ph) * 0.09 * hh;
           transformed.z += cos(uTime * 1.3 + ph) * 0.07 * hh;`,
        );
    };
    const count = 750;
    const inst = new THREE.InstancedMesh(blade, mat, count);
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    let n = 0;
    for (let i = 0; i < count; i++) {
      const p = randomSpot(5.4, 0.05);
      if (!p) continue;
      d.position.set(p.x, TOP - 0.02, p.z);
      d.rotation.set(rr(-0.25, 0.25), rng() * 6, rr(-0.25, 0.25));
      d.scale.setScalar(rr(0.6, 1.5));
      d.updateMatrix();
      inst.setMatrixAt(n, d.matrix);
      c.setHSL(rr(0.22, 0.33), rr(0.5, 0.7), rr(0.3, 0.5));
      inst.setColorAt(n, c);
      n++;
    }
    inst.count = n;
    island.add(inst);
  }

  /* ----------------------- stepping stones ------------------------ */
  {
    const stoneMat = std(0x9a948c, 0.9, true);
    for (let i = 0; i < 6; i++) {
      const z = 3.5 - i * 0.55;
      const s = cyl(0.3, 0.33, 0.07, 7, stoneMat, Math.sin(i * 1.3) * 0.18, TOP + 0.02, z, island);
      s.scale.set(rr(0.9, 1.15), 1, rr(0.7, 0.9));
      s.rotation.y = rng() * 3;
    }
  }

  /* ----------------------------- pond ----------------------------- */
  {
    const g = new THREE.Group();
    g.position.set(-2.8, TOP, 1.5);
    island.add(g);
    const water = cyl(1.0, 1.0, 0.06, 40, new THREE.MeshStandardMaterial({
      color: 0x3f86a6, roughness: 0.12, metalness: 0.3, emissive: 0x0a2a44, emissiveIntensity: 0.6,
    }), 0, 0.02, 0, g);
    water.scale.z = 0.75;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(0.12, 0.2), 0), std(0x8a8279, 0.9, true));
      rock.position.set(Math.cos(a) * 1.08, 0.04, Math.sin(a) * 1.08 * 0.78);
      rock.scale.y = 0.6;
      rock.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      g.add(rock);
    }
    for (let i = 0; i < 3; i++) {
      const pad = cyl(0.14, 0.14, 0.01, 12, std(0x4f9a4a, 0.8), rr(-0.5, 0.5), 0.06, rr(-0.3, 0.3), g);
      pad.scale.z = 0.9;
    }
  }

  /* ----------------------------- torii ---------------------------- */
  {
    const g = new THREE.Group();
    g.position.set(0, TOP, 4.3);
    g.scale.setScalar(0.9);
    island.add(g);
    const red = std(0xc4372a, 0.6);
    const black = std(0x22222a, 0.5);
    for (const sx of [-1, 1]) {
      cyl(0.13, 0.16, 3.0, 16, red, sx * 1.35, 1.5, 0, g);
      cyl(0.2, 0.2, 0.3, 16, black, sx * 1.35, 0.15, 0, g);
    }
    box(3.3, 0.14, 0.14, red, 0, 2.15, 0, g); // nuki
    box(3.5, 0.16, 0.26, red, 0, 2.82, 0, g); // shimaki
    box(0.34, 0.55, 0.07, black, 0, 2.5, 0, g); // plaque
    box(0.24, 0.42, 0.075, std(0xd9b24a, 0.4), 0, 2.5, 0, g);
    const kasa = box(4.0, 0.2, 0.4, black, 0, 3.05, 0, g);
    kasa.userData.keep = true;
    for (const sx of [-1, 1]) {
      const end = box(0.8, 0.2, 0.4, black, sx * 2.2, 3.12, 0, g);
      end.rotation.z = sx * 0.22;
    }
  }

  /* ---------------------------- tea house ------------------------- */
  const shojiMats: THREE.MeshStandardMaterial[] = [];
  const teaLight = new THREE.PointLight(0xffc27a, 1.5, 6.5, 2);
  let chochinMat: THREE.MeshStandardMaterial;
  {
    const g = new THREE.Group();
    g.position.set(0, TOP, -1.2);
    island.add(g);
    const wood = std(0x5a3a28, 0.8);
    const lightWood = std(0x8d6542, 0.8);
    const plaster = std(0xe9dfc6, 0.95);
    const roofMat = std(0x3a4150, 0.7, true);

    box(3.3, 0.18, 2.7, lightWood, 0, 0.09, 0, g); // platform
    box(2.5, 0.03, 1.9, std(0xa9a870, 1), 0, 0.195, -0.1, g); // tatami
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.12, 1.6, 0.12, wood, sx * 1.3, 0.98, sz * 1.0, g);
    box(2.8, 0.13, 0.15, wood, 0, 1.72, 1.0, g); // front lintel
    box(2.8, 0.13, 0.15, wood, 0, 1.72, -1.0, g);
    box(0.15, 0.13, 2.15, wood, -1.3, 1.72, 0, g);
    box(0.15, 0.13, 2.15, wood, 1.3, 1.72, 0, g);

    box(2.6, 1.5, 0.07, plaster, 0, 0.95, -0.97, g); // back wall
    box(0.07, 1.5, 2.0, plaster, -1.27, 0.95, 0, g); // side walls
    box(0.07, 1.5, 2.0, plaster, 1.27, 0.95, 0, g);

    const mkShoji = () => {
      const m = new THREE.MeshStandardMaterial({
        color: 0xfff0cf, emissive: 0xffbf6a, emissiveIntensity: 0.5, roughness: 0.9,
      });
      shojiMats.push(m);
      return m;
    };
    // closed shoji on front left, open on right
    const frontShoji = box(1.15, 1.2, 0.04, mkShoji(), -0.65, 0.95, 1.0, g);
    frontShoji.name = 'shoji';
    for (let i = 1; i < 4; i++) box(0.02, 1.2, 0.06, wood, -1.22 + i * 0.285, 0.95, 1.0, g);
    for (let i = 1; i < 4; i++) box(1.15, 0.02, 0.06, wood, -0.65, 0.35 + i * 0.3, 1.0, g);
    // side windows
    for (const sx of [-1, 1]) {
      const w = box(0.03, 0.6, 0.9, mkShoji(), sx * 1.29, 1.0, 0.1, g);
      w.name = 'shoji';
      box(0.05, 0.04, 1.0, wood, sx * 1.29, 1.32, 0.1, g);
      box(0.05, 0.04, 1.0, wood, sx * 1.29, 0.68, 0.1, g);
    }
    // interior: table, teapot, cushions
    box(0.9, 0.08, 0.55, wood, 0.55, 0.45, -0.1, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.06, 0.25, 0.06, wood, 0.55 + sx * 0.38, 0.32, -0.1 + sz * 0.22, g);
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), std(0x2f4a4a, 0.4));
    pot.position.set(0.5, 0.58, -0.1);
    pot.scale.y = 0.85;
    g.add(pot);
    cyl(0.025, 0.04, 0.08, 8, std(0x2f4a4a, 0.4), 0.5, 0.67, -0.1, g);
    for (const cx of [0.0, 1.1]) cyl(0.2, 0.2, 0.05, 16, std(0xa22d3a, 0.95), cx + (cx ? 0 : 0.0), 0.24, 0.2, g);

    // noren
    const norenMat = new THREE.MeshStandardMaterial({ color: 0xb02f35, roughness: 1, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const n = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.38), norenMat);
      n.position.set(0.6 + i * 0.36, 1.5, 1.02);
      g.add(n);
    }

    // eave slab + hipped roof
    box(4.0, 0.09, 3.3, wood, 0, 1.84, 0, g);
    const roofGeo = new THREE.ConeGeometry(2.0, 1.15, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.scale.set(1.45, 1, 1.18);
    roof.position.y = 1.89 + 0.575;
    g.add(roof);
    const ridge = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), std(0xd9b24a, 0.4));
    ridge.position.y = 3.1;
    g.add(ridge);

    // hanging chochin lantern
    chochinMat = new THREE.MeshStandardMaterial({
      color: 0xd8472f, emissive: 0xff6a2a, emissiveIntensity: 0.6, roughness: 0.7,
    });
    const ch = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), chochinMat);
    ch.scale.y = 1.25;
    ch.position.set(-1.45, 1.4, 1.35);
    g.add(ch);
    cyl(0.008, 0.008, 0.3, 4, wood, -1.45, 1.7, 1.35, g);
    const chGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xff8a3a, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false, toneMapped: false,
    }));
    chGlow.scale.setScalar(1.0);
    chGlow.position.copy(ch.position);
    g.add(chGlow);

    teaLight.position.set(0, 1.1, 0.2);
    g.add(teaLight);

    // little bench & parasol
    box(1.0, 0.07, 0.35, lightWood, 2.5, 0.38, 1.0, g);
    for (const sx of [-1, 1]) box(0.07, 0.35, 0.3, wood, 2.5 + sx * 0.4, 0.2, 1.0, g);
    cyl(0.02, 0.02, 1.4, 6, wood, 2.5, 0.75, 0.75, g);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.3, 16, 1, true), new THREE.MeshStandardMaterial({
      color: 0xc43a30, roughness: 0.9, side: THREE.DoubleSide,
    }));
    umb.position.set(2.5, 1.5, 0.75);
    g.add(umb);
  }

  /* ---------------------------- sakura ---------------------------- */
  const TREE = new THREE.Vector3(3.4, TOP, -1.8);
  {
    const g = new THREE.Group();
    g.position.copy(TREE);
    island.add(g);
    const bark = std(0x4b372c, 0.95, true);
    const t1 = cyl(0.1, 0.2, 1.6, 7, bark, 0, 0.8, 0, g);
    t1.rotation.z = 0.08;
    const t2 = cyl(0.06, 0.11, 1.1, 6, bark, 0.2, 1.8, 0, g);
    t2.rotation.z = -0.5;
    const t3 = cyl(0.05, 0.09, 1.0, 6, bark, -0.25, 1.9, 0.1, g);
    t3.rotation.z = 0.6;
    const pinks = [0xffb3c7, 0xff9fb8, 0xffc9d6, 0xf7a8c4];
    const blobs: [number, number, number, number][] = [
      [0, 2.7, 0, 0.9], [0.8, 2.4, 0.2, 0.7], [-0.9, 2.5, 0.1, 0.75], [0.2, 2.5, 0.8, 0.65],
      [-0.2, 2.4, -0.8, 0.7], [0.5, 3.1, -0.3, 0.55], [-0.5, 3.1, 0.3, 0.55],
    ];
    blobs.forEach(([x, y, z, r], i) => {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), std(pinks[i % 4], 0.9, true));
      b.position.set(x, y, z);
      g.add(b);
    });
  }
  // falling petals
  const PETALS = 70;
  const petalPos = new Float32Array(PETALS * 3);
  const petalPh = new Float32Array(PETALS);
  const resetPetal = (i: number, fresh: boolean) => {
    petalPos[i * 3] = TREE.x + rr(-1.8, 1.8);
    petalPos[i * 3 + 1] = fresh ? rr(TOP, 3.2) : rr(2.3, 3.3);
    petalPos[i * 3 + 2] = TREE.z + rr(-1.8, 1.8);
    petalPh[i] = rng() * 6.28;
  };
  for (let i = 0; i < PETALS; i++) resetPetal(i, true);
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petals = new THREE.Points(petalGeo, new THREE.PointsMaterial({
    color: 0xffc2d4, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false,
  }));
  petals.frustumCulled = false;
  island.add(petals);

  /* ------------------------ stone lanterns ------------------------ */
  interface LanternObj {
    group: THREE.Group;
    fireMat: THREE.MeshStandardMaterial;
    light: THREE.PointLight;
    glow: THREE.Sprite;
    lit: boolean;
    level: number;
    phase: number;
    hover: number;
    flame: THREE.Vector3;
  }
  const lanterns: LanternObj[] = [];
  const lanternSpots: [number, number][] = [[-1.5, 2.7], [1.5, 2.7], [2.9, 0.7]];
  const stone = std(0x9d978f, 0.95, true);
  const mossy = std(0x5c8f3d, 1, true);
  lanternSpots.forEach(([x, z], idx) => {
    const g = new THREE.Group();
    g.position.set(x, TOP, z);
    g.scale.setScalar(1.15);
    g.rotation.y = rr(-0.4, 0.4);
    island.add(g);
    cyl(0.2, 0.26, 0.1, 6, stone, 0, 0.05, 0, g);
    cyl(0.085, 0.1, 0.5, 6, stone, 0, 0.35, 0, g);
    cyl(0.2, 0.15, 0.08, 6, stone, 0, 0.64, 0, g);
    const fireMat = new THREE.MeshStandardMaterial({
      color: 0x6c645c, emissive: 0xff8a2a, emissiveIntensity: 0, roughness: 0.8,
    });
    box(0.2, 0.22, 0.2, fireMat, 0, 0.79, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.045, 0.24, 0.045, stone, sx * 0.1, 0.79, sz * 0.1, g);
    cyl(0.22, 0.22, 0.05, 6, stone, 0, 0.93, 0, g);
    const roofGeo = new THREE.ConeGeometry(0.36, 0.28, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, stone);
    roof.position.y = 1.09;
    g.add(roof);
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), stone);
    jewel.position.y = 1.27;
    g.add(jewel);
    const m1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), mossy);
    m1.position.set(0.1, 1.15, 0.12); m1.scale.set(1, 0.5, 1); g.add(m1);
    const m2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), mossy);
    m2.position.set(-0.1, 0.12, 0.15); m2.scale.set(1.2, 0.5, 1); g.add(m2);

    const light = new THREE.PointLight(0xff9b45, 0, 7, 2);
    light.position.set(0, 0.85, 0);
    g.add(light);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xff9a3c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false, toneMapped: false,
    }));
    glow.position.set(0, 0.8, 0);
    g.add(glow);

    const proxy = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 8), new THREE.MeshBasicMaterial());
    proxy.position.set(0, 0.7, 0);
    proxy.visible = false;
    proxy.userData = { kind: 'lantern', index: idx, noShadow: true };
    g.add(proxy);
    clickables.push(proxy);

    lanterns.push({
      group: g, fireMat, light, glow, lit: false, level: 0, phase: rng() * 10, hover: 0,
      flame: new THREE.Vector3(x, TOP + 0.85 * 1.15, z),
    });
  });

  /* ---------------------------- lighthouse ------------------------ */
  const lh = new THREE.Group();
  lh.position.set(-3.3, TOP, -2.2);
  island.add(lh);
  const LAMP_Y = 3.55;
  const beamGroup = new THREE.Group();
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff1c0, emissive: 0xffd27a, emissiveIntensity: 0.3, roughness: 0.4,
  });
  const lampLight = new THREE.PointLight(0xffd88a, 0, 9, 2);
  const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, toneMapped: false,
  }));
  const beamUniform = { value: 0 };
  const spots: THREE.SpotLight[] = [];
  {
    const white = std(0xf3efe6, 0.7), redM = std(0xc4342d, 0.7), dark = std(0x2b2b33, 0.6);
    const rockBase = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 0.3, 9), std(0x7a6e62, 1, true));
    rockBase.position.y = 0.1;
    lh.add(rockBase);
    const H = 3.2, segs = 5;
    const rad = (y: number) => 0.6 - (0.6 - 0.38) * (y / H);
    for (let i = 0; i < segs; i++) {
      const y0 = (i * H) / segs, y1 = ((i + 1) * H) / segs;
      cyl(rad(y1), rad(y0), y1 - y0, 20, i % 2 ? redM : white, 0, (y0 + y1) / 2 + 0.2, 0, lh);
    }
    box(0.22, 0.4, 0.06, dark, 0, 0.55, rad(0.4) - 0.01, lh); // door
    for (let i = 1; i < 4; i++) box(0.1, 0.18, 0.06, dark, 0, 0.2 + i * 0.72, rad(i * 0.72) - 0.01, lh);
    const gal = cyl(0.56, 0.5, 0.09, 20, dark, 0, 3.45 - 0.0 - 0.17, 0, lh);
    gal.position.y = 3.42;
    const rail = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.018, 6, 28), dark);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 3.72 - 0.08;
    lh.add(rail);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      cyl(0.012, 0.012, 0.28, 4, dark, Math.cos(a) * 0.52, 3.58, Math.sin(a) * 0.52, lh);
    }
    // lantern room
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.5, 16, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xbfe4ff, transparent: true, opacity: 0.28, roughness: 0.1, side: THREE.DoubleSide,
      }),
    );
    glass.position.y = LAMP_Y + 0.0;
    lh.add(glass);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      cyl(0.015, 0.015, 0.5, 4, dark, Math.cos(a) * 0.3, LAMP_Y, Math.sin(a) * 0.3, lh);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), lampMat);
    lamp.position.y = LAMP_Y;
    lh.add(lamp);
    cyl(0.36, 0.36, 0.05, 16, dark, 0, LAMP_Y + 0.27, 0, lh);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.4, 16), redM);
    cap.position.y = LAMP_Y + 0.5;
    lh.add(cap);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), dark);
    ball.position.y = LAMP_Y + 0.74;
    lh.add(ball);

    // beam
    beamGroup.position.y = LAMP_Y;
    lh.add(beamGroup);
    const L = 15, R = 2.6;
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uOpacity: beamUniform, uColor: { value: new THREE.Color(0xffe9b0) } },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV; varying vec2 vUv;
        void main(){
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity; uniform vec3 uColor;
        varying vec3 vN; varying vec3 vV; varying vec2 vUv;
        void main(){
          float f = abs(dot(normalize(vN), normalize(vV)));
          float edge = pow(f, 1.4);
          float along = pow(clamp(vUv.y, 0.0, 1.0), 1.2);
          float a = edge * (0.12 + along * 0.6) * uOpacity;
          gl_FragColor = vec4(uColor, a);
          #include <colorspace_fragment>
        }`,
    });
    for (const dir of [1, -1]) {
      const geo = new THREE.ConeGeometry(R, L, 28, 1, true);
      geo.translate(0, -L / 2, 0);
      geo.rotateZ(Math.PI / 2);
      if (dir < 0) geo.rotateY(Math.PI);
      const m = new THREE.Mesh(geo, beamMat);
      m.userData.noShadow = true;
      m.renderOrder = 2;
      beamGroup.add(m);

      const sp = new THREE.SpotLight(0xffe2a0, 0, 32, 0.2, 0.9, 1.4);
      sp.target.position.set(dir * 10, -0.5, 0);
      beamGroup.add(sp, sp.target);
      spots.push(sp);
    }
    lampLight.position.y = LAMP_Y;
    lh.add(lampLight);
    lampGlow.position.y = LAMP_Y;
    lampGlow.scale.setScalar(2.4);
    lh.add(lampGlow);

    const proxy = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 4.6, 10), new THREE.MeshBasicMaterial());
    proxy.position.y = 2.3;
    proxy.visible = false;
    proxy.userData = { kind: 'lighthouse', index: 0, noShadow: true };
    lh.add(proxy);
    clickables.push(proxy);
  }

  /* ------------------ floating rocks, shadows, island group ------- */
  const floaters: { m: THREE.Mesh; a: number; r: number; y: number; sp: number; ph: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const s = rr(0.25, 0.7);
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), std(0x7c6f63, 0.95, true));
    m.scale.y = rr(0.6, 1);
    const grass = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.75, s * 0.6, s * 0.18, 7), std(0x5c9a40, 1, true));
    grass.position.y = s * 0.62;
    m.add(grass);
    scene.add(m);
    floaters.push({
      m, a: rng() * 6.28, r: rr(8.5, 13), y: rr(-5, 3.5), sp: rr(0.025, 0.06) * (rng() < 0.5 ? -1 : 1), ph: rng() * 6,
    });
  }

  island.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData.noShadow) {
      const mat = o.material as THREE.Material;
      if (!mat.transparent && !(o.geometry instanceof THREE.PlaneGeometry)) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    }
  });
  for (const f of floaters) { f.m.castShadow = true; f.m.receiveShadow = true; }

  /* ----------------------------- clouds --------------------------- */
  const cloudTex = cloudTexture();
  const cloudGroup = new THREE.Group();
  scene.add(cloudGroup);
  interface CloudObj { s: THREE.Sprite; y: number; ph: number; shade: number; layer: 0 | 1 }
  const clouds: CloudObj[] = [];
  const addCloud = (layer: 0 | 1, rMin: number, rMax: number, yMin: number, yMax: number, sMin: number, sMax: number, op: number) => {
    const mat = new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, opacity: op, depthWrite: false, fog: false, toneMapped: false,
    });
    mat.rotation = rng() * 6.28;
    const s = new THREE.Sprite(mat);
    const a = rng() * Math.PI * 2, r = rr(rMin, rMax);
    const w = rr(sMin, sMax);
    s.scale.set(w, w * rr(0.5, 0.65), 1);
    s.position.set(Math.cos(a) * r, rr(yMin, yMax), Math.sin(a) * r);
    cloudGroup.add(s);
    clouds.push({ s, y: s.position.y, ph: rng() * 6, shade: rr(0.82, 1.1), layer });
  };
  for (let i = 0; i < 52; i++) addCloud(0, 3, 48, -15, -8, 16, 30, 0.9);
  for (let i = 0; i < 16; i++) addCloud(1, 26, 70, -5, 9, 24, 44, 0.5);
  const cloudLowDusk = new THREE.Color(0xf6a89c), cloudLowNight = new THREE.Color(0x3d4c88);
  const cloudHiDusk = new THREE.Color(0xe08fae), cloudHiNight = new THREE.Color(0x2c376b);

  /* --------------------------- fireflies -------------------------- */
  const PER = 40;
  const N = PER * 3;
  const ffPos = new Float32Array(N * 3);
  const ffAlpha = new Float32Array(N);
  const ffSize = new Float32Array(N);
  interface FF {
    src: number; age: number; life: number; active: boolean;
    sx: number; sy: number; sz: number; phase: number; speed: number; rad: number; spin: number;
  }
  const ffs: FF[] = Array.from({ length: N }, (_, i) => ({
    src: Math.floor(i / PER), age: 0, life: 1, active: false,
    sx: 0, sy: 0, sz: 0, phase: rng() * 6.28, speed: 0.4, rad: 0.3, spin: 1,
  }));
  const spawnFF = (i: number, delay: number) => {
    const p = ffs[i], L = lanterns[p.src];
    p.active = true;
    p.age = -delay;
    p.life = rr(7, 12);
    p.sx = L.flame.x + rr(-0.12, 0.12);
    p.sy = L.flame.y + rr(-0.05, 0.1);
    p.sz = L.flame.z + rr(-0.12, 0.12);
    p.speed = rr(0.28, 0.5);
    p.rad = rr(0.25, 0.6);
    p.spin = rr(0.4, 0.9) * (rng() < 0.5 ? -1 : 1);
    p.phase = rng() * 6.28;
    ffSize[i] = rr(0.14, 0.24);
  };
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('aAlpha', new THREE.BufferAttribute(ffAlpha, 1));
  ffGeo.setAttribute('aSize', new THREE.BufferAttribute(ffSize, 1));
  const ffScale = { value: 800 };
  const ffMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uScale: ffScale, uColor: { value: new THREE.Color(0xd6ff6a) } },
    vertexShader: /* glsl */ `
      attribute float aAlpha; attribute float aSize; uniform float uScale; varying float vA;
      void main(){
        vA = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        gl_PointSize = aSize * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float core = smoothstep(0.5, 0.0, d);
        float a = pow(core, 2.2) * vA;
        vec3 c = mix(uColor, vec3(1.0,1.0,0.85), pow(core, 6.0));
        gl_FragColor = vec4(c * 1.4, a);
        #include <colorspace_fragment>
      }`,
  });
  const ffPoints = new THREE.Points(ffGeo, ffMat);
  ffPoints.frustumCulled = false;
  island.add(ffPoints);

  /* ---------------------------- state ----------------------------- */
  let lighthouseOn = false;
  let night = 0;
  let beamLevel = 0;
  let beamAngle = 0;
  const emit = () => handlers.onState({ lanterns: lanterns.map((l) => l.lit), lighthouse: lighthouseOn });
  emit();

  const toggleLantern = (i: number) => {
    const L = lanterns[i];
    L.lit = !L.lit;
    if (L.lit) {
      let n = 0;
      for (let k = i * PER; k < (i + 1) * PER && n < 16; k++) {
        if (!ffs[k].active) { spawnFF(k, rng() * 1.6); n++; }
      }
    }
    emit();
  };
  const toggleLighthouse = () => {
    lighthouseOn = !lighthouseOn;
    emit();
  };

  /* --------------------------- interaction ------------------------ */
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const pick = (e: { clientX: number; clientY: number }) => {
    const r = dom.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(clickables, false)[0];
    return hit ? (hit.object.userData as { kind: string; index: number }) : null;
  };
  let hovered: { kind: string; index: number } | null = null;
  let downX = 0, downY = 0, downT = 0;
  const labelFor = (h: { kind: string; index: number } | null) => {
    if (!h) return null;
    if (h.kind === 'lighthouse') return lighthouseOn ? 'Lighthouse · click to switch off the beam' : 'Lighthouse · click to light the beam';
    return lanterns[h.index].lit ? 'Stone lantern · click to snuff the flame' : 'Stone lantern · click to light it';
  };
  const onMove = (e: PointerEvent) => {
    if (e.buttons) return;
    const h = pick(e);
    const changed = (h?.kind ?? '') + (h?.index ?? '') !== (hovered?.kind ?? '') + (hovered?.index ?? '');
    hovered = h;
    dom.style.cursor = h ? 'pointer' : 'grab';
    if (changed || h) handlers.onHover(labelFor(h));
  };
  const onDown = (e: PointerEvent) => {
    downX = e.clientX; downY = e.clientY; downT = performance.now();
    if (!e.buttons) return;
    dom.style.cursor = 'grabbing';
  };
  const onUp = (e: PointerEvent) => {
    dom.style.cursor = hovered ? 'pointer' : 'grab';
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6 || performance.now() - downT > 600) return;
    const h = pick(e);
    if (!h) return;
    if (h.kind === 'lantern') toggleLantern(h.index);
    else toggleLighthouse();
    handlers.onHover(labelFor(h));
  };
  const onLeave = () => { hovered = null; handlers.onHover(null); };
  dom.style.cursor = 'grab';
  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('pointerup', onUp);
  dom.addEventListener('pointerleave', onLeave);

  /* ----------------------------- resize --------------------------- */
  const resize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 62 : 48;
    camera.updateProjectionMatrix();
    ffScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  /* ------------------------------ loop ---------------------------- */
  const clock = new THREE.Clock();
  let t = 0;
  const tmpC = new THREE.Color();

  const animate = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    uTime.value = t;

    // easing of global state
    const nightTarget = lighthouseOn ? 1 : 0;
    night += (nightTarget - night) * (1 - Math.exp(-dt * 0.9));
    beamLevel += ((lighthouseOn ? 1 : 0) - beamLevel) * (1 - Math.exp(-dt * 2.2));
    const s = smooth(night);

    // sky / light colours
    skyMat.uniforms.uNight.value = s;
    starMat.uniforms.uNight.value = s;
    moonMat.opacity = smooth((s - 0.3) / 0.7);
    moonHaloMat.opacity = 0.55 * smooth((s - 0.3) / 0.7);
    skyGroup.position.copy(camera.position);

    hemi.color.lerpColors(duskHemiSky, nightHemiSky, s);
    hemi.groundColor.lerpColors(duskHemiGnd, nightHemiGnd, s);
    hemi.intensity = THREE.MathUtils.lerp(1.0, 0.7, s);
    sun.color.lerpColors(duskSun, nightSun, s);
    sun.intensity = THREE.MathUtils.lerp(2.4, 1.0, s);
    sun.position.lerpVectors(sunDir, moonDir, s).normalize().multiplyScalar(22);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(1.0, 1.1, s);

    // island gentle float
    island.position.y = Math.sin(t * 0.55) * 0.2;
    island.rotation.y = Math.sin(t * 0.13) * 0.035;
    island.rotation.z = Math.sin(t * 0.37) * 0.01;
    island.rotation.x = Math.cos(t * 0.31) * 0.008;

    // clouds
    cloudGroup.rotation.y += dt * 0.008;
    for (const c of clouds) {
      c.s.position.y = c.y + Math.sin(t * 0.25 + c.ph) * 0.5;
      const lo = c.layer === 0;
      tmpC.lerpColors(lo ? cloudLowDusk : cloudHiDusk, lo ? cloudLowNight : cloudHiNight, s).multiplyScalar(c.shade);
      (c.s.material as THREE.SpriteMaterial).color.copy(tmpC);
    }

    // floating rocks
    for (const f of floaters) {
      f.a += f.sp * dt;
      f.m.position.set(Math.cos(f.a) * f.r, f.y + Math.sin(t * 0.5 + f.ph) * 0.35, Math.sin(f.a) * f.r);
      f.m.rotation.y += dt * 0.1;
      f.m.rotation.x = Math.sin(t * 0.3 + f.ph) * 0.15;
    }

    // tea house warmth grows at night
    for (const m of shojiMats) m.emissiveIntensity = 0.45 + s * 1.5;
    chochinMat.emissiveIntensity = 0.6 + s * 1.6;
    teaLight.intensity = 1.2 + s * 5;

    // lanterns
    lanterns.forEach((L, i) => {
      L.level += ((L.lit ? 1 : 0) - L.level) * (1 - Math.exp(-dt * 4));
      const flick =
        0.78 + 0.13 * Math.sin(t * 13 + L.phase) + 0.08 * Math.sin(t * 23.7 + L.phase * 2) +
        0.05 * Math.sin(t * 41 + L.phase * 3) + (rng() - 0.5) * 0.05;
      const lv = L.level;
      L.light.intensity = lv * flick * 7;
      L.fireMat.emissiveIntensity = lv * flick * 2.8;
      L.fireMat.color.setHex(0x6c645c).lerp(tmpC.setHex(0xffe2b0), lv);
      L.glow.material.opacity = lv * (0.45 + 0.4 * flick);
      L.glow.scale.setScalar(1.3 + flick * 0.5);
      const isHover = hovered && hovered.kind === 'lantern' && hovered.index === i ? 1 : 0;
      L.hover += (isHover - L.hover) * (1 - Math.exp(-dt * 10));
      L.group.scale.setScalar(1.15 * (1 + 0.05 * L.hover));
    });

    // fireflies
    lanterns.forEach((L, i) => {
      if (L.lit && rng() < dt * 3.2) {
        for (let k = i * PER; k < (i + 1) * PER; k++) {
          if (!ffs[k].active) { spawnFF(k, 0); break; }
        }
      }
    });
    for (let i = 0; i < N; i++) {
      const p = ffs[i];
      if (!p.active) { ffAlpha[i] = 0; continue; }
      p.age += dt;
      if (p.age >= p.life) { p.active = false; ffAlpha[i] = 0; continue; }
      if (p.age < 0) {
        ffAlpha[i] = 0;
        ffPos.set([p.sx, p.sy, p.sz], i * 3);
        continue;
      }
      const k = p.age / p.life;
      const w = t * p.spin + p.phase;
      ffPos[i * 3] = p.sx + Math.cos(w) * p.rad * (0.2 + k);
      ffPos[i * 3 + 1] = p.sy + p.age * p.speed + Math.sin(t * 1.7 + p.phase) * 0.08;
      ffPos[i * 3 + 2] = p.sz + Math.sin(w * 0.8) * p.rad * (0.2 + k);
      const twinkle = 0.6 + 0.4 * Math.sin(t * 6 + p.phase * 5);
      ffAlpha[i] =
        Math.min(p.age / 0.8, 1) * Math.min((p.life - p.age) / 2.5, 1) * twinkle *
        Math.min(1, lanterns[p.src].level * 2.5);
    }
    (ffGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (ffGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (ffGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;

    // petals
    for (let i = 0; i < PETALS; i++) {
      petalPos[i * 3 + 1] -= dt * (0.22 + 0.12 * Math.sin(petalPh[i]));
      petalPos[i * 3] += Math.sin(t * 0.8 + petalPh[i]) * dt * 0.25 + dt * 0.1;
      petalPos[i * 3 + 2] += Math.cos(t * 0.6 + petalPh[i]) * dt * 0.2;
      if (petalPos[i * 3 + 1] < TOP + 0.02) resetPetal(i, false);
    }
    (petalGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // lighthouse
    lampMat.emissiveIntensity = 0.3 + beamLevel * 3.2;
    lampLight.intensity = beamLevel * 8;
    (lampGlow.material as THREE.SpriteMaterial).opacity = beamLevel * 0.9;
    lampGlow.scale.setScalar(2.2 + Math.sin(t * 3) * 0.15);
    beamUniform.value = beamLevel;
    beamAngle += dt * (0.25 + beamLevel * 0.85);
    beamGroup.rotation.y = beamAngle;
    for (const sp of spots) sp.intensity = beamLevel * 90;
    const isHoverLh = hovered && hovered.kind === 'lighthouse';
    lh.scale.setScalar(THREE.MathUtils.lerp(lh.scale.x, isHoverLh ? 1.025 : 1, 1 - Math.exp(-dt * 10)));

    controls.update();
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(animate);

  return () => {
    renderer.setAnimationLoop(null);
    window.clearTimeout(resumeTimer);
    ro.disconnect();
    dom.removeEventListener('pointermove', onMove);
    dom.removeEventListener('pointerdown', onDown);
    dom.removeEventListener('pointerup', onUp);
    dom.removeEventListener('pointerleave', onLeave);
    controls.dispose();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    renderer.dispose();
    if (dom.parentElement === container) container.removeChild(dom);
  };
}
