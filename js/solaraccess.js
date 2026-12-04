// solaraccess.js — what the surroundings do to the sunlight on one building, for the building panel. The energy model
// keeps js/solar.js; nothing here feeds back into it.
//
// Per facade and for the roof:
//  - Shading: the unshaded share of the beam per month and hour is js/solar.js computeShading (reused as it is). Added
//    here: the horizon of the surroundings seen from each facade, and which neighbour blocks how much of the beam and of
//    the sky.
//  - Reflected light, one bounce: rays over the whole field of view of sample points on the facade hit the sky, the
//    ground, a wall or a roof (neighbours as prisms, as in the shading). Ground, walls and roofs reflect diffusely
//    (Lambert) what reaches them: the beam where they are sunlit and the sky diffuse by their own sky view. Reflectance
//    0.2 for all of them, the EnergyPlus default for the ground and for shading surfaces. No second bounce, no specular
//    reflection from glass. The energy model counts instead a fixed ground term, 0.2 × GHI × 0.5 on every wall.
//  - Effective irradiance for PV: beam and circumsolar with the incidence-angle modifier of Martin & Ruiz (2001,
//    a_r 0.16), sky diffuse and reflected light with its isotropic integral (0.951 for vertical and for horizontal planes).
//  - Equivalent PV area: Σ area × effective irradiance ÷ the unshaded horizontal irradiation (GHI) of the weather year.
//
// Time base as js/solar.js: month-hour tables have 12 × 24 entries, hour in UTC, the sun at the middle of the hour on the
// middle day of the month. Energies are Wh/m² summed over the days of the month (kWh/m²·a after summing ÷ 1000).
import { sunPosition, sunTable } from './solar.js';
import { convexHull } from './geo.js';

const D2R = Math.PI / 180;
const MID = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const RHO = 0.2;
export const A_R = 0.16;
// beam modifier for cos θ = c; diffuse modifier of a plane tilted by β (degrees); both for a given a_r
export const iamBeamAr = (c, ar) => (c <= 0 ? 0 : (1 - Math.exp(-c / ar)) / (1 - Math.exp(-1 / ar)));
export const iamDiffAr = (beta, ar) => { const b = beta * D2R, X = Math.sin(b) + (Math.PI - b - Math.sin(b)) / (1 + Math.cos(b)); return 1 - Math.exp(-(1 / ar) * ((4 / (3 * Math.PI)) * X + (0.5 * ar - 0.154) * X * X)); };
export const iamBeam = (c) => iamBeamAr(c, A_R);
// Martin & Ruiz diffuse: X = sinβ + (π − β − sinβ)/(1 + cosβ) is π/2 for β = 90° and for β = 0°
export const IAM_DIFF = (() => { const X = Math.PI / 2; return 1 - Math.exp(-(1 / A_R) * ((4 / (3 * Math.PI)) * X + (0.5 * A_R - 0.154) * X * X)); })();
export const HORIZON_PHI = Array.from({ length: 36 }, (_, i) => -87.5 + 5 * i);   // relative azimuths of the horizon profile

const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function inRing(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const inPrism = (P, x, y) => inRing(x, y, P.outer) && !P.holes.some((h) => inRing(x, y, h));

// ---------- obstacles: prism walls on a uniform grid ----------
function scene(model) {
  const P = [], E = [];
  const add = (ring, h, k) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if (a[0] !== b[0] || a[1] !== b[1]) E.push([a[0], a[1], b[0], b[1], h, k]);
    }
  };
  for (const n of model.neighbors || []) {
    const k = P.length;
    P.push({ id: n.id, h: n.height, outer: n.outer, holes: n.holes || [] });
    add(n.outer, n.height, k); for (const hl of n.holes || []) add(hl, n.height, k);
  }
  const own = P.length, ownH = model.height + (model.roof?.ridgeHeight || 0) * 0.5;
  P.push({ id: null, own: true, h: ownH, outer: model.outer, holes: model.holes || [] });
  add(model.outer, ownH, own); for (const hl of model.holes || []) add(hl, ownH, own);
  const n = E.length, G = 8;
  const S = { P, own, ownH, n, G, ax: new Float64Array(n), ay: new Float64Array(n), fx: new Float64Array(n), fy: new Float64Array(n),
    eh: new Float32Array(n), ek: new Int32Array(n), stamp: new Int32Array(n), ray: 0, hmax: 0 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  E.forEach(([ax, ay, bx, by, h, k], i) => {
    S.ax[i] = ax; S.ay[i] = ay; S.fx[i] = bx - ax; S.fy[i] = by - ay; S.eh[i] = h; S.ek[i] = k; S.hmax = Math.max(S.hmax, h);
    x0 = Math.min(x0, ax, bx); x1 = Math.max(x1, ax, bx); y0 = Math.min(y0, ay, by); y1 = Math.max(y1, ay, by);
  });
  S.x0 = x0 - 1; S.y0 = y0 - 1;
  S.nx = Math.max(1, Math.ceil((x1 + 1 - S.x0) / G)); S.ny = Math.max(1, Math.ceil((y1 + 1 - S.y0) / G));
  S.cells = new Array(S.nx * S.ny);
  for (let i = 0; i < n; i++) {
    const ax = S.ax[i], ay = S.ay[i], bx = ax + S.fx[i], by = ay + S.fy[i];
    const L = Math.hypot(S.fx[i], S.fy[i]), steps = Math.max(1, Math.ceil(L / (G / 4)));
    let last = -1;
    for (let j = 0; j <= steps; j++) {   // cells along the edge, and the 3 × 3 around each: no crossing can slip past
      const x = ax + ((bx - ax) * j) / steps, y = ay + ((by - ay) * j) / steps;
      const cx = Math.floor((x - S.x0) / G), cy = Math.floor((y - S.y0) / G), c = cy * S.nx + cx;
      if (c === last) continue;
      last = c;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const X = cx + ox, Y = cy + oy;
        if (X < 0 || Y < 0 || X >= S.nx || Y >= S.ny) continue;
        const cc = Y * S.nx + X, L2 = (S.cells[cc] ||= []);
        if (L2[L2.length - 1] !== i) L2.push(i);
      }
    }
  }
  return S;
}

