// Opening: two hands of light reach for each other (left cool blue, right warm gold), with a faint nebula behind.
// The hands come from the 3D model "The Creation of Adam" by Loic Norgeot (CC BY 4.0, credited on the page).
// Their skin is sampled into fine points once, at load. Each point is lit by its normal (key light + rim light) and
// drawn twice with additive blending: a small sharp dot, then a large faint one that makes the glow. Each frame only
// moves the camera a little and updates a few uniforms, so nothing is rebuilt while the page scrolls.
import * as THREE from "three";
import { GLTFLoader } from "./vendor/three/addons/loaders/GLTFLoader.js";
import { MeshSurfaceSampler } from "./vendor/three/addons/math/MeshSurfaceSampler.js";

const cv = document.getElementById("hands");
if (cv) start();

function start() {
  const stage = cv.parentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 600;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const T = (window.__hands = {          // tuning values (kept on window to adjust them from the console)
    rx: 0.0, ry: Math.PI / 2, rz: 0.0,           // model rotation
    size: 1.0, glow: 1.0, gap: 0.3, sharp: 0.42, halo: 0.05, dust: 1.0, tiltR: -0.24, tiltL: 0.04,
  });
  const hr = new URLSearchParams(location.search).get("hr");   // tuning only: ?hr=rx,ry,rz
  if (hr) [T.rx, T.ry, T.rz] = hr.split(",").map(Number);

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, powerPreference: "high-performance" }); }
  catch (e) { return; }                  // no WebGL: the title stays on its own
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
  const world = new THREE.Group(); scene.add(world);

  // ---------- point material ----------
  const vert = `
    attribute vec3 aNormal; attribute float aSeed; attribute float aFade;
    uniform float uSize, uDpr, uTime, uMove;
    uniform vec3 uKey;
    varying float vLight, vAlpha, vWarm;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * aNormal);
      float key = max(dot(n, uKey), 0.0);
      float rim = pow(1.0 - abs(n.z), 2.0);
      vLight = 0.8 + 0.6 * key + 0.25 * rim;
      float tw = 0.8 + 0.2 * sin(aSeed * 91.0 + uTime * 1.3 * uMove);
      vAlpha = aFade * tw;
      vWarm = pow(1.0 - smoothstep(0.5, 1.0, aFade), 0.6);   // 0 on fingers, 1 at the wrist and forearm
      gl_Position = projectionMatrix * mv;
      gl_PointSize = uSize * uDpr * (0.8 + 0.4 * fract(aSeed * 37.0));
    }`;
  const frag = `
    uniform vec3 uTint, uCore, uWarm; uniform float uOpacity, uGain;
    varying float vWarm;
    varying float vLight, vAlpha;
    void main() {
      vec2 q = gl_PointCoord - 0.5; float r = length(q);
      float a = 1.0 - smoothstep(0.08, 0.5, r); if (a < 0.001) discard;
      vec3 col = mix(mix(uTint, uCore, clamp(vLight - 0.55, 0.0, 1.0)), uWarm, vWarm);
      gl_FragColor = vec4(col * vLight, a * vAlpha * uOpacity * uGain);
    }`;
  const mat = (tint, core, size, gain, warm = tint) => new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSize: { value: size }, uDpr: { value: 1 }, uTime: { value: 0 }, uMove: { value: reduce ? 0 : 1 },
      uKey: { value: new THREE.Vector3(-0.35, 0.75, 0.55).normalize() },
      uTint: { value: new THREE.Color(...tint) }, uCore: { value: new THREE.Color(...core) },
      uOpacity: { value: 1 }, uGain: { value: gain }, uWarm: { value: new THREE.Color(...warm) },
    },
  });
  const mats = [];

  // ---------- nebula behind the hands (CSS background of the canvas) ----------
  const hash = (x, y) => {
    let k = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
    k = Math.imul(k ^ (k >>> 13), 1274126177);
    return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
  };
  const vn = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), cc = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v;
  };
  const fbm = (x, y) => { let s = 0, a = 0.5; for (let o = 0; o < 5; o++) { s += a * vn(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s; };
  const nebula = (W, H, cyN) => {
    const nw = 180, nh = Math.max(1, Math.round(nw * H / W)), k = document.createElement("canvas");
    k.width = nw; k.height = nh;
    const img = new ImageData(nw, nh), d = img.data, sc = 3.4 / nw;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const X = x * sc, Y = y * sc, wx = fbm(X + 3.1, Y + 1.7), wy = fbm(X - 2.3, Y + 5.2);
      const n = fbm(X + 1.7 * wx, Y + 1.7 * wy);
      const dens = clamp((n - 0.38) * 2.4) ** 2;
      const fil = (1 - Math.abs(2 * fbm(X * 2.3 + wx * 2, Y * 2.3 + wy) - 1)) ** 8;
      const xn = x / nw, yn = y / nh;
      const wl = clamp((0.6 - xn) / 0.5) ** 1.1 * (0.3 + 0.7 * Math.exp(-(((yn - cyN) / 0.35) ** 2)));
      const wr = clamp((xn - 0.4) / 0.5) ** 1.1 * (0.3 + 0.7 * Math.exp(-(((yn - cyN + 0.2) / 0.4) ** 2)));
      const q = dens + fil * 0.5 * Math.sqrt(dens);
      const r = q * (wl * 0.1 + wr * 0.7), g = q * (wl * 0.3 + wr * 0.28), b = q * (wl * 0.9 + wr * 0.07);
      const a = Math.min(1, Math.max(r, g, b)), j = (y * nw + x) * 4;
      if (a <= 0) continue;
      d[j] = r / a * 255; d[j + 1] = g / a * 255; d[j + 2] = b / a * 255; d[j + 3] = a * 200;
    }
    // a sprinkle of faint stars
    for (let i = 0; i < nw * nh * 0.004; i++) {
      const j = (Math.floor(hash(i, 7) * nh) * nw + Math.floor(hash(i, 3) * nw)) * 4;
      d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = Math.max(d[j + 3], 90 + 120 * hash(i, 11));
    }
    k.getContext("2d").putImageData(img, 0, 0);
    return k.toDataURL();
  };

  // ---------- model ----------
  const total = phone ? 50000 : 150000;
  let hands = null;                       // [{ pts: Points[], tip: Vector3, side }]
  let span = 1;                           // world distance from one fingertip to the far end of a hand
  new GLTFLoader().load("vendor/the_creation_of_adam/scene.gltf", (g) => {
    g.scene.updateMatrixWorld(true);
    // The model holds two hands, each a node with a hand mesh and a nail mesh: group the meshes by their node.
    const byNode = new Map();
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      const k = o.parent.uuid; if (!byNode.has(k)) byNode.set(k, []); byNode.get(k).push(geo);
    });
    const raw = [...byNode.values()];
    if (raw.length !== 2) { console.warn("hands: expected 2 hands, found", raw.length); return; }
    // Centre the scene on the middle of the two hands.
    const box = new THREE.Box3(); raw.flat().forEach((geo) => { geo.computeBoundingBox(); box.union(geo.boundingBox); });
    const c0 = box.getCenter(new THREE.Vector3());
    raw.flat().forEach((geo) => geo.translate(-c0.x, -c0.y, -c0.z));
    hands = raw.map((geos, hi) => {
      const areas = geos.map(area), sum = areas.reduce((a, b) => a + b, 0);
      const parts = geos.map((geo, k) => sample(geo, Math.round(total / 2 * areas[k] / sum), hi * 7 + k));
      return { parts, geos };
    });
    build();
    size(); wake();
  });

  function area(geo) {
    const p = geo.attributes.position, idx = geo.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let s = 0; const n = idx ? idx.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(p, i0); b.fromBufferAttribute(p, i1); c.fromBufferAttribute(p, i2);
      s += b.sub(a).cross(c.sub(a)).length() / 2;
    }
    return s;
  }
  function sample(geo, count, seed) {
    const mesh = new THREE.Mesh(geo), s = new MeshSurfaceSampler(mesh);
    let x = 1234 + seed * 999; const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
    s.setRandomGenerator(rnd); s.build();
    const P = new Float32Array(count * 3), N = new Float32Array(count * 3), S = new Float32Array(count);
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < count; i++) { s.sample(p, n); p.toArray(P, i * 3); n.toArray(N, i * 3); S[i] = rnd(); }
    return { P, N, S, count };
  }

  // Build the point clouds in the current orientation: the side (left/right on screen), the fingertip that reaches for
  // the other hand, and a fade towards the wrist so the forearm dissolves.
  function build() {
    world.clear(); mats.length = 0;
    const rot = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(T.rx, T.ry, T.rz));
    const nrm = new THREE.Matrix3().getNormalMatrix(rot), v = new THREE.Vector3();
    const info = hands.map((h) => {
      let cx = 0, n = 0;
      for (const p of h.parts) for (let i = 0; i < p.count; i++) { v.fromArray(p.P, i * 3).applyMatrix4(rot); cx += v.x; n++; }
      return cx / n;
    });
    const L = info[0] < info[1] ? 0 : 1;        // hand on the left of the screen
    hands.forEach((h, hi) => {
      const side = hi === L ? -1 : 1;
      // fingertip = the point that reaches furthest towards the other side
      let best = -1e9, tip = new THREE.Vector3(), far = 1e9;
      for (const p of h.parts) for (let i = 0; i < p.count; i++) {
        v.fromArray(p.P, i * 3).applyMatrix4(rot);
        if (-side * v.x > best) { best = -side * v.x; tip.copy(v); }
        far = Math.min(far, -side * v.x);
      }
      h.side = side; h.tip = tip; h.len = best - far;
      const tint = side < 0 ? [0.32, 0.6, 1.0] : [1.0, 0.62, 0.22];
      const core = side < 0 ? [0.86, 0.94, 1.0] : [1.0, 0.95, 0.8];
      const warm = side < 0 ? tint : [1.0, 0.32, 0.05];   // the yellow hand turns orange towards the wrist
      const sharp = mat(tint, core, 2.6 * T.size, T.sharp, warm), halo = mat(tint, tint.map((c) => Math.min(1, c * 1.3)), 13 * T.size, T.halo * T.glow, warm);
      mats.push(sharp, halo);
      h.obj = new THREE.Group();
      for (const p of [...h.parts, forearm(h.parts[0], rot, nrm, side, far, h.len)]) {
        const P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), F = new Float32Array(p.count);
        for (let i = 0; i < p.count; i++) {
          if (p.done) { P.set(p.P); N.set(p.N); F.set(p.F); break; }
          v.fromArray(p.P, i * 3).applyMatrix4(rot); v.toArray(P, i * 3);
          const reach = (-side * v.x - far) / h.len;           // 0 at the wrist end, 1 at the fingertip
          F[i] = 0.55 + 0.45 * clamp(reach / 0.35);
          v.fromArray(p.N, i * 3).applyMatrix3(nrm).normalize(); v.toArray(N, i * 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
        geo.setAttribute("aNormal", new THREE.BufferAttribute(N, 3));
        geo.setAttribute("aSeed", new THREE.BufferAttribute(p.S, 1));
        geo.setAttribute("aFade", new THREE.BufferAttribute(F, 1));
        for (const m of [halo, sharp]) { const pts = new THREE.Points(geo, m); pts.frustumCulled = false; h.obj.add(pts); }
      }
      world.add(h.obj);
    });
    span = Math.max(hands[0].len, hands[1].len);
    sparkBuild();
  }

  // The model stops at the wrist. Continue it as a forearm of dust that thins out towards the screen edge: points
  // taken near the wrist are pushed outwards (away from the other hand), spread wider, and fade with distance.
  function forearm(p, rot, nrm, side, far, len) {
    const n = Math.round((phone ? 5000 : 14000) * T.dust), P = new Float32Array(n * 3), N = new Float32Array(n * 3);
    const F = new Float32Array(n), S = new Float32Array(n), v = new THREE.Vector3(), w = new THREE.Vector3();
    let x = 777 + side; const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
    const near = [];
    for (let i = 0; i < p.count; i++) { v.fromArray(p.P, i * 3).applyMatrix4(rot); if ((-side * v.x - far) / len < 0.1) near.push(i); }
    for (let i = 0; i < n; i++) {
      const j = near[Math.floor(rnd() * near.length)];
      v.fromArray(p.P, j * 3).applyMatrix4(rot); w.fromArray(p.N, j * 3).applyMatrix3(nrm).normalize();
      const d = rnd() ** 1.3, out = d * len * 0.6, spread = 1 + d * 0.5;
      // pull towards the wrist's centre line a little less as we go out, so the arm flares slightly
      P[i * 3] = v.x + side * out; P[i * 3 + 1] = v.y * spread - d * len * 0.08; P[i * 3 + 2] = v.z * spread;
      P[i * 3] += (rnd() - 0.5) * len * 0.03 * d; P[i * 3 + 1] += (rnd() - 0.5) * len * 0.05 * d;
      w.toArray(N, i * 3); F[i] = 0.5 * (1 - d) ** 2.2 * (rnd() < 0.15 ? 1.6 : 1); S[i] = rnd();
    }
    return { P, N, F, S, count: n, done: true };
  }

  // ---------- the spark: a thin stream of particles between the fingertips ----------
  let spark = null;
  function sparkBuild() {
    const n = phone ? 160 : 360, P = new Float32Array(n * 3), N = new Float32Array(n * 3), S = new Float32Array(n), F = new Float32Array(n);
    for (let i = 0; i < n; i++) { S[i] = Math.random(); F[i] = 1; N[i * 3 + 2] = 1; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
    geo.setAttribute("aNormal", new THREE.BufferAttribute(N, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(S, 1));
    geo.setAttribute("aFade", new THREE.BufferAttribute(F, 1));
    const m = mat([1, 0.9, 0.75], [1, 1, 1], 1.8 * T.size, 0.5); mats.push(m);
    spark = new THREE.Points(geo, m); spark.frustumCulled = false; scene.add(spark);
  }
  function sparkMove(t, a, b) {
    const P = spark.geometry.attributes.position.array, S = spark.geometry.attributes.aSeed.array, n = S.length;
    for (let i = 0; i < n; i++) {
      const s = S[i], u = (s + t * 0.06 * (0.5 + s)) % 1, w = Math.sin(u * Math.PI);
      P[i * 3] = a.x + (b.x - a.x) * u;
      P[i * 3 + 1] = a.y + (b.y - a.y) * u + Math.sin(s * 40 + t) * 0.06 * w * span * 0.05;
      P[i * 3 + 2] = 0;
    }
    spark.geometry.attributes.position.needsUpdate = true;
    spark.material.uniforms.uOpacity.value = 0.35;
  }

  // ---------- layout and drawing ----------
  let W = 0, H = 0, dpr = 1, raf = 0, lay = null;
  const t0 = performance.now();
  const layout = () => {
    const wide = W > H * 1.05;
    // s = screen length of one hand, (cx, cy) = the middle of the gap between the fingertips
    const s = wide ? Math.min(W * 0.36, H * 0.75) : Math.min(W * 0.42, H * 0.3);
    return { s, cx: W / 2, cy: H * (wide ? 0.62 : 0.6), roll: wide ? 0 : -0.22 };
  };
  function size() {
    dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight;
    if (!W || !H) return;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    lay = layout();
    cv.style.background = `url(${nebula(W, H, lay.cy / H)}) center / 100% 100% no-repeat`;
  }
  function draw(now) {
    raf = 0;
    const op = parseFloat(stage.style.opacity || "1");
    if (stage.parentElement.hidden || op < 0.01 || !hands) return;
    if (cv.clientWidth !== W || cv.clientHeight !== H || !lay) size();
    if (!lay) return;
    const t = (now - t0) / 1000, tq = clamp(1 - op), { s, cx, cy, roll } = lay;
    const k = s / span;                                       // pixels per world unit
    const [A, B] = hands[0].side < 0 ? hands : [hands[1], hands[0]];
    // gap between fingertips in pixels, shrinking a little as the page starts to scroll
    const gapPx = s * (T.gap * (1 - 0.6 * tq)) + (reduce ? 0 : Math.sin(t * 0.7) * s * 0.004);
    const mid = A.tip.clone().add(B.tip).multiplyScalar(0.5);
    const dx = (B.tip.x - A.tip.x) * k, need = gapPx;           // move each hand so the gap is gapPx
    const shift = (need - dx) / 2 / k;
    // each hand turns a little around its own fingertip (God's hand rises from the lower right), then slides sideways
    place(A, T.tiltL, -shift, reduce ? 0 : Math.sin(t * 0.5) * 0.004 * span);
    place(B, T.tiltR, shift, reduce ? 0 : Math.sin(t * 0.5 + 1) * 0.004 * span);
    // camera: world point `mid` lands at (cx, cy), `k` pixels per unit, rolled on portrait screens
    cam.left = -cx / k; cam.right = (W - cx) / k; cam.top = cy / k; cam.bottom = -(H - cy) / k;
    cam.position.set(mid.x, mid.y, 50); cam.rotation.set(0, 0, roll); cam.updateProjectionMatrix();
    // points per screen pixel differ between phone and desktop: keep the same brightness for the same look
    const dens = clamp((s / 460) ** 2 * (150000 / total), 0.4, 1.5) * (phone ? 0.6 : 1);
    for (const m of mats) { m.uniforms.uDpr.value = dpr; m.uniforms.uTime.value = t; m.uniforms.uOpacity.value = dens; }
    world.updateMatrixWorld(true);
    const a = A.obj.localToWorld(A.tip.clone()), b = B.obj.localToWorld(B.tip.clone());
    sparkMove(t, a, b);
    renderer.render(scene, cam);
    if (!reduce) raf = requestAnimationFrame(draw);
  }
  function place(h, roll, dx, dy) {
    h.obj.rotation.z = roll;
    const c = Math.cos(roll), sn = Math.sin(roll), x = h.tip.x, y = h.tip.y;
    h.obj.position.set(x - (c * x - sn * y) + dx, y - (sn * x + c * y) + dy, 0);
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };
  T.rebuild = () => { if (hands) { scene.remove(spark); build(); wake(); } };
  addEventListener("scroll", wake, { passive: true });
  // iOS fires "resize" while its toolbar slides away during scroll: rebuild only when the canvas really changed size.
  addEventListener("resize", () => { if (cv.clientWidth !== W || cv.clientHeight !== H) size(); wake(); });
}
