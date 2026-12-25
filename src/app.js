const $ = id => document.getElementById(id);
const SIZE = 1024, LOOP = 6000, VIDEO = 720;
const NAMES = { wick: 'Green Wick', warlord: 'WARTIME', fire: 'Fire', ice: 'Ice', tang: 'Tang Gang', pulse: 'PulseChain', hex: 'HEX', gold: 'Golden Crumpets' };
const FIELD = { wick: '#b9f2bd', warlord: '#d3c394', fire: '#43080a', ice: '#062a63', tang: '#ffd84a', pulse: '#1b0f4d', hex: '#35002c', gold: '#4a0d22' };
const BACK = { wick: '#0a5c1a', warlord: '#2f3517', fire: '#7a1204', ice: '#0b4fb0', tang: '#ff8c00', pulse: '#3a14c8', hex: '#d1004f', gold: '#b07710' };
const ALIAS = { camo: 'warlord', wartime: 'warlord', pulsechain: 'pulse', crumpets: 'gold', tanggang: 'tang' };

const st = { ring: 'wick', shape: 'circle', thick: 11, turn: 0, zoom: 100, x: 0, y: 0, back: 'match', kind: 'png' };
let pic = null;            // { cv, w, h, alpha, edge, sample }
let phase = .12, playing = true, wipeFrom = null, wipe = 1, busy = false, video = null, dirty = true;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const view = $('view'), vx = view.getContext('2d'), app = $('app');

/* /tang, /gold and the rest open on that ring. ?style=tang works too. */
{
  const q = new URLSearchParams(location.search).get('style') || location.pathname.replace(/\/+$/, '').split('/').pop();
  let k = String(q || '').toLowerCase(); k = Object.hasOwn(ALIAS, k) ? ALIAS[k] : k;
  if (Object.hasOwn(NAMES, k)) st.ring = k;
}

/* ---------- geometry ----------
   Everything is a fraction of the output width, so the preview, the small previews and the saved
   file cannot disagree. The hole is the ring's opening; at 100% zoom the picture just covers it. */
function hole(s = st) {
  const t = s.thick / 100;
  if (s.shape === 'hexagon') { const ap = .8660254 / 2 - t; return { w: 2 * ap / .8660254, h: 2 * ap }; }
  return { w: 1 - 2 * t, h: 1 - 2 * t };
}
function box(z = st.zoom) {
  const o = hole(), k = Math.max(o.w / pic.w, o.h / pic.h) * z / 100;
  return { w: pic.w * k, h: pic.h * k };
}
/* The picture can slide until its edge meets the edge of the hole, never past it. */
function clampPan() {
  if (!pic) return;
  const o = hole(), b = box(), mx = Math.abs(b.w - o.w) / 2, my = Math.abs(b.h - o.h) / 2;
  st.x = Math.max(-mx, Math.min(mx, st.x)); st.y = Math.max(-my, Math.min(my, st.y));
}
function zoomTo(z, ux = 0, uy = 0) {
  z = Math.max(50, Math.min(400, z)); const k = z / st.zoom;
  st.x = ux - (ux - st.x) * k; st.y = uy - (uy - st.y) * k; st.zoom = z; clampPan(); sync();
}
function outline(g, sz, inset) {
  const c = sz / 2; g.beginPath();
  if (st.shape === 'hexagon') {
    const r = c - inset / .8660254;
    for (let i = 0; i < 6; i++) g.lineTo(c + r * Math.cos(Math.PI / 3 * i), c + r * Math.sin(Math.PI / 3 * i));
    g.closePath();
  } else if (st.shape === 'square') g.roundRect(inset, inset, sz - 2 * inset, sz - 2 * inset, Math.max(0, sz * .08 - inset));
  else g.arc(c, c, c - inset, 0, TAU);
}
function backColour() {
  return { white: '#fff', black: '#000', ring: BACK[st.ring], match: pic ? pic.edge : '#000' }[st.back];
}