// Visits the walls crossed by the ray p + s·d (|d| = 1, 0.05 < s ≤ smax) cell by cell from p; stops once the next cell
// starts beyond q.best, which onEdge lowers to the nearest hit it accepts.
function trace(S, px, py, dx, dy, smax, q, onEdge) {
  const { x0, y0, G, nx, ny, cells, stamp, ax, ay, fx, fy } = S;
  const id = ++S.ray;
  let cx = Math.floor((px - x0) / G), cy = Math.floor((py - y0) / G);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  const tdx = adx > 1e-12 ? G / adx : Infinity, tdy = ady > 1e-12 ? G / ady : Infinity;
  let tx = adx > 1e-12 ? ((cx + (dx > 0 ? 1 : 0)) * G + x0 - px) / dx : Infinity;
  let ty = ady > 1e-12 ? ((cy + (dy > 0 ? 1 : 0)) * G + y0 - py) / dy : Infinity;
  let t = 0;
  while (t <= smax && t < q.best) {
    if (cx >= 0 && cy >= 0 && cx < nx && cy < ny) {
      const L = cells[cy * nx + cx];
      if (L) for (let j = 0; j < L.length; j++) {
        const e = L[j];
        if (stamp[e] === id) continue;
        stamp[e] = id;
        const den = dx * fy[e] - dy * fx[e];
        if (den > -1e-12 && den < 1e-12) continue;
        const wx = ax[e] - px, wy = ay[e] - py;
        const s = (wx * fy[e] - wy * fx[e]) / den;
        if (s <= 0.05 || s > smax) continue;
        const u = (wx * dy - wy * dx) / den;
        if (u < 0 || u > 1) continue;
        onEdge(e, s, u);
      }
    } else if ((cx < 0 && sx < 0) || (cx >= nx && sx > 0) || (cy < 0 && sy < 0) || (cy >= ny && sy > 0)) break;
    if (tx < ty) { t = tx; tx += tdx; cx += sx; } else { t = ty; ty += tdy; cy += sy; }
  }
}

// nearest wall taller than a rising ray z + s·tan: toward the sun (shadow) or into the upper half of the view
// skip: a prism to ignore (the building itself, for points on its roof, which lie inside its prism)
function firstUp(S, px, py, pz, dx, dy, tan, skip = -1) {
  const smax = (S.hmax - pz) / tan;
  if (!(smax > 0.05)) return null;
  const q = { best: Infinity, e: -1, s: 0 };
  trace(S, px, py, dx, dy, smax, q, (e, s) => { if (s < q.best && S.ek[e] !== skip && S.eh[e] > pz + s * tan) { q.best = s; q.e = e; q.s = s; } });
  return q.e < 0 ? null : q;
}
// what a descending ray (z − s·tan) meets first: a wall ('w'), a roof ('r') or the ground ('g')
function firstDown(S, px, py, pz, dx, dy, tan, skip = -1) {
  const sg = pz / tan;
  const q = { best: sg, e: -1, k: -1, type: 'g', s: sg };
  trace(S, px, py, dx, dy, sg, q, (e, s) => {
    if (s >= q.best || S.ek[e] === skip) return;
    if (S.eh[e] > pz - s * tan) { q.best = q.s = s; q.e = e; q.k = S.ek[e]; q.type = 'w'; return; }
    const sr = (pz - S.eh[e]) / tan, k = S.ek[e];
    if (sr < q.best && inPrism(S.P[k], px + sr * dx, py + sr * dy)) { q.best = q.s = sr; q.e = e; q.k = k; q.type = 'r'; }
  });
  return q;
}
// tan of the highest obstruction along a direction
function horizonTan(S, px, py, pz, dx, dy, skip = -1) {
  const top = S.hmax - pz;
  if (top <= 0) return 0;
  const q = { best: Infinity, t: 0 };
  trace(S, px, py, dx, dy, 1e9, q, (e, s) => { const d = S.eh[e] - pz; if (d > 0 && S.ek[e] !== skip && d / s > q.t) { q.t = d / s; q.best = top / q.t; } });
  return q.t;
}

// ---------- sun and weather per month-hour ----------
function monthHour(model, weather) {
  const lat = model.center.lat, lon = model.center.lon;
  const sun = [];
  for (let m = 0; m < 12; m++) for (let h = 0; h < 24; h++) {
    const s = sunPosition(MID[m], h + 0.5, lat, lon);
    sun.push(s.altitude > 0.5 ? { alt: s.altitude, az: s.azimuth, dx: Math.sin(s.azimuth * D2R), dy: Math.cos(s.azimuth * D2R), tan: Math.tan(s.altitude * D2R) } : null);
  }
  const { cosZ, az } = sunTable(lat, lon);
  const SBx = new Float64Array(288), SBy = new Float64Array(288), SBz = new Float64Array(288), SD = new Float64Array(288), SG = new Float64Array(288);
  const mod = new Uint8Array(365);
  { let d = 0; MDAYS.forEach((nd, m) => { for (let k = 0; k < nd; k++) mod[d++] = m; }); }
  for (let i = 0; i < 8760; i++) {
    const k = mod[Math.floor(i / 24)] * 24 + (i % 24), dni = weather.DNI[i], cz = cosZ[i];
    SD[k] += weather.DHI[i]; SG[k] += weather.GHI[i];
    if (cz > 0 && dni > 0) {
      const sz = Math.sqrt(1 - cz * cz);
      SBx[k] += dni * sz * Math.sin(az[i] * D2R); SBy[k] += dni * sz * Math.cos(az[i] * D2R); SBz[k] += dni * cz;
    }
  }
  return { sun, SBx, SBy, SBz, SD, SG, mod };
}

