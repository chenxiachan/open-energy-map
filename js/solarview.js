// solarview.js — the card "Sun, shading and PV" of the building panel, drawn from js/solaraccess.js: equivalent PV
// areas, where the light on the windows comes from (open, as the energy model counts it, with one bounce of reflection),
// per facade the sun path over the horizon of the surroundings with the unshaded share of every month-hour, the effective
// irradiance per month and hour, and the neighbours that take most sunlight away or reflect most back.
// Every figure opens its calculation: a stat, a bar segment, a cell of the heat map or a dot of the sun path shows the
// chain of numbers that makes it (a cell or a dot also moves the sun of the 3D view to that hour); a neighbour shows how
// much it blocks by beam and sky, when, and what it reflects, and is highlighted in the 3D view and on the map. A scatter
// of the neighbours puts what they block against height, distance, elevation or the share of the view they fill, with
// the rank correlation of each, so a rule such as "taller neighbours block more" can be checked building by building.
import { L } from './i18n.js';
import { fmt, MONTHS } from './charts.js';
import { HORIZON_PHI, pvAreas, RHO, A_R } from './solaraccess.js';

const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const info = (text) => h('span', { class: 'tip', title: text, 'aria-label': text, tabindex: 0, role: 'note' }, 'i');
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const KWM = 'kWh/(m²·a)';

