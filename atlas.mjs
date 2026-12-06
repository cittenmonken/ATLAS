import {DAY, JST, MIN, MAX, TAU, planets, elements, orbitPoint, position} from './orbits.mjs';

import {camera, DEFAULT_ELEVATION, DEFAULT_YAW, TOP_ELEVATION, project} from './space.mjs?v=3d1';
import {createGlobes} from './globes.mjs?v=3d1';

const get = id => document.getElementById(id);
const sky = get('sky');
const canvas = get('map');
const globeCanvas = get('globes');
let globes;
const context = canvas.getContext('2d');
const sun = {id:'sun', name:'太陽', en:'Sun', color:'#ffd178', size:14};
const bodies = [sun, ...planets];
const controls = new Map();
const visible = [];
let selected = planets[2];
let view = 'inner';
let yaw = DEFAULT_YAW;
let elevation = DEFAULT_ELEVATION;
let focus = false;
let zoom = 1;
let time = today();
let running = false;
let frame = 0;
let previous;
let width, height;
let cachedTime;
let orbits;
const zoomFormat = new Intl.NumberFormat('ja-JP', {maximumFractionDigits:2});

for (const body of bodies) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.setProperty('--body', body.color);
  dot.setAttribute('aria-hidden', 'true');
  button.append(dot, body.name);
  button.addEventListener('click', () => selectBody(body));
  controls.set(body.id, button);
  get('bodies').append(button);
}

const stars = Array.from({length:190}, (_, i) => [
  ((i * 563 + i * i * 7) % 997) / 997,
  ((i * 421 + i * i * 13) % 991) / 991,
  .15 + ((i * 17) % 27) / 85
]);

function today() {
  return clamp(Math.floor((Date.now() + JST) / DAY) * DAY - JST);
}

function clamp(value) {
  return Math.min(MAX, Math.max(MIN, value));
}

function setStatus(message = '') {
  get('status').textContent = message;
  get('status').hidden = !message;
}

function setView(next) {
  focus = false;
  view = next;
  zoom = 1;
  for (const button of document.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  }
  update();
}

function selectBody(body) {
  selected = body;
  for (const [id, button] of controls) button.setAttribute('aria-pressed', String(id === body.id));
  if (!focus && planets.indexOf(body) >= 4 && view === 'inner') setView('all');
  else update();
}

function drawOrbit(orbit, active, axes) {
  context.beginPath();
  for (let i = 0; i <= 144; i++) {
    const vector = orbitPoint(orbit, TAU * i / 144);
    const {x, y} = project(vector, axes, view, zoom, width, height);
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.strokeStyle = active ? '#91d4eeaa' : '#7293b966';
  context.lineWidth = active ? 1.35 : 1;
  context.stroke();
}

function solarGlow(x, y, size) {
  const reach = size * 2.7;
  const glow = context.createRadialGradient(x, y, size * .64, x, y, reach);
  glow.addColorStop(0, '#ffb16565');
  glow.addColorStop(.38, '#ff8a2a21');
  glow.addColorStop(1, '#ff731b00');
  context.fillStyle = glow;
  context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
}

function flatSphere({body, x, y, size}) {
  const gradient = context.createRadialGradient(x - size * .25, y - size * .35, size * .02, x, y, size);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(.29, body.color);
  gradient.addColorStop(1, body === sun ? '#dd7928' : '#15233b');
  if (body.id === 'saturn') {
    context.beginPath();
    context.ellipse(x, y, size * 2, size * .5, -.26, 0, TAU);
    context.strokeStyle = '#ebce94ad';
    context.lineWidth = Math.max(2, size * .11);
    context.stroke();
  }
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, size, 0, TAU);
  context.fill();
}

function drawLabel({body, x, y, size}) {
  if (body === selected) {
    context.strokeStyle = body.color;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, size + 6, 0, TAU);
    context.stroke();
  }
  if (width < 490 && view === 'all' && body !== selected && body !== sun) return;
  context.font = (body === selected ? '700 ' : '500 ') + '12px system-ui';
  const name = body.name;
  const margin = size * (body.id === 'saturn' ? 2.2 : 1) + 8;
  const labelWidth = context.measureText(name).width;
  const labelX = x + margin + labelWidth + 4 > width ? x - margin - labelWidth : x + margin;
  context.lineWidth = 3;
  context.strokeStyle = '#070d18';
  context.fillStyle = body === selected ? '#ecf8ff' : '#bdcde3';
  context.strokeText(name, labelX, y + 4);
  context.fillText(name, labelX, y + 4);
}