// ---------- reflecting patches (ground, roof, wall pieces) ----------
const GP = 8, WP = 8, ZP = 6;   // patch size: 8 m cells on the ground and roofs, 8 m × 6 m on walls
function patchOf(S, cache, hit, px, py, pz, dx, dy, tanSigned) {
  const x = px + hit.s * dx, y = py + hit.s * dy;
  let key, p;
  if (hit.type === 'g') key = `g${Math.floor(x / GP)},${Math.floor(y / GP)}`;
  else if (hit.type === 'r') key = `r${hit.k}:${Math.floor(x / GP)},${Math.floor(y / GP)}`;
  else {
    const e = hit.e, L = Math.hypot(S.fx[e], S.fy[e]), z = pz + hit.s * tanSigned;
    const u = ((x - S.ax[e]) * S.fx[e] + (y - S.ay[e]) * S.fy[e]) / (L * L);
    key = `w${e}:${Math.floor((u * L) / WP)},${Math.floor(z / ZP)}`;
  }
  p = cache.get(key);
  if (p) return p;
  if (hit.type === 'w') {
    const e = hit.e, L = Math.hypot(S.fx[e], S.fy[e]);
    let nx = S.fy[e] / L, ny = -S.fx[e] / L;
    if (nx * -dx + ny * -dy < 0) { nx = -nx; ny = -ny; }   // the side the ray came from
    p = { type: 'w', k: S.ek[e], x: x + 0.15 * nx, y: y + 0.15 * ny, z: Math.max(0.3, pz + hit.s * tanSigned), nx, ny };
  } else p = { type: hit.type, k: hit.type === 'r' ? hit.k : -1, x, y, z: hit.type === 'r' ? S.P[hit.k].h + 0.05 : 0.05 };
  cache.set(key, p);
  return p;
}
// month-hour irradiance on a patch (Wh/m²): beam where sunlit, sky diffuse by its sky view; no reflected light (one bounce)
function patchIrr(S, MH, p) {
  const E = new Float32Array(288);
  let svf;
  if (p.type === 'w') {
    let F = 0;
    const az0 = Math.atan2(p.nx, p.ny) / D2R;
    for (let phi = -80; phi <= 80; phi += 20) {
      const a = (az0 + phi) * D2R, eps = Math.atan(horizonTan(S, p.x, p.y, p.z, Math.sin(a), Math.cos(a)));
      F += Math.cos(phi * D2R) * (Math.PI / 4 - eps / 2 - Math.sin(2 * eps) / 4) * 20 * D2R;
    }
    svf = Math.min(1, F / (Math.PI / 2));
  } else {
    let F = 0;
    for (let j = 0; j < 16; j++) { const a = (j * 22.5 + 11.25) * D2R, t = horizonTan(S, p.x, p.y, p.z, Math.sin(a), Math.cos(a)); F += 1 / (1 + t * t); }
    svf = F / 16;
  }
  for (let k = 0; k < 288; k++) {
    const s = MH.sun[k];
    let beam = 0;
    if (s) {
      if (p.type === 'w') {
        const b = p.nx * MH.SBx[k] + p.ny * MH.SBy[k];
        if (b > 0 && p.nx * s.dx + p.ny * s.dy > 0 && !firstUp(S, p.x, p.y, p.z, s.dx, s.dy, s.tan)) beam = b;
      } else if (MH.SBz[k] > 0 && !firstUp(S, p.x, p.y, p.z, s.dx, s.dy, s.tan)) beam = MH.SBz[k];
    }
    E[k] = beam + MH.SD[k] * svf * (p.type === 'w' ? 0.5 : 1);
  }
  let a = 0; for (let k = 0; k < 288; k++) a += E[k];
  p.E = E; p.svf = svf; p.annual = a / 1000;
  return p;
}

// ---------- sample points ----------
function facadePoints(model, f) {
  const pts = [], nrm = [Math.sin(f.azimuth * D2R), Math.cos(f.azimuth * D2R)];
  const nz = Math.min(4, Math.max(1, model.floors || 1));
  for (const s of f.segments) {
    const zMin = s.exposed ? 0 : (s.neighborHeight ?? model.height);
    if (zMin >= model.height - 0.5) continue;
    const L = (s.t1 - s.t0) * f.length, nx = Math.max(1, Math.min(3, Math.round(L / 8)));
    for (let k = 0; k < nx; k++) {
      const t = s.t0 + ((k + 0.5) / nx) * (s.t1 - s.t0);
      const x = f.a[0] + t * (f.b[0] - f.a[0]) + nrm[0] * 0.15, y = f.a[1] + t * (f.b[1] - f.a[1]) + nrm[1] * 0.15;
      for (let j = 0; j < nz; j++) pts.push([x, y, zMin + ((j + 0.5) / nz) * (model.height - zMin)]);
    }
  }
  return pts;
}
// view bands: facade 12 azimuth bands × (6 up + 6 down) elevation bands; roof 24 × 6 up. Weights are view factors.
const band = (n, a, b) => Array.from({ length: n }, (_, i) => [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n]);
const FAC_PHI = band(12, -90, 90).map(([a, b]) => ({ c: (a + b) / 2, w: Math.sin(b * D2R) - Math.sin(a * D2R) }));
const FAC_EL = band(12, -90, 90).map(([a, b]) => { const A = a * D2R, B = b * D2R; return { c: (a + b) / 2, w: (B - A) / 2 + (Math.sin(2 * B) - Math.sin(2 * A)) / 4 }; });