// sequential ramp of the facade colouring (light: pale = little, dark = much; dark theme reversed)
export const SEQ = ['#f6edc8', '#f0c27a', '#e08a4b', '#c2523a', '#8e2b30', '#5a1a2a'];
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export function ramp(stops, t) {
  t = Math.max(0, Math.min(1, t));
  const x = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i;
  const a = hex(stops[i]), b = hex(stops[i + 1]);
  return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(',')})`;
}
const seqFor = (dark) => (dark ? SEQ.slice().reverse() : SEQ);
// unshaded share of the beam: grey (shaded) to sun orange
const SUNRAMP = { light: ['#5f6368', '#f0c27a', '#e08a4b'], dark: ['#3c4046', '#c98a3c', '#f0b25c'] };

const COMPASS = () => L(['北', '东北', '东', '东南', '南', '西南', '西', '西北'], ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW']);
const bearing = (a) => { const b = ((a % 360) + 360) % 360; return `${COMPASS()[Math.round(b / 45) % 8]} ${Math.round(b)}°`; };

function tipFor(box) {
  let t = box.querySelector('.chart-tip');
  if (!t) { t = document.createElement('div'); t.className = 'chart-tip'; t.hidden = true; box.style.position = 'relative'; box.appendChild(t); }
  return t;
}
function bindTip(box, node, html) {
  node.addEventListener('mouseenter', () => { const t = tipFor(box); t.innerHTML = html; t.hidden = false; });
  node.addEventListener('mousemove', (e) => { const t = tipFor(box), r = box.getBoundingClientRect(); t.style.left = `${Math.max(0, Math.min(r.width - 190, e.clientX - r.left + 12))}px`; t.style.top = `${e.clientY - r.top + 14}px`; });
  node.addEventListener('mouseleave', () => { tipFor(box).hidden = true; });
}

// window-weighted mean of the facades (or the one facade); weights fall back to the exposed area without windows
function aggregate(sa, model, fid) {
  const list = fid && fid !== 'all' ? sa.facades.filter((F) => F.id === fid) : sa.facades;
  const wOf = (F) => model.facades[F.i]?.windowArea || 0;
  let W = list.reduce((a, F) => a + wOf(F), 0);
  const w = W > 0 ? wOf : (F) => F.area;
  if (!(W > 0)) W = list.reduce((a, F) => a + F.area, 0);
  const H = {}, view = { sky: 0, ground: 0, wall: 0, roof: 0 }, mh = new Float32Array(288), mhc = {};
  for (const F of list) {
    const k = w(F) / W;
    for (const [n, v] of Object.entries(F.H)) H[n] = (H[n] || 0) + v * k;
    for (const n of Object.keys(view)) view[n] += F.view[n] * k;
    for (let j = 0; j < 288; j++) mh[j] += F.mh[j] * k;
    for (const [n, a] of Object.entries(F.mhc)) { const t = (mhc[n] ||= new Float32Array(288)); for (let j = 0; j < 288; j++) t[j] += a[j] * k; }
  }
  const rho = sa.rho, seen = { g: view.ground > 0 ? H.reflG / (rho.g * view.ground) : 0, w: view.wall > 0 ? H.reflW / (rho.w * view.wall) : 0, r: view.roof > 0 ? H.reflR / (rho.r * view.roof) : 0 };
  return { list, H, view, mh, mhc, W, seen };
}

// ---------- sun path over the horizon of one facade ----------
function sunPath(box, F, sa, o, onDot) {
  const W = Math.max(300, Math.round(box.clientWidth || o.width || 520)), Hh = 236, ml = 34, mr = 10, mt = 10, mb = 36;
  box.replaceChildren();
  const s = sv('svg', { viewBox: `0 0 ${W} ${Hh}`, width: '100%', role: 'img', 'aria-label': L('太阳轨迹与周边遮挡', 'Sun path and the horizon of the surroundings', 'Sonnenbahn und Horizont der Umgebung') }, box);
  s.style.display = 'block';
  const x = (rel) => ml + ((rel + 90) / 180) * (W - ml - mr), y = (alt) => mt + (1 - alt / 90) * (Hh - mt - mb);
  sv('rect', { x: ml, y: mt, width: W - ml - mr, height: Hh - mt - mb, fill: 'var(--surface)', stroke: 'var(--line)' }, s);
  for (const a of [30, 60]) sv('line', { x1: ml, x2: W - mr, y1: y(a), y2: y(a), stroke: 'var(--line)', 'stroke-dasharray': '2 3' }, s);
  for (const r of [-45, 0, 45]) sv('line', { x1: x(r), x2: x(r), y1: mt, y2: Hh - mb, stroke: 'var(--line)', 'stroke-dasharray': '2 3' }, s);
  const prof = (vals) => {
    const pts = [[-90, vals[0]], ...HORIZON_PHI.map((p, i) => [p, vals[i]]), [90, vals[vals.length - 1]]];
    return `M${x(-90)},${y(0)} ` + pts.map(([p, v]) => `L${x(p).toFixed(1)},${y(Math.max(0, v)).toFixed(1)}`).join(' ') + ` L${x(90)},${y(0)} Z`;
  };
  const hmax = sv('path', { d: prof(F.horizon.max), fill: 'var(--muted)', 'fill-opacity': 0.22 }, s);
  const hmean = sv('path', { d: prof(F.horizon.mean), fill: 'var(--muted)', 'fill-opacity': 0.5 }, s);
  bindTip(box, hmax, L('浅灰：这个立面上最低的采样点看到的周边轮廓（最多挡住的那一点）', 'Light grey: the outline of the surroundings from the most obstructed sample point of the facade', 'Hellgrau: Umriss der Umgebung vom am stärksten verbauten Punkt der Fassade'));
  bindTip(box, hmean, L('深灰：立面各采样点看到的周边轮廓的平均高度角', 'Dark grey: mean elevation of the outline of the surroundings over the sample points of the facade', 'Dunkelgrau: mittlerer Höhenwinkel des Umrisses über die Punkte der Fassade'));
  // sun positions: the middle day of each month, the middle of each hour; only those in front of the facade
  const rel = (az) => ((az - F.azimuth + 540) % 360) - 180;
  const R = SUNRAMP[o.dark ? 'dark' : 'light'];
  for (let m = 0; m < 12; m++) {   // each month's path, broken where it leaves the front or swings past the zenith
    let d = '', last = null;
    for (let hh = 0; hh < 24; hh++) {
      const p = sa.sun[m * 24 + hh], r = p ? rel(p.az) : 999;
      if (p && Math.abs(r) < 90) {
        d += `${last != null && Math.abs(r - last) < 35 ? 'L' : 'M'}${x(r).toFixed(1)},${y(p.alt).toFixed(1)}`;
        last = r;
      } else last = null;
    }
    if (d) sv('path', { d, fill: 'none', stroke: 'var(--line-2)', 'stroke-width': 1 }, s);
  }
  for (let k = 0; k < 288; k++) {
    const p = sa.sun[k];
    if (!p) continue;
    const r = rel(p.az);
    if (Math.abs(r) >= 90) continue;
    const fr = F.direct[k], m = Math.floor(k / 24), hl = (((k % 24) + o.tz) % 24 + 24) % 24;
    const c = sv('circle', { cx: x(r).toFixed(1), cy: y(p.alt).toFixed(1), r: 4, fill: ramp(R, fr), stroke: 'var(--surface)', 'stroke-width': 1.5, class: 'sa-dot', tabindex: 0 }, s);
    bindTip(box, c, `<b>${MONTHS[m]} ${String(hl).padStart(2, '0')}:30</b><br>${L('高度', 'Altitude', 'Höhe')} ${fmt(p.alt)}° · ${L('方位', 'azimuth', 'Azimut')} ${fmt(p.az)}°<br>${L('直射未被遮挡', 'Beam unshaded', 'Direktstrahlung unverschattet')} ${fmt(fr * 100)}%<br><span class="sa-hint">${L('点开看这一时刻的计算，3D 视图的太阳一起调过去', 'Click for the calculation of this hour; the sun of the 3D view moves there', 'Klick: Rechnung dieser Stunde, die Sonne der 3D-Ansicht geht mit')}</span>`);
    if (onDot) { const go = () => { for (const d of s.querySelectorAll('.sa-dot.on')) d.classList.remove('on'); c.classList.add('on'); onDot(k); }; c.addEventListener('click', go); c.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); }
  }
  // facade normal and axes
  sv('line', { x1: x(0), x2: x(0), y1: Hh - mb, y2: Hh - mb + 5, stroke: 'var(--fg-2)' }, s);
  for (const r of [-90, -45, 0, 45, 90]) {
    const t = sv('text', { x: x(r), y: Hh - mb + 16, 'text-anchor': r === -90 ? 'start' : r === 90 ? 'end' : 'middle', 'font-size': 11, fill: r === 0 ? 'var(--fg-2)' : 'var(--muted)' }, s);
    t.textContent = r === 0 ? `${bearing(F.azimuth)} ${L('（法向）', '(normal)', '(Normale)')}` : bearing(F.azimuth + r);
  }
  for (const a of [0, 30, 60, 90]) { const t = sv('text', { x: ml - 5, y: y(a) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--muted)' }, s); t.textContent = `${a}°`; }
  const cap = sv('text', { x: ml, y: Hh - 4, 'font-size': 11, fill: 'var(--muted)' }, s);
  cap.textContent = L('水平：相对立面的方位 · 竖直：太阳高度角', 'Horizontal: azimuth relative to the facade · vertical: solar altitude', 'Waagrecht: Azimut relativ zur Fassade · senkrecht: Sonnenhöhe');
}

// ---------- where the light comes from: stacked bars ----------
function sourceBars(box, H, o, onPick) {
  const rows = [
    { label: L('无遮挡', 'Unshaded', 'Unverschattet'), parts: [H.beam0, H.sky0, H.grd], refl: L(`地面反射 ${fmt(H.grd)}（固定：0.2 × 水平面辐照 × 0.5）`, `ground reflection ${fmt(H.grd)} (fixed: 0.2 × GHI × 0.5)`, `Bodenreflexion ${fmt(H.grd)} (fest: 0,2 × GHI × 0,5)`) },
    { label: L('能耗模型', 'Energy model', 'Energiemodell'), parts: [H.beam, H.sky, H.grd], refl: L(`地面反射 ${fmt(H.grd)}（固定，不看周边）`, `ground reflection ${fmt(H.grd)} (fixed, regardless of the surroundings)`, `Bodenreflexion ${fmt(H.grd)} (fest, unabhängig von der Umgebung)`) },
    { label: L('一次反射', 'One bounce', 'Eine Reflexion'), parts: [H.beam, H.sky, H.refl], refl: L(`反射 ${fmt(H.refl)}：地面 ${fmt(H.reflG)} · 墙面 ${fmt(H.reflW)} · 屋顶 ${fmt(H.reflR)}`, `reflected ${fmt(H.refl)}: ground ${fmt(H.reflG)} · walls ${fmt(H.reflW)} · roofs ${fmt(H.reflR)}`, `reflektiert ${fmt(H.refl)}: Boden ${fmt(H.reflG)} · Wände ${fmt(H.reflW)} · Dächer ${fmt(H.reflR)}`) },
    { label: L('光伏有效', 'Effective for PV', 'Wirksam für PV'), parts: [H.beamIam, H.sky * o.iamDiff, H.refl * o.iamDiff], refl: L(`一次反射，再乘入射角修正（直射逐时，散射和反射 × ${fmt(o.iamDiff, 3)}）`, `one bounce, times the incidence-angle modifier (beam hourly, diffuse and reflected × ${fmt(o.iamDiff, 3)})`, `eine Reflexion, mal Einfallswinkelkorrektur (direkt stündlich, diffus und reflektiert × ${fmt(o.iamDiff, 3)})`) },
  ];
  const names = [L('直射（含环日）', 'Beam (with circumsolar)', 'Direkt (mit zirkumsolar)'), L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), L('反射', 'Reflected', 'Reflektiert')];
  const cols = ['var(--c2)', 'var(--c3)', 'var(--c1)'];
  const W = Math.max(300, Math.round(box.clientWidth || o.width || 520)), lw = 78, vw = 46, rh = 20, gap = 8, Hh = rows.length * (rh + gap) + 4;
  box.replaceChildren();
  const s = sv('svg', { viewBox: `0 0 ${W} ${Hh}`, width: '100%', role: 'img' }, box);
  s.style.display = 'block';
  const top = Math.max(...rows.map((r) => r.parts.reduce((a, v) => a + v, 0))) || 1, sc = (W - lw - vw - 6) / top;
  rows.forEach((r, i) => {
    const y = 2 + i * (rh + gap);
    const t = sv('text', { x: 0, y: y + rh / 2 + 4, 'font-size': 12, fill: 'var(--fg-2)' }, s); t.textContent = r.label;
    let x = lw;
    r.parts.forEach((v, j) => {
      const w = Math.max(0, v * sc);
      if (w <= 0) return;
      const rect = sv('rect', { x: x.toFixed(1), y, width: Math.max(0.5, w - 2).toFixed(1), height: rh, rx: 3, fill: cols[j], class: 'sa-seg-bar', tabindex: 0 }, s);
      bindTip(box, rect, `<b>${r.label} · ${names[j]}</b><br>${fmt(v)} ${KWM}${j === 2 ? `<br>${r.refl}` : ''}<br><span class="sa-hint">${L('点开看算式', 'Click for the calculation', 'Klick: Rechnung')}</span>`);
      if (onPick) { const go = () => { for (const d of s.querySelectorAll('.sa-seg-bar.on')) d.classList.remove('on'); rect.classList.add('on'); onPick(i, j); }; rect.addEventListener('click', go); rect.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); }
      x += w;
    });
    const tv = sv('text', { x: x + 6, y: y + rh / 2 + 4, 'font-size': 12, fill: 'var(--fg)', 'font-weight': 600 }, s); tv.textContent = fmt(r.parts.reduce((a, v) => a + v, 0));
  });
  return h('div', { class: 'sa-legend' }, ...names.map((n, j) => h('span', { class: 'legend-inline' }, h('span', { class: 'sw', style: `background:${cols[j]}` }), n)), h('span', { class: 'legend-inline' }, KWM));
}

// ---------- month × hour heat map ----------
// o.sum: cells are sums (unit o.unit) instead of the mean W/m² over the hour; o.parts(k): extra tooltip lines; onCell(k)
function heatmap(box, mh, o, onCell) {
  const tz = o.tz, val = o.sum ? (k) => mh[k] : (k) => (mh[k] * 1000) / MDAYS[Math.floor(k / 24)];   // W/m² over the hour on an average day
  const unit = o.sum ? o.unit : 'W/m²';
  const hours = [];
  for (let hl = 0; hl < 24; hl++) { const hu = (((hl - tz) % 24) + 24) % 24; let any = false; for (let m = 0; m < 12; m++) if (mh[m * 24 + hu] > 0) any = true; if (any) hours.push([hl, hu]); }
  if (!hours.length) { box.replaceChildren(); return null; }
  let max = 0; for (let k = 0; k < 288; k++) max = Math.max(max, val(k));
  const W = Math.max(300, Math.round(box.clientWidth || o.width || 520)), ml = 34, mr = 58, mt = 16, cw = (W - ml - mr) / hours.length, ch = o.small ? 12 : 15, Hh = mt + 12 * ch + 6;
  box.replaceChildren();
  const s = sv('svg', { viewBox: `0 0 ${W} ${Hh}`, width: '100%', role: 'img' }, box);
  s.style.display = 'block';
  const seq = seqFor(o.dark);
  hours.forEach(([hl], j) => { if (hl % 3 === 0) { const t = sv('text', { x: ml + (j + 0.5) * cw, y: 11, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--muted)' }, s); t.textContent = `${hl}`; } });
  const tl = sv('text', { x: W - 2, y: 11, 'text-anchor': 'end', 'font-size': 10.5, fill: 'var(--muted)' }, s); tl.textContent = o.sum ? o.unit : 'kWh/m²';
  for (let m = 0; m < 12; m++) {
    const y = mt + m * ch;
    const t = sv('text', { x: ml - 5, y: y + ch / 2 + 4, 'text-anchor': 'end', 'font-size': 10.5, fill: 'var(--muted)' }, s); t.textContent = MONTHS[m];
    let mon = 0;
    hours.forEach(([hl, hu], j) => {
      const k = m * 24 + hu, v = val(k);
      mon += mh[k];
      const r = sv('rect', { x: (ml + j * cw + 1).toFixed(1), y: y + 1, width: Math.max(1, cw - 2).toFixed(1), height: ch - 2, rx: 2, fill: v > 0 ? ramp(seq, v / (max || 1)) : 'var(--surface-2)', class: onCell ? 'sa-cell' : null, tabindex: onCell ? 0 : null }, s);
      const head = `<b>${MONTHS[m]} ${String(hl).padStart(2, '0')}:00–${String((hl + 1) % 24).padStart(2, '0')}:00</b>`;
      bindTip(box, r, o.sum ? `${head}<br>${fmt(v, 1)} ${unit}` : `${head}<br>${L('平均', 'Mean', 'Mittel')} ${fmt(v)} W/m²<br>${L('这一时段当月合计', 'This hour, month total', 'Diese Stunde, Monatssumme')} ${fmt(mh[k], 1)} kWh/m²${o.parts ? '<br>' + o.parts(k) : ''}${onCell ? `<br><span class="sa-hint">${L('点开看算式，3D 视图的太阳一起调过去', 'Click for the calculation; the sun of the 3D view moves there', 'Klick: Rechnung, die Sonne der 3D-Ansicht geht mit')}</span>` : ''}`);
      if (onCell) { const go = () => { for (const d of s.querySelectorAll('.sa-cell.on')) d.classList.remove('on'); r.classList.add('on'); onCell(k); }; r.addEventListener('click', go); r.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); }
    });
    const tm = sv('text', { x: W - 2, y: y + ch / 2 + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--fg-2)' }, s); tm.textContent = fmt(mon, mon >= 100 ? 0 : 1);
  }
  const grad = `linear-gradient(90deg,${seq.join(',')})`;
  return h('div', { class: 'legend' }, h('span', {}, '0'), h('span', { class: 'bar', style: `background:${grad}` }), h('span', {}, `${fmt(max, o.sum ? 1 : 0)} ${unit}`));
}

// ---------- inputs and their sources ----------
// Every number in a calculation names where it comes from. kind: data (weather, map data), model (an input of the
// energy model, changed on the Inputs tab), lit (a published value), default (a default, not measured here), user
// (changed here), calc (computed here). Inputs of this card (reflectances, a_r) can be changed in place.
export const SOLAR_DEFAULTS = { rhoG: 0.2, rhoW: 0.2, rhoR: 0.2, ar: 0.16 };
const KIND = () => ({ data: [L('数据', 'Data', 'Daten'), 'osm'], model: [L('模型输入', 'Model input', 'Modelleingabe'), 'archetype'], lit: [L('文献', 'Literature', 'Literatur'), 'archetype'],
  default: [L('默认值', 'Default', 'Standardwert'), 'default'], user: [L('用户填写', 'User input', 'Eigene Eingabe'), 'user'], calc: [L('计算', 'Computed', 'Berechnet'), 'derived'] });
const EPLUS = 'https://bigladdersoftware.com/epx/docs/', PVLIB_MR = 'https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.iam.martin_ruiz.html',
  PVLIB_HD = 'https://pvlib-python.readthedocs.io/en/stable/reference/generated/pvlib.irradiance.haydavies.html', OPENMETEO = 'https://open-meteo.com/en/docs/historical-weather-api';
let SRC = {}, CUR = {};   // the sources and the options of the card being drawn
function sourcesOf(sa, o, eq) {
  const w = o.weather || {}, P = o.params || SOLAR_DEFAULTS, ed = (k) => (Math.abs(P[k] - SOLAR_DEFAULTS[k]) > 1e-9 ? 'user' : null);
  const rhoText = L('EnergyPlus 的地面反射率（Site:GroundReflectance）和遮挡面的漫反射率（ShadingProperty:Reflectance）默认都是 0.2。这不是本楼周边的实测值；路面、草地、浅色涂料之间差别很大，可以在这里改。', 'EnergyPlus defaults the ground reflectance (Site:GroundReflectance) and the diffuse reflectance of shading surfaces (ShadingProperty:Reflectance) to 0.2. It is not measured around this building; pavement, grass and light paint differ a lot, so it can be changed here.', 'EnergyPlus setzt den Bodenreflexionsgrad (Site:GroundReflectance) und den diffusen Reflexionsgrad von Verschattungsflächen (ShadingProperty:Reflectance) standardmäßig auf 0,2. Das ist kein Messwert für die Umgebung dieses Gebäudes; Belag, Rasen und helle Farbe unterscheiden sich stark, daher hier änderbar.');
  return {
    rhoG: { kind: ed('rhoG') || 'default', label: L('地面反射率', 'Ground reflectance', 'Bodenreflexionsgrad'), value: fmt(P.rhoG, 2), text: rhoText, url: EPLUS, edit: { key: 'rhoG', min: 0, max: 0.9, step: 0.05 } },
    rhoW: { kind: ed('rhoW') || 'default', label: L('墙面反射率', 'Wall reflectance', 'Wandreflexionsgrad'), value: fmt(P.rhoW, 2), text: L('同地面：EnergyPlus 遮挡面漫反射率的默认值 0.2，不是实测；玻璃幕墙的镜面反射不计。', 'As for the ground: the EnergyPlus default of 0.2 for the diffuse reflectance of shading surfaces, not measured; no specular reflection from glass.', 'Wie beim Boden: EnergyPlus-Standard 0,2 für den diffusen Reflexionsgrad von Verschattungsflächen, nicht gemessen; keine spiegelnde Reflexion von Glas.'), url: EPLUS, edit: { key: 'rhoW', min: 0, max: 0.9, step: 0.05 } },
    rhoR: { kind: ed('rhoR') || 'default', label: L('屋顶反射率', 'Roof reflectance', 'Dachreflexionsgrad'), value: fmt(P.rhoR, 2), text: L('同地面：EnergyPlus 的默认值 0.2，不是实测。', 'As for the ground: the EnergyPlus default of 0.2, not measured.', 'Wie beim Boden: EnergyPlus-Standard 0,2, nicht gemessen.'), url: EPLUS, edit: { key: 'rhoR', min: 0, max: 0.9, step: 0.05 } },
    ar: { kind: ed('ar') || 'lit', label: L('入射角系数 a_r', 'Angular loss coefficient a_r', 'Winkelverlustkoeffizient a_r'), value: fmt(P.ar, 2), text: L('Martin & Ruiz (2001)，Solar Energy Materials & Solar Cells 70，25–38 页，式 3。0.16 是 pvlib iam.martin_ruiz 的默认值，pvlib 给平板组件的常见范围是 0.08–0.25。', 'Martin & Ruiz (2001), Solar Energy Materials & Solar Cells 70, pp. 25–38, eq. 3. 0.16 is the default of pvlib iam.martin_ruiz, which gives 0.08–0.25 as usual for flat-plate modules.', 'Martin & Ruiz (2001), Solar Energy Materials & Solar Cells 70, S. 25–38, Gl. 3. 0,16 ist der Standardwert von pvlib iam.martin_ruiz, das für Flachmodule 0,08–0,25 als üblich angibt.'), url: PVLIB_MR, edit: { key: 'ar', min: 0.05, max: 0.4, step: 0.01 } },
    iamD: { kind: 'calc', label: L('散射的入射角修正', 'Diffuse incidence-angle modifier', 'Diffuse Einfallswinkelkorrektur'), value: fmt(sa.iamDiff, 3), text: L('由 a_r 按 Martin & Ruiz 的各向同性积分算出：c1 = 4/(3π)，c2 = 0.5 a_r − 0.154，竖直面和水平面 X = π/2。', 'From a_r by the isotropic integral of Martin & Ruiz: c1 = 4/(3π), c2 = 0.5 a_r − 0.154, X = π/2 for vertical and horizontal planes.', 'Aus a_r mit dem isotropen Integral nach Martin & Ruiz: c1 = 4/(3π), c2 = 0,5 a_r − 0,154, X = π/2 für senkrechte und waagrechte Flächen.'), url: PVLIB_MR },
    iamB: { kind: 'calc', label: L('直射的入射角修正', 'Beam incidence-angle modifier', 'Direkte Einfallswinkelkorrektur'), text: L('逐时 (1 − exp(−cosθ / a_r)) ÷ (1 − exp(−1 / a_r))，按直射量加权平均。', 'Hourly (1 − exp(−cosθ / a_r)) ÷ (1 − exp(−1 / a_r)), mean weighted by the beam.', 'Stündlich (1 − exp(−cosθ / a_r)) ÷ (1 − exp(−1 / a_r)), mit der Direktstrahlung gewichtet.'), url: PVLIB_MR },
    weather: { kind: 'data', label: L('气象（DNI、DHI、GHI）', 'Weather (DNI, DHI, GHI)', 'Wetter (DNI, DHI, GHI)'), value: `GHI ${fmt(sa.ghi)} ${KWM}`, text: o.weatherText || [w.name, w.source, w.radiation].filter(Boolean).join('; '), url: OPENMETEO, go: () => o.onGo?.('weather') },
    sun: { kind: 'calc', label: L('太阳位置', 'Sun position', 'Sonnenstand'), text: L(`赤纬和均时差按 Spencer (1971) 的傅里叶级数；本楼 ${fmt(o.model.center.lat, 4)}°, ${fmt(o.model.center.lon, 4)}°；每月中旬一天、每小时中点（js/solar.js）。`, `Declination and equation of time by the Fourier series of Spencer (1971); this building at ${fmt(o.model.center.lat, 4)}°, ${fmt(o.model.center.lon, 4)}°; the middle day of each month, the middle of each hour (js/solar.js).`, `Deklination und Zeitgleichung nach der Fourierreihe von Spencer (1971); dieses Gebäude bei ${fmt(o.model.center.lat, 4)}°, ${fmt(o.model.center.lon, 4)}°; Monatsmitte, Stundenmitte (js/solar.js).`) },
    shade: { kind: 'calc', label: L('直射未遮挡比例', 'Unshaded share of the beam', 'Unverschatteter Anteil der Direktstrahlung'), text: L('能耗模型的遮挡表（js/solar.js computeShading）：150 m 内邻楼和本楼按棱柱，每段立面沿长度每 4 m 一个点（最多 6 个）、高度方向最多 4 个，每月中旬逐时看太阳方向有没有被挡。', 'The energy model\'s shading table (js/solar.js computeShading): neighbours within 150 m and the building as prisms, one point per 4 m along each segment (up to 6) and up to 4 up the height, every hour of the middle day of each month, checking whether the sun direction is blocked.', 'Verschattungstabelle des Energiemodells (js/solar.js computeShading): Nachbarn im Umkreis von 150 m und das Gebäude als Prismen, ein Punkt je 4 m entlang jedes Abschnitts (bis 6) und bis 4 in der Höhe, jede Stunde am mittleren Tag jedes Monats.') },
    svf: { kind: 'calc', label: L('天空可视比', 'Sky view', 'Himmelssicht'), text: L('js/solar.js：每个采样点在立面前方 −85° 到 85° 每 10° 找周边最高的高度角 ε，按各向同性天空积分 Σ cos φ (π/4 − ε/2 − sin 2ε / 4)，相对无遮挡竖直面。', 'js/solar.js: for each sample point the highest elevation ε of the surroundings every 10° from −85° to 85° in front of the facade, integrated for an isotropic sky Σ cos φ (π/4 − ε/2 − sin 2ε / 4), relative to an open vertical wall.', 'js/solar.js: je Punkt der höchste Höhenwinkel ε der Umgebung alle 10° von −85° bis 85° vor der Fassade, für isotropen Himmel integriert Σ cos φ (π/4 − ε/2 − sin 2ε / 4), relativ zu einer freien senkrechten Wand.') },
    hd: { kind: 'lit', label: L('天空散射模型', 'Sky diffuse model', 'Himmelsdiffusmodell'), text: L('Hay & Davies (1980)：环日份额 A_i = DNI ÷ 地外辐照，随直射一起遮挡；其余按各向同性；见 Duffie & Beckman《Solar Engineering of Thermal Processes》第 2.16 节。', 'Hay & Davies (1980): circumsolar share A_i = DNI ÷ extraterrestrial irradiance, shaded with the beam; the rest isotropic; see Duffie & Beckman, Solar Engineering of Thermal Processes, Section 2.16.', 'Hay & Davies (1980): zirkumsolarer Anteil A_i = DNI ÷ extraterrestrische Strahlung, mit der Direktstrahlung verschattet; Rest isotrop; siehe Duffie & Beckman, Solar Engineering of Thermal Processes, Abschnitt 2.16.'), url: PVLIB_HD },
    grdModel: { kind: 'default', label: L('能耗模型的地面反射', 'Ground reflection of the energy model', 'Bodenreflexion des Energiemodells'), value: kwm(sa.facades[0]?.H.grd ?? 0), text: L('能耗模型（js/solar.js facadeIrradiance）的固定项：地面反射率 0.2 × 水平面辐照 × 0.5（竖直面看到一半地面），不随周边变。这里只作对照，改不了；要改得改能耗模型。', 'The fixed term of the energy model (js/solar.js facadeIrradiance): ground reflectance 0.2 × horizontal irradiation × 0.5 (a vertical wall sees half the ground), whatever the surroundings. Shown for comparison only; changing it means changing the energy model.', 'Fester Term des Energiemodells (js/solar.js facadeIrradiance): Bodenreflexionsgrad 0,2 × Horizontalstrahlung × 0,5 (eine senkrechte Wand sieht den halben Boden), unabhängig von der Umgebung. Nur zum Vergleich; ändern hieße das Energiemodell ändern.') },
    rays: { kind: 'calc', label: L('视野和反射的光线', 'Rays for view and reflection', 'Strahlen für Sicht und Reflexion'), text: L('本卡片的光线追踪（js/solaraccess.js）：每段立面沿长度约每 8 m 一个点（1–3 个）、高度方向 min(4, 层数) 个；每点 144 条光线（12 个方位带 × 12 个高度带），按视角系数加权；打到的地面、屋顶按 8 m 格，墙面按 8 m × 6 m 分片，每片按自己被晒到的直射和天空散射计辐照，只算一次反射。', 'Ray tracing of this card (js/solaraccess.js): about one point per 8 m along each segment (1–3), min(4, storeys) up the height; 144 rays a point (12 azimuth × 12 elevation bands) weighted by view factor; ground and roofs hit in 8 m cells, walls in 8 m × 6 m pieces, each taking the beam where sunlit and its sky diffuse; one bounce only.', 'Strahlverfolgung dieser Karte (js/solaraccess.js): etwa ein Punkt je 8 m entlang jedes Abschnitts (1–3), min(4, Geschosse) in der Höhe; 144 Strahlen je Punkt (12 Azimut- × 12 Höhenbänder) nach Sichtfaktor gewichtet; getroffener Boden und Dächer in 8-m-Zellen, Wände in Stücken von 8 m × 6 m, jedes mit seiner Direktstrahlung wo besonnt und seinem Himmelsdiffus; nur eine Reflexion.') },
    win: { kind: 'model', label: L('窗面积', 'Window area', 'Fensterfläche'), value: `${fmt(eq.winArea)} m²`, text: L('能耗模型的窗面积 = 外露墙面积 × 窗墙比；窗墙比在参数页，可以改。', 'The energy model\'s window area = exposed wall area × window-to-wall ratio; the ratio is on the Inputs tab and can be changed there.', 'Fensterfläche des Energiemodells = freiliegende Wandfläche × Fensterflächenanteil; der Anteil steht auf der Eingabeseite und ist dort änderbar.'), go: () => o.onGo?.('windows') },
    opaque: { kind: 'model', label: L('不透明外墙面积', 'Opaque wall area', 'Opake Wandfläche'), value: `${fmt(eq.opaqueArea)} m²`, text: L('外露墙面积减去窗面积；外露墙来自轮廓、层数和共用墙，窗墙比在参数页。', 'Exposed wall area minus windows; the exposed wall comes from the outline, storeys and party walls, the window ratio from the Inputs tab.', 'Freiliegende Wandfläche minus Fenster; die freie Wand folgt aus Umriss, Geschossen und Gebäudetrennwänden, der Fensteranteil aus der Eingabeseite.'), go: () => o.onGo?.('windows') },
    roof: { kind: 'calc', label: L('屋顶坡面', 'Roof planes', 'Dachflächen'), value: sa.roof ? `${fmt(sa.roof.area)} m²` : '–', text: sa.roof ? L(`${roofMode(sa.roof)}；按 3D 视图的规则（js/solaraccess.js roofPlanes），屋脊高 ${fmt(sa.roof.ridge, 1)} m 和形状来自几何（LoD2 或 OSM）。`, `${roofMode(sa.roof)}; by the rules of the 3D view (js/solaraccess.js roofPlanes), ridge ${fmt(sa.roof.ridge, 1)} m and shape from the geometry (LoD2 or OSM).`, `${roofMode(sa.roof)}; nach den Regeln der 3D-Ansicht (js/solaraccess.js roofPlanes), First ${fmt(sa.roof.ridge, 1)} m und Form aus der Geometrie (LoD2 oder OSM).`) : '', go: () => o.onGo?.('height') },
    height: { kind: 'model', label: L('本楼高度', 'Height of the building', 'Gebäudehöhe'), value: `${fmt(o.model.height, 1)} m`, text: L('能耗模型的几何（层数和高度），在参数页可以改。', 'The energy model\'s geometry (storeys and height), changeable on the Inputs tab.', 'Geometrie des Energiemodells (Geschosse und Höhe), auf der Eingabeseite änderbar.'), go: () => o.onGo?.('height') },
    nbs: { kind: 'data', label: L('邻楼和高度', 'Neighbours and heights', 'Nachbarn und Höhen'), value: L(`${(o.model.neighbors || []).length} 栋，150 m 内`, `${(o.model.neighbors || []).length} within 150 m`, `${(o.model.neighbors || []).length} im Umkreis von 150 m`), text: o.nbSource || '' },
    rhoMix: { kind: 'calc', label: L('墙面和屋顶的反射率', 'Reflectance of walls and roofs', 'Reflexionsgrad von Wänden und Dächern'), text: L(`墙面 ${fmt(P.rhoW, 2)} 和屋顶 ${fmt(P.rhoR, 2)} 按它们在视野里的份额加权；两者都可以在下面的"输入与出处"里改。`, `Walls ${fmt(P.rhoW, 2)} and roofs ${fmt(P.rhoR, 2)} weighted by their shares of the view; both can be changed under "Inputs and sources" below.`, `Wände ${fmt(P.rhoW, 2)} und Dächer ${fmt(P.rhoR, 2)} nach ihren Anteilen am Sichtfeld gewichtet; beide unten unter „Eingaben und Quellen" änderbar.`) },
    calendar: { kind: 'calc', label: L('天数', 'Days', 'Tage'), text: L('平年各月天数。', 'Days of the month in a non-leap year.', 'Tage des Monats im Gemeinjahr.') },
  };
}
function chip(key) {
  const x = SRC[key];
  if (!x) return null;
  const [lab, cls] = KIND()[x.kind] || KIND().calc;
  return h('span', { class: 'sa-src' }, h('span', { class: `src ${cls}`, title: x.text || null }, lab),
    x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener', title: x.text || null, class: 'sa-ref' }, '↗') : null,
    x.go ? h('button', { type: 'button', class: 'sa-go', title: L('在参数页查看或修改', 'Open on the Inputs tab', 'Auf der Eingabeseite öffnen'), onclick: (e) => { e.stopPropagation(); x.go(); } }, '→') : null);
}
const editor = (x) => h('input', { type: 'number', class: 'sa-in', value: String(+(CUR.params || SOLAR_DEFAULTS)[x.edit.key]), min: x.edit.min, max: x.edit.max, step: x.edit.step, 'aria-label': x.label,
  onchange: (e) => { const v = +e.target.value; if (Number.isFinite(v)) CUR.onParam?.(x.edit.key, Math.max(x.edit.min, Math.min(x.edit.max, v))); } });