/* One routine draws every size. */
function compose(g, sz, solid) {
  g.clearRect(0, 0, sz, sz);
  if (solid) { g.fillStyle = BACK[st.ring]; g.fillRect(0, 0, sz, sz); }
  const w = sz * st.thick / 100;
  if (pic) {
    g.save(); outline(g, sz, w * .5); g.clip();
    g.fillStyle = backColour(); g.fillRect(0, 0, sz, sz);
    const b = box(); g.imageSmoothingQuality = 'high';
    g.drawImage(pic.cv, sz * (.5 + st.x - b.w / 2), sz * (.5 + st.y - b.h / 2), sz * b.w, sz * b.h);
    g.restore();
  }
  const r = Ring.draw(sz, { ring: st.ring, from: wipeFrom, wipe, shape: st.shape, thick: st.thick / 100, turn: st.turn, phase });
  if (r) { g.drawImage(r, 0, 0); return; }
  const cols = FLAT[st.ring], cg = g.createConicGradient(st.turn * Math.PI / 180, sz / 2, sz / 2);
  cols.concat(cols[0]).forEach((c, i) => cg.addColorStop(i / cols.length, c));
  g.save(); outline(g, sz, w / 2); g.lineWidth = w; g.strokeStyle = cg; g.lineJoin = 'miter'; g.stroke(); g.restore();
}

/* ---------- the page keeps time ---------- */
let last = 0, tick = 0, slow = 0, cap = 900, stageSeen = true;
function viewPx() {
  const css = view.getBoundingClientRect().width || 400;
  return Math.max(240, Math.min(cap, Math.round(css * Math.min(devicePixelRatio || 1, 2))));
}
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || busy) { last = now; return; }
  const dt = now - last;
  if (dt < 30) return;                          // about 30 frames a second is plenty
  last = now;
  const live = playing && stageSeen;
  if (live) phase = (phase + Math.min(dt, 100) / LOOP) % 1;
  if (wipe < 1) { wipe = Math.min(1, wipe + Math.min(dt, 60) / 620); if (wipe === 1) wipeFrom = null; }
  if (!live && !dirty && wipe === 1) return;
  /* a slow phone gets a smaller preview, never a smaller file */
  if (live) { slow = dt > 70 ? slow + 1 : Math.max(0, slow - 1); if (slow > 14 && cap > 360) { cap = Math.round(cap * .7); slow = 0; } }
  paint();
}
function paint() {
  const px = viewPx(); if (view.width !== px) view.width = view.height = px;
  compose(vx, px);
  if (pic && (dirty || ++tick % 3 === 0)) paintApps();
  if (dirty) { dirty = false; clearTimeout(judgeT); judgeT = setTimeout(judge, 160); }
}
const redraw = () => { dirty = true; };

/* ---------- small previews: cut to a circle, the way most apps show a profile picture ---------- */
const tiles = [...document.querySelectorAll('#apps canvas')];
function paintApps() {
  const d = Math.min(devicePixelRatio || 1, 2), mid = shrink(view, 288);
  for (const t of tiles) {
    const css = +t.dataset.px, px = Math.round(css * d);
    if (t.width !== px) { t.width = t.height = px; t.style.width = t.style.height = css + 'px'; }
    const g = t.getContext('2d'); g.clearRect(0, 0, px, px); g.save(); g.beginPath(); g.arc(px / 2, px / 2, px / 2, 0, TAU); g.clip();
    g.imageSmoothingQuality = 'high'; g.drawImage(mid, 0, 0, px, px); g.restore();
  }
}
const midCv = document.createElement('canvas');
function shrink(src, to) {
  if (src.width <= to) return src;
  midCv.width = midCv.height = to; const g = midCv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, to, to); return midCv;
}

/* ---------- does it read? ----------
   Measures the outer half of the ring that was really drawn, against a white app and a dark one. */