function draw() {
  if (!width || !height || !orbits) return;
  const axes = camera(yaw, elevation);
  context.clearRect(0, 0, width, height);
  for (const [x, y, opacity] of stars) {
    context.fillStyle = 'rgba(192,219,255,' + opacity + ')';
    context.fillRect(x * width, y * height, opacity > .39 ? 1.4 : 1, opacity > .39 ? 1.4 : 1);
  }

  const plotted = view === 'all' ? planets : planets.slice(0, 4);
  if (!focus) {
    for (const body of plotted) drawOrbit(orbits.get(body.id), body === selected, axes);
  }

  const shown = focus ? [selected] : [sun, ...plotted];
  const marks = shown.map(body => {
    const vector = body === sun ? [0, 0, 0] : position(orbits.get(body.id));
    const distance = Math.hypot(...vector);
    const pos = focus
      ? {x:width / 2, y:height / 2, depth:0, perspective:1}
      : project(vector, axes, view, zoom, width, height);
    const fraction = body.id === 'saturn' ? .18 : .293;
    const size = focus
      ? Math.min(width, height) * fraction * Math.min(1.35, zoom)
      : (body.size * 1.18 + (body === selected ? 2 : 0)) * pos.perspective;
    return {
      body, ...pos, size, index:bodies.indexOf(body),
      light:distance ? vector.map(component => -component / distance) : [0, 0, 1]
    };
  }).sort((a, b) => a.depth - b.depth);

  visible.length = 0;
  for (const mark of marks) {
    const {body, x, y, size} = mark;
    if (body === sun) solarGlow(x, y, size);
    if (!globes) flatSphere(mark);
    if (focus || x < 0 || y < 0 || x > width || y > height) continue;
    visible.push(mark);
    drawLabel(mark);
  }
  if (globes) {
    const spin = ((time / DAY) % 17) / 17 * TAU;
    globes.draw(marks, axes, width, height, spin);
  }
}

function initGlobes() {
  try {
    globes = createGlobes(globeCanvas);
  } catch (error) {
    globes = null;
    console.warn('ATLAS WebGL unavailable:', error);
  }
  get('camera-tip').textContent = globes
    ? 'ドラッグで回転 · ピンチで拡大'
    : '簡易描画 · ドラッグで回転';
  draw();
}

globeCanvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  globes = null;
  get('camera-tip').textContent = '簡易描画 · ドラッグで回転';
  draw();
});
globeCanvas.addEventListener('webglcontextrestored', initGlobes);

function details(orbit) {
  get('body-name').textContent = selected.name;
  get('body-en').textContent = selected.en;
  get('planet-icon').style.setProperty('--body', selected.color);
  const coords = orbit ? position(orbit) : [0, 0, 0];
  get('radius').textContent = Math.hypot(...coords).toFixed(4) + ' au';
  get('axis').textContent = orbit ? orbit.a.toFixed(4) + ' au' : '—';
  get('eccentricity').textContent = orbit ? orbit.e.toFixed(5) : '—';
  get('coords').textContent = coords.map(value => value.toFixed(4)).join(' / ');
  get('estimate').textContent = orbit
    ? 'JPL公称誤差　黄経 ' + selected.nominal[0] + '″ / 黄緯 ' + selected.nominal[1]
      + '″ / 距離 ' + (selected.nominal[2] * 1000).toLocaleString('ja-JP') + ' km'
    : '座標の原点';
}

