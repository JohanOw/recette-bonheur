// The galaxy as real points: "Need some space?" by Loïc Norgeot (CC BY 4.0), 50,000 stars.
// index.html keeps the state (where, how big, how visible, how far it has turned) in window.__gal;
// this layer only draws it. Until it is ready, index.html draws its own 2D galaxy.
import * as THREE from "three";

const R98 = 138.7, MED = [113.3, 110.3, 112.3];   // measured from scene.bin: centre and 98th-percentile radius
const phone = Math.min(innerWidth, innerHeight) < 700;

const cv = document.createElement("canvas");
cv.id = "galaxyGL";
cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none;";
const host = document.getElementById("galaxy");
host.after(cv);

const renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, premultipliedAlpha: true });
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const cam = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10);

function mat(size, gain, soft) {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: phone ? 0.72 : 0.6 }, uC: { value: new THREE.Vector2() }, uR: { value: 1 }, uTilt: { value: 0.66 }, uRot: { value: 0 },
      uSpin: { value: 0 }, uSize: { value: size }, uGain: { value: gain }, uDpr: { value: 1 }, uA: { value: 0 } },
    vertexShader: `
      attribute vec4 aCol; attribute float aSeed;
      uniform vec2 uC; uniform float uScale, uR, uTilt, uRot, uSpin, uSize, uDpr;
      varying vec3 vCol; varying float vB;
      void main() {
        vec3 p = position;                     // disc in x,y (radius 1 at the 98th percentile), thickness in z
        p *= uScale;                            // the reference galaxy fills about 60% of the old 2D one (more on a phone)
        float r = length(p.xy), k = 7.4 * r / uScale;
        float a = atan(p.y, p.x) + uSpin * (0.03 + 0.05 / (1.0 + k * k));   // the core turns faster than the rim
        float u = cos(a) * r * uR, v = (sin(a) * r * uTilt + p.z * 0.75) * uR;
        float cr = cos(uRot), sr = sin(uRot);
        gl_Position = projectionMatrix * vec4(uC.x + u * cr - v * sr, uC.y + u * sr + v * cr, 0.0, 1.0);
        float core = exp(-r * r * 40.0);
        vB = (0.7 + 0.6 * fract(aSeed * 43.7)) * (1.0 - 0.55 * core);   // the core is already dense: dim each star there so the arms stay readable
        vCol = mix(aCol.rgb * vec3(0.92, 0.93, 0.95), vec3(1.0, 0.96, 0.9), core * 0.3);      // warm core, the cloud's own colours outside
        gl_PointSize = uSize * uDpr * clamp(uR / 260.0, 0.6, 1.4) * (0.6 + 0.8 * fract(aSeed * 91.3));
      }`,
    fragmentShader: `
      uniform float uGain, uA; varying vec3 vCol; varying float vB;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float f = ${soft ? "exp(-d * d * 3.0) * (1.0 - smoothstep(0.7, 1.0, d))" : "1.0 - smoothstep(0.35, 1.0, d)"};
        if (f < 0.01) discard;
        vec3 c = vCol * vB * f * uGain * uA;
        gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));   // premultiplied: dark pixels stay see-through
      }`,
  });
}

let mats = [], ready = false;
fetch("vendor/need_some_space/scene.bin").then((r) => r.arrayBuffer()).then((buf) => {
  const n = 50000, P = new Float32Array(buf, 0, n * 3), C = new Float32Array(buf, 600000, n * 4);
  const step = phone ? 2 : 1, m = Math.floor(n / step);
  const pos = new Float32Array(m * 3), col = new Float32Array(m * 4), seed = new Float32Array(m);
  for (let j = 0; j < m; j++) {
    const i = j * step;
    for (let k = 0; k < 3; k++) pos[j * 3 + k] = (P[i * 3 + k] - MED[k]) / R98;
    for (let k = 0; k < 4; k++) col[j * 4 + k] = C[i * 4 + k];
    seed[j] = (j * 0.618034) % 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aCol", new THREE.BufferAttribute(col, 4));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  // fewer points on a phone, so each one is a little brighter
  const g = phone ? 1.25 : 1;
  mats = [mat(1.5, 0.75 * g, false), mat(7, 0.012 * g, true)];
  for (const mm of mats) scene.add(new THREE.Points(geo, mm));
  ready = true;
  window.__galGL = true;
  requestAnimationFrame(tick);
}).catch(() => { /* keep the 2D galaxy */ });

let W = 0, H = 0;
function tick() {
  requestAnimationFrame(tick);
  const s = window.__gal;
  if (!ready || !s || s.a < 0.001) { if (cv.style.opacity !== "0") { cv.style.opacity = "0"; } return; }
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (W !== innerWidth || H !== innerHeight) {
    W = innerWidth; H = innerHeight;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    cam.left = 0; cam.right = W; cam.top = 0; cam.bottom = H; cam.updateProjectionMatrix();
  }
  cv.style.opacity = s.a.toFixed(3);
  for (const m of mats) {
    const u = m.uniforms;
    u.uC.value.set(s.cx, s.cy); u.uR.value = s.R; u.uTilt.value = s.tilt; u.uRot.value = s.rot + 0.13;   // the reference disc runs a little more on the diagonal
    u.uSpin.value = s.spin; u.uDpr.value = dpr; u.uA.value = 1;
  }
  renderer.render(scene, cam);
}
