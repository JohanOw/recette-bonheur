// Opening: two hands of light reach for each other (left cool blue, right warm gold), with a faint nebula behind.
// Each hand is a small 3D model built from a skeleton (forearm, wrist, palm, four fingers with three phalanges, thumb).
// Every bone is a rounded tube with an elliptic cross-section. Fine points are scattered on the skin (points hidden
// inside another tube are dropped), lit with a key light and a rim light, projected with a gentle perspective and
// rendered once per resize into a glowing sprite. Each frame only composites the sprites, a few twinkles and the spark.
(() => {
  const cv = document.getElementById("hands"); if (!cv) return;
  const c = cv.getContext("2d"), stage = cv.parentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const nrm = (a) => mul(a, 1 / len(a));
  const canvas = (w, h) => { const k = document.createElement("canvas"); k.width = Math.max(1, w); k.height = Math.max(1, h); return k; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ---------- 3D model ----------
  // Local frame of a right hand: x from the wrist towards the fingers, y across the knuckles (thumb side), z out of the
  // back of the hand. Unit = hand length (wrist crease to the tip of the middle finger).
  const tube = (a, b, ra, rb, u0, arm) => {       // ra, rb = [width radius, thickness radius] at a and at b
    const d = sub(b, a), L = len(d), w = mul(d, 1 / L);
    let u = u0 ? sub(u0, mul(w, dot(u0, w))) : cross([0, 0, 1], w);
    if (len(u) < 1e-3) u = cross([0, 1, 0], w);
    u = nrm(u);
    const rm = Math.max(ra[0], ra[1], rb[0], rb[1]);
    return { a, b, L, w, u, v: cross(w, u), ra, rb, arm, mid: mul(add(a, b), 0.5), R: L / 2 + rm * 1.3 };
  };
  const ell = (T, p) => {                         // < 1 inside the tube, 1 on its skin
    const q = sub(p, T.a); let t = dot(q, T.w) / T.L, ax = 0;
    if (t < 0) { ax = t * T.L; t = 0; } else if (t > 1) { ax = (t - 1) * T.L; t = 1; }
    const ru = T.ra[0] + (T.rb[0] - T.ra[0]) * t, rv = T.ra[1] + (T.rb[1] - T.ra[1]) * t, rw = (ru + rv) / 2;
    const qu = dot(q, T.u) / ru, qv = dot(q, T.v) / rv, qa = ax / rw;
    return qu * qu + qv * qv + qa * qa;
  };
  // Knuckle position (x, y), phalanx lengths and radii (knuckle, two joints, tip). Middle is the longest finger,
  // ring a little longer than index, little finger about 76% of the middle one.
  const FING = [
    { x: 0.515, y: 0.15, l: [0.205, 0.125, 0.1], r: [0.05, 0.045, 0.039, 0.033] },     // index
    { x: 0.53, y: 0.05, l: [0.225, 0.14, 0.105], r: [0.052, 0.047, 0.041, 0.034] },    // middle
    { x: 0.515, y: -0.05, l: [0.21, 0.135, 0.1], r: [0.048, 0.044, 0.038, 0.032] },    // ring
    { x: 0.47, y: -0.14, l: [0.165, 0.1, 0.09], r: [0.042, 0.038, 0.033, 0.028] },     // little
  ];
  const DH = 26000, DA = 5200;                    // points per unit of skin area: hand, forearm
  const build = (P) => {
    // Pose frame: F = where the fingers point, Yw = across the knuckles, D = back of the hand (world: x right, y up, z to the viewer).
    const F = nrm(P.F), Yw = nrm(sub(P.Y, mul(F, dot(P.Y, F)))), D = cross(F, Yw);
    const M = P.mirror ? -1 : 1;                  // a left hand is a mirrored right hand
    const world = (a) => add(add(mul(F, a[0]), mul(Yw, a[1] * M)), mul(D, a[2]));
    const T = [], tips = [], arm = nrm(P.arm), armL = [dot(arm, F), dot(arm, Yw) * M, dot(arm, D)];
    const wr = [-0.1, 0, 0];
    T.push(tube([0.1, 0, -0.01], wr, [0.15, 0.07], [0.13, 0.075]));                        // wrist
    T.push(tube(wr, add(wr, mul(armL, 1.9)), [0.13, 0.08], [0.2, 0.14], null, true));       // forearm
    T.push(tube([0.07, 0, -0.012], [0.4, 0, -0.012], [0.17, 0.075], [0.19, 0.07]));        // palm
    T.push(tube([0.05, 0.06, -0.04], [0.24, 0.13, -0.05], [0.075, 0.07], [0.06, 0.055]));  // ball of the thumb
    T.push(tube([0.06, -0.1, -0.02], [0.36, -0.15, -0.02], [0.065, 0.06], [0.05, 0.05]));  // outer edge of the palm
    FING.forEach((f, i) => {
      const { s, f: fl } = P.fing[i], u0 = [-Math.sin(s), Math.cos(s), 0];
      let p = [f.x, f.y, 0], phi = 0;
      T.push(tube([0.06, f.y * 0.45, 0], p, [0.06, 0.055], [0.056, 0.05]));                 // metacarpal
      for (let k = 0; k < 3; k++) {
        phi += fl[k];
        const d = [Math.cos(phi) * Math.cos(s), Math.cos(phi) * Math.sin(s), -Math.sin(phi)];
        const q = add(p, mul(d, f.l[k]));
        // Each phalanx is slightly narrower in its middle than at the joints (two tubes meeting at a waist).
        const m = mul(add(p, q), 0.5), rm = (f.r[k] + f.r[k + 1]) / 2 * (k === 2 ? 0.97 : 0.9);
        T.push(tube(p, m, [f.r[k] * 1.06, f.r[k] * 0.94], [rm * 1.06, rm * 0.92], u0));
        T.push(tube(m, q, [rm * 1.06, rm * 0.92], [f.r[k + 1] * 1.06, f.r[k + 1] * 0.94], u0));
        p = q; if (k === 2) tips.push(add(q, mul(d, f.r[3] * 0.9)));
      }
    });
    let p = [0.05, 0.1, -0.035];
    const tl = [0.2, 0.15, 0.12], tr = [0.068, 0.058, 0.05, 0.036];
    P.thumb.forEach((dir, k) => {
      const q = add(p, mul(nrm(dir), tl[k]));
      T.push(tube(p, q, [tr[k], tr[k] * 0.92], [tr[k + 1], tr[k + 1] * 0.92]));
      p = q;
    });
    // Scatter points on the skin of every tube, drop those inside another tube, add a few inside for volume.
    const pts = [];
    let occ = 0;                                  // how buried the point is among other tubes (crevices get darker)
    const inside = (p, self) => {
      occ = 0;
      for (const o of T) {
        if (o === self || len(sub(p, o.mid)) > o.R * 1.6) continue;
        const e = ell(o, p); if (e < 0.97) return true;
        if (e < 3) occ += (3 - e) / 2;
      }
      return false;
    };
    for (const B of T) {
      const rA = (B.ra[0] + B.ra[1]) / 2, rB = (B.rb[0] + B.rb[1]) / 2;
      const body = Math.PI * (rA + rB) * B.L, cA = 2 * Math.PI * rA * rA, cB = 2 * Math.PI * rB * rB;
      const A = body + cA + cB, dens = B.arm ? DA : DH, n = Math.round(A * dens);
      for (let i = 0; i < n; i++) {
        const r = rnd() * A, th = rnd() * 6.2832, cs = Math.cos(th), sn = Math.sin(th);
        let p, nl, t;
        if (r < body) {
          t = rnd();
          const ru = B.ra[0] + (B.rb[0] - B.ra[0]) * t, rv = B.ra[1] + (B.rb[1] - B.ra[1]) * t;
          p = add(add(B.a, mul(B.w, B.L * t)), add(mul(B.u, ru * cs), mul(B.v, rv * sn)));
          nl = nrm(add(mul(B.u, cs / ru), mul(B.v, sn / rv)));
        } else {                                  // rounded end (half ellipsoid)
          const atB = r >= body + cA, e = atB ? B.b : B.a, rr = atB ? B.rb : B.ra, rw = (rr[0] + rr[1]) / 2;
          const z = rnd() * (atB ? 1 : -1), q = Math.sqrt(1 - z * z);
          p = add(e, add(add(mul(B.u, rr[0] * q * cs), mul(B.v, rr[1] * q * sn)), mul(B.w, rw * z)));
          nl = nrm(add(add(mul(B.u, q * cs / rr[0]), mul(B.v, q * sn / rr[1])), mul(B.w, z / rw)));
          t = atB ? 1 : 0;
        }
        if (inside(p, B)) continue;
        pts.push({ p, n: nl, e: 1 / dens, fade: B.arm ? 0.8 * (1 - t) ** 2.4 : 1, ao: 1 / (1 + 0.8 * occ) });
      }
      for (let i = 0, m = Math.round(n * 0.05); i < m; i++) {
        const t = rnd(), th = rnd() * 6.2832, rho = Math.sqrt(rnd());
        const ru = B.ra[0] + (B.rb[0] - B.ra[0]) * t, rv = B.ra[1] + (B.rb[1] - B.ra[1]) * t;
        const p = add(add(B.a, mul(B.w, B.L * t)), add(mul(B.u, ru * rho * Math.cos(th)), mul(B.v, rv * rho * Math.sin(th))));
        pts.push({ p, n: null, e: 1 / dens, fade: B.arm ? 0.8 * (1 - t) ** 2.4 : 1, ao: 1 });
      }
    }
    // Light and project (gentle perspective) every point, relative to the index fingertip.
    const Lk = nrm(P.light), cam = 5;
    const proj = (w) => { const k = cam / (cam - w[2]); return [w[0] * k, -w[1] * k]; };
    const tip = proj(world(tips[0]));
    const tipW = tips[0];
    const n = pts.length, X = new Float32Array(n), Y = new Float32Array(n), E = new Float32Array(n), front = [];
    for (let i = 0; i < n; i++) {
      const o = pts[i], w = world(o.p), s = proj(w);
      let b;
      if (!o.n) b = 0.2;
      else {
        const wn = world(o.n), nz = wn[2];
        const lam = Math.max(0, dot(wn, Lk)), rim = (1 - Math.abs(nz)) ** 3;
        b = (0.06 + 0.9 * lam ** 1.4) * o.ao + 0.5 * rim;
        if (nz < 0) b *= 0.3;
        else if (nz > 0.25 && o.fade > 0.7 && rnd() < 0.006) front.push(i);
      }
      const dt = len(sub(o.p, tipW));
      b *= o.fade * (0.45 + 1.1 * rnd()) * (1 + 0.9 * Math.exp(-dt * dt / 0.003));
      X[i] = s[0] - tip[0]; Y[i] = s[1] - tip[1]; E[i] = b * o.e;
    }
    return { X, Y, E, tw: front.map((i) => [X[i], Y[i], rnd() * 6.28, 0.6 + rnd() * 1.6]) };
  };

  // Left hand (cool): relaxed, reaching right and a little down, fingers gently drooping, index the most forward.
  const LEFT = build({
    mirror: true, F: [1, -0.2, 0], Y: [0.1, -0.8, -0.6], arm: [-1, 0.1, -0.1], light: [0.5, 0.6, 0.6],
    fing: [{ s: 0.1, f: [0.12, 0.18, 0.1] }, { s: 0, f: [0.28, 0.35, 0.2] }, { s: -0.09, f: [0.38, 0.45, 0.25] }, { s: -0.2, f: [0.48, 0.5, 0.3] }],
    thumb: [[0.6, 0.5, -0.6], [0.8, 0.2, -0.55], [0.9, 0, -0.45]],
  });
  // Right hand (warm): rising from the lower right, index stretched up-left, other fingers more curled, thumb open.
  const RIGHT = build({
    mirror: false, F: [-1, 0.5, 0], Y: [0.32, 0.75, 0.57], arm: [0.6, -0.8, -0.1], light: [-0.5, 0.6, 0.6],
    fing: [{ s: 0.07, f: [0.05, 0.1, 0.06] }, { s: -0.02, f: [0.36, 0.55, 0.35] }, { s: -0.12, f: [0.5, 0.68, 0.4] }, { s: -0.24, f: [0.6, 0.75, 0.45] }],
    thumb: [[0.7, 0.55, -0.45], [0.85, 0.4, -0.35], [0.9, 0.3, -0.3]],
  });
  LEFT.tint = [0.32, 0.6, 1.1]; LEFT.rgb = "200,230,255"; LEFT.side = -1;
  RIGHT.tint = [2.1, 1.45, 0.6]; RIGHT.rgb = "255,228,180"; RIGHT.side = 1;

  // ---------- rendering ----------
  let W = 0, H = 0, dpr = 1, raf = 0, t0 = performance.now(), lay = null, neb = null;
  const half = (src) => {
    const d = canvas(src.width >> 1, src.height >> 1);
    d.getContext("2d").drawImage(src, 0, 0, d.width, d.height); return d;
  };
  const K = 1.7;                                  // exposure
  const bake = (h, tipX, tipY, s, rot) => {
    // Turn the hand around its index fingertip (portrait screens use a steeper diagonal), then scale it.
    const S = s * dpr, pad = Math.round(0.3 * S), n = h.X.length, cs = Math.cos(rot), sn = Math.sin(rot);
    const PX = new Float32Array(n), PY = new Float32Array(n);
    for (let i = 0; i < n; i++) { PX[i] = (tipX + (h.X[i] * cs - h.Y[i] * sn) * s) * dpr; PY[i] = (tipY + (h.X[i] * sn + h.Y[i] * cs) * s) * dpr; }
    h.twr = h.tw.map(([x, y, ph, sp]) => [(x * cs - y * sn) * S, (x * sn + y * cs) * S, ph, sp]);
    const lim = [-0.15 * S, -0.15 * S, W * dpr + 0.15 * S, H * dpr + 0.15 * S];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) {
      const x = PX[i], y = PY[i];
      if (x < lim[0] || y < lim[1] || x > lim[2] || y > lim[3]) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const ox = Math.floor(x0) - pad, oy = Math.floor(y0) - pad;
    const w = Math.ceil(x1) - ox + pad, hh = Math.ceil(y1) - oy + pad;
    const buf = new Float32Array(w * hh), g = K * S * S;
    for (let i = 0; i < n; i++) {
      const x = PX[i] - ox - 0.5, y = PY[i] - oy - 0.5;
      const ix = Math.floor(x), iy = Math.floor(y);
      if (ix < 0 || iy < 0 || ix >= w - 1 || iy >= hh - 1) continue;
      const fx = x - ix, fy = y - iy, e = h.E[i] * g, j = iy * w + ix;
      buf[j] += e * (1 - fx) * (1 - fy); buf[j + 1] += e * fx * (1 - fy);
      buf[j + w] += e * (1 - fx) * fy; buf[j + w + 1] += e * fx * fy;
    }
    const img = new ImageData(w, hh), d = img.data, [tr, tg, tb] = h.tint;
    for (let i = 0; i < w * hh; i++) {
      const v = buf[i]; if (v < 0.003) continue;
      const r = 1 - Math.exp(-v * tr), gg = 1 - Math.exp(-v * tg), b = 1 - Math.exp(-v * tb), a = Math.max(r, gg, b), j = i * 4;
      d[j] = r / a * 255; d[j + 1] = gg / a * 255; d[j + 2] = b / a * 255; d[j + 3] = a * 255;
    }
    const sharp = canvas(w, hh); sharp.getContext("2d").putImageData(img, 0, 0);
    const out = canvas(w, hh), oc = out.getContext("2d");
    oc.globalCompositeOperation = "lighter";
    let lv = sharp;
    [0.3, 0.4, 0.5, 0.55, 0.45].forEach((a) => {     // bloom: halved copies stretched back up
      if (lv.width < 4 || lv.height < 4) return;
      lv = half(lv); oc.globalAlpha = a; oc.drawImage(lv, 0, 0, w, hh);
    });
    oc.globalAlpha = 1; oc.drawImage(sharp, 0, 0);
    h.spr = out; h.ox = ox; h.oy = oy;
  };
  // Value noise and fbm for the nebula.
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
  const nebula = (cyN) => {
    const nw = 150, nh = Math.max(1, Math.round(nw * H / W)), k = canvas(nw, nh), img = new ImageData(nw, nh), d = img.data;
    const sc = 3.4 / nw;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const X = x * sc, Y = y * sc, wx = fbm(X + 3.1, Y + 1.7), wy = fbm(X - 2.3, Y + 5.2);
      const n = fbm(X + 1.7 * wx, Y + 1.7 * wy);
      const dens = clamp((n - 0.4) * 2.4) ** 2;
      const fil = (1 - Math.abs(2 * fbm(X * 2.3 + wx * 2, Y * 2.3 + wy) - 1)) ** 8;
      const xn = x / nw, yn = y / nh;
      const wl = clamp((0.62 - xn) / 0.5) ** 1.2 * (0.25 + 0.75 * Math.exp(-(((yn - cyN) / 0.3) ** 2)));
      const wr = clamp((xn - 0.38) / 0.5) ** 1.2 * (0.25 + 0.75 * Math.exp(-(((yn - cyN + 0.18) / 0.32) ** 2)));
      const q = dens + fil * 0.45 * Math.sqrt(dens);
      const r = q * (wl * 0.1 + wr * 0.62), g = q * (wl * 0.3 + wr * 0.28), b = q * (wl * 0.85 + wr * 0.09);
      const a = Math.min(1, Math.max(r, g, b)), j = (y * nw + x) * 4;
      if (a <= 0) continue;
      d[j] = r / a * 255; d[j + 1] = g / a * 255; d[j + 2] = b / a * 255; d[j + 3] = a * 255;
    }
    k.getContext("2d").putImageData(img, 0, 0); return k;
  };
  const layout = () => {
    const wide = W > H * 1.05;
    const s = wide ? Math.min(H * 0.42, W * 0.27) : Math.min(W * 0.58, H * 0.3);
    return { s, cx: W / 2, cy: H * (wide ? 0.7 : 0.6), g0: s * 0.05, rot: wide ? 0 : 0.22 };
  };
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (!W || !H) return;
    lay = layout();
    bake(LEFT, lay.cx - lay.g0, lay.cy - lay.s * 0.02, lay.s, lay.rot);
    bake(RIGHT, lay.cx + lay.g0, lay.cy + lay.s * 0.02, lay.s, lay.rot);
    neb = nebula(lay.cy / H);
  };
  const draw = (now) => {
    raf = 0;
    const op = parseFloat(stage.style.opacity || "1");
    if (stage.parentElement.hidden || op < 0.01) return;      // asleep until the intro shows again
    if (cv.clientWidth !== W || cv.clientHeight !== H || !lay) size();
    if (!lay) return;
    const t = (now - t0) / 1000, tq = clamp(1 - op), { s, cx, cy, g0 } = lay;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.75; c.drawImage(neb, 0, 0, cv.width, cv.height);
    // The hands come closer while the page starts to scroll.
    const g = s * (0.05 - 0.04 * tq) + (reduce ? 0 : Math.sin(t * 0.7) * s * 0.006);
    for (const h of [LEFT, RIGHT]) {
      const dx = -h.side * (g0 - g) * dpr, dy = reduce ? 0 : Math.sin(t * 0.5 + h.side) * s * 0.004 * dpr;
      c.globalAlpha = reduce ? 1 : 0.9 + 0.1 * Math.sin(t * 0.9 + h.side * 1.3);
      c.drawImage(h.spr, h.ox + dx, h.oy + dy);
      // Twinkles: a few points of the skin flare up for a moment.
      if (!reduce) {
        c.fillStyle = `rgb(${h.rgb})`;
        const tx = (cx + h.side * g0) * dpr + dx, ty = (cy + h.side * s * 0.02) * dpr + dy, r = dpr * 0.9;
        for (const [x, y, ph, sp] of h.twr) {
          const a = (0.5 + 0.5 * Math.sin(t * sp + ph)) ** 8; if (a < 0.03) continue;
          c.globalAlpha = a; c.fillRect(tx + x - r, ty + y - r, 2 * r, 2 * r);
        }
      }
    }
    // The spark between the fingertips.
    const pulse = reduce ? 0.6 : 0.5 + 0.5 * Math.sin(t * 2.1);
    const sx = cx * dpr, sy = cy * dpr, rr = s * dpr * (0.06 + 0.02 * pulse + 0.1 * tq);
    const gr = c.createRadialGradient(sx, sy, 0, sx, sy, rr);
    gr.addColorStop(0, `rgba(255,246,230,${(0.45 + 0.25 * pulse).toFixed(3)})`);
    gr.addColorStop(0.35, "rgba(255,236,210,0.12)"); gr.addColorStop(1, "rgba(255,236,210,0)");
    c.globalAlpha = 1; c.fillStyle = gr; c.fillRect(sx - rr, sy - rr, 2 * rr, 2 * rr);
    c.globalCompositeOperation = "source-over";
    if (!reduce) raf = requestAnimationFrame(draw);
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", () => { size(); wake(); });
  size(); wake();
})();