function update() {
  const date = new Date(time + JST).toISOString().slice(0, 10);
  if (get('date').value !== date) get('date').value = date;
  get('sheet-date').textContent = date.replaceAll('-', '.') + ' JST';
  get('reset-zoom').textContent = zoomFormat.format(zoom) + '×';
  const top = elevation === TOP_ELEVATION;
  get('tilt').setAttribute('aria-pressed', String(top));
  get('tilt').textContent = top ? '斜め視点' : '真上から';
  get('focus-body').setAttribute('aria-pressed', String(focus));
  get('focus-body').textContent = focus ? '軌道に戻る' : '天体を拡大';
  get('exit-focus').hidden = !focus;
  get('scale-note').textContent = focus
    ? selected.name + ' · 拡大表示'
    : view === 'all' ? '太陽系全体 · 距離を圧縮表示' : '内側4惑星 · 太陽中心';
  if (time !== cachedTime) {
    cachedTime = time;
    orbits = new Map(planets.map(body => [body.id, elements(body, time)]));
  }
  draw();
  details(orbits.get(selected.id));
}

function rotate(dx, dy) {
  yaw = (yaw - dx * .008) % TAU;
  elevation = Math.min(TOP_ELEVATION, Math.max(-1.52, elevation + dy * .007));
  get('tilt').setAttribute('aria-pressed', String(elevation === TOP_ELEVATION));
  get('tilt').textContent = elevation === TOP_ELEVATION ? '斜め視点' : '真上から';
  draw();
}

function changeZoom(value) {
  zoom = Math.max(.6, Math.min(focus ? 1.35 : 4, value));
  get('reset-zoom').textContent = zoomFormat.format(zoom) + '×';
  draw();
}

function toggleFocus() {
  focus = !focus;
  zoom = 1;
  if (!focus && planets.indexOf(selected) >= 4 && view === 'inner') setView('all');
  else update();
}

function setRunning(play) {
  running = play;
  cancelAnimationFrame(frame);
  previous = undefined;
  get('play').setAttribute('aria-label', play ? '一時停止' : '再生');
  get('play-icon').textContent = play ? '❚❚' : '▶';
  if (play) frame = requestAnimationFrame(tick);
}

function tick(now) {
  if (!running) return;
  if (previous !== undefined) {
    time = clamp(time + Math.min((now - previous) / 1000, .1) * Number(get('speed').value) * DAY);
    if (time === MIN || time === MAX) {
      setRunning(false);
      setStatus('計算できる期間の端に到達しました。');
      update();
      return;
    }
  }
  previous = now;
  update();
  frame = requestAnimationFrame(tick);
}

function setTime(value) {
  setRunning(false);
  time = clamp(value);
  setStatus(value < MIN || value > MAX ? '計算できる期間は1800〜2050年です。' : '');
  update();
}