// a step of a calculation; src: key of SRC (its chip, link and, for inputs of this card, an editor in place of the value)
const step = (label, value, sub, total, src) => {
  const x = src ? SRC[src] : null;
  return h('div', { class: 'step' + (total ? ' total' : '') }, h('span', { class: 'sl' }, label), x?.edit ? editor(x) : h('span', { class: 'sv' }, value), sub ? h('span', { class: 'ss', title: sub }, sub) : null, src ? chip(src) : null);
};
const op = (t) => h('span', { class: 'op', 'aria-hidden': 'true' }, t);
const crow = (title, ...steps) => h('div', { class: 'calc-row' }, h('span', { class: 'calc-t' }, title), h('div', { class: 'chain' }, ...steps.filter(Boolean)));
const pctS = (x) => `${fmt(x * 100, x < 0.1 ? 1 : 0)}%`;
function showCalc(box, title, rows, onClose) {
  box.hidden = false;
  box.replaceChildren(h('div', { class: 'sa-calc-head' }, h('b', {}, title), h('button', { type: 'button', class: 'sa-x', 'aria-label': L('关闭', 'Close', 'Schließen'), onclick: () => { box.hidden = true; box.replaceChildren(); onClose?.(); } }, '×')), ...rows.filter(Boolean));
}
const kwm = (v) => `${fmt(v)} ${KWM}`;
const kwh2 = (v, d = 1) => `${fmt(v, d)} kWh/m²`;