// ---------- roof planes ----------
// As js/scene3d.js draws the roof: flat below 0.05 m of ridge height. A footprint without courtyards that fills at
// least 0.85 of its minimum-area rectangle gets, over that rectangle, a gable (shape 'gabled'; ridge along the axis whose
// ends carry most party wall, else the long axis) or an equal-pitch hip (every other pitched shape). Any other pitched
// footprint gets a truncated hip: each exposed edge slopes inwards at 30° up to the ridge height (steeper where the
// footprint is too narrow for that), party edges rise vertically, and a flat top remains in the middle. The roof's
// sample points sit on these planes; each plane has its tilt and azimuth.
export const RECT_RATIO = 0.85;
function minAreaRect(pts) {
  const hl = convexHull(pts);
  let best = null;
  for (let i = 0; i < hl.length; i++) {
    const a = hl[i], b = hl[(i + 1) % hl.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-9) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of hl) { const s = x * ux + y * uy, t = -x * uy + y * ux; a0 = Math.min(a0, s); a1 = Math.max(a1, s); b0 = Math.min(b0, t); b1 = Math.max(b1, t); }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area - 1e-9) best = { area, u: [ux, uy], v: [-uy, ux], ca: (a0 + a1) / 2, cb: (b0 + b1) / 2, hu: (a1 - a0) / 2, hv: (b1 - b0) / 2 };
  }
  if (best) best.c = [best.u[0] * best.ca + best.v[0] * best.cb, best.u[1] * best.ca + best.v[1] * best.cb];
  return best;
}
const azOf = (x, y) => ((Math.atan2(x, y) / D2R) + 360) % 360;
function footGrid(model, foot, target = 60) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of model.outer) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const P = { outer: model.outer, holes: model.holes || [] };
  let d = Math.max(0.5, Math.sqrt(foot / target)), pts = [];
  for (let k = 0; k < 3; k++, d /= 2) {   // cell centres, symmetric about the middle of the bounding box
    const nx = Math.max(1, Math.round((x1 - x0) / d)), ny = Math.max(1, Math.round((y1 - y0) / d));
    pts = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = x0 + ((i + 0.5) * (x1 - x0)) / nx, y = y0 + ((j + 0.5) * (y1 - y0)) / ny; if (inPrism(P, x, y)) pts.push([x, y]); }
    if (pts.length >= 8) break;
  }
  return pts;
}
export function roofPlanes(model) {
  const H = model.height, R = model.roof?.ridgeHeight || 0, shape = model.roof?.shape || 'flat', holes = model.holes || [];
  const foot = Math.abs(ringArea(model.outer)) - holes.reduce((a, r) => a + Math.abs(ringArea(r)), 0);
  const grid = footGrid(model, foot);
  if (!grid.length) return null;
  const cell = foot / grid.length, planes = new Map();
  const add = (key, az, tilt, x, y, z) => { let p = planes.get(key); if (!p) planes.set(key, (p = { key, az, tilt, pts: [], proj: 0 })); p.pts.push([x, y, z]); p.proj += cell; };
  let mode = 'flat';
  if (R > 0.05) {
    const rect = holes.length ? null : minAreaRect(model.outer);
    if (rect && foot / (4 * rect.hu * rect.hv) >= RECT_RATIO) {
      const gabled = shape === 'gabled';
      let pu = 0, pv = 0;
      for (const f of model.facades) {
        const party = f.segments.reduce((t, g) => t + (g.exposed ? 0 : (g.t1 - g.t0) * f.length), 0), nx = Math.sin(f.azimuth * D2R), ny = Math.cos(f.azimuth * D2R);
        if (Math.abs(nx * rect.u[0] + ny * rect.u[1]) > 0.8) pu += party; else if (Math.abs(nx * rect.v[0] + ny * rect.v[1]) > 0.8) pv += party;
      }
      const alongU = gabled ? (pu > pv + 0.5 ? true : pv > pu + 0.5 ? false : rect.hu >= rect.hv) : rect.hu >= rect.hv;
      const r = alongU ? rect.u : rect.v, c = alongU ? rect.v : rect.u, hr = alongU ? rect.hu : rect.hv, hc = alongU ? rect.hv : rect.hu;
      const tilt = Math.atan(R / hc) / D2R;
      for (const [x, y] of grid) {
        const dx = x - rect.c[0], dy = y - rect.c[1], s = dx * r[0] + dy * r[1], t = dx * c[0] + dy * c[1];
        const dc = Math.max(0, hc - Math.abs(t)), dr = Math.max(0, hr - Math.abs(s));
        if (gabled || dc <= dr) { const g = t >= 0 ? 1 : -1; add(`c${g}`, azOf(c[0] * g, c[1] * g), tilt, x, y, H + Math.min(R, (dc * R) / hc)); }
        else { const g = s >= 0 ? 1 : -1; add(`r${g}`, azOf(r[0] * g, r[1] * g), tilt, x, y, H + Math.min(R, (dr * R) / hc)); }
      }
      mode = gabled ? 'gabled' : 'hipped';
      // the projected area of each plane from the rectangle, not from the count of sample points, scaled to the footprint
      const k = foot / (4 * hr * hc), hcc = Math.min(hc, hr);
      for (const p of planes.values()) p.proj = k * (gabled ? 2 * hr * hc : p.key[0] === 'c' ? 2 * hr * hc - hcc * hcc : hcc * hcc);
    } else {
      const edges = [];
      for (const f of model.facades) for (const g of f.segments) {
        if (!g.exposed) continue;
        const ax = f.a[0] + g.t0 * (f.b[0] - f.a[0]), ay = f.a[1] + g.t0 * (f.b[1] - f.a[1]), bx = f.a[0] + g.t1 * (f.b[0] - f.a[0]), by = f.a[1] + g.t1 * (f.b[1] - f.a[1]);
        edges.push({ ax, ay, bx, by, az: f.azimuth });
      }
      const near = grid.map(([x, y]) => {
        let best = Infinity, az = 0;
        for (const e of edges) {
          const ex = e.bx - e.ax, ey = e.by - e.ay, L2 = ex * ex + ey * ey || 1e-9, t = Math.max(0, Math.min(1, ((x - e.ax) * ex + (y - e.ay) * ey) / L2));
          const d = Math.hypot(x - e.ax - t * ex, y - e.ay - t * ey);
          if (d < best) { best = d; az = e.az; }
        }
        return [best, az];
      });
      const rin = Math.max(0, ...near.map(([d]) => (Number.isFinite(d) ? d : 0)));
      const d = Math.min(R / Math.tan(30 * D2R), 0.92 * rin);
      if (edges.length && d >= 0.3) {
        const tilt = Math.atan(R / d) / D2R;
        grid.forEach(([x, y], i) => {
          const [dd, az] = near[i];
          if (dd < d) { const a10 = (Math.round(az / 10) * 10) % 360; add(`e${a10}`, a10, tilt, x, y, H + (dd * R) / d); }
          else add('top', 0, 0, x, y, H + R + 0.05);
        });
        mode = 'inset';
      }
    }
  }
  if (mode === 'flat') for (const [x, y] of grid) add('flat', 0, 0, x, y, H + 0.1);
  return { mode, foot, ridge: R, planes: [...planes.values()].map((p) => ({ ...p, area: p.proj / Math.cos(p.tilt * D2R) })) };
}
// view directions over the whole sphere (24 azimuths × 12 elevations); weight = view factor seen by a plane of normal n
const SPH = (() => { const out = []; for (const [a, b] of band(24, 0, 360)) for (const [c, d] of band(12, -90, 90)) out.push({ az: (a + b) / 2, el: (c + d) / 2, dw: ((b - a) * D2R) * ((d - c) * D2R) }); return out; })();
function planeRays(az, tilt) {
  const n = [Math.sin(tilt * D2R) * Math.sin(az * D2R), Math.sin(tilt * D2R) * Math.cos(az * D2R), Math.cos(tilt * D2R)];
  const out = [];
  let tot = 0;
  for (const r of SPH) {
    const ce = Math.cos(r.el * D2R), d = [ce * Math.sin(r.az * D2R), ce * Math.cos(r.az * D2R), Math.sin(r.el * D2R)];
    const c = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
    if (c <= 1e-6) continue;
    const w = (c * ce * r.dw) / Math.PI;
    tot += w;
    out.push({ dx: Math.sin(r.az * D2R), dy: Math.cos(r.az * D2R), el: r.el, tan: Math.tan(r.el * D2R), w });
  }
  for (const r of out) r.w /= tot;   // the open plane sees exactly 1
  return out;
}
// Martin & Ruiz diffuse modifier of a plane tilted by β (sky term; 0.951 at 0° and 90°)

