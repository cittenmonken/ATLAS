import {DAY, JST, MIN, MAX, TAU, planets, elements, orbitPoint, position} from './orbits.mjs';

const get = id => document.getElementById(id);
const canvas = get('map');
const context = canvas.getContext('2d');
const sun = {id:'sun', name:'太陽', en:'Sun', color:'#ffd178', size:14};
const bodies = [sun, ...planets];
const controls = new Map();
const visible = [];
let selected = planets[2];
let view = 'inner';
let tilted = false;
let zoom = 1;
let time = today();
let running = false;
let frame = 0;
let previous;
let width, height;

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
  if (planets.indexOf(body) >= 4 && view === 'inner') setView('all');
  else update();
}

function project(vector) {
  const [x, y, z] = vector;
  const distance = Math.hypot(x, y, z);
  const compression = view === 'all' && distance ? Math.log1p(distance) / distance : 1;
  const radius = view === 'all' ? Math.log1p(33) : 1.88;
  const pixels = Math.min(width, height) * .415 * zoom / radius * compression;
  return [
    width / 2 + x * pixels,
    height / 2 - (tilted ? y * .53 + z * Math.sqrt(1 - .53 ** 2) : y) * pixels
  ];
}

function ring(orbit, active) {
  context.beginPath();
  for (let i = 0; i <= 120; i++) {
    const [x, y] = project(orbitPoint(orbit, TAU * i / 120));
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.strokeStyle = active ? '#73bdd7aa' : '#6984a966';
  context.lineWidth = active ? 1.4 : 1;
  context.stroke();
}

function sphere(body, x, y) {
  const radius = body.size;
  const gradient = context.createRadialGradient(x - radius * .28, y - radius * .31, radius * .06, x, y, radius);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(.31, body.color);
  gradient.addColorStop(1, body === sun ? '#f0a642' : '#17213a');
  if (body === sun) {
    const glow = context.createRadialGradient(x, y, radius, x, y, radius * 4);
    glow.addColorStop(0, '#ffbb655c');
    glow.addColorStop(1, '#ffbb6500');
    context.fillStyle = glow;
    context.fillRect(x - radius * 4, y - radius * 4, radius * 8, radius * 8);
  }
  if (body.id === 'saturn') {
    context.beginPath();
    context.ellipse(x, y, radius * 1.72, radius * .44, -.36, 0, TAU);
    context.strokeStyle = '#f1d69aa0';
    context.lineWidth = 2.6;
    context.stroke();
  }
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius, 0, TAU);
  context.fill();
  if (body === selected) {
    context.strokeStyle = body.color;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, radius + 5, 0, TAU);
    context.stroke();
  }
}

function draw(orbits) {
  if (!width || !height) return;
  context.clearRect(0, 0, width, height);
  for (const [x, y, opacity] of stars) {
    context.fillStyle = 'rgba(200,223,255,' + opacity + ')';
    context.fillRect(x * width, y * height, opacity > .39 ? 1.4 : 1, opacity > .39 ? 1.4 : 1);
  }
  visible.length = 0;
  const plotted = view === 'all' ? planets : planets.slice(0, 4);
  for (const body of plotted) ring(orbits.get(body.id), body === selected);
  const marks = [sun, ...plotted].map(body => {
    const vector = body === sun ? [0, 0, 0] : position(orbits.get(body.id));
    const [x, y] = project(vector);
    return {body, x, y};
  });
  for (const {body, x, y} of marks) sphere(body, x, y);
  for (const {body, x, y} of marks) {
    if (x < 0 || y < 0 || x > width || y > height) continue;
    visible.push({body, x, y});
    if (width < 490 && view === 'all' && body !== selected && body !== sun) continue;
    context.font = (body === selected ? '700 ' : '500 ') + '12px system-ui';
    const labelWidth = context.measureText(body.name).width;
    const labelX = x + body.size + labelWidth + 10 > width ? x - body.size - labelWidth - 9 : x + body.size + 9;
    context.lineWidth = 3;
    context.strokeStyle = '#0a1425';
    context.fillStyle = body === selected ? '#ecf8ff' : '#a9bdd9';
    context.strokeText(body.name, labelX, y + 4);
    context.fillText(body.name, labelX, y + 4);
  }
}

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
  get('reset-zoom').textContent = new Intl.NumberFormat('ja-JP', {maximumFractionDigits:2}).format(zoom) + '×';
  get('scale-note').textContent = view === 'all' ? '距離を圧縮表示' : tilted ? '距離スケールを維持 · 斜め投影' : '距離スケールを維持';
  const orbits = new Map(planets.map(body => [body.id, elements(body, time)]));
  draw(orbits);
  details(orbits.get(selected.id));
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
get('tilt').addEventListener('click', event => {
  tilted = !tilted;
  event.currentTarget.setAttribute('aria-pressed', String(tilted));
  update();
});
for (const [id, change] of [
  ['zoom-out', () => Math.max(.6, zoom / 1.35)],
  ['reset-zoom', () => 1],
  ['zoom-in', () => Math.min(4, zoom * 1.35)]
]) {
  get(id).addEventListener('click', () => {
    zoom = change();
    update();
  });
}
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
document.querySelector('.about-link').addEventListener('click', () => {
  get('model').open = true;
});
canvas.addEventListener('click', event => {
  const bounds = canvas.getBoundingClientRect();
  const nearby = visible.map(mark => ({
    ...mark, distance: Math.hypot(mark.x - event.clientX + bounds.left, mark.y - event.clientY + bounds.top)
  }));
  nearby.sort((first, second) => first.distance - second.distance);
  if (nearby.length && nearby[0].distance <= Math.max(nearby[0].body.size + 7, 18)) {
    selectBody(nearby[0].body);
  }
});
new ResizeObserver(([entry]) => {
  ({width, height} = entry.contentRect);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  update();
}).observe(canvas);

selectBody(selected);