let judgeT = 0;
const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const lum = (r, g, b) => .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
function readRing() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }); compose(g, n);
  const d = g.getImageData(0, 0, n, n).data; let sum = 0, k = 0; const t = st.thick / 100;
  for (let i = 0; i < 180; i++) for (const f of [.2, .4]) {
    const a = i / 180 * TAU, r = .5 - t * f, x = Math.floor(n * (.5 + Math.cos(a) * r)), y = Math.floor(n * (.5 + Math.sin(a) * r)), p = (y * n + x) * 4;
    if (d[p + 3] > 200) { sum += lum(d[p], d[p + 1], d[p + 2]); k++; }
  }
  const l = k ? sum / k : 0;
  return { light: ratio(l, 1), dark: ratio(l, lum(14, 22, 33)), px40: 40 * t };
}
function judge() {
  if (!pic) return;
  const r = readRing(), px = r.px40.toFixed(1).replace('.0', '');
  let s;
  if (r.px40 < 2.4) s = `Only ${px} pixels wide in a chat list. Make it thicker so people can see it.`;
  else if (r.dark < 1.6) s = 'This ring is dark, so it fades into dark apps.';
  else if (r.light < 1.6) s = 'This ring is pale, so it fades into white apps.';
  else s = `Shows up on light and dark. ${px} pixels wide in a chat list.`;
  if (st.shape === 'square') s = 'Most apps cut pictures to a circle, so a square ring loses its corners.';
  if (st.shape === 'hexagon') s += ' Most apps cut to a circle, which leaves gaps beside a hexagon.';
  if ($('verdict').textContent !== s) $('verdict').textContent = s;
}

/* ---------- controls ---------- */
const setOut = (id, v, t) => { $(id).value = v; $(id + 'Out').textContent = t; $(id).setAttribute('aria-valuetext', t); };
function sync() {
  document.documentElement.dataset.ring = st.ring;
  document.querySelector('meta[name=theme-color]').content = FIELD[st.ring];
  $('disc').dataset.shape = st.shape;
  for (const [n, v] of [['ring', st.ring], ['shape', st.shape], ['back', st.back], ['kind', st.kind]]) for (const i of document.getElementsByName(n)) i.checked = i.value === v;
  setOut('thick', st.thick, st.thick + '%'); setOut('turn', st.turn, Math.round(st.turn) + '°'); setOut('zoom', st.zoom, Math.round(st.zoom) + '%');
  $('zoom').disabled = !pic;
  document.body.classList.toggle('has', !!pic);
  $('backs').hidden = !pic || (st.zoom >= 100 && !pic.alpha);
  $('apps').hidden = $('kinds').hidden = $('again').hidden = !pic;
  if (pic) { view.tabIndex = 0; view.setAttribute('role', 'application'); view.setAttribute('aria-label', 'Your picture in the ring. Arrow keys move it, plus and minus zoom.'); }
  else { view.removeAttribute('tabindex'); view.setAttribute('role', 'img'); view.setAttribute('aria-label', NAMES[st.ring] + ' ring'); }
  if (!busy) {
    $('goText').textContent = !pic ? 'Choose a picture' : st.kind === 'mp4' ? (video ? 'Save video' : 'Make video') : 'Save ' + st.kind.toUpperCase();
    $('note').textContent = st.kind === 'mp4' && pic ? (video ? `Ready: ${sizeOf(video)}, ${VIDEO} × ${VIDEO}.` : `A 6 second loop, ${VIDEO} × ${VIDEO}, for apps that take a moving profile picture.`)
      : pic ? 'Free. Saves at 1024 × 1024, just as it looks when you press.' : 'Free. Saves at 1024 × 1024.';
  }
  redraw();
}
const change = fn => { if (busy) return sync(); fn(); video = null; clampPan(); sync(); };
const sizeOf = b => b.size > 1048576 ? (b.size / 1048576).toFixed(1) + ' MB' : Math.round(b.size / 1024) + ' KB';

$('rings').addEventListener('change', e => {
  const from = st.ring, to = e.target.value; if (busy) return sync();
  change(() => { st.ring = to; });
  if (!calm.matches) { wipeFrom = from; wipe = 0; }
  try { history.replaceState(null, '', to === 'wick' ? '/' : '/' + to + '/'); } catch (_) { /* opened from a file */ }
  if (pic && pic.sample) loadSample(true);
});
$('shapes').addEventListener('change', e => change(() => { st.shape = e.target.value; }));
$('backs').addEventListener('change', e => change(() => { st.back = e.target.value; }));
$('kinds').addEventListener('change', e => { if (!busy) st.kind = e.target.value; sync(); });
$('thick').addEventListener('input', e => change(() => { st.thick = +e.target.value; }));
$('turn').addEventListener('input', e => change(() => { st.turn = +e.target.value; }));
$('zoom').addEventListener('input', e => { if (busy) return sync(); video = null; zoomTo(+e.target.value); });
$('reset').addEventListener('click', () => change(() => Object.assign(st, { thick: 11, turn: 0, zoom: 100, x: 0, y: 0, back: 'match' })));
function setPlay(on) {
  playing = on; $('play').setAttribute('aria-pressed', String(!on));
  const t = on ? 'Freeze the ring' : 'Set the ring moving'; $('playText').textContent = t; $('play').title = t; redraw();
}
$('play').addEventListener('click', () => setPlay(!playing));