// ---------- the building ----------
// opts.shading: js/solar.js computeShading(model) of this model (required); opts.rho: reflectance, one number or
// { g, w, r } for ground, walls and roofs (default 0.2 each); opts.ar: a_r of the incidence-angle modifier (default 0.16)
export function solarAccess(model, weather, opts = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const sh = opts.shading, r0 = opts.rho ?? RHO, rho = typeof r0 === 'number' ? { g: r0, w: r0, r: r0 } : { g: r0.g ?? RHO, w: r0.w ?? RHO, r: r0.r ?? RHO };
  const ar = opts.ar ?? A_R, iamB = (c) => iamBeamAr(c, ar), IAM_D = iamDiffAr(90, ar), iamDiffTilt = (b) => iamDiffAr(b, ar);
  const S = scene(model), MH = monthHour(model, weather), nP = S.P.length;
  const { cosZ, az, i0 } = sunTable(model.center.lat, model.center.lon);
  const ghiY = weather.GHI.reduce((a, v) => a + v, 0) / 1000;
  const cache = new Map();
  const blockSum = new Float64Array(nP), reflSum = new Float64Array(nP);   // kWh/a on all exposed surfaces, by prism
  // for the explanations: blocked beam and sky apart, the beam by month-hour, the view each prism fills (m² × view factor)
  const blockBeam = new Float64Array(nP), blockSky = new Float64Array(nP), viewSky = new Float64Array(nP), viewRefl = new Float64Array(nP), viewRho = new Float64Array(nP);
  const blockMH = new Map();   // prism → Float32Array(288) of blocked beam, kWh
  let areaAll = 0;
  const addMH = (k, arr, f) => { let a = blockMH.get(k); if (!a) blockMH.set(k, (a = new Float32Array(288))); for (let j = 0; j < 288; j++) a[j] += arr[j] * f; };
  const facades = [];
  model.facades.forEach((f, fi) => {
    const A = f.exposedArea || 0;
    if (!(A > 0.5)) return;
    const pts = facadePoints(model, f);
    if (!pts.length) return;
    const fa = f.azimuth * D2R, fnx = Math.sin(fa), fny = Math.cos(fa);
    // hourly components with the model's shading (as js/solar.js facadeIrradiance), summed per month-hour
    const mhBeam = new Float32Array(288), mhBeam0 = new Float32Array(288), mhBeamIam = new Float32Array(288), mhSky = new Float32Array(288), mhSky0 = new Float32Array(288), mhGrd = new Float32Array(288);
    const svf = sh.svf[fi];
    for (let i = 0; i < 8760; i++) {
      const ghi = weather.GHI[i], dni = weather.DNI[i], dhi = weather.DHI[i];
      if (ghi <= 0 && dhi <= 0) continue;
      const k = MH.mod[Math.floor(i / 24)] * 24 + (i % 24), cz = cosZ[i], sz = Math.sqrt(Math.max(0, 1 - cz * cz));
      const Ai = cz > 0.05 ? Math.min(1, dni / i0[i]) : 0;
      const cosT = cz > 0 ? sz * Math.cos(az[i] * D2R - fa) : 0;
      const b0 = (cosT > 0 ? dni * cosT : 0) + dhi * Ai * (cz > 0.087 ? Math.max(0, cosT) / cz : 0);
      const s = sh.direct[fi][k];
      mhBeam0[k] += b0; mhBeam[k] += b0 * s; mhBeamIam[k] += b0 * s * iamB(Math.max(0, cosT));
      mhSky0[k] += dhi * (1 - Ai) * 0.5; mhSky[k] += dhi * (1 - Ai) * 0.5 * svf; mhGrd[k] += ghi * 0.2 * 0.5;
    }
    // rays from the sample points
    const horMean = new Float32Array(36), horMax = new Float32Array(36);
    const wPatch = new Map(), skyBy = new Float64Array(nP), beamBy = new Float64Array(nP), beamByMH = new Map();
    const view = { sky: 0, ground: 0, wall: 0, roof: 0 };
    for (const [px, py, pz] of pts) {
      HORIZON_PHI.forEach((phi, j) => {
        const a = fa + phi * D2R, e = Math.atan(horizonTan(S, px, py, pz, Math.sin(a), Math.cos(a))) / D2R;
        horMean[j] += e / pts.length; horMax[j] = Math.max(horMax[j], e);
      });
      for (const ph of FAC_PHI) {
        const a = fa + ph.c * D2R, dx = Math.sin(a), dy = Math.cos(a);
        for (const el of FAC_EL) {
          const w = (ph.w * el.w) / Math.PI / pts.length, tan = Math.tan(el.c * D2R);
          if (el.c > 0) {
            const hit = firstUp(S, px, py, pz, dx, dy, tan);
            if (!hit) { view.sky += w; continue; }
            hit.type = 'w';
            const p = patchOf(S, cache, hit, px, py, pz, dx, dy, tan);
            wPatch.set(p, (wPatch.get(p) || 0) + w); skyBy[S.ek[hit.e]] += w; view.wall += w;
          } else {
            const hit = firstDown(S, px, py, pz, dx, dy, -tan);
            const p = patchOf(S, cache, hit, px, py, pz, dx, dy, tan);
            wPatch.set(p, (wPatch.get(p) || 0) + w);
            view[hit.type === 'g' ? 'ground' : hit.type === 'r' ? 'roof' : 'wall'] += w;
          }
        }
      }
      for (let k = 0; k < 288; k++) {   // who blocks the beam (the model's shading has the amount, this the culprit)
        const s = MH.sun[k];
        if (!s || mhBeam0[k] <= 0 || fnx * s.dx + fny * s.dy <= 0) continue;
        const hit = firstUp(S, px, py, pz, s.dx, s.dy, s.tan);
        if (hit) {
          const kk = S.ek[hit.e];
          beamBy[kk] += mhBeam0[k] / pts.length;
          let a = beamByMH.get(kk); if (!a) beamByMH.set(kk, (a = new Float32Array(288))); a[k] += mhBeam0[k] / pts.length;
        }
      }
    }
    // reflected light per month-hour, by kind of surface, and what each prism sends
    const mhRefl = { g: new Float32Array(288), w: new Float32Array(288), r: new Float32Array(288) };
    const reflBy = new Float64Array(nP);
    for (const [p, w] of wPatch) {
      if (!p.E) patchIrr(S, MH, p);
      const R = mhRefl[p.type], c = w * rho[p.type];
      for (let k = 0; k < 288; k++) R[k] += c * p.E[k];
      if (p.k >= 0) reflBy[p.k] += c * p.annual;
    }
    const sum = (a) => { let s = 0; for (let k = 0; k < 288; k++) s += a[k]; return s / 1000; };
    const H = { beam: sum(mhBeam), beam0: sum(mhBeam0), beamIam: sum(mhBeamIam), sky: sum(mhSky), sky0: sum(mhSky0), grd: sum(mhGrd),
      reflG: sum(mhRefl.g), reflW: sum(mhRefl.w), reflR: sum(mhRefl.r) };
    H.refl = H.reflG + H.reflW + H.reflR;
    H.model = H.beam + H.sky + H.grd; H.open = H.beam0 + H.sky0 + H.grd; H.oneBounce = H.beam + H.sky + H.refl;
    H.pvModel = H.beamIam + (H.sky + H.grd) * IAM_D; H.pv = H.beamIam + (H.sky + H.refl) * IAM_D;
    const mh = new Float32Array(288);
    for (let k = 0; k < 288; k++) mh[k] = (mhBeamIam[k] + (mhSky[k] + mhRefl.g[k] + mhRefl.w[k] + mhRefl.r[k]) * IAM_D) / 1000;
    // blocked light by prism: the model's blocked beam split by who blocks it, the blocked sky by who fills it
    const bTot = beamBy.reduce((a, v) => a + v, 0), sTot = skyBy.reduce((a, v) => a + v, 0);
    const lostBeam = H.beam0 - H.beam, lostSky = H.sky0 - H.sky;
    const blockBy = new Float64Array(nP);
    for (let k = 0; k < nP; k++) {
      const bb = bTot > 0 ? (beamBy[k] / bTot) * lostBeam : 0, bs = sTot > 0 ? (skyBy[k] / sTot) * lostSky : 0;
      blockBy[k] = bb + bs;
      blockSum[k] += blockBy[k] * A; reflSum[k] += reflBy[k] * A;
      blockBeam[k] += bb * A; blockSky[k] += bs * A; viewSky[k] += skyBy[k] * A;
    }
    for (const [kk, a] of beamByMH) addMH(kk, a, bTot > 0 ? (lostBeam / bTot) * A : 0);   // Wh/m² share → kWh
    for (const [p, w] of wPatch) if (p.k >= 0) { viewRefl[p.k] += w * A; viewRho[p.k] += w * A * rho[p.type]; }
    areaAll += A;
    // month-hour components (kWh/m²), the mean irradiance of the surfaces seen (kWh/m²·a) for the explanations
    const c1 = (a) => Float32Array.from(a, (x) => x / 1000);
    const mhc = { beam0: c1(mhBeam0), beam: c1(mhBeam), beamIam: c1(mhBeamIam), sky0: c1(mhSky0), sky: c1(mhSky), reflG: c1(mhRefl.g), reflW: c1(mhRefl.w), reflR: c1(mhRefl.r) };
    const seen = { g: view.ground > 0 ? H.reflG / (rho.g * view.ground) : 0, w: view.wall > 0 ? H.reflW / (rho.w * view.wall) : 0, r: view.roof > 0 ? H.reflR / (rho.r * view.roof) : 0 };
    facades.push({ mhc, seen, i: fi, id: f.id, orient: f.orient, azimuth: f.azimuth, area: A, win: f.windowArea || 0, svf, pts: pts.length,
      view, horizon: { mean: horMean, max: horMax }, direct: sh.direct[fi], H, mh, blockBy, reflBy });
  });

  // roof: one entry per plane (roofPlanes); the building's own prism is ignored for points on its roof
  const RP = roofPlanes(model);
  let roof = null;
  if (RP) {
    const planes = [];
    for (const pl of RP.planes) {
      const b = pl.tilt * D2R, cb = Math.cos(b), sb = Math.sin(b), ga = pl.az * D2R, np = pl.pts.length;
      const nx = sb * Math.sin(ga), ny = sb * Math.cos(ga);
      const mhB0 = new Float32Array(288), mhB0Iam = new Float32Array(288), mhIso = new Float32Array(288), mhGrd = new Float32Array(288);
      for (let i = 0; i < 8760; i++) {
        const ghi = weather.GHI[i], dni = weather.DNI[i], dhi = weather.DHI[i];
        if (ghi <= 0 && dhi <= 0) continue;
        const k = MH.mod[Math.floor(i / 24)] * 24 + (i % 24), cz = cosZ[i], sz = Math.sqrt(Math.max(0, 1 - cz * cz));
        const Ai = cz > 0.05 ? Math.min(1, dni / i0[i]) : 0;
        const cosT = cz > 0 ? cb * cz + sb * sz * Math.cos(az[i] * D2R - ga) : 0;
        const b0 = (cosT > 0 ? dni * cosT : 0) + dhi * Ai * (cz > 0.087 ? Math.max(0, cosT) / cz : 0);
        mhB0[k] += b0; mhB0Iam[k] += b0 * iamB(Math.max(0, cosT));
        mhIso[k] += dhi * (1 - Ai); mhGrd[k] += ghi * 0.2 * (1 - cb) / 2;
      }
      const rays = planeRays(pl.az, pl.tilt), sunlit = new Float32Array(288), beamBy = new Float64Array(nP), skyBy = new Float64Array(nP), wPatch = new Map(), beamByMH = new Map();
      const view = { sky: 0, ground: 0, wall: 0, roof: 0 };
      for (const [px, py, pz] of pl.pts) {
        for (const r of rays) {
          const w = r.w / np;
          if (r.el > 0) {
            const hit = firstUp(S, px, py, pz, r.dx, r.dy, r.tan, S.own);
            if (!hit) { view.sky += w; continue; }
            hit.type = 'w';
            const p = patchOf(S, cache, hit, px, py, pz, r.dx, r.dy, r.tan);
            wPatch.set(p, (wPatch.get(p) || 0) + w); skyBy[S.ek[hit.e]] += w; view.wall += w;
          } else {
            const hit = firstDown(S, px, py, pz, r.dx, r.dy, -r.tan, S.own);
            const p = patchOf(S, cache, hit, px, py, pz, r.dx, r.dy, r.tan);
            wPatch.set(p, (wPatch.get(p) || 0) + w);
            view[hit.type === 'g' ? 'ground' : hit.type === 'r' ? 'roof' : 'wall'] += w;
          }
        }
        for (let k = 0; k < 288; k++) {
          const s = MH.sun[k];
          if (!s || mhB0[k] <= 0) continue;
          const hit = firstUp(S, px, py, pz, s.dx, s.dy, s.tan, S.own);
          if (hit) {
            const kk = S.ek[hit.e];
            beamBy[kk] += mhB0[k] / np;
            let a = beamByMH.get(kk); if (!a) beamByMH.set(kk, (a = new Float32Array(288))); a[k] += mhB0[k] / np;
          } else sunlit[k] += 1 / np;
        }
      }
      const mhRefl = new Float32Array(288), reflBy = new Float64Array(nP);
      for (const [p, w] of wPatch) {
        if (!p.E) patchIrr(S, MH, p);
        for (let k = 0; k < 288; k++) mhRefl[k] += w * rho[p.type] * p.E[k];
        if (p.k >= 0) reflBy[p.k] += w * rho[p.type] * p.annual;
      }
      const open = (1 + cb) / 2, iamD = iamDiffTilt(pl.tilt), mh = new Float32Array(288);
      const H = { beam: 0, beam0: 0, beamIam: 0, beam0Iam: 0, sky: 0, sky0: 0, grd: 0, refl: 0 };
      for (let k = 0; k < 288; k++) {
        H.beam0 += mhB0[k]; H.beam += mhB0[k] * sunlit[k]; H.beamIam += mhB0Iam[k] * sunlit[k]; H.beam0Iam += mhB0Iam[k];
        H.sky0 += mhIso[k] * open; H.sky += mhIso[k] * view.sky; H.grd += mhGrd[k]; H.refl += mhRefl[k];
        mh[k] = (mhB0Iam[k] * sunlit[k] + (mhIso[k] * view.sky + mhRefl[k]) * iamD) / 1000;
      }
      for (const n of Object.keys(H)) H[n] /= 1000;
      H.open = H.beam0 + H.sky0 + H.grd; H.oneBounce = H.beam + H.sky + H.refl;
      H.pvOpen = H.beam0Iam + (H.sky0 + H.grd) * iamD; H.pv = H.beamIam + (H.sky + H.refl) * iamD;
      const bTot = beamBy.reduce((x, v) => x + v, 0), sTot = skyBy.reduce((x, v) => x + v, 0);
      const lostBeam = H.beam0 - H.beam, lostSky = H.sky0 - H.sky, blockBy = new Float64Array(nP);
      for (let k = 0; k < nP; k++) {
        const bb = bTot > 0 ? (beamBy[k] / bTot) * lostBeam : 0, bs = sTot > 0 ? (skyBy[k] / sTot) * Math.max(0, lostSky) : 0;
        blockBy[k] = bb + bs;
        blockSum[k] += blockBy[k] * pl.area; reflSum[k] += reflBy[k] * pl.area;
        blockBeam[k] += bb * pl.area; blockSky[k] += bs * pl.area; viewSky[k] += skyBy[k] * pl.area;
      }
      for (const [kk, a] of beamByMH) addMH(kk, a, bTot > 0 ? (lostBeam / bTot) * pl.area : 0);
      for (const [p, w] of wPatch) if (p.k >= 0) { viewRefl[p.k] += w * pl.area; viewRho[p.k] += w * pl.area * rho[p.type]; }
      areaAll += pl.area;
      planes.push({ key: pl.key, az: pl.az, tilt: pl.tilt, area: pl.area, proj: pl.proj, pts: np, svf: view.sky / open, view, iamDiff: iamD, H, mh, sunlit, blockBy, reflBy });
    }
    const area = planes.reduce((x, p) => x + p.area, 0), Hr = {}, mh = new Float32Array(288);
    for (const p of planes) {
      const k = p.area / area;
      for (const [n, v] of Object.entries(p.H)) Hr[n] = (Hr[n] || 0) + v * k;
      for (let j = 0; j < 288; j++) mh[j] += p.mh[j] * k;
    }
    roof = { mode: RP.mode, ridge: RP.ridge, foot: RP.foot, area, planes, H: Hr, mh, svf: planes.reduce((x, p) => x + p.svf * p.area, 0) / area };
  }

  // equivalent PV areas: area × effective irradiance ÷ GHI
  const eq = { win: 0, opaque: 0, roof: 0, winModel: 0, opaqueModel: 0, roofOpen: 0, winArea: 0, opaqueArea: 0, roofArea: 0 };
  const mhWin = new Float32Array(288);
  for (const F of facades) {
    const op = Math.max(0, F.area - F.win);
    eq.win += (F.win * F.H.pv) / ghiY; eq.opaque += (op * F.H.pv) / ghiY;
    eq.winModel += (F.win * F.H.pvModel) / ghiY; eq.opaqueModel += (op * F.H.pvModel) / ghiY;
    eq.winArea += F.win; eq.opaqueArea += op;
    for (let k = 0; k < 288; k++) mhWin[k] += F.win * F.mh[k];
  }
  if (roof) { eq.roof = (roof.area * roof.H.pv) / ghiY; eq.roofOpen = (roof.area * roof.H.pvOpen) / ghiY; eq.roofArea = roof.area; }
  // kWh/a on the building's exposed walls and roof that each prism takes away (blocked) or sends (reflected)
  const bAll = blockSum.reduce((a, v) => a + v, 0), rAll = reflSum.reduce((a, v) => a + v, 0);
  // nearest distance between the outlines, and the elevation of the top above the building's mid-height seen from there
  const segDist = (x, y, a, b) => { const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1e-9, t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / L2)); return Math.hypot(x - a[0] - t * ex, y - a[1] - t * ey); };
  const ringDist = (A, B) => { let d = Infinity; for (const p of A) for (let i = 0; i < B.length; i++) d = Math.min(d, segDist(p[0], p[1], B[i], B[(i + 1) % B.length])); return d; };
  const zMid = model.height / 2;
  const neighbours = S.P.map((P, k) => {
    const n = { k, id: P.id, own: !!P.own, height: P.h, outer: P.outer, blocked: blockSum[k], reflected: reflSum[k], blockedBeam: blockBeam[k], blockedSky: blockSky[k],
      skyShare: areaAll > 0 ? viewSky[k] / areaAll : 0, reflShare: areaAll > 0 ? viewRefl[k] / areaAll : 0, reflRho: viewRefl[k] > 0 ? viewRho[k] / viewRefl[k] : 0, reflSeen: viewRho[k] > 0 ? reflSum[k] / viewRho[k] : 0, blockMH: blockMH.get(k) || null };
    if (!P.own) {
      n.dist = Math.min(ringDist(P.outer, model.outer), ringDist(model.outer, P.outer));
      n.elev = (Math.atan2(P.h - zMid, Math.max(0.5, n.dist)) * 180) / Math.PI;
      let cx = 0, cy = 0; for (const [x, y] of P.outer) { cx += x; cy += y; } n.c = [cx / P.outer.length, cy / P.outer.length];
    }
    return n;
  }).filter((x) => x.blocked > 1e-3 * bAll || x.reflected > 1e-3 * rAll);
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { ghi: ghiY, rho, ar, iamDiff: IAM_D, facades, roof, eq, mhWin, neighbours, blockedAll: bAll, reflectedAll: rAll, areaAll, zMid, patches: cache.size, ms: t1 - t0, sun: MH.sun, mdays: MDAYS };
}

// equivalent PV areas with the current areas of the model (window ratio and storeys may change without new geometry)
export function pvAreas(sa, model) {
  const eq = { win: 0, opaque: 0, roof: 0, winModel: 0, opaqueModel: 0, roofOpen: 0, winArea: 0, opaqueArea: 0, roofArea: 0 };
  const mhWin = new Float32Array(288);
  for (const F of sa.facades) {
    const f = model.facades[F.i], win = f?.windowArea || 0, op = Math.max(0, (f?.exposedArea || 0) - win);
    eq.win += (win * F.H.pv) / sa.ghi; eq.opaque += (op * F.H.pv) / sa.ghi;
    eq.winModel += (win * F.H.pvModel) / sa.ghi; eq.opaqueModel += (op * F.H.pvModel) / sa.ghi;
    eq.winArea += win; eq.opaqueArea += op;
    for (let k = 0; k < 288; k++) mhWin[k] += win * F.mh[k];
  }
  if (sa.roof) { eq.roof = (sa.roof.area * sa.roof.H.pv) / sa.ghi; eq.roofOpen = (sa.roof.area * sa.roof.H.pvOpen) / sa.ghi; eq.roofArea = sa.roof.area; }
  return { eq, mhWin };
}