for (const button of document.querySelectorAll('[data-view]')) {
  button.addEventListener('click', () => setView(button.dataset.view));
}
get('tilt').addEventListener('click', () => {
  elevation = elevation === TOP_ELEVATION ? DEFAULT_ELEVATION : TOP_ELEVATION;
  update();
  setSheet(false);
});
get('focus-body').addEventListener('click', () => {
  toggleFocus();
  setSheet(false);
});
get('exit-focus').addEventListener('click', () => {
  toggleFocus();
  sky.focus({preventScroll:true});
});
get('zoom-out').addEventListener('click', () => changeZoom(zoom / 1.35));
get('zoom-in').addEventListener('click', () => changeZoom(zoom * 1.35));
get('reset-zoom').addEventListener('click', () => {
  zoom = 1;
  yaw = DEFAULT_YAW;
  elevation = DEFAULT_ELEVATION;
  update();
});
get('play').addEventListener('click', () => {
  setStatus();
  setRunning(!running);
});
get('prev').addEventListener('click', () => setTime(time - DAY));
get('next').addEventListener('click', () => setTime(time + DAY));
get('today').addEventListener('click', () => setTime(today()));
get('date').addEventListener('change', event => {
  const input = event.currentTarget;
  if (!input.validity.valid || !Number.isFinite(input.valueAsNumber) || input.value.length !== 10) {
    setRunning(false);
    setStatus('1800年1月1日から2050年12月31日までの日付を指定してください。');
    update();
    return;
  }
  setTime(input.valueAsNumber - JST);
});
get('date').addEventListener('focus', () => {
  if (running) setRunning(false);
});
const pointers = new Map();
let moved = false;
sky.addEventListener('pointerdown', event => {
  if (event.target.closest('button') || event.button !== 0) return;
  sky.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
  if (pointers.size === 1) moved = false;
  else moved = true;
});
sky.addEventListener('pointermove', event => {
  const before = pointers.get(event.pointerId);
  if (!before) return;
  const next = {x:event.clientX, y:event.clientY};
  const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
  const dx = next.x - before.x, dy = next.y - before.y;
  if (other) {
    const oldDistance = Math.hypot(before.x - other.x, before.y - other.y);
    const newDistance = Math.hypot(next.x - other.x, next.y - other.y);
    if (oldDistance > 4) changeZoom(zoom * newDistance / oldDistance);
  } else {
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    rotate(dx, dy);
  }
  pointers.set(event.pointerId, next);
  sky.dataset.dragging = '';
});
function endPointer(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (!pointers.size) delete sky.dataset.dragging;
  if (moved || event.type !== 'pointerup') return;
  const target = [...visible].reverse().find(mark => {
    return Math.hypot(mark.x - event.clientX, mark.y - event.clientY) <= Math.max(mark.size + 7, 18);
  });
  if (target) selectBody(target.body);
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) sky.addEventListener(name, endPointer);
sky.addEventListener('wheel', event => {
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
  changeZoom(zoom * Math.exp(-event.deltaY * unit * .0015));
}, {passive:false});
sky.addEventListener('keydown', event => {
  if (event.target !== sky) return;
  const arrows = {ArrowLeft:[-22, 0], ArrowRight:[22, 0], ArrowUp:[0, 22], ArrowDown:[0, -22]};
  if (arrows[event.key]) rotate(...arrows[event.key]);
  else if (event.key === '+' || event.key === '=') changeZoom(zoom * 1.35);
  else if (event.key === '-') changeZoom(zoom / 1.35);
  else return;
  event.preventDefault();
});

const sheet = get('sheet');
const handle = get('sheet-handle');
const sheetContent = get('sheet-content');
let sheetOpen = false;
let drag;
let suppressClick = false;

function setSheet(open) {
  sheetOpen = open;
  if (!open && sheetContent.contains(document.activeElement)) handle.focus({preventScroll:true});
  sheet.toggleAttribute('data-open', open);
  handle.setAttribute('aria-expanded', String(open));
  sheetContent.inert = !open;
}
handle.addEventListener('click', event => {
  if (!suppressClick || event.detail === 0) setSheet(!sheetOpen);
  suppressClick = false;
});
handle.addEventListener('pointerdown', event => {
  if (event.button !== 0 || drag) return;
  suppressClick = false;
  handle.setPointerCapture(event.pointerId);
  const distance = Math.max(0, sheet.offsetHeight - handle.offsetHeight);
  drag = {id:event.pointerId, start:event.clientY, distance, initial:sheetOpen ? 0 : distance};
  sheet.dataset.dragging = '';
});
handle.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const offset = Math.min(drag.distance, Math.max(0, drag.initial + event.clientY - drag.start));
  sheet.style.transform = 'translate(-50%, ' + offset + 'px)';
});
function finishSheetDrag(event) {
  if (drag?.id !== event.pointerId) return;
  const delta = event.clientY - drag.start;
  const complete = event.type === 'pointerup';
  suppressClick = !complete || Math.abs(delta) > 9;
  if (complete && Math.abs(delta) > 24) setSheet(delta < 0);
  drag = undefined;
  delete sheet.dataset.dragging;
  sheet.style.removeProperty('transform');
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  handle.addEventListener(name, finishSheetDrag);
}
handle.addEventListener('keydown', event => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  event.preventDefault();
  setSheet(event.key === 'ArrowUp');
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && sheetOpen) {
    setSheet(false);
    handle.focus({preventScroll:true});
  }
});

new ResizeObserver(([entry]) => {
  ({width, height} = entry.contentRect);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  for (const layer of [canvas, globeCanvas]) {
    layer.width = Math.round(width * ratio);
    layer.height = Math.round(height * ratio);
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  update();
}).observe(sky);

initGlobes();
selectBody(selected);
