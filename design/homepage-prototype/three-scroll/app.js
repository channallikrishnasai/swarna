import * as THREE from "three";

// DEMO fixture standing in for the valuation engine's response.
// Replace with the real API call; do not recompute these values in the browser.
const VALUATION = {
  grossG: 32.5, purity: 0.916, netG: 29.77, deductionsG: 0.45,
  valueInr: 58420, asOf: "24 Apr 2025, 14:30 (demo)",
};

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const fade = (a, b, p) => smooth(a - 0.03, a + 0.03, p) * (1 - smooth(b - 0.03, b + 0.03, p));

// Keyframes: { p, v: [...] }; values are eased between neighbouring keys.
function sampleKeys(keys, p) {
  if (p <= keys[0].p) return keys[0].v.slice();
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (p <= b.p) {
      const t = smooth(a.p, b.p, p);
      return a.v.map((v, j) => lerp(v, b.v[j], t));
    }
  }
  return keys[keys.length - 1].v.slice();
}

// ---------- renderer and scene ----------
const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0906);
scene.fog = new THREE.Fog(0x0b0906, 14, 26);
const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 100);

scene.add(new THREE.AmbientLight(0x6b5230, 0.55));
const keyLight = new THREE.DirectionalLight(0xffe2a8, 1.6);
keyLight.position.set(4, 6, 6);
scene.add(keyLight);
const rim = new THREE.PointLight(0xe8b04a, 2.4, 16);
rim.position.set(-3, 2.5, 4);
scene.add(rim);

const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5a1a25, roughness: 0.55, metalness: 0 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xb98a38, roughness: 0.25, metalness: 1 });
const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.9 });
const steelMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.35, metalness: 0.9 });

function canvasTexture(w, h, draw, transparent = false) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  if (!transparent) { g.fillStyle = "#F6EAD2"; g.fillRect(0, 0, w, h); }
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- passport ----------
const PAGES = [
  ["Identity", ["Passport ID: DEMO-SG-0001", "Owner: sample owner", "Issued: demo date", "Verification: not checked in demo"]],
  ["Gold Assets", ["Item: gold chain (sample)", "Gross weight: 32.50 g", "Purity: 91.6%", "HUID: not checked (demo)"]],
  ["Valuation", ["Reference rate: demo fixture", "Net gold weight: 29.77 g", "Deductions: 0.45 g", "Estimated value: INR 58,420"]],
  ["Transactions", ["Reference: DEMO-TX-0001", "Partner: sample jeweller", "Signed event status: demo"]],
  ["Trust & Evidence", ["Signatures: demo records", "Event chain: demo records", "Dispute references: none (demo)"]],
];
const pageTex = PAGES.map(([title, lines]) => canvasTexture(512, 640, (g, w, h) => {
  g.fillStyle = "#8A6A2E"; g.font = "bold 40px Georgia, serif"; g.fillText(title, 40, 90);
  g.fillStyle = "#3A2C16"; g.font = "26px Arial, sans-serif";
  lines.forEach((ln, i) => g.fillText(ln, 40, 170 + i * 60));
  g.fillStyle = "#9A6B1E"; g.font = "22px Arial, sans-serif";
  g.fillText("DEMO — sample data", 40, h - 50);
}));

const passport = new THREE.Group();
scene.add(passport);

const block = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.55, 0.26), edgeMat);
block.position.set(0.98, 0, 0);
passport.add(block);

const back = new THREE.Mesh(new THREE.BoxGeometry(2.08, 2.68, 0.07), leatherMat);
back.position.set(1.02, 0, -0.17);
passport.add(back);

// Front cover hinges on the spine (x = 0); its rotation drives the opening.
const frontPivot = new THREE.Group();
frontPivot.position.set(0, 0, 0.17);
passport.add(frontPivot);

const frontCover = new THREE.Mesh(new THREE.BoxGeometry(2.08, 2.68, 0.07), leatherMat);
frontCover.position.set(1.02, 0, 0);
frontPivot.add(frontCover);

const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.02), goldMat);
emblem.rotation.z = Math.PI / 4;
emblem.position.set(1.02, 0.45, 0.045);
frontPivot.add(emblem);

const coverTitle = new THREE.Mesh(
  new THREE.PlaneGeometry(1.7, 0.8),
  new THREE.MeshBasicMaterial({
    map: canvasTexture(512, 256, (g, w) => {
      g.textAlign = "center";
      g.fillStyle = "#E8B04A";
      g.font = "bold 64px Georgia, serif"; g.fillText("SWARNA", w / 2, 120);
      g.font = "32px Georgia, serif"; g.fillText("DIGITAL GOLD PASSPORT", w / 2, 190);
    }, true),
    transparent: true,
    depthWrite: false,
  })
);
coverTitle.position.set(1.02, -0.45, 0.04);
frontPivot.add(coverTitle);