// the stat tiles
function calcEq(kind, sa, eq, all) {
  const g = sa.ghi, ghiS = () => step(L('水平面无遮挡年辐照', 'Unshaded horizontal irradiation', 'Unverschattete Horizontalstrahlung'), kwm(g), null, false, 'weather');
  if (kind === 'win' || kind === 'opaque') {
    const A = kind === 'win' ? eq.winArea : eq.opaqueArea, E = kind === 'win' ? eq.win : eq.opaque, Em = kind === 'win' ? eq.winModel : eq.opaqueModel;
    const name = kind === 'win' ? L('窗面积', 'Window area', 'Fensterfläche') : L('不透明外墙面积', 'Opaque wall area', 'Opake Wandfläche');
    const ak = kind === 'win' ? 'win' : 'opaque';
    return [crow(L('一次反射', 'One bounce', 'Eine Reflexion'), step(name, `${fmt(A)} m²`, null, false, ak), op('×'), step(L('光伏有效辐照', 'Effective for PV', 'Wirksam für PV'), kwm(A > 0 ? (E * g) / A : 0), L('按面积加权的立面平均；点"窗面年辐照从哪来"的条看分项', 'facades weighted by area; the bars below break it down', 'Fassaden nach Fläche gewichtet; die Balken unten zerlegen es'), false, 'rays'), op('÷'), ghiS(), op('='), step(L('等效面积', 'Equivalent area', 'Äquivalente Fläche'), `${fmt(E)} m²`, null, true)),
      crow(L('能耗模型', 'Energy model', 'Energiemodell'), step(name, `${fmt(A)} m²`, null, false, ak), op('×'), step(L('光伏有效辐照', 'Effective for PV', 'Wirksam für PV'), kwm(A > 0 ? (Em * g) / A : 0), L('地面反射按固定项', 'fixed ground term', 'fester Bodenterm'), false, 'grdModel'), op('÷'), ghiS(), op('='), step(L('等效面积', 'Equivalent area', 'Äquivalente Fläche'), `${fmt(Em)} m²`, null, true))];
  }
  if (kind === 'roof' && sa.roof) {
    const name = (p) => (p.tilt < 0.5 ? L('平顶', 'Flat', 'Flach') : `${bearing(p.az)} · ${fmt(p.tilt)}°`);
    return [...sa.roof.planes.map((p) => crow(name(p), step(L('坡面面积', 'Plane area', 'Dachfläche'), `${fmt(p.area)} m²`, null, false, 'roof'), op('×'), step(L('光伏有效辐照', 'Effective for PV', 'Wirksam für PV'), kwm(p.H.pv), L(`天空可视比 ${fmt(p.svf * 100)}%`, `sky view ${fmt(p.svf * 100)}%`, `Himmelssicht ${fmt(p.svf * 100)} %`)), op('÷'), ghiS(), op('='), step(L('等效面积', 'Equivalent area', 'Äquivalente Fläche'), `${fmt((p.area * p.H.pv) / g)} m²`, null, true))),
      crow(L('合计', 'Total', 'Summe'), step(L('屋顶', 'Roof', 'Dach'), `${fmt(eq.roof)} m²`, roofMode(sa.roof), true))];
  }
  const H = all.H;
  return [crow(L('一次反射', 'One bounce', 'Eine Reflexion'), step(L('直射（含环日）', 'Beam (with circumsolar)', 'Direkt (mit zirkumsolar)'), kwm(H.beam)), op('+'), step(L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), kwm(H.sky)), op('+'), step(L('反射', 'Reflected', 'Reflektiert'), kwm(H.refl)), op('='), step('', kwm(H.oneBounce), null, true)),
    crow(L('能耗模型', 'Energy model', 'Energiemodell'), step(L('直射（含环日）', 'Beam (with circumsolar)', 'Direkt (mit zirkumsolar)'), kwm(H.beam)), op('+'), step(L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), kwm(H.sky)), op('+'), step(L('固定地面反射', 'Fixed ground reflection', 'Feste Bodenreflexion'), kwm(H.grd)), op('='), step('', kwm(H.model), null, true)),
    crow(L('无遮挡', 'Unshaded', 'Unverschattet'), step(L('直射（含环日）', 'Beam (with circumsolar)', 'Direkt (mit zirkumsolar)'), kwm(H.beam0)), op('+'), step(L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), kwm(H.sky0)), op('+'), step(L('固定地面反射', 'Fixed ground reflection', 'Feste Bodenreflexion'), kwm(H.grd)), op('='), step('', kwm(H.open), null, true))];
}

// a segment of the bars: row 0 unshaded, 1 energy model, 2 one bounce, 3 effective for PV; part 0 beam, 1 sky, 2 reflected
function calcSource(row, part, A, sa, o) {
  const H = A.H, v = A.view, iamD = sa.iamDiff;
  const share = H.beam0 > 0 ? H.beam / H.beam0 : 0, svf = H.sky0 > 0 ? H.sky / H.sky0 : 0, iamB = H.beam > 0 ? H.beamIam / H.beam : 0;
  const beam0 = () => step(L('无遮挡直射（含环日）', 'Unshaded beam (with circumsolar)', 'Unverschattet direkt (mit zirkumsolar)'), kwm(H.beam0), L('Σ 逐时 DNI × cosθ，加 Hay–Davies 环日部分', 'Σ hourly DNI × cosθ, plus the Hay–Davies circumsolar part', 'Σ stündlich DNI × cosθ, plus zirkumsolarer Anteil nach Hay–Davies'), false, 'weather');
  const sky0 = () => step(L('无遮挡天空散射', 'Unshaded sky diffuse', 'Unverschattet Himmelsdiffus'), kwm(H.sky0), L('Σ 逐时 DHI × (1 − A_i) × 0.5：竖直面看到一半天空', 'Σ hourly DHI × (1 − A_i) × 0.5: a vertical wall sees half the sky', 'Σ stündlich DHI × (1 − A_i) × 0,5: eine senkrechte Wand sieht den halben Himmel'), false, 'hd');
  const beamR = crow(L('直射', 'Beam', 'Direkt'), beam0(), op('×'), step(L('未遮挡比例', 'Unshaded share', 'Unverschatteter Anteil'), pctS(share), L('能耗模型的遮挡表：每月中旬逐时，立面采样点里没被挡住的比例', 'the energy model\'s shading table: share of the sample points not blocked, every hour of the middle day of each month', 'Verschattungstabelle des Energiemodells: unverschatteter Anteil der Punkte, jede Stunde am mittleren Tag jedes Monats'), false, 'shade'), op('='), step('', kwm(H.beam), null, true));
  const skyR = crow(L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), sky0(), op('×'), step(L('天空可视比', 'Sky view', 'Himmelssicht'), pctS(svf), L('相对无遮挡竖直面，按周边轮廓的高度角算', 'relative to an open vertical wall, from the elevation of the surroundings', 'relativ zu einer freien senkrechten Wand, aus dem Höhenwinkel der Umgebung'), false, 'svf'), op('='), step('', kwm(H.sky), null, true));
  const grdR = crow(L('地面反射', 'Ground reflection', 'Bodenreflexion'), step(L('反射率', 'Reflectance', 'Reflexionsgrad'), '0.2', L('能耗模型的常数', 'constant of the energy model', 'Konstante des Energiemodells'), false, 'grdModel'), op('×'), step(L('水平面年辐照', 'Horizontal irradiation', 'Horizontalstrahlung'), kwm(sa.ghi), null, false, 'weather'), op('×'), step(L('看到的地面', 'Ground seen', 'Gesehener Boden'), '0.5', L('竖直面无遮挡时的地面视角系数；不看周边', 'view factor of the ground from an open vertical wall; whatever the surroundings', 'Sichtfaktor zum Boden einer freien senkrechten Wand; unabhängig von der Umgebung'), false, 'grdModel'), op('='), step('', kwm(H.grd), null, true));
  const reflRow = (name, vf, rk, seen, val) => crow(name, step(L('视野占比', 'Share of the view', 'Anteil am Sichtfeld'), pctS(vf), null, false, 'rays'), op('×'), step(L('反射率', 'Reflectance', 'Reflexionsgrad'), '', null, false, rk), op('×'), step(L('被看到部分的平均年辐照', 'Mean irradiation of what is seen', 'Mittlere Einstrahlung des Gesehenen'), kwm(seen), L('它被晒到的直射和天空散射', 'the beam where it is sunlit and the sky diffuse it gets', 'Direktstrahlung wo besonnt, und Himmelsdiffus'), false, 'rays'), op('='), step('', kwm(val), null, true));
  const names = [L('直射（含环日）', 'Beam (with circumsolar)', 'Direkt (mit zirkumsolar)'), L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), L('反射', 'Reflected', 'Reflektiert')];
  const rowsN = [L('无遮挡', 'Unshaded', 'Unverschattet'), L('能耗模型', 'Energy model', 'Energiemodell'), L('一次反射', 'One bounce', 'Eine Reflexion'), L('光伏有效', 'Effective for PV', 'Wirksam für PV')];
  const title = `${rowsN[row]} · ${names[part]}`;
  let rows;
  const arRow = () => crow(L('入射角', 'Incidence', 'Einfall'), step(L('a_r', 'a_r', 'a_r'), '', null, false, 'ar'), op('→'), step(L('直射（加权平均）', 'Beam (weighted mean)', 'Direkt (gewichtetes Mittel)'), fmt(iamB, 3), null, false, 'iamB'), step(L('散射和反射', 'Diffuse and reflected', 'Diffus und reflektiert'), fmt(iamD, 3), null, false, 'iamD'));
  if (part === 0) rows = row === 0 ? [crow(L('直射', 'Beam', 'Direkt'), beam0())] : row < 3 ? [beamR] : [beamR, crow(L('光伏', 'PV', 'PV'), step(L('直射', 'Beam', 'Direkt'), kwm(H.beam)), op('×'), step(L('入射角修正', 'Incidence-angle modifier', 'Einfallswinkelkorrektur'), fmt(iamB, 3), null, false, 'iamB'), op('='), step('', kwm(H.beamIam), null, true)), arRow()];
  else if (part === 1) rows = row === 0 ? [crow(L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), sky0())] : row < 3 ? [skyR] : [skyR, crow(L('光伏', 'PV', 'PV'), step(L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), kwm(H.sky)), op('×'), step(L('入射角修正（散射）', 'Incidence-angle modifier (diffuse)', 'Einfallswinkelkorrektur (diffus)'), fmt(iamD, 3), null, false, 'iamD'), op('='), step('', kwm(H.sky * iamD), null, true)), arRow()];
  else if (row < 2) rows = [grdR];
  else {
    rows = [reflRow(L('地面', 'Ground', 'Boden'), v.ground, 'rhoG', A.seen.g, H.reflG), reflRow(L('墙面', 'Walls', 'Wände'), v.wall, 'rhoW', A.seen.w, H.reflW), reflRow(L('屋顶', 'Roofs', 'Dächer'), v.roof, 'rhoR', A.seen.r, H.reflR),
      crow(L('合计', 'Total', 'Summe'), step(L('地面', 'Ground', 'Boden'), kwm(H.reflG)), op('+'), step(L('墙面', 'Walls', 'Wände'), kwm(H.reflW)), op('+'), step(L('屋顶', 'Roofs', 'Dächer'), kwm(H.reflR)), op('='), step(L('一次反射', 'One bounce', 'Eine Reflexion'), kwm(H.refl), L(`能耗模型的固定项是 ${fmt(H.grd)}`, `the energy model's fixed term is ${fmt(H.grd)}`, `fester Term des Energiemodells: ${fmt(H.grd)}`), true))];
    if (row === 3) rows.push(crow(L('光伏', 'PV', 'PV'), step(L('反射', 'Reflected', 'Reflektiert'), kwm(H.refl)), op('×'), step(L('入射角修正（散射）', 'Incidence-angle modifier (diffuse)', 'Einfallswinkelkorrektur (diffus)'), fmt(iamD, 3), null, false, 'iamD'), op('='), step('', kwm(H.refl * iamD), null, true)), arRow());
    rows.push(h('div', { class: 'sa-actions' }, h('button', { type: 'button', class: 'btn small', onclick: () => o.onMark?.('refl') }, L('在 3D 视图和地图上标出反射回来的邻楼', 'Mark the neighbours that reflect, in the 3D view and on the map', 'Reflektierende Nachbarn in 3D-Ansicht und Karte markieren'))));
  }
  if (part < 2 && row > 0) rows.push(h('div', { class: 'sa-actions' }, h('button', { type: 'button', class: 'btn small', onclick: () => o.onMark?.('block') }, L('在 3D 视图和地图上标出挡光的邻楼', 'Mark the neighbours that block, in the 3D view and on the map', 'Verschattende Nachbarn in 3D-Ansicht und Karte markieren'))));
  return { title, rows };
}