/* ---------- hands on: drag the picture to move it, drag the ring to turn it ---------- */
const ptr = new Map(); let grab = null;
const at = e => { const r = view.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width - .5, y: (e.clientY - r.top) / r.height - .5 }; };
const onRim = p => {
  const a = Math.abs(p.x), b = Math.abs(p.y), edge = st.shape === 'square' ? .5 - Math.max(a, b) : st.shape === 'hexagon' ? .4330127 - Math.max(a * .8660254 + b * .5, b) : .5 - Math.hypot(a, b);
  return edge > -.02 && edge < Math.max(st.thick / 100, .06);
};
view.addEventListener('pointerdown', e => {
  if (!pic || busy || e.button > 0) return;
  try { view.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
  const p = at(e); ptr.set(e.pointerId, p); view.classList.add('held');
  if (ptr.size === 1) grab = onRim(p) ? { turn: true, a: Math.atan2(p.y, p.x) } : { turn: false };
  else grab = { pinch: true };
});
view.addEventListener('pointermove', e => {
  const p = at(e);
  if (!ptr.has(e.pointerId)) { view.classList.toggle('rim', !!pic && onRim(p)); return; }
  const was = ptr.get(e.pointerId); video = null;
  if (ptr.size === 2) {
    const o = [...ptr].find(([k]) => k !== e.pointerId)[1];
    const d0 = Math.hypot(was.x - o.x, was.y - o.y), d1 = Math.hypot(p.x - o.x, p.y - o.y);
    st.x += (p.x - was.x) / 2; st.y += (p.y - was.y) / 2; ptr.set(e.pointerId, p);
    if (d0 > .01) zoomTo(st.zoom * d1 / d0, (p.x + o.x) / 2, (p.y + o.y) / 2);
    return;
  }
  ptr.set(e.pointerId, p);
  if (grab && grab.turn) { const a = Math.atan2(p.y, p.x); let d = (a - grab.a) * 180 / Math.PI; if (d > 180) d -= 360; if (d < -180) d += 360; grab.a = a; st.turn = ((st.turn + d) % 360 + 360) % 360; }
  else if (grab && !grab.pinch) { st.x += p.x - was.x; st.y += p.y - was.y; clampPan(); }
  sync();
});
const letGo = e => { ptr.delete(e.pointerId); if (!ptr.size) { grab = null; view.classList.remove('held'); } else grab = { turn: false }; };
view.addEventListener('pointerup', letGo); view.addEventListener('pointercancel', letGo);
view.addEventListener('wheel', e => {
  if (!pic || busy) return; e.preventDefault(); video = null; const p = at(e);
  zoomTo(st.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .0022), p.x, p.y);
}, { passive: false });
view.addEventListener('keydown', e => {
  if (!pic || busy || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = e.shiftKey ? .05 : .01, m = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
  if (m) { e.preventDefault(); change(() => { st.x += m[0]; st.y += m[1]; }); }
  else if (e.key === '+' || e.key === '=' || e.key === '-') { e.preventDefault(); video = null; zoomTo(st.zoom * (e.key === '-' ? 1 / 1.05 : 1.05)); }
});

/* ---------- getting a picture in ---------- */
let loadNo = 0;
const fail = m => { $('err').textContent = m; };
async function decode(blob) {
  const url = URL.createObjectURL(blob);
  try { const im = new Image(); im.src = url; await im.decode(); if (!im.naturalWidth || !im.naturalHeight) throw new Error('no size'); return im; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
async function load(file, sample) {
  if (!file || busy) return; const no = ++loadNo; fail('');
  const heic = /hei[cf]/i.test((file.type || '') + (file.name || ''));
  if (file.type && !file.type.startsWith('image/')) return fail("That file isn't a picture. Try a PNG, JPG or WebP.");
  if (file.size > 80 * 1048576) return fail('That picture is over 80 MB. Try a smaller copy.');
  let im;
  try { im = await decode(file); } catch (_) {
    if (no === loadNo) fail(heic ? "This browser can't open iPhone HEIC photos. Save it as a JPG first, or take a screenshot of it." : "That picture won't open. Try a PNG, JPG or WebP.");
    return;
  }
  if (no !== loadNo) return;                    // a newer picture was chosen while this one opened
  const W = im.naturalWidth, H = im.naturalHeight;
  if (Math.max(W, H) / Math.min(W, H) > 12) return fail('That picture is too long and thin for a ring. Crop it first.');
  /* keep a working copy no bigger than a full-zoom save can use, so big phone photos stay smooth */
  const k = Math.min(1, 2048 / Math.min(W, H), 4096 / Math.max(W, H)), cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(W * k)); cv.height = Math.max(1, Math.round(H * k));
  const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height);
  const n = 48, s = document.createElement('canvas'); s.width = s.height = n; const sg = s.getContext('2d', { willReadFrequently: true }); sg.drawImage(cv, 0, 0, n, n);
  const d = sg.getImageData(0, 0, n, n).data; let alpha = false; const e = [0, 0, 0, 0];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = (y * n + x) * 4; if (d[p + 3] < 250) alpha = true;
    if ((!x || !y || x === n - 1 || y === n - 1) && d[p + 3] > 200) { e[0] += d[p]; e[1] += d[p + 1]; e[2] += d[p + 2]; e[3]++; }
  }
  const edge = e[3] > n ? `rgb(${e.slice(0, 3).map(v => Math.round(v / e[3])).join(',')})` : '#fff';
  const swap = sample && pic && pic.sample;
  pic = { cv, w: cv.width, h: cv.height, alpha, edge, sample: !!sample }; video = null;
  if (!swap) { Object.assign(st, { zoom: 100, x: 0, y: 0, back: 'match' }); if (innerWidth <= 980) scrollTo({ top: 0 }); }
  clampPan(); sync();
}
function loadSample(quiet) {
  const im = new Image(), ring = st.ring; if (!quiet) fail('');
  im.onload = () => { if (ring !== st.ring) return; const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); c.toBlob(b => { if (ring === st.ring && (!quiet || (pic && pic.sample))) load(b, true); }, 'image/webp', .95); };
  im.onerror = () => fail("Our picture didn't load. Check your connection, or use your own.");
  im.src = '/crew/' + ring + '.webp';
}
const choose = () => { if (!busy) $('file').click(); };
$('pick').addEventListener('click', choose); $('swap').addEventListener('click', choose); $('sample').addEventListener('click', () => loadSample());
$('file').addEventListener('change', e => { load(e.target.files[0]); e.target.value = ''; });
let over = 0;
const hasFile = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
addEventListener('dragenter', e => { if (hasFile(e)) { over++; app.classList.add('over'); } });
addEventListener('dragleave', e => { if (hasFile(e) && --over <= 0) { over = 0; app.classList.remove('over'); } });
addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
addEventListener('drop', e => { if (!hasFile(e)) return; e.preventDefault(); over = 0; app.classList.remove('over'); load(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const i = [...(e.clipboardData ? e.clipboardData.items : [])].find(i => i.kind === 'file' && i.type.startsWith('image/')); if (i) { e.preventDefault(); load(i.getAsFile()); } });

/* ---------- saving ---------- */
const mp4 = window.MediaRecorder && HTMLCanvasElement.prototype.captureStream
  ? ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1'].find(t => MediaRecorder.isTypeSupported(t)) : '';
$('mp4opt').hidden = !mp4;
const wait = ms => new Promise(r => setTimeout(r, ms));
function still(kind) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; wipe = 1; wipeFrom = null;
  compose(c.getContext('2d'), SIZE, kind === 'jpg');
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no file')), kind === 'jpg' ? 'image/jpeg' : 'image/png', .93));
}
async function film() {
  const c = document.createElement('canvas'); c.width = c.height = VIDEO; const g = c.getContext('2d'), start = phase; wipe = 1; wipeFrom = null;
  compose(g, VIDEO, true);
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: mp4, videoBitsPerSecond: 6e6 }), bits = [];
  rec.ondataavailable = e => { if (e.data.size) bits.push(e.data); };
  const done = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = no; });
  let hid = false; const onHide = () => { if (document.hidden) hid = true; }; document.addEventListener('visibilitychange', onHide);
  rec.start(); const t0 = performance.now();
  await new Promise(ok => { const step = () => {
    const t = Math.min(1, (performance.now() - t0) / LOOP); phase = (start + t) % 1; compose(g, VIDEO, true);
    vx.drawImage(c, 0, 0, view.width, view.height); $('goBar').style.transform = `scaleX(${t})`;
    if (t < 1 && !hid) requestAnimationFrame(step); else ok(); }; step(); if (document.hidden) { hid = true; ok(); } document.addEventListener('visibilitychange', () => hid && ok(), { once: true }); });
  rec.stop(); await done; document.removeEventListener('visibilitychange', onHide); phase = start;
  if (hid) throw new Error('hidden');
  const b = new Blob(bits, { type: 'video/mp4' }); if (b.size < 5000) throw new Error('empty'); return b;
}
async function hand(blob, ext) {
  const name = `${st.ring === 'warlord' ? 'wartime' : st.ring}-pfp.${ext}`, f = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e && e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000);
  return true;
}
$('go').addEventListener('click', async () => {
  if (busy) return; if (!pic) return choose(); fail('');
  const kind = st.kind; let msg = '';
  try {
    if (kind === 'mp4' && !video) {
      busy = true; $('go').disabled = true; $('goText').textContent = 'Making your video'; $('note').textContent = 'Keep this page open for 6 seconds.';
      video = await film();
      if (matchMedia('(pointer: coarse)').matches) return;       // phones need a fresh tap to open the save sheet
    }
    busy = true; const b = kind === 'mp4' ? video : await still(kind);
    if (await hand(b, kind)) msg = `Saved your ${kind === 'mp4' ? 'video' : kind.toUpperCase()}, ${sizeOf(b)}.`;
  } catch (e) {
    fail(e && e.message === 'hidden' ? 'The video stopped because you left the page. Try again and keep it open.' : "That didn't save. Try again, or pick another format.");
  } finally { busy = false; $('go').disabled = false; $('goBar').style.transform = ''; sync(); if (msg) $('note').textContent = msg; }
});