// Pages: each leaf hinges on the spine. Front shows the next page, back the current one.
const leafGroup = new THREE.Group();
passport.add(leafGroup);
const leaves = [];
for (let i = 0; i < PAGES.length - 1; i++) {
  const pivot = new THREE.Group();
  pivot.position.set(0, 0, 0.14 + i * 0.004);
  leafGroup.add(pivot);
  const mats = [
    edgeMat, edgeMat, edgeMat, edgeMat,
    new THREE.MeshStandardMaterial({ map: pageTex[i + 1], roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: pageTex[i], roughness: 0.9 }),
  ];
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.5, 0.01), mats);
  sheet.position.set(0.95, 0, 0);
  pivot.add(sheet);
  leaves.push(pivot);
}

// ---------- scale ----------
const scale = new THREE.Group();
scale.position.set(-3.6, -1.25, 0);
scene.add(scale);
scale.add(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.14, 48), steelMat));
const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 0.22), steelMat);
pillar.position.set(0, 0.55, -0.2);
scale.add(pillar);
const readout = new THREE.Mesh(
  new THREE.PlaneGeometry(1.1, 0.55),
  new THREE.MeshBasicMaterial({
    map: canvasTexture(512, 256, (g, w, h) => {
      g.fillStyle = "#0F0B07"; g.fillRect(0, 0, w, h);
      g.fillStyle = "#FFD98A"; g.font = "bold 80px monospace"; g.textAlign = "center";
      g.fillText("DEMO 32.50 g", w / 2, 150);
    }, true),
  })
);
readout.position.set(0, 1.25, 0.13);
scale.add(readout);

// ---------- gold chain: lies under the passport, moves onto the scale ----------
const LINKS = 14;
const chain = [];
const linkGeo = new THREE.TorusGeometry(0.085, 0.024, 8, 16);
for (let i = 0; i < LINKS; i++) {
  const link = new THREE.Mesh(linkGeo, goldMat);
  link.rotation.x = i % 2 ? Math.PI / 2 : 0;
  scene.add(link);
  chain.push(link);
}
const restA = (i) => [lerp(0.6, 3.0, i / (LINKS - 1)), -1.42, 0.85];
const targetA = (i) => [lerp(-4.5, -2.7, i / (LINKS - 1)), -1.08, 0.2];

// ---------- trust network: scattered gold points settle into a ring ----------
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(7);
const N = 110;
const scatter = new Float32Array(N * 3);
const target = new Float32Array(N * 3);
const pos = new Float32Array(N * 3);
for (let i = 0; i < N; i++) {
  const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = 6 * Math.cbrt(rnd());
  const s = Math.sqrt(1 - u * u);
  scatter.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th) - 1], i * 3);
  const ang = (i / N) * Math.PI * 2;
  const rad = 3.6 + (rnd() - 0.5) * 0.5;
  target.set([rad * Math.cos(ang), rad * Math.sin(ang) * 0.7, -1.2], i * 3);
}
pos.set(scatter);

// Link each point to its two nearest neighbours on the ring.
const pairSet = new Set();
for (let i = 0; i < N; i++) {
  const d = [];
  for (let j = 0; j < N; j++) {
    if (j === i) continue;
    const dx = target[i * 3] - target[j * 3], dy = target[i * 3 + 1] - target[j * 3 + 1], dz = target[i * 3 + 2] - target[j * 3 + 2];
    d.push([dx * dx + dy * dy + dz * dz, j]);
  }
  d.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < 2; k++) pairSet.add(Math.min(i, d[k][1]) + "," + Math.max(i, d[k][1]));
}
const pairs = [...pairSet].map((s) => s.split(",").map(Number));

const ptsGeo = new THREE.BufferGeometry();
ptsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
const ptsMat = new THREE.PointsMaterial({ color: 0xffd98a, size: 0.07, transparent: true, opacity: 0, depthWrite: false });
const cloud = new THREE.Points(ptsGeo, ptsMat);
scene.add(cloud);

const linePos = new Float32Array(pairs.length * 6);
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
const lineMat = new THREE.LineBasicMaterial({ color: 0xb98a38, transparent: true, opacity: 0, depthWrite: false });
const net = new THREE.LineSegments(lineGeo, lineMat);
scene.add(net);

// ---------- keyframes ----------
// Camera: [camX, camY, camZ, lookX, lookY, lookZ]
const CAM = [
  { p: 0.00, v: [0, 0.3, 9, 0, 0, 0] },
  { p: 0.15, v: [0, 0.3, 8, 0, 0, 0] },
  { p: 0.30, v: [-1.6, 0.8, 6.2, -3.2, -0.9, 0] },
  { p: 0.45, v: [0, 0.3, 7, 0, 0, 0] },
  { p: 0.60, v: [0, 0.3, 7.5, 0, 0, 0] },
  { p: 0.75, v: [0, 0.6, 9.5, 0, 0, 0] },
  { p: 0.88, v: [0, 0.3, 8.5, 0, 0, 0] },
  { p: 1.00, v: [0, 0.3, 9, 0, 0, 0] },
];
// Passport: [x, y, z, rotationY]
const PP = [
  { p: 0.00, v: [3, -0.6, -3, -1.1] },
  { p: 0.15, v: [0, 0, 0, -0.25] },
  { p: 0.30, v: [1.9, 0, 0, -0.25] },
  { p: 0.45, v: [0, 0, 0, 0] },
  { p: 0.60, v: [0, 0, 0, 0] },
  { p: 0.75, v: [1.5, 0, 0, -0.2] },
  { p: 0.88, v: [0, 0, 0, 0] },
  { p: 1.00, v: [0, 0, 0, 0] },
];