// a month-hour (cell of the heat map or dot of the sun path); F: the facade or null for all windows
function calcCell(k, A, F, sa, o) {
  const m = Math.floor(k / 24), hu = k % 24, hl = (((hu + o.tz) % 24) + 24) % 24, days = MDAYS[m], iamD = sa.iamDiff, c = A.mhc, sun = sa.sun[k];
  const b0 = c.beam0[k], b = c.beam[k], bi = c.beamIam[k], sk = c.sky[k], r = c.reflG[k] + c.reflW[k] + c.reflR[k], tot = bi + (sk + r) * iamD;
  const t = `${MONTHS[m]} ${String(hl).padStart(2, '0')}:00–${String((hl + 1) % 24).padStart(2, '0')}:00`;
  const rel = sun && F ? ((sun.az - F.azimuth + 540) % 360) - 180 : null;
  const rows = [
    sun ? crow(L('太阳', 'Sun', 'Sonne'), step(L('高度角', 'Altitude', 'Höhenwinkel'), `${fmt(sun.alt)}°`, null, false, 'sun'), step(L('方位', 'Azimuth', 'Azimut'), bearing(sun.az), null, false, 'sun'),
      F ? step(L('相对立面', 'Relative to the facade', 'Relativ zur Fassade'), `${fmt(rel)}°`, Math.abs(rel) >= 90 ? L('在立面背后，没有直射', 'behind the facade: no beam', 'hinter der Fassade: keine Direktstrahlung') : null) : null,
      F && Math.abs(rel) < 90 ? step(L('直射未遮挡', 'Beam unshaded', 'Direkt unverschattet'), pctS(F.direct[k]), L('太阳轨迹图上这个点的颜色', 'the colour of this dot in the sun path', 'Farbe dieses Punkts in der Sonnenbahn'), false, 'shade') : null)
      : crow(L('太阳', 'Sun', 'Sonne'), step('', L('在地平线以下', 'below the horizon', 'unter dem Horizont'))),
    crow(L('直射', 'Beam', 'Direkt'), step(L('无遮挡', 'Unshaded', 'Unverschattet'), kwh2(b0), null, false, 'weather'), op('×'), step(L('未遮挡比例', 'Unshaded share', 'Unverschatteter Anteil'), b0 > 0 ? pctS(b / b0) : '–', null, false, 'shade'), op('×'), step(L('入射角修正', 'Incidence-angle modifier', 'Einfallswinkelkorrektur'), b > 0 ? fmt(bi / b, 3) : '–', null, false, 'iamB'), op('='), step('', kwh2(bi), null, true)),
    crow(L('合计', 'Total', 'Summe'), step(L('直射', 'Beam', 'Direkt'), kwh2(bi)), op('+'), step(L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), kwh2(sk * iamD), `${fmt(sk, 2)} × ${fmt(iamD, 3)}`, false, 'svf'), op('+'), step(L('反射', 'Reflected', 'Reflektiert'), kwh2(r * iamD), `${fmt(r, 2)} × ${fmt(iamD, 3)}`, false, 'rays'), op('='),
      step(L('当月这一小时', 'This hour in the month', 'Diese Stunde im Monat'), kwh2(tot)), op('÷'), step(L('天数', 'Days', 'Tage'), `${days}`, null, false, 'calendar'), op('='), step(L('平均', 'Mean', 'Mittel'), `${fmt((tot * 1000) / days)} W/m²`, null, true)),
    crow(L('输入', 'Inputs', 'Eingaben'), step(L('地面', 'Ground', 'Boden'), '', null, false, 'rhoG'), step(L('墙面', 'Walls', 'Wände'), '', null, false, 'rhoW'), step(L('屋顶', 'Roofs', 'Dächer'), '', null, false, 'rhoR'), step('a_r', '', null, false, 'ar')),
    h('div', { class: 'sa-actions' }, h('span', { class: 'sa-note' }, L(`3D 视图的太阳已调到 ${MONTHS[m]} ${String(hl).padStart(2, '0')}:30`, `The sun of the 3D view is now at ${MONTHS[m]} ${String(hl).padStart(2, '0')}:30`, `Die Sonne der 3D-Ansicht steht jetzt auf ${MONTHS[m]} ${String(hl).padStart(2, '0')}:30`)),
      h('button', { type: 'button', class: 'btn small', onclick: () => o.onShow3D?.() }, L('看 3D 视图 ↑', 'Show the 3D view ↑', '3D-Ansicht zeigen ↑'))),
  ];
  o.onSun?.(m, hl + 0.5);
  return { title: `${F ? `${o.dir[F.orient] || ''} ${F.id}` : L('全部窗户', 'All windows', 'Alle Fenster')} · ${t}`, rows };
}

// a neighbour
function calcNb(n, sa, o) {
  const rows = [
    !n.own ? crow(L('位置', 'Where', 'Lage'), step(L('高度', 'Height', 'Höhe'), `${fmt(n.height)} m`, null, false, 'nbs'), step(L('最近距离', 'Nearest distance', 'Kleinster Abstand'), `${fmt(n.dist)} m`, L('两栋楼轮廓之间', 'between the two outlines', 'zwischen den Umrissen'), false, 'nbs'), step(L('视高度角', 'Elevation', 'Höhenwinkel'), `${fmt(n.elev)}°`, L(`从本楼半高（${fmt(sa.zMid)} m）看它的顶`, `of its top seen from half the building's height (${fmt(sa.zMid)} m)`, `seiner Oberkante von halber Gebäudehöhe (${fmt(sa.zMid)} m)`), false, 'height')) : null,
    crow(L('挡掉', 'Blocks', 'Nimmt'), step(L('直射', 'Beam', 'Direkt'), `${fmt(n.blockedBeam / 1000, 1)} MWh/a`, L('它先挡住光线的那些时刻，按能耗模型的直射损失分摊', 'the hours it blocks first, share of the energy model\'s lost beam', 'die Stunden, in denen es zuerst verschattet, Anteil am Direktverlust des Energiemodells'), false, 'shade'), op('+'),
      step(L('天空散射', 'Sky diffuse', 'Himmelsdiffus'), `${fmt(n.blockedSky / 1000, 1)} MWh/a`, L(`它占外墙和屋顶上半球视野的 ${pctS(n.skyShare)}`, `it fills ${pctS(n.skyShare)} of the upper view of walls and roof`, `es füllt ${pctS(n.skyShare)} der oberen Sicht von Wänden und Dach`), false, 'rays'), op('='), step('', `${fmt(n.blocked / 1000, 1)} MWh/a`, null, true)),
    n.blockMH ? h('div', { class: 'sa-subhead' }, L('它在哪些月份、哪些时刻挡住直射（kWh，本地时间）', 'When it blocks the beam (kWh, local time)', 'Wann es die Direktstrahlung nimmt (kWh, Ortszeit)')) : null,
    n.blockMH ? h('div', { class: 'sa-chart sa-nbheat' }) : null,
    crow(L('反射回', 'Reflects', 'Reflektiert'), step(L('它的墙面和屋顶占视野', 'Its walls and roofs in the view', 'Seine Wände und Dächer im Sichtfeld'), pctS(n.reflShare), L('按本楼外墙和屋顶的面积和视角系数平均', 'mean over the walls and roof of the building, by area and view factor', 'Mittel über Wände und Dach des Gebäudes, nach Fläche und Sichtfaktor'), false, 'rays'), op('×'), step(L('反射率（墙面、屋顶加权）', 'Reflectance (walls and roofs weighted)', 'Reflexionsgrad (Wände und Dächer gewichtet)'), fmt(n.reflRho, 2), null, false, 'rhoMix'), op('×'),
      step(L('被看到部分的平均年辐照', 'Mean irradiation of what is seen', 'Mittlere Einstrahlung des Gesehenen'), kwm(n.reflSeen), null, false, 'rays'), op('×'), step(L('外墙和屋顶面积', 'Walls and roof', 'Wände und Dach'), `${fmt(sa.areaAll)} m²`, null, false, 'opaque'), op('='), step('', `${fmt(n.reflected / 1000, 1)} MWh/a`, null, true)),
  ];
  return { title: n.own ? L('本楼自身', 'The building itself', 'Das Gebäude selbst') : o.nbLabel(n.id), rows };
}

// neighbours: what they block against height, distance, elevation or the share of the view, with rank correlations
const NB_X = () => [['height', L('高度 m', 'Height m', 'Höhe m'), (n) => n.height], ['dist', L('最近距离 m', 'Nearest distance m', 'Kleinster Abstand m'), (n) => n.dist],
  ['elev', L('视高度角 °', 'Elevation °', 'Höhenwinkel °'), (n) => n.elev], ['view', L('占视野 %', 'Share of the view %', 'Anteil am Sichtfeld %'), (n) => n.skyShare * 100]];
function spearman(x, y) {
  const n = x.length;
  if (n < 3) return null;
  const rank = (a) => { const o = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]), r = new Array(n); let i = 0; while (i < n) { let j = i; while (j + 1 < n && o[j + 1][0] === o[i][0]) j++; for (let t = i; t <= j; t++) r[o[t][1]] = (i + j) / 2; i = j + 1; } return r; };
  const rx = rank(x), ry = rank(y), mx = rx.reduce((a, v) => a + v, 0) / n, my = ry.reduce((a, v) => a + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (rx[i] - mx) * (ry[i] - my); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - my) ** 2; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}