/* ---------- start ---------- */
function tray() {
  for (const c of document.querySelectorAll('#rings canvas')) {
    const px = Math.round(78 * Math.min(devicePixelRatio || 1, 2)); c.width = c.height = px; const g = c.getContext('2d'), k = c.dataset.ring;
    const r = Ring.draw(px, { ring: k, shape: 'circle', thick: .17, turn: 0, phase: k === 'wick' ? 0 : .12 });
    if (r) g.drawImage(r, 0, 0); else { const keep = { ...st }; Object.assign(st, { ring: k, shape: 'circle', thick: 17 }); const p = pic; pic = null; compose(g, px); pic = p; Object.assign(st, keep); }
  }
}
Ring.canvas.addEventListener('back', () => { tray(); redraw(); });
new IntersectionObserver(e => { stageSeen = e[0].isIntersecting; }).observe(view);
/* the bands on the page spread from the middle of the ring */
function centre() { const r = view.getBoundingClientRect(), y = r.top + (innerWidth > 980 ? 0 : scrollY); document.documentElement.style.setProperty('--cx', Math.round(r.left + r.width / 2) + 'px'); document.documentElement.style.setProperty('--cy', Math.round(y + r.height / 2) + 'px'); }
new ResizeObserver(() => { centre(); redraw(); }).observe(view); addEventListener('resize', centre);
calm.addEventListener('change', () => setPlay(!calm.matches));
tray(); setPlay(!calm.matches); sync(); paint(); requestAnimationFrame(frame);