const overlayFns = {
  "o-hero": (p) => 1 - smooth(0.13, 0.17, p),
  "o-open": (p) => fade(0.15, 0.30, p),
  "o-valuation": (p) => fade(0.30, 0.45, p),
  "o-valpanel": (p) => fade(0.30, 0.45, p),
  "o-pages": (p) => fade(0.45, 0.60, p),
  "o-network": (p) => fade(0.60, 0.75, p),
  "o-partners": (p) => fade(0.75, 0.88, p),
  "o-final": (p) => smooth(0.87, 0.93, p),
};
const overlays = Object.entries(overlayFns).map(([id, fn]) => [document.getElementById(id), fn]);

// Valuation figures come from the fixture above.
document.getElementById("v-value").textContent = "INR " + VALUATION.valueInr.toLocaleString("en-IN");
document.getElementById("v-gross").textContent = VALUATION.grossG.toFixed(2) + " g";
document.getElementById("v-purity").textContent = (VALUATION.purity * 100).toFixed(1) + "%";
document.getElementById("v-net").textContent = VALUATION.netG.toFixed(2) + " g";
document.getElementById("v-ded").textContent = VALUATION.deductionsG.toFixed(2) + " g";
document.getElementById("v-asof").textContent = VALUATION.asOf;

// ---------- render one state ----------
function setProgress(raw, t = 0) {
  const p = clamp01(raw);

  const cam = sampleKeys(CAM, p);
  camera.position.set(cam[0], cam[1], cam[2]);
  camera.lookAt(cam[3], cam[4], cam[5]);

  const pp = sampleKeys(PP, p);
  passport.position.set(pp[0], pp[1] + (reduced ? 0 : Math.sin(t * 0.9) * 0.05), pp[2]);
  passport.rotation.set(reduced ? 0 : Math.sin(t * 0.6) * 0.02, pp[3], 0);

  // Cover opens 0.15–0.28 and closes 0.88–0.96.
  const openP = smooth(0.15, 0.28, p) * (1 - smooth(0.88, 0.96, p));
  frontPivot.rotation.y = -Math.PI * 0.92 * openP;
  leafGroup.visible = openP > 0.5;

  // Pages turn 0.45–0.60, one leaf after another.
  const flipP = clamp01((p - 0.45) / 0.15) * leaves.length;
  leaves.forEach((pv, i) => { pv.rotation.y = -Math.PI * easeInOut(clamp01(flipP - i)); });

  scale.visible = p > 0.1;

  // Chain moves onto the scale 0.30–0.42.
  const k = smooth(0.30, 0.42, p);
  for (let i = 0; i < LINKS; i++) {
    const a = restA(i), b = targetA(i);
    chain[i].position.set(
      lerp(a[0], b[0], k),
      lerp(a[1], b[1], k) + Math.sin(Math.PI * k) * 0.9,
      lerp(a[2], b[2], k)
    );
  }

  // Network forms 0.58–0.72 and dissolves 0.88–0.95.
  const s = smooth(0.58, 0.72, p) * (1 - smooth(0.88, 0.95, p));
  for (let i = 0; i < N * 3; i++) pos[i] = lerp(scatter[i], target[i], s);
  ptsGeo.attributes.position.needsUpdate = true;
  for (let e = 0; e < pairs.length; e++) {
    const [i, j] = pairs[e];
    linePos.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]], e * 6);
  }
  lineGeo.attributes.position.needsUpdate = true;
  ptsMat.opacity = 0.9 * s;
  lineMat.opacity = 0.45 * s;
  cloud.visible = net.visible = s > 0.001;

  overlays.forEach(([el, fn]) => { el.style.opacity = fn(p).toFixed(3); });
  document.getElementById("progress").style.width = p * 100 + "%";

  renderer.render(scene, camera);
}

// ---------- sizing and scroll ----------
const scrollEl = document.getElementById("scroll");
function progressFromScroll() {
  const max = scrollEl.offsetHeight - window.innerHeight;
  return max > 0 ? window.scrollY / max : 0;
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

let frameQueued = false;
window.addEventListener("scroll", () => {
  if (frameQueued) return;
  frameQueued = true;
  requestAnimationFrame(() => {
    frameQueued = false;
    setProgress(progressFromScroll(), performance.now() / 1000);
  });
}, { passive: true });
window.addEventListener("resize", () => { resize(); setProgress(progressFromScroll(), 0); });

resize();
setProgress(progressFromScroll(), 0);

// Used by the offline video renderer to drive exact frames.
window.__setProgress = (p, t = 0) => setProgress(p, t);