function scatter(box, sa, o, xKey, yKey, onHover, onPick) {
  const fy = yKey === 'beam' ? (n) => n.blockedBeam / 1000 : (n) => n.blocked / 1000;
  const pts = sa.neighbours.filter((n) => !n.own && fy(n) > 0);
  box.replaceChildren();
  if (pts.length < 2) return null;
  const [, xLabel, fx] = NB_X().find(([k]) => k === xKey);
  const W = Math.max(300, Math.round(box.clientWidth || o.width || 520)), Hh = 210, ml = 48, mr = 12, mt = 10, mb = 36;
  const s = sv('svg', { viewBox: `0 0 ${W} ${Hh}`, width: '100%', role: 'img' }, box);
  s.style.display = 'block';
  const xs = pts.map(fx), ys = pts.map(fy);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); const pad = (x1 - x0) * 0.06 || 1; x0 -= pad; x1 += pad;
  const ylo = Math.max(1e-3, Math.min(...ys)), yhi = Math.max(...ys), l0 = Math.floor(Math.log10(ylo)), l1 = Math.ceil(Math.log10(yhi * 1.01));
  const X = (v) => ml + ((v - x0) / (x1 - x0)) * (W - ml - mr), Y = (v) => mt + (1 - (Math.log10(Math.max(ylo, v)) - l0) / Math.max(1, l1 - l0)) * (Hh - mt - mb);
  for (let e = l0; e <= l1; e++) {
    sv('line', { x1: ml, x2: W - mr, y1: Y(10 ** e), y2: Y(10 ** e), stroke: 'var(--line)', 'stroke-dasharray': '2 3' }, s);
    const t = sv('text', { x: ml - 5, y: Y(10 ** e) + 4, 'text-anchor': 'end', 'font-size': 10.5, fill: 'var(--muted)' }, s); t.textContent = fmt(10 ** e, e < 0 ? -e : 0);
  }
  const step0 = (() => { const r = (x1 - x0) / 5, p = 10 ** Math.floor(Math.log10(r)); return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= r) || r; })();
  for (let v = Math.ceil(x0 / step0) * step0; v <= x1; v += step0) { const t = sv('text', { x: X(v), y: Hh - mb + 15, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--muted)' }, s); t.textContent = fmt(v); sv('line', { x1: X(v), x2: X(v), y1: Hh - mb, y2: Hh - mb + 4, stroke: 'var(--line-2)' }, s); }
  sv('line', { x1: ml, x2: W - mr, y1: Hh - mb, y2: Hh - mb, stroke: 'var(--line-2)' }, s);
  const cx = sv('text', { x: (ml + W - mr) / 2, y: Hh - 4, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--fg-2)' }, s); cx.textContent = xLabel;
  const cy = sv('text', { x: 12, y: mt + (Hh - mt - mb) / 2, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--fg-2)', transform: `rotate(-90 12 ${mt + (Hh - mt - mb) / 2})` }, s); cy.textContent = yKey === 'beam' ? L('挡掉的直射 MWh/a（对数）', 'Beam blocked MWh/a (log)', 'Genommene Direktstrahlung MWh/a (log)') : L('挡掉 MWh/a（对数）', 'Blocks MWh/a (log)', 'Nimmt MWh/a (log)');
  const R = NB_RAMP.block[o.dark ? 'dark' : 'light'], top = Math.max(...ys);
  pts.forEach((n, i) => {
    const c = sv('circle', { cx: X(xs[i]).toFixed(1), cy: Y(ys[i]).toFixed(1), r: 5, fill: ramp(R, ys[i] / top), stroke: 'var(--surface)', 'stroke-width': 1.5, class: 'sa-dot', tabindex: 0 }, s);
    bindTip(box, c, `<b>${o.nbLabel(n.id)}</b><br>${L('高', 'Height', 'Höhe')} ${fmt(n.height)} m · ${L('最近距离', 'nearest', 'Abstand')} ${fmt(n.dist)} m · ${L('视高度角', 'elevation', 'Höhenwinkel')} ${fmt(n.elev)}° · ${L('占视野', 'view', 'Sichtfeld')} ${pctS(n.skyShare)}<br>${L('挡掉', 'Blocks', 'Nimmt')} ${fmt(ys[i], 1)} · ${L('反射回', 'reflects', 'reflektiert')} ${fmt(n.reflected / 1000, 1)} MWh/a`);
    c.addEventListener('mouseenter', () => onHover(String(n.id)));
    c.addEventListener('mouseleave', () => onHover(null));
    const go = () => { for (const d of s.querySelectorAll('.sa-dot.on')) d.classList.remove('on'); c.classList.add('on'); onPick(n); };
    c.addEventListener('click', go); c.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });
  return NB_X().map(([k, lab, f]) => [k, lab, spearman(pts.map(f), ys)]);
}

// ---------- roof ----------
const roofMode = (r) => ({
  flat: L('平屋顶', 'flat roof', 'Flachdach'),
  gabled: L(`双坡屋顶，建在最小外接矩形上，倾角 ${fmt(r.planes[0]?.tilt)}°`, `gable roof over the minimum-area rectangle, pitch ${fmt(r.planes[0]?.tilt)}°`, `Satteldach über dem kleinsten umschließenden Rechteck, Neigung ${fmt(r.planes[0]?.tilt)}°`),
  hipped: L(`四坡屋顶，建在最小外接矩形上，倾角 ${fmt(r.planes[0]?.tilt)}°`, `hipped roof over the minimum-area rectangle, pitch ${fmt(r.planes[0]?.tilt)}°`, `Walmdach über dem kleinsten umschließenden Rechteck, Neigung ${fmt(r.planes[0]?.tilt)}°`),
  inset: L(`截顶坡屋面：各外露边向内起坡 ${fmt(r.planes.find((p) => p.tilt > 0)?.tilt)}°，中间平顶`, `truncated hip: every exposed edge slopes inwards at ${fmt(r.planes.find((p) => p.tilt > 0)?.tilt)}°, flat in the middle`, `abgestumpftes Walmdach: jede freie Kante steigt mit ${fmt(r.planes.find((p) => p.tilt > 0)?.tilt)}° nach innen, Mitte flach`),
}[r.mode] || r.mode);
function roofTip(sa, eq) {
  const r = sa.roof;
  return L(`${roofMode(r)}，屋脊高 ${fmt(r.ridge, 1)} m；坡面合计 ${fmt(r.area)} m²（占地 ${fmt(r.foot)} m²）。不计遮挡时 ${fmt(eq.roofOpen)} m²。能耗模型的屋顶仍按水平、不计遮挡。`,
    `${roofMode(r)}, ridge ${fmt(r.ridge, 1)} m; planes ${fmt(r.area)} m² in all (footprint ${fmt(r.foot)} m²). Without shading ${fmt(eq.roofOpen)} m². The energy model still takes the roof horizontal and unshaded.`,
    `${roofMode(r)}, First ${fmt(r.ridge, 1)} m; Dachflächen zusammen ${fmt(r.area)} m² (Grundfläche ${fmt(r.foot)} m²). Ohne Verschattung ${fmt(eq.roofOpen)} m². Das Energiemodell rechnet das Dach weiter horizontal und unverschattet.`);
}
function roofTable(sa) {
  const r = sa.roof;
  const rows = r.planes.slice().sort((a, b) => b.area - a.area);
  const name = (p) => (p.tilt < 0.5 ? L('平顶', 'Flat', 'Flach') : `${bearing(p.az)} · ${fmt(p.tilt)}°`);
  return h('table', { class: 't sa-roof' },
    h('thead', {}, h('tr', {}, h('th', {}, L('坡面', 'Plane', 'Dachfläche')), h('th', { class: 'num' }, L('面积 m²', 'Area m²', 'Fläche m²')), h('th', { class: 'num' }, L('天空可视比', 'Sky view', 'Himmelssicht')),
      h('th', { class: 'num' }, L('不计遮挡', 'Unshaded', 'Unverschattet')), h('th', { class: 'num' }, L('一次反射', 'One bounce', 'Eine Reflexion')), h('th', { class: 'num' }, L('光伏有效', 'For PV', 'Für PV')), h('th', { class: 'num' }, L('等效 m²', 'Equiv. m²', 'Äquiv. m²')))),
    h('tbody', {}, ...rows.map((p) => h('tr', { title: L(`直射 ${fmt(p.H.beam)}，天空散射 ${fmt(p.H.sky)}，反射 ${fmt(p.H.refl)}（固定地面反射项为 ${fmt(p.H.grd)}）；${p.pts} 个采样点`, `beam ${fmt(p.H.beam)}, sky diffuse ${fmt(p.H.sky)}, reflected ${fmt(p.H.refl)} (the fixed ground term would be ${fmt(p.H.grd)}); ${p.pts} sample points`, `direkt ${fmt(p.H.beam)}, Himmel ${fmt(p.H.sky)}, reflektiert ${fmt(p.H.refl)} (fester Bodenterm ${fmt(p.H.grd)}); ${p.pts} Stützpunkte`) },
      h('td', { class: 'nm' }, name(p)), h('td', { class: 'num' }, fmt(p.area)), h('td', { class: 'num' }, `${fmt(p.svf * 100)}%`),
      h('td', { class: 'num' }, fmt(p.H.open)), h('td', { class: 'num' }, fmt(p.H.oneBounce)), h('td', { class: 'num' }, fmt(p.H.pv)), h('td', { class: 'num' }, fmt((p.area * p.H.pv) / sa.ghi))))));
}

// ---------- the card ----------
// o: { sa, model, fid, dark, tz, dir (orientation labels), onFacade(fid), nbLabel(id), onNbHover(id | null),
//      onSun(month 0–11, local hour), onShow3D(), onMark('block' | 'refl' | null), mark (the current one) }
export function renderSolar(root, o) {
  const { sa, model } = o;
  const { eq, mhWin } = pvAreas(sa, model);
  const all = aggregate(sa, model, 'all');
  const sel = o.fid && sa.facades.some((F) => F.id === o.fid) ? o.fid : 'all';
  const A = sel === 'all' ? all : aggregate(sa, model, sel), F = sel === 'all' ? null : A.list[0];
  // the sun path needs one facade: the one chosen, else the one with most windows
  const Fp = F || sa.facades.slice().sort((a, b) => (model.facades[b.i]?.windowArea || 0) - (model.facades[a.i]?.windowArea || 0))[0] || null;
  const Ap = Fp ? (F ? A : aggregate(sa, model, Fp.id)) : null;
  SRC = sourcesOf(sa, o, eq); CUR = o;
  if (root._bid !== model.id) { root._bid = model.id; root._open = null; }   // a calculation left open stays open after a recalculation
  const pct = (a, b) => (b > 0 ? `${fmt((100 * a) / b)}%` : '–');
  const tip = L(`遮挡：150 m 内邻楼和本楼自身（棱柱，平顶），每月取中旬一天、每小时一次，和能耗模型相同。一次反射：从立面采样点向整个视野发射光线，打到地面、墙面或屋顶，按它们被晒到的直射和天空散射乘反射率 ${RHO}（EnergyPlus 地面和遮挡面的默认值）计入；不算多次反射和玻璃幕墙的镜面反射。屋顶按坡面算（规则同 3D 视图），屋顶上的点不把本楼自身算作遮挡。光伏有效辐照再乘入射角修正（Martin & Ruiz，a_r = ${A_R}）。等效光伏面积 = Σ 面积 × 有效辐照 ÷ 水平面无遮挡辐照 ${fmt(sa.ghi)} kWh/m²。能耗模型本身仍用固定的地面反射。`,
    `Shading: neighbours within 150 m and the building itself (prisms, flat tops), the middle day of each month at every hour, as in the energy model. One bounce: rays from sample points on the facade over the whole field of view hit the ground, walls or roofs, which reflect the beam and sky diffuse they receive times ${RHO} (EnergyPlus default for the ground and shading surfaces); no further bounces, no specular reflection from glass. The roof is split into planes as in the 3D view; points on it do not count the building itself as an obstacle. Effective irradiance for PV adds the incidence-angle modifier (Martin & Ruiz, a_r = ${A_R}). Equivalent PV area = Σ area × effective irradiance ÷ unshaded horizontal irradiation ${fmt(sa.ghi)} kWh/m². The energy model itself keeps the fixed ground reflection.`,
    `Verschattung: Nachbarn im Umkreis von 150 m und das Gebäude selbst (Prismen, flach), Monatsmitte zu jeder Stunde, wie im Energiemodell. Eine Reflexion: Strahlen von Punkten der Fassade über das ganze Sichtfeld treffen Boden, Wände oder Dächer, die ihre Direkt- und Himmelsstrahlung mal ${RHO} reflektieren (EnergyPlus-Standard für Boden und Verschattungsflächen); keine weiteren Reflexionen, keine spiegelnde Reflexion von Glas. Das Dach wird wie in der 3D-Ansicht in Flächen geteilt; Punkte darauf zählen das Gebäude selbst nicht als Hindernis. Wirksame Einstrahlung für PV mit Einfallswinkelkorrektur (Martin & Ruiz, a_r = ${A_R}). Äquivalente PV-Fläche = Σ Fläche × wirksame Einstrahlung ÷ unverschattete Horizontalstrahlung ${fmt(sa.ghi)} kWh/m². Das Energiemodell selbst behält die feste Bodenreflexion.`);
  const eqBox = h('div', { class: 'calc sa-calc', hidden: true });
  const stat = (k, v, sub, title, kind) => {
    const go = (e) => { root._open = { t: 'eq', kind }; for (const d of e.currentTarget.parentNode.children) d.classList.toggle('on', d === e.currentTarget); showCalc(eqBox, k, calcEq(kind, sa, eq, all), () => { root._open = null; stats.querySelectorAll('.on').forEach((d) => d.classList.remove('on')); }); };
    return h('div', { title: title || null, class: 'go', tabindex: 0, role: 'button', onclick: go, onkeydown: (e) => { if (e.key === 'Enter') go(e); } }, h('dt', {}, k), h('dd', {}, h('b', {}, v), sub ? h('small', { class: 'sa-sub' }, sub) : null));
  };
  const eqTip = (what, a, area, H, m) => L(`${what}：Σ 面积 ${fmt(area)} m² × 有效辐照 ÷ ${fmt(sa.ghi)}。按一次反射 ${fmt(a)} m²，按能耗模型的固定地面反射 ${fmt(m)} m²。`, `${what}: Σ area ${fmt(area)} m² × effective irradiance ÷ ${fmt(sa.ghi)}. With one bounce ${fmt(a)} m², with the energy model's fixed ground reflection ${fmt(m)} m².`, `${what}: Σ Fläche ${fmt(area)} m² × wirksame Einstrahlung ÷ ${fmt(sa.ghi)}. Mit einer Reflexion ${fmt(a)} m², mit der festen Bodenreflexion des Energiemodells ${fmt(m)} m².`);
  const stats = h('dl', { class: 'stats sa-stats' },
    stat(L('等效光伏面积 · 窗', 'Equivalent PV area · windows', 'Äquivalente PV-Fläche · Fenster'), `${fmt(eq.win)} m²`, L(`窗 ${fmt(eq.winArea)} m² 的 ${pct(eq.win, eq.winArea)}`, `${pct(eq.win, eq.winArea)} of ${fmt(eq.winArea)} m² windows`, `${pct(eq.win, eq.winArea)} von ${fmt(eq.winArea)} m² Fenster`), eqTip(L('窗', 'Windows', 'Fenster'), eq.win, eq.winArea, null, eq.winModel), 'win'),
    stat(L('等效光伏面积 · 外墙', 'Equivalent PV area · walls', 'Äquivalente PV-Fläche · Wände'), `${fmt(eq.opaque)} m²`, L(`不透明墙 ${fmt(eq.opaqueArea)} m² 的 ${pct(eq.opaque, eq.opaqueArea)}`, `${pct(eq.opaque, eq.opaqueArea)} of ${fmt(eq.opaqueArea)} m² opaque wall`, `${pct(eq.opaque, eq.opaqueArea)} von ${fmt(eq.opaqueArea)} m² opake Wand`), eqTip(L('外墙不透明部分', 'Opaque walls', 'Opake Wände'), eq.opaque, eq.opaqueArea, null, eq.opaqueModel), 'opaque'),
    stat(L('等效光伏面积 · 屋顶', 'Equivalent PV area · roof', 'Äquivalente PV-Fläche · Dach'), `${fmt(eq.roof)} m²`, L(`屋面 ${fmt(eq.roofArea)} m² 的 ${pct(eq.roof, eq.roofArea)}`, `${pct(eq.roof, eq.roofArea)} of ${fmt(eq.roofArea)} m² roof`, `${pct(eq.roof, eq.roofArea)} von ${fmt(eq.roofArea)} m² Dach`),
      sa.roof ? roofTip(sa, eq) : null, 'roof'),
    stat(L('窗面年辐照', 'Irradiation on the windows', 'Einstrahlung auf die Fenster'), `${fmt(all.H.oneBounce)} ${KWM}`, L(`能耗模型 ${fmt(all.H.model)} · 无遮挡 ${fmt(all.H.open)}`, `energy model ${fmt(all.H.model)} · unshaded ${fmt(all.H.open)}`, `Energiemodell ${fmt(all.H.model)} · unverschattet ${fmt(all.H.open)}`),
      L('按窗面积加权，含一次反射，未乘入射角修正', 'Window-area weighted, with one bounce, before the incidence-angle modifier', 'Nach Fensterfläche gewichtet, mit einer Reflexion, vor der Einfallswinkelkorrektur'), 'irr'));

  // facade selector
  const facs = sa.facades.slice().sort((a, b) => (model.facades[b.i]?.windowArea || 0) - (model.facades[a.i]?.windowArea || 0));
  const select = h('select', { class: 'sa-fsel', onchange: (e) => o.onFacade(e.target.value) },
    h('option', { value: 'all', selected: sel === 'all' }, L('全部窗户（按面积加权）', 'All windows (area weighted)', 'Alle Fenster (flächengewichtet)')),
    ...facs.map((G) => h('option', { value: G.id, selected: G.id === sel }, `${o.dir[G.orient] || ''} ${G.id} · ${L('窗', 'windows', 'Fenster')} ${fmt(model.facades[G.i]?.windowArea || 0)} m²`)));
  const v = A.view;
  const viewLine = h('div', { class: 'sa-view' },
    F ? h('span', {}, L(`天空可视比 ${fmt(F.svf * 100)}%（能耗模型）`, `Sky view ${fmt(F.svf * 100)}% (energy model)`, `Himmelssicht ${fmt(F.svf * 100)} % (Energiemodell)`)) : null,
    h('span', {}, L(`视野：天空 ${fmt(v.sky * 100)}% · 地面 ${fmt(v.ground * 100)}% · 墙面 ${fmt(v.wall * 100)}% · 屋顶 ${fmt(v.roof * 100)}%`, `Field of view: sky ${fmt(v.sky * 100)}% · ground ${fmt(v.ground * 100)}% · walls ${fmt(v.wall * 100)}% · roofs ${fmt(v.roof * 100)}%`, `Sichtfeld: Himmel ${fmt(v.sky * 100)} % · Boden ${fmt(v.ground * 100)} % · Wände ${fmt(v.wall * 100)} % · Dächer ${fmt(v.roof * 100)} %`)),
    info(L('视野按视角系数分：一个竖直立面无遮挡时，天空和地面各占一半。墙面和屋顶是邻楼和本楼的。', 'The field of view split by view factor: an open vertical facade sees half sky and half ground. Walls and roofs are those of the neighbours and of the building itself.', 'Das Sichtfeld nach Sichtfaktoren: eine freie senkrechte Fassade sieht halb Himmel, halb Boden. Wände und Dächer sind die der Nachbarn und des Gebäudes selbst.')));

  const oo = { ...o, iamDiff: sa.iamDiff, width: root.clientWidth };
  const pathBox = h('div', { class: 'sa-chart' }), barBox = h('div', { class: 'sa-chart' }), heatBox = h('div', { class: 'sa-chart' });
  const sub = (t, tipText) => h('div', { class: 'sa-subhead' }, t, tipText ? info(tipText) : null);

  // neighbours: marks on the map, scatter, table, calculation
  const nbs = sa.neighbours.slice().sort((a, b) => b.blocked + b.reflected - (a.blocked + a.reflected)).slice(0, 8);
  const nbBox = h('div', { class: 'calc sa-calc', hidden: true }), pathCalc = h('div', { class: 'calc sa-calc', hidden: true }), barCalc = h('div', { class: 'calc sa-calc', hidden: true }), heatCalc = h('div', { class: 'calc sa-calc', hidden: true });
  let pinned = null;
  const hover = (id) => o.onNbHover(id || pinned);
  const openNb = (n) => {
    pinned = n.own ? null : String(n.id); o.onNbHover(pinned);
    root._open = { t: 'nb', id: String(n.id) };
    const c = calcNb(n, sa, o);
    showCalc(nbBox, c.title, c.rows, () => { root._open = null; pinned = null; o.onNbHover(null); });
    const hb = nbBox.querySelector('.sa-nbheat');
    if (hb && n.blockMH) { const lg = heatmap(hb, n.blockMH, { ...oo, sum: true, unit: 'kWh', small: true }); if (lg) hb.after(lg); }
  };
  const nbTable = h('table', { class: 't sa-nb' },
    h('thead', {}, h('tr', {}, h('th', {}, L('邻楼', 'Neighbour', 'Nachbar')), h('th', { class: 'num' }, L('高 m', 'Height m', 'Höhe m')), h('th', { class: 'num' }, L('最近距离 m', 'Nearest m', 'Abstand m')),
      h('th', { class: 'num' }, L('挡掉 MWh/a', 'Blocks MWh/a', 'Nimmt MWh/a')), h('th', { class: 'num' }, L('反射回 MWh/a', 'Reflects MWh/a', 'Reflektiert MWh/a')))),
    h('tbody', {}, ...nbs.map((n) => h('tr', { class: 'go', tabindex: 0, onmouseenter: () => hover(n.own ? null : String(n.id)), onmouseleave: () => hover(null), onclick: () => openNb(n), onkeydown: (e) => { if (e.key === 'Enter') openNb(n); } },
      h('td', { class: 'nm' }, n.own ? L('本楼自身', 'The building itself', 'Das Gebäude selbst') : o.nbLabel(n.id)),
      h('td', { class: 'num' }, fmt(n.height)), h('td', { class: 'num' }, n.own ? '–' : fmt(n.dist)),
      h('td', { class: 'num' }, fmt(n.blocked / 1000, 1)), h('td', { class: 'num' }, fmt(n.reflected / 1000, 1)))),
    h('tr', { class: 'grp' }, h('td', {}, L(`合计（${sa.neighbours.length} 个遮挡体）`, `Total (${sa.neighbours.length} obstacles)`, `Summe (${sa.neighbours.length} Hindernisse)`)), h('td', {}), h('td', {}),
      h('td', { class: 'num' }, fmt(sa.blockedAll / 1000, 1)), h('td', { class: 'num' }, fmt(sa.reflectedAll / 1000, 1)))));
  // every input of the card with its tier and source; this card's own inputs can be changed here
  const changed = Object.keys(SOLAR_DEFAULTS).some((k) => Math.abs((o.params || SOLAR_DEFAULTS)[k] - SOLAR_DEFAULTS[k]) > 1e-9);
  const inputsBox = h('details', { class: 'sa-inputs', ontoggle: (e) => { root._open = e.target.open ? { t: 'inputs' } : root._open?.t === 'inputs' ? null : root._open; } },
    h('summary', {}, L('输入与出处', 'Inputs and sources', 'Eingaben und Quellen'), h('span', { class: 'sa-hint' }, L('  反射率和 a_r 可以在这里或算式里改，其余在参数页', '  reflectances and a_r change here or in a calculation, the rest on the Inputs tab', '  Reflexionsgrade und a_r hier oder in einer Rechnung änderbar, der Rest auf der Eingabeseite'))),
    h('table', { class: 't sa-src-t' },
      h('thead', {}, h('tr', {}, h('th', {}, L('输入', 'Input', 'Eingabe')), h('th', { class: 'num' }, L('取值', 'Value', 'Wert')), h('th', {}, L('档位', 'Tier', 'Stufe')), h('th', {}, L('出处', 'Source', 'Quelle')))),
      h('tbody', {}, ...['rhoG', 'rhoW', 'rhoR', 'ar', 'iamD', 'weather', 'hd', 'sun', 'shade', 'svf', 'rays', 'grdModel', 'win', 'opaque', 'height', 'roof', 'nbs'].map((k) => {
        const x = SRC[k];
        return h('tr', {}, h('td', { class: 'nm' }, x.label), h('td', { class: 'num' }, x.edit ? editor(x) : x.value || '–'), h('td', {}, chip(k)), h('td', { class: 'sa-srctext' }, x.text || ''));
      }))),
    changed ? h('div', { class: 'sa-actions' }, h('button', { type: 'button', class: 'btn small', onclick: () => o.onParam?.('reset') }, L('恢复默认值', 'Back to the defaults', 'Standardwerte wiederherstellen'))) : null);
  const markBtns = h('span', { class: 'sa-seg sa-mark' }, ...[['block', L('挡掉', 'Blocks', 'Nimmt')], ['refl', L('反射回', 'Reflects', 'Reflektiert')], [null, L('不标', 'None', 'Keine')]].map(([k, t]) =>
    h('button', { type: 'button', 'data-k': k || '', class: (o.mark || null) === k ? 'on' : null, onclick: (e) => { for (const x of e.currentTarget.parentNode.children) x.classList.toggle('on', x === e.currentTarget); o.onMark?.(k); } }, t)));
  const scBox = h('div', { class: 'sa-chart' }), corr = h('div', { class: 'sa-corr' });
  let xKey = 'elev', yKey = 'all';
  const yBtns = h('span', { class: 'sa-seg' }, ...[['all', L('挡掉合计', 'All blocked', 'Alles Genommene')], ['beam', L('只算直射', 'Beam only', 'Nur direkt')]].map(([k, t]) => h('button', { type: 'button', class: k === yKey ? 'on' : null, onclick: (e) => { yKey = k; for (const x of e.currentTarget.parentNode.children) x.classList.toggle('on', x === e.currentTarget); drawScatter(); } }, t)));
  const xBtns = h('span', { class: 'sa-seg' }, ...NB_X().map(([k, t]) => h('button', { type: 'button', class: k === xKey ? 'on' : null, onclick: (e) => { xKey = k; for (const x of e.currentTarget.parentNode.children) x.classList.toggle('on', x === e.currentTarget); drawScatter(); } }, t)));
  const drawScatter = () => {
    const rs = scatter(scBox, sa, oo, xKey, yKey, hover, openNb);
    const nZero = (o.model.neighbors || []).length - sa.neighbours.filter((n) => !n.own).length;
    corr.replaceChildren(...(rs ? [h('span', {}, yKey === 'beam' ? L('挡掉直射的秩相关：', 'Rank correlation with the beam blocked: ', 'Rangkorrelation mit der genommenen Direktstrahlung: ') : L('挡掉量的秩相关：', 'Rank correlation with what is blocked: ', 'Rangkorrelation mit dem Genommenen: ')), ...rs.map(([k, lab, r]) => h('span', { class: k === xKey ? 'on' : null }, `${lab.replace(/ [m°%]$/, '')} ${r == null ? '–' : fmt(r, 2)}`)),
      nZero > 0 ? h('span', { class: 'sa-zero' }, L(`另有 ${nZero} 栋在 150 m 内，记为 0 或不到总量的千分之一：被更近的楼挡在后面，或不在本楼视野里（只算先挡住光线的那栋）。标注时地图上画成灰色。`, `${nZero} more within 150 m count 0 or under a thousandth of the total: hidden behind nearer buildings or out of view (only the first obstacle counts). Grey on the map while marking.`, `${nZero} weitere im Umkreis von 150 m zählen 0 oder weniger als ein Tausendstel: hinter näheren Gebäuden verdeckt oder außer Sicht (nur das erste Hindernis zählt). Beim Markieren grau auf der Karte.`)) : null] : []));
  };

  root.replaceChildren(...[
    h('div', { class: 'card-head' }, h('h3', {}, L('日照、遮挡与光伏', 'Sun, shading and PV', 'Sonne, Verschattung und PV'), info(tip)),
      h('span', { class: 'aside' }, L(`反射率 ${RHO} · ${fmt(sa.ms)} ms`, `reflectance ${RHO} · ${fmt(sa.ms)} ms`, `Reflexionsgrad ${RHO} · ${fmt(sa.ms)} ms`))),
    stats,
    eqBox,
    h('div', { class: 'sa-row' }, h('label', {}, L('立面 ', 'Facade ', 'Fassade '), select), viewLine),
    Fp ? sub(F ? L('太阳轨迹与周边遮挡', 'Sun path over the surroundings', 'Sonnenbahn über der Umgebung') : L(`太阳轨迹与周边遮挡 · ${o.dir[Fp.orient] || ''} ${Fp.id}（窗面积最大的立面，上面可以换）`, `Sun path over the surroundings · ${o.dir[Fp.orient] || ''} ${Fp.id} (the facade with most windows; choose another above)`, `Sonnenbahn über der Umgebung · ${o.dir[Fp.orient] || ''} ${Fp.id} (Fassade mit den meisten Fenstern; oben wählbar)`), L('每个点是一个月中旬那天某一小时的太阳位置，只画立面前方的。点的颜色是这个立面上直射未被遮挡的比例（能耗模型用的就是这个比例）。灰色是周边建筑在立面上看到的轮廓。', 'Each dot is the sun at one hour of the middle day of a month, only in front of the facade. Its colour is the share of the facade the beam reaches unshaded (the share the energy model uses). Grey is the outline of the surroundings seen from the facade.', 'Jeder Punkt ist die Sonne zu einer Stunde am mittleren Tag eines Monats, nur vor der Fassade. Die Farbe ist der unverschattete Anteil der Fassade (den das Energiemodell verwendet). Grau ist der Umriss der Umgebung von der Fassade aus.')) : null,
    Fp ? pathBox : null,
    Fp ? h('div', { class: 'legend sa-sunlegend' }, h('span', {}, L('直射被挡', 'Beam blocked', 'Verschattet')), h('span', { class: 'bar', style: `background:linear-gradient(90deg,${SUNRAMP[o.dark ? 'dark' : 'light'].join(',')})` }), h('span', {}, L('未被遮挡', 'unshaded', 'unverschattet')),
      h('span', { class: 'legend-inline' }, h('span', { class: 'sw', style: 'background:var(--muted);opacity:.55' }), L('周边轮廓（平均）', 'outline (mean)', 'Umriss (Mittel)')), h('span', { class: 'legend-inline' }, h('span', { class: 'sw', style: 'background:var(--muted);opacity:.25' }), L('最高处', 'highest', 'höchster'))) : null,
    Fp ? pathCalc : null,
    sub(F ? L('这个立面的年辐照从哪来', 'Where the light on this facade comes from', 'Woher das Licht auf dieser Fassade kommt') : L('窗面年辐照从哪来', 'Where the light on the windows comes from', 'Woher das Licht auf den Fenstern kommt'),
      L('同一立面三种算法：不考虑遮挡；能耗模型（遮挡直射和天空散射，地面反射固定）；一次反射（地面反射换成看得见的地面、墙面、屋顶实际反射过来的光）。最后一行再乘入射角修正，是光伏能用的部分。', 'The same facade three ways: without shading; the energy model (beam and sky shaded, ground reflection fixed); one bounce (the ground term replaced by what the visible ground, walls and roofs actually reflect). The last row adds the incidence-angle modifier: what PV can use.', 'Dieselbe Fassade dreifach: ohne Verschattung; das Energiemodell (Direkt und Himmel verschattet, Bodenreflexion fest); eine Reflexion (Bodenterm ersetzt durch das, was sichtbarer Boden, Wände und Dächer tatsächlich reflektieren). Die letzte Zeile mit Einfallswinkelkorrektur: was PV nutzen kann.')),
    barBox,
    barCalc,
    sub(L('光伏有效辐照 · 逐月逐时', 'Effective irradiance for PV · month by hour', 'Wirksame Einstrahlung für PV · Monat × Stunde'), L('一次反射并乘入射角修正后，每个月里每个小时的平均值（W/m²，本地时间）；右侧是当月合计 kWh/m²。', 'With one bounce and the incidence-angle modifier, the mean of each hour in each month (W/m², local time); right: month total kWh/m².', 'Mit einer Reflexion und Einfallswinkelkorrektur, Mittel jeder Stunde je Monat (W/m², Ortszeit); rechts: Monatssumme kWh/m².')),
    heatBox,
    heatCalc,
    sa.roof ? sub(L('屋顶各坡面', 'Roof planes', 'Dachflächen'), L(`${roofMode(sa.roof)}。坡面规则和 3D 视图相同。年辐照单位 ${KWM}；不计遮挡一栏的反射用固定地面项 0.2 × 水平面辐照 × (1 − cos β)/2。本楼各坡面之间的相互遮挡不计。`, `${roofMode(sa.roof)}. The planes follow the 3D view. Irradiation in ${KWM}; the unshaded column uses the fixed ground term 0.2 × GHI × (1 − cos β)/2. The planes of the roof do not shade one another here.`, `${roofMode(sa.roof)}. Die Dachflächen folgen der 3D-Ansicht. Einstrahlung in ${KWM}; die unverschattete Spalte nutzt den festen Bodenterm 0,2 × GHI × (1 − cos β)/2. Die Dachflächen verschatten sich hier nicht gegenseitig.`)) : null,
    sa.roof ? roofTable(sa) : null,
    sub(L('邻楼的影响', 'What the neighbours do', 'Was die Nachbarn bewirken'), L('挡掉：这栋楼外墙和屋顶因它少接收的直射和天空散射（按能耗模型的遮挡量，按谁挡住分摊）。反射回：它的墙面和屋顶一次反射到这栋楼外墙和屋顶上的光。地面反射不归到哪栋楼。悬停一行会在 3D 视图里高亮（45 m 内的邻楼才画出来）。', 'Blocks: beam and sky diffuse the walls and roof of this building lose to it (the energy model\'s shading, split by who blocks). Reflects: what its walls and roofs send onto this building\'s walls and roof in one bounce. Ground reflection belongs to no building. Hovering a row highlights it in the 3D view (which draws neighbours within 45 m).', 'Nimmt: Direkt- und Himmelsstrahlung, die Wände und Dach dieses Gebäudes durch ihn verlieren (Verschattung des Energiemodells, nach Verursacher aufgeteilt). Reflektiert: was seine Wände und Dächer mit einer Reflexion auf Wände und Dach dieses Gebäudes werfen. Bodenreflexion gehört keinem Gebäude. Zeile überfahren hebt ihn in der 3D-Ansicht hervor (dort Nachbarn bis 45 m).')),
    h('div', { class: 'sa-row' }, h('span', {}, L('在 3D 视图和地图上标出 ', 'Mark in the 3D view and on the map ', 'In 3D-Ansicht und Karte markieren ')), markBtns),
    h('div', { class: 'sa-row' }, h('span', {}, L('横轴 ', 'Horizontal axis ', 'Waagrechte Achse ')), xBtns, h('span', {}, L('纵轴 ', 'Vertical axis ', 'Senkrechte Achse ')), yBtns, info(L('每个点是一栋邻楼，颜色和地图上一样按挡掉的量。视高度角是从本楼半高看它顶部的仰角；占视野是它在本楼外墙和屋顶上半球视野里占的比例。秩相关越接近 1，这个量越能排出谁挡得多。挡掉合计里的天空散射部分本来就按占视野分摊，所以和"占视野"的相关有一部分是定义带来的；只看直射时没有这个问题。点一个点或一行看它的分解。', 'Each dot is a neighbour, coloured by what it blocks as on the map. Elevation is the angle of its top seen from half the building\'s height; share of the view is the part of the upper view of the walls and roof it fills. The closer the rank correlation is to 1, the better that measure ranks who blocks most. The sky part of what is blocked is split by the share of the view in the first place, so part of the correlation with the share of the view comes from the definition; with the beam only it does not. Click a dot or a row for its breakdown.', 'Jeder Punkt ist ein Nachbar, gefärbt nach dem Genommenen wie auf der Karte. Höhenwinkel: Winkel seiner Oberkante von halber Gebäudehöhe; Anteil am Sichtfeld: der Teil der oberen Sicht von Wänden und Dach, den er füllt. Je näher die Rangkorrelation an 1, desto besser ordnet diese Größe, wer am meisten nimmt. Der Himmelsanteil des Genommenen wird von vornherein nach dem Anteil am Sichtfeld verteilt, die Korrelation mit diesem Anteil kommt also teils aus der Definition; nur mit der Direktstrahlung nicht. Punkt oder Zeile anklicken für die Aufteilung.'))),
    scBox,
    corr,
    nbTable,
    nbBox,
    inputsBox,
  ].filter(Boolean));
  const keep = (spec) => { root._open = spec; }, drop = () => { root._open = null; };
  const openCell = (where, k) => { keep({ t: 'cell', where, k }); const c = where === 'path' ? calcCell(k, Ap, Fp, sa, o) : calcCell(k, A, F, sa, o); showCalc(where === 'path' ? pathCalc : heatCalc, c.title, c.rows, drop); };
  const openSource = (row, part) => { keep({ t: 'src', row, part }); const c = calcSource(row, part, A, sa, o); showCalc(barCalc, c.title, c.rows, () => { drop(); barBox.querySelectorAll('.on').forEach((d) => d.classList.remove('on')); }); };
  if (Fp) sunPath(pathBox, Fp, sa, oo, (k) => openCell('path', k));
  barBox.after(sourceBars(barBox, A.H, oo, openSource));
  const mh = sel === 'all' && eq.winArea > 0 ? mhWin.map((x) => x / eq.winArea) : A.mh;
  const iamD = sa.iamDiff, c = A.mhc;
  const parts = (k) => `${L('直射', 'beam', 'direkt')} ${fmt(c.beamIam[k], 1)} + ${L('天空', 'sky', 'Himmel')} ${fmt(c.sky[k] * iamD, 1)} + ${L('反射', 'reflected', 'reflektiert')} ${fmt((c.reflG[k] + c.reflW[k] + c.reflR[k]) * iamD, 1)} kWh/m²`;
  const lg = heatmap(heatBox, mh, { ...oo, parts }, (k) => openCell('heat', k));
  if (lg) heatBox.after(lg);
  drawScatter();
  // after a recalculation (an input changed) the calculation that was open opens again with the new numbers
  const sp = root._open;
  if (sp?.t === 'src') openSource(sp.row, sp.part);
  else if (sp?.t === 'cell') openCell(sp.where, sp.k);
  else if (sp?.t === 'eq') stats.querySelectorAll('div.go')[['win', 'opaque', 'roof', 'irr'].indexOf(sp.kind)]?.click();
  else if (sp?.t === 'nb') { const n = sa.neighbours.find((x) => String(x.id) === sp.id); if (n) openNb(n); }
  else if (sp?.t === 'inputs') inputsBox.open = true;
}

// ---------- 3D and map colouring (shared by the Munich and Singapore pages) ----------
// mode 'one' | 'pv' | 'block' | 'refl'. Facades: irradiation with one bounce, effective for PV, the share shading keeps,
// or reflected light; in 'block' and 'refl' the neighbours carry what they block or reflect (MWh/a), tinted in the 3D
// view and on the map (features for js/map.js setSolar). The neighbour ramps are those of the Singapore city layer.
const NB_RAMP = {
  block: { light: ['#ac9eeb', '#8f78df', '#7455c7', '#5836a6', '#3d2178'], dark: ['#5a3fa0', '#7358c2', '#8c75db', '#a795ef', '#c5bafa'] },
  refl: { light: ['#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'], dark: ['#184f95', '#256abf', '#3987e5', '#6da7ec', '#9ec5f4'] },
};
export const SOLAR_MODES = () => [['one', L('年辐照（一次反射）', 'Irradiation (one bounce)', 'Einstrahlung (eine Reflexion)')], ['pv', L('光伏有效辐照', 'Effective for PV', 'Wirksam für PV')],
  ['block', L('遮挡与邻楼', 'Shading and neighbours', 'Verschattung und Nachbarn')], ['refl', L('反射与邻楼', 'Reflection and neighbours', 'Reflexion und Nachbarn')]];
export function solarColoring(sa, model, mode, { dark = false, toLonLat } = {}) {
  const pal = SEQ.slice().reverse(), vals = {};
  for (const F of sa.facades) vals[F.id] = mode === 'one' ? F.H.oneBounce : mode === 'pv' ? F.H.pv : mode === 'block' ? (100 * F.H.model) / Math.max(1e-9, F.H.open) : F.H.refl;
  const hi = mode === 'block' ? 100 : Math.max(1, ...Object.values(vals));
  const unit = mode === 'block' ? L('% 保留', '% kept', '% erhalten') : KWM;
  const title = mode === 'block' ? L('立面保留的辐照（能耗模型 ÷ 无遮挡）；邻楼按挡掉的量', 'Irradiation the facades keep (energy model ÷ unshaded); neighbours by what they block', 'Erhaltene Einstrahlung der Fassaden (Energiemodell ÷ unverschattet); Nachbarn nach dem, was sie nehmen')
    : mode === 'refl' ? L('立面上的一次反射辐照；邻楼按反射过来的量', 'Reflected light on the facades (one bounce); neighbours by what they reflect', 'Reflektiertes Licht auf den Fassaden (eine Reflexion); Nachbarn nach dem, was sie reflektieren')
    : SOLAR_MODES().find(([k]) => k === mode)?.[1] || '';
  const col = { values: vals, colorFn: (v) => ramp(pal, v / hi), format: (v) => `${fmt(v)} ${unit}` };
  let legend = `<span>${mode === 'block' ? '0%' : '0'}</span><span class="bar" style="background:linear-gradient(90deg,${pal.join(',')})"></span><span>${mode === 'block' ? '100%' : `${fmt(hi)} ${unit}`}</span>`, features = null;
  if (mode === 'block' || mode === 'refl') {
    const key = mode === 'block' ? 'blocked' : 'reflected', R = NB_RAMP[mode][dark ? 'dark' : 'light'];
    const nbs = sa.neighbours.filter((n) => !n.own && n[key] > 0), top = Math.max(1, ...nbs.map((n) => n[key] / 1000));
    const nbCol = (v) => ramp(R, Math.min(1, v / top));
    col.nbValues = Object.fromEntries(nbs.map((n) => [String(n.id), n[key] / 1000]));
    col.nbColorFn = nbCol;
    col.nbFormat = (v) => `${mode === 'block' ? L('挡掉', 'blocks', 'nimmt') : L('反射回', 'reflects', 'reflektiert')} ${fmt(v, 1)} MWh/a`;
    const lab = (v) => fmt(v, v >= 10 ? 0 : 1);
    // every building the shading counts goes on the map (the base map's buildings are hidden meanwhile): those with a
    // value in the ramp, the others neutral
    const byId = new Map(nbs.map((n) => [String(n.id), n])), neutral = dark ? '#3a3f45' : '#dcdcd6';
    if (toLonLat) features = { type: 'FeatureCollection', features: [
      ...(model.neighbors || []).map((m) => { const n = byId.get(String(m.id)); return { type: 'Feature', properties: { id: String(m.id), h: m.height, c: n ? nbCol(n[key] / 1000) : neutral }, geometry: { type: 'Polygon', coordinates: [[...m.outer, m.outer[0]].map(([x, y]) => toLonLat(x, y))] } }; }),
      ...nbs.filter((n) => n.c).map((n) => ({ type: 'Feature', properties: { label: lab(n[key] / 1000), v: n[key] }, geometry: { type: 'Point', coordinates: toLonLat(n.c[0], n.c[1]) } })),
    ] };
    legend += `<span>${L('邻楼', 'Neighbours', 'Nachbarn')} 0</span><span class="bar" style="background:linear-gradient(90deg,${R.join(',')})"></span><span>${fmt(top, 1)} MWh/a</span>`;
  }
  return { col, legend, title, features };
}

// the neighbour drawn over the rest on the map while hovered or opened (js/map.js setSolarHighlight)
export function nbFeature(sa, id, toLonLat) {
  const n = id != null && sa?.neighbours.find((x) => !x.own && String(x.id) === String(id));
  return n ? { type: 'Feature', properties: { id: String(n.id), h: n.height }, geometry: { type: 'Polygon', coordinates: [[...n.outer, n.outer[0]].map(([x, y]) => toLonLat(x, y))] } } : null;
}

// keep the mark buttons of the card in step with the colouring menu of the page
export function syncMark(root, mode) {
  const k = mode === 'block' || mode === 'refl' ? mode : '';
  for (const b of root?.querySelectorAll('.sa-mark button') || []) b.classList.toggle('on', b.dataset.k === k);
}
