import {DAY, JST, MIN, MAX, TAU, planets, elements, orbitPoint, position} from './orbits.mjs';

import {camera, compress, DEFAULT_ELEVATION, DEFAULT_YAW, MAX_ZOOM, TOP_ELEVATION,
  panTarget, pixelsPerUnit, projectDisplay} from './space.mjs?v=experiment1';
import {createGlobes} from './globes.mjs?v=phenomena1';
import {zodiac, eclipticDirection} from './zodiac.mjs?v=experiment1';
import {advance, applyProperties, AU_KM, instantaneous, physical, startExperiment} from './dynamics.mjs?v=phenomena1';

import {scenario, stellarNames} from './phenomena.mjs?v=phenomena1';
import {drawBlackHole, drawBlastFront, drawProbe, drawTransient} from './effects.mjs?v=phenomena1';

const get = id => document.getElementById(id);
const sky = get('sky');
const canvas = get('map');
const globeCanvas = get('globes');
const effectsCanvas = get('effects');
const effects = effectsCanvas.getContext('2d');
const viewport = get('viewport');
const compactMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
let globes;
const context = canvas.getContext('2d');
const sun = {id:'sun', name:'太陽', en:'Sun', color:'#ffd178', size:14};
const bodies = [sun, ...planets];
const probe = {id:'probe', name:'探査機', en:'Spacecraft', color:'#a0eeff', size:4};
const stellarRenderId = {'red-giant':10,'red-dwarf':11,'neutron-star':12};
const demoLabels = {
  impact:'太陽に衝突',
  flyby:'木星フライバイ',
  swingby:'木星スイングバイ',
  'red-giant':'赤色巨星への膨張',
  'red-dwarf':'赤色矮星の太陽系',
  'black-hole':'ブラックホールへの落下',
  supernova:'大質量星の超新星爆発'
};
const controls = new Map();
const visible = [];
let selected = planets[2];
let zodiacVisible = true;
let target = [0,0,0];
let cameraFollow;
let experiment;
let savedView;
let trails = new Map();
let nextSample = 0;
let flashes = [];
let flashFrame = 0;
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
let pathDate;
let orbits;
const zoomFormat = new Intl.NumberFormat('ja-JP', {maximumFractionDigits:2});
const physicalFormat = new Intl.NumberFormat('ja-JP', {maximumSignificantDigits:7});
const zodiacFigures = zodiac.map(figure => {
  const lines = figure.lines.map(line => line.map(pair => eclipticDirection(pair).map(value => value*1.13)));
  const points = [...new Map(lines.flat().map(point => [point.join(','), point])).values()];
  const center = points.reduce((sum, point) => sum.map((value,i) => value + point[i]/points.length),[0,0,0]);
  return {name:figure.name, lines, points, center};
});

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

const stars = Array.from({length:310}, (_, i) => [
  ((i * 563 + i * i * 7) % 997) / 997,
  ((i * 421 + i * i * 13) % 991) / 991,
  .10 + ((i * 17) % 40) / 100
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

function selectBody(body) {
  selected = body;
  if (focus && getState(body)?.active === false) toggleFocus();
  for (const [id, button] of controls) button.setAttribute('aria-pressed', String(id === body.id));
  syncProperties();
  update();
}

function getState(body) {
  return experiment?.bodies.find(entry => entry.id === body.id);
}

function viewTarget() {
  if (focus || !cameraFollow || !experiment) return target;
  const anchor = experiment.bodies.find(body => body.id === cameraFollow);
  return anchor ? compress(anchor.p).map((value,i) => value+target[i]) : target;
}

function project(vector, axes, origin = viewTarget()) {
  return projectDisplay(compress(vector), axes, origin, zoom, width, height);
}

function drawPath(points, axes, color, lineWidth, skyDirection = false) {
  context.beginPath();
  let previous = false;
  const origin = viewTarget();
  for (const vector of points) {
    const mark = skyDirection
      ? projectDisplay(vector, axes, origin, zoom, width, height)
      : project(vector, axes, origin);
    if (mark.visible) {
      if (previous) context.lineTo(mark.x, mark.y);
      else context.moveTo(mark.x, mark.y);
    }
    previous = mark.visible;
  }
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.stroke();
}

function drawZodiac(axes) {
  const labels = [];
  const origin = viewTarget();
  context.font = '500 11px system-ui';
  for (const {name,lines,points,center} of zodiacFigures) {
    for (const line of lines) drawPath(line, axes, '#9fadd95c', .8, true);
    for (const point of points) {
      const {x,y,visible} = projectDisplay(point, axes, origin, zoom, width, height);
      if (!visible || x < 0 || x > width || y < 0 || y > height) continue;
      context.fillStyle = '#e3e9ffd0';
      context.fillRect(x-.7,y-.7,1.4,1.4);
    }
    const {x,y,visible} = projectDisplay(center, axes, origin, zoom, width, height);
    const labelWidth = context.measureText(name).width;
    const left = x-labelWidth/2;
    if (!visible || left < 4 || left+labelWidth > width-4 || y < 55 || y > height-76) continue;
    const offset = [13,-10,27,-24,41,-38].find(dy => {
      return labels.every(label => Math.abs(x-label.x) > (labelWidth+label.width)/2+5 || Math.abs(y+dy-label.y) > 13);
    });
    if (offset === undefined) continue;
    labels.push({x,y:y+offset,width:labelWidth});
    context.lineWidth = 3;
    context.strokeStyle = '#000';
    context.strokeText(name,left,y+offset);
    context.fillStyle = '#b9c6eb';
    context.fillText(name,left,y+offset);
  }
}

function solarGlow(x, y, size, cool) {
  const reach = size * 2.7;
  const glow = context.createRadialGradient(x, y, size * .64, x, y, reach);
  glow.addColorStop(0, cool ? '#a4cfff88' : '#ffb16565');
  glow.addColorStop(.38, cool ? '#7397ff38' : '#ff8a2a21');
  glow.addColorStop(1, '#ff731b00');
  context.fillStyle = glow;
  context.fillRect(x - reach, y - reach, reach * 2, reach * 2);
}

function flatSphere({body, x, y, size, kind}) {
  const gradient = context.createRadialGradient(x - size * .25, y - size * .35, size * .02, x, y, size);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(.29, kind === 'red-giant' ? '#f85a30' : kind === 'red-dwarf' ? '#da5238' : kind === 'neutron-star' ? '#a9d7ff' : body.color);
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

function drawLabel({body, x, y, size, name}) {
  if (body === selected) {
    context.strokeStyle = body.color;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, size + 6, 0, TAU);
    context.stroke();
  }
  if (width < 490 && zoom < 2 && body !== selected && body !== sun && body !== probe) return;
  context.font = (body === selected ? '700 ' : '500 ') + '12px system-ui';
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
  effects.clearRect(0,0,width,height);
  for (const [x, y, opacity] of stars) {
    const drift = ((x-yaw*.10)%1+1)%1;
    context.fillStyle = 'rgba(211,225,255,' + opacity + ')';
    context.fillRect(drift*width, y*height, opacity > .43 ? 1.4 : 1, opacity > .43 ? 1.4 : 1);
  }

  if (!focus) {
    if (zodiacVisible) drawZodiac(axes);
    for (const body of planets) {
      const path = experiment ? trails.get(body.id) : orbits.get(body.id).path;
      if (path?.length > 1) drawPath(path, axes, body === selected ? '#8ecdeabc' : '#8096b475', body === selected ? 1.4 : 1);
    }
    if (experiment && trails.get('sun')?.length > 1) drawPath(trails.get('sun'), axes, '#e6ac635e', 1);
    if (trails.get('probe')?.length > 1) drawPath(trails.get('probe'),axes,'#95eaff',2);
    drawBlastFront(context,experiment?.blast,experiment?.elapsed,axes,point => project(point,axes));
  }

  const sunPosition = getState(sun)?.p ?? [0,0,0];
  const shown = focus ? [selected] : experiment?.encounter ? [...bodies,probe] : bodies;
  const marks = shown.flatMap(body => {
    const custom = getState(body);
    if (custom?.active === false) return [];
    const vector = custom?.p ?? (body === sun ? sunPosition : orbits.get(body.id).position);
    const sunlight = vector.map((component,i) => sunPosition[i]-component);
    const distance = Math.hypot(...sunlight);
    const pos = focus
      ? projectDisplay([0,0,0], axes, target, zoom, width, height)
      : project(vector, axes);
    if (!pos.visible) return [];
    const ratio = custom && physical[body.id] ? Math.sqrt(custom.radius / physical[body.id].radius) : 1;
    const fraction = body.id === 'saturn' ? .18 : .293;
    let size = focus
      ? Math.min(width,height)*fraction*zoom*pos.perspective
      : Math.max(2, Math.min(Math.min(width,height)*.34, body.size*1.03*zoom**.24*pos.perspective*ratio));
    if (!focus && experiment?.encounter && body.id === 'jupiter') size = Math.min(size,12);
    if (!focus && body === probe) size = 5;
    if (!focus && custom?.kind === 'black-hole') size = Math.max(10,body.size*.68*zoom**.17);
    if (!focus && custom?.kind === 'neutron-star') size = Math.max(5,body.size*.46*zoom**.16);
    const clip = size * (body.id === 'saturn' ? 2.35 : 1);
    if (pos.x+clip < 0 || pos.x-clip > width || pos.y+clip < 0 || pos.y-clip > height) return [];
    return [{
      body,...pos,size,kind:custom?.kind,name:bodyName(body.id),index:stellarRenderId[custom?.kind] ?? bodies.indexOf(body),
      light:distance ? sunlight.map(value => value/distance) : [0,0,1]
    }];
  }).sort((a,b) => a.depth-b.depth);

  visible.length = 0;
  for (const mark of marks) {
    const {body,x,y,size,kind} = mark;
    if (body === sun && kind !== 'black-hole') solarGlow(x,y,size,kind === 'neutron-star');
    if (kind === 'black-hole') drawBlackHole(effects,mark,elevation,experiment.events.some(event => event.type === 'capture'));
    else if (body === probe) drawProbe(effects,mark);
    else if (!globes) flatSphere(mark);
    if (focus || x < 0 || y < 0 || x > width || y > height) continue;
    visible.push(mark);
    drawLabel(mark);
  }
  if (!focus) drawTransient(effects,flashes,point => project(point,axes),compactMotion,performance.now());
  if (globes) {
    const spheres = marks.filter(mark => mark.body !== probe && mark.kind !== 'black-hole');
    globes.draw(spheres,axes,width,height,((time/DAY)%17)/17*TAU);
  }
}

function animateImpacts() {
  if (running || flashFrame || !flashes.length) return;
  function next() {
    flashFrame = 0;
    if (running) return;
    flashes = flashes.filter(flash => performance.now()-flash.start < flash.duration);
    draw();
    if (flashes.length) flashFrame = requestAnimationFrame(next);
  }
  flashFrame = requestAnimationFrame(next);
}

function initGlobes() {
  try {
    globes = createGlobes(globeCanvas);
  } catch (error) {
    globes = null;
    console.warn('ATLAS WebGL unavailable:', error);
  }
  get('camera-tip').textContent = globes
    ? '1本指で回転 · 2本指で移動・拡大'
    : '簡易描画 · 2本指で移動・拡大';
  draw();
}

globeCanvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  globes = null;
  get('camera-tip').textContent = '簡易描画 · 2本指で移動・拡大';
  draw();
});
globeCanvas.addEventListener('webglcontextrestored', initGlobes);

function details(reference) {
  const custom = getState(selected);
  const active = custom?.active !== false;
  const current = custom && active ? instantaneous(custom, getState(sun)) : null;
  const coords = current?.p ?? reference?.position ?? [0,0,0];
  const props = custom ?? physical[selected.id];
  const orbital = reference?.elements;
  get('body-name').textContent = bodyName(selected.id);
  get('body-en').textContent = custom?.kind ? '恒星シナリオ' : selected.en;
  get('planet-icon').style.setProperty('--body', selected.color);
  get('radius').textContent = active ? Math.hypot(...coords).toFixed(4) + ' au' : '—';
  const axis = current ? current.axis : orbital?.a;
  const ecc = current ? current.eccentricity : orbital?.e;
  get('axis').textContent = active && axis != null ? axis.toFixed(4) + ' au' : '—';
  get('eccentricity').textContent = active && ecc != null ? ecc.toFixed(5) : '—';
  get('coords').textContent = active ? coords.map(value => value.toFixed(4)).join(' / ') : '—';
  get('physical-readout').textContent = active
    ? '質量 '+physicalFormat.format(props.mass)+' ×10²⁴ kg · 半径 '+physicalFormat.format(props.radius)+' km'
    : '';
  if (!active) {
    get('estimate').textContent = bodyName(custom.mergedInto)+'との衝突で吸収されました。';
  } else if (current) {
    get('estimate').textContent = selected === sun ? '重力実験 · '+bodyName('sun') :
      '重力実験 · 瞬間軌道 · 相対速度 '+(current.speed*AU_KM/86400).toFixed(2)+' km/s';
  } else {
    get('estimate').textContent = orbital
      ? 'JPL公称誤差　黄経 '+selected.nominal[0]+'″ / 黄緯 '+selected.nominal[1]
        +'″ / 距離 '+(selected.nominal[2]*1000).toLocaleString('ja-JP')+' km'
      : '座標の原点';
  }
}

function bodyName(id) {
  if (id === 'sun') return stellarNames[getState(sun)?.kind] ?? sun.name;
  if (id === 'probe') return probe.name;
  return bodies.find(body => body.id === id)?.name ?? id;
}

function update() {
  const date = new Date(time+JST).toISOString().slice(0,10);
  if (get('date').value !== date) get('date').value = date;
  get('sheet-date').textContent = date.replaceAll('-','.')+' JST';
  const top = elevation === TOP_ELEVATION;
  get('tilt').setAttribute('aria-pressed',String(top));
  get('tilt').textContent = top ? '斜め視点' : '真上から';
  get('focus-body').setAttribute('aria-pressed',String(focus));
  get('focus-body').textContent = focus ? '軌道に戻る' : '天体を拡大';
  get('focus-body').disabled = getState(selected)?.active === false;
  get('exit-focus').hidden = !focus;
  get('scale-note').textContent = focus ? bodyName(selected.id)+' · 拡大表示'
    : experiment ? '重力実験 · 軌跡を表示' : '太陽系全体 · 距離を圧縮表示';
  updateZoom();
  if (time !== cachedTime && !experiment) {
    cachedTime = time;
    const dateKey = Math.floor(time/(DAY*30));
    const previous = orbits;
    orbits = new Map(planets.map(body => {
      const orbit = elements(body,time);
      const path = dateKey === pathDate && previous?.get(body.id).path
        ? previous.get(body.id).path
        : Array.from({length:193},(_,i) => orbitPoint(orbit,TAU*i/192));
      return [body.id,{elements:orbit,position:position(orbit),path}];
    }));
    pathDate = dateKey;
  }
  draw();
  details(orbits.get(selected.id));
}

function rotate(dx, dy) {
  yaw = (yaw-dx*.008)%TAU;
  elevation = Math.min(TOP_ELEVATION,Math.max(-1.52,elevation+dy*.007));
  get('tilt').setAttribute('aria-pressed',String(elevation === TOP_ELEVATION));
  get('tilt').textContent = elevation === TOP_ELEVATION ? '斜め視点' : '真上から';
  draw();
}

function updateZoom() {
  get('reset-zoom').textContent = zoomFormat.format(zoom)+'×';
}

function pan(dx, dy) {
  target = panTarget(target,camera(yaw,elevation),dx,dy,pixelsPerUnit(width,height,zoom));
}

function zoomAt(value, x = width/2, y = height/2) {
  const previous = zoom;
  zoom = Math.max(.6,Math.min(focus ? 10 : MAX_ZOOM,value));
  if (zoom !== previous) pan((x-width/2)*(1-zoom/previous),(y-height/2)*(1-zoom/previous));
  updateZoom();
}

function changeZoom(value, x, y) {
  zoomAt(value,x,y);
  draw();
}

function toggleFocus() {
  focus = !focus;
  if (focus) {
    savedView = {target,zoom};
    target = [0,0,0];
    zoom = 1;
  } else {
    ({target,zoom} = savedView);
  }
  update();
}

function syncProperties() {
  const state = getState(selected);
  const data = state ?? physical[selected.id];
  const removed = state?.active === false;
  for (const id of ['mass','physical-radius','velocity-factor','apply-properties']) get(id).disabled = removed || selected === probe;
  if (state?.kind === 'black-hole') get('physical-radius').disabled = true;
  get('mass').value = String(data.mass);
  get('physical-radius').value = String(data.radius);
  get('velocity-factor').value = '1';
  get('experiment-help').textContent = removed
    ? selected.name+'は衝突で吸収されました。'
    : selected === probe ? '探査機の軌跡は水色の線で表示します。'
    : bodyName(selected.id)+'の値を編集できます。速度倍率×1は現在の速度を維持します。';
  get('reset-experiment').hidden = !experiment;
  for (const id of ['date','prev','today']) get(id).disabled = Boolean(experiment);
}

function samplePaths(force = false) {
  if (!experiment || (!force && experiment.elapsed < nextSample)) return;
  for (const body of experiment.bodies) {
    if (!body.active) continue;
    const path = trails.get(body.id) ?? [];
    path.push([...body.p]);
    if (path.length > 230) path.shift();
    trails.set(body.id,path);
  }
  nextSample = experiment.elapsed + .42;
}

function eventMessage(event) {
  switch (event.type) {
    case 'supernova': return '超新星爆発 · 噴出物が外側へ拡大';
    case 'blast-hit': return bodyName(event.subject)+'に噴出物が到達 · 速度変化 '+event.deltaV.toPrecision(2)+' km/s';
    case 'flyby': return (event.kind === 'swingby' ? '木星スイングバイ' : '木星フライバイ')
      +' · 最接近 '+Math.round(event.closestKm).toLocaleString('ja-JP')+' km · 進行方向 '+event.turn.toFixed(1)
      +'°変化 · 太陽基準の速度 '+(event.deltaV>=0 ? '+' : '')+event.deltaV.toFixed(2)+' km/s';
    case 'capture': return bodyName(event.removed)+'が潮汐破壊 · ブラックホールへ降着';
    default: return bodyName(event.removed)+'が'+bodyName(event.survivor)+'に衝突・合体';
  }
}

function recordEvents(since) {
  if (experiment.events.length === since) return;
  for (const event of experiment.events.slice(since)) {
    const message = eventMessage(event);
    const timestamp = new Date(experiment.time+event.at*DAY+JST).toISOString().slice(0,16).replace('T',' ');
    const item = document.createElement('li');
    item.textContent = timestamp+' JST · '+message;
    get('impact-list').prepend(item);
    get('impact-list').hidden = false;
    get('impact-note').textContent = message;
    get('impact-note').hidden = false;
    if (event.removed) {
      controls.get(event.removed)?.setAttribute('data-merged','');
      trails.delete(event.removed);
    }
    if (event.type !== 'flyby') {
      const duration = event.type === 'supernova' ? 2500 : event.type === 'blast-hit' ? 750 : 2200;
      flashes.push({...event,start:performance.now(),duration});
    }
  }
  if (focus && getState(selected)?.active === false) toggleFocus();
  syncProperties();
  animateImpacts();
}

function resetEffects() {
  cancelAnimationFrame(flashFrame);
  flashFrame = 0;
  trails = new Map();
  nextSample = 0;
  flashes = [];
  get('impact-list').replaceChildren();
  get('impact-list').hidden = true;
  get('impact-note').hidden = true;
  get('scenario-note').hidden = true;
  for (const button of controls.values()) button.removeAttribute('data-merged');
}

function launchScenario() {
  const kind = get('scenario').value;
  const state = scenario(bodies,time,kind,selected.id);
  if (!state) return;
  setRunning(false);
  resetEffects();
  experiment = state;
  focus = false;
  yaw = DEFAULT_YAW;
  elevation = DEFAULT_ELEVATION;
  cameraFollow = undefined;
  target = [0,0,0];
  zoom = 1;
  if (state.subject) {
    const subject = state.bodies.find(body => body.id === state.subject);
    target = compress(subject.p).map(value => value*.42);
    zoom = 31;
    selectBody(bodies.find(body => body.id === state.subject));
  } else if (state.encounter) {
    cameraFollow = 'jupiter';
    zoom = 175;
    selectBody(probe);
  } else {
    selectBody(sun);
  }
  samplePaths(true);
  recordEvents(0);
  get('scenario-note').textContent = demoLabels[kind];
  get('scenario-note').hidden = false;
  get('experiment-result').textContent = demoLabels[kind]+'のデモを開始しました。';
  get('speed').value = state.encounter ? '4' : '1';
  syncProperties();
  setStatus();
  setSheet(false);
  update();
  setRunning(true);
}

function evolve(days) {
  if (!experiment) {
    time = clamp(time+days*DAY);
    return days;
  }
  const since = experiment.events.length;
  const available = Math.max(0,(MAX-time)/DAY);
  const elapsed = advance(experiment,Math.min(days,available));
  time = clamp(experiment.time+experiment.elapsed*DAY);
  if (available <= days && available-elapsed < 1e-9) time = MAX;
  samplePaths();
  recordEvents(since);
  return elapsed;
}

function setRunning(play) {
  running = play;
  cancelAnimationFrame(frame);
  previous = undefined;
  get('play').setAttribute('aria-label', play ? '一時停止' : '再生');
  get('play-icon').textContent = play ? '❚❚' : '▶';
  if (play) frame = requestAnimationFrame(tick);
  else animateImpacts();
}

function tick(now) {
  if (!running) return;
  if (previous !== undefined) {
    const days = Math.min((now-previous)/1000,.1)*Number(get('speed').value);
    evolve(days);
    if (time === MAX) {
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

get('zodiac').addEventListener('click', event => {
  zodiacVisible = !zodiacVisible;
  event.currentTarget.setAttribute('aria-pressed',String(zodiacVisible));
  draw();
});
get('properties').addEventListener('focusin', event => {
  if (event.target.tagName === 'INPUT' && running) setRunning(false);
});
get('properties').addEventListener('submit', event => {
  event.preventDefault();
  const state = experiment ?? startExperiment(bodies,time);
  const since = state.events.length;
  const values = {
    mass:get('mass').valueAsNumber,
    radius:get('physical-radius').valueAsNumber,
    velocityFactor:get('velocity-factor').valueAsNumber
  };
  if (!applyProperties(state,selected.id,values)) {
    get('experiment-result').textContent = '質量は正の値、半径は1 km以上、速度倍率は0〜5で指定してください。';
    return;
  }
  setRunning(false);
  setStatus();
  experiment = state;
  samplePaths(true);
  recordEvents(since);
  syncProperties();
  get('experiment-result').textContent = '値を反映しました。再生または「+1日」で重力実験を進められます。';
  update();
});
get('run-scenario').addEventListener('click',launchScenario);
get('reset-experiment').addEventListener('click', () => {
  setRunning(false);
  resetEffects();
  experiment = undefined;
  cameraFollow = undefined;
  cachedTime = undefined;
  focus = false;
  target = [0,0,0];
  zoom = 1;
  if (selected === probe) selectBody(planets[2]);
  get('experiment-result').textContent = '現在の日付の標準モデルに戻しました。';
  syncProperties();
  setStatus();
  update();
});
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
  target = [0,0,0];
  cameraFollow = undefined;
  yaw = DEFAULT_YAW;
  elevation = DEFAULT_ELEVATION;
  update();
});
get('play').addEventListener('click', () => {
  setStatus();
  setRunning(!running);
});
get('prev').addEventListener('click', () => setTime(time - DAY));
get('next').addEventListener('click', () => {
  if (!experiment) {
    setTime(time+DAY);
    return;
  }
  setRunning(false);
  const days = evolve(1);
  setStatus(time === MAX ? '計算できる期間の端に到達しました。' :
    days < 1-1e-9 ? '接近中の天体を細かい刻みで計算しています。' : '');
  update();
});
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
    const origin = sky.getBoundingClientRect();
    if (oldDistance > 4) zoomAt(zoom*newDistance/oldDistance,(before.x+other.x)/2-origin.left,(before.y+other.y)/2-origin.top);
    pan(dx/2,dy/2);
    draw();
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
  const origin = sky.getBoundingClientRect();
  const target = [...visible].reverse().find(mark => {
    return Math.hypot(mark.x - event.clientX + origin.left, mark.y - event.clientY + origin.top) <= Math.max(mark.size + 7, 18);
  });
  if (target) selectBody(target.body);
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) sky.addEventListener(name, endPointer);
sky.addEventListener('wheel', event => {
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
  if (event.shiftKey) {
    pan(-event.deltaY*unit,-event.deltaX*unit);
    draw();
  } else {
    const origin = sky.getBoundingClientRect();
    changeZoom(zoom*Math.exp(-event.deltaY*unit*.0015),event.clientX-origin.left,event.clientY-origin.top);
  }
}, {passive:false});
sky.addEventListener('keydown', event => {
  if (event.target !== sky) return;
  const arrows = {ArrowLeft:[-22, 0], ArrowRight:[22, 0], ArrowUp:[0, 22], ArrowDown:[0, -22]};
  if (arrows[event.key] && event.shiftKey) {
    pan(...arrows[event.key]);
    draw();
  } else if (arrows[event.key]) rotate(...arrows[event.key]);
  else if (event.key === '+' || event.key === '=') changeZoom(zoom * 1.35);
  else if (event.key === '-') changeZoom(zoom / 1.35);
  else return;
  event.preventDefault();
});

const sheet = get('sheet');
const handle = get('sheet-handle');
const sheetHeader = get('sheet-header');
const sheetClose = get('sheet-close');
const sheetBackdrop = get('sheet-backdrop');
const sheetContent = get('sheet-content');
let sheetOpen = false;
let drag;
let contentTouch;
let suppressClick = false;

function clearSheetDrag() {
  drag = undefined;
  contentTouch = undefined;
  delete sheet.dataset.dragging;
  sheet.style.removeProperty('max-height');
}

function setSheet(open) {
  clearSheetDrag();
  sheetOpen = open;
  if (!open && (document.activeElement === sheetClose || sheetContent.contains(document.activeElement))) {
    handle.focus({preventScroll:true});
  }
  sheet.toggleAttribute('data-open',open);
  handle.setAttribute('aria-expanded',String(open));
  sheetClose.hidden = !open;
  sheetBackdrop.hidden = !open;
  sheetContent.inert = !open;
}

function beginSheetDrag(id, y) {
  if (drag) return false;
  const min = sheetHeader.offsetHeight+1;
  const max = Math.max(min,Math.min(viewport.clientHeight*.84,750));
  drag = {id,start:y,min,max,initial:sheet.offsetHeight};
  sheet.dataset.dragging = '';
  return true;
}

function moveSheetDrag(id, y) {
  if (drag?.id !== id) return;
  const height = Math.min(drag.max,Math.max(drag.min,drag.initial+drag.start-y));
  sheet.style.setProperty('max-height',height+'px');
}

function finishSheetDrag(id, y, complete) {
  if (drag?.id !== id) return;
  const delta = y-drag.start;
  suppressClick = !complete || Math.abs(delta)>9;
  clearSheetDrag();
  if (complete && Math.abs(delta)>24) setSheet(delta<0);
}

handle.addEventListener('click', event => {
  if (!suppressClick || event.detail === 0) setSheet(!sheetOpen);
  suppressClick = false;
});
for (const button of [sheetClose,sheetBackdrop]) {
  button.addEventListener('click',() => setSheet(false));
}

handle.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch' || event.button !== 0) return;
  suppressClick = false;
  if (beginSheetDrag(event.pointerId,event.clientY)) handle.setPointerCapture(event.pointerId);
});
handle.addEventListener('pointermove', event => {
  if (event.pointerType !== 'touch') moveSheetDrag(event.pointerId,event.clientY);
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  handle.addEventListener(type,event => {
    if (event.pointerType !== 'touch') finishSheetDrag(event.pointerId,event.clientY,event.type === 'pointerup');
  });
}

handle.addEventListener('touchstart', event => {
  if (event.touches.length !== 1) return;
  suppressClick = false;
  const touch = event.changedTouches[0];
  beginSheetDrag(touch.identifier,touch.clientY);
},{passive:true});

sheetContent.addEventListener('touchstart', event => {
  if (event.touches.length !== 1 || sheetContent.scrollTop > 1
    || event.target.closest('input,select,textarea')) return;
  const touch = event.changedTouches[0];
  contentTouch = {id:touch.identifier,x:touch.clientX,y:touch.clientY};
},{passive:true});

for (const surface of [handle,sheetContent]) {
  surface.addEventListener('touchmove', event => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    if (!drag && contentTouch?.id === touch.identifier) {
      const dy = touch.clientY-contentTouch.y;
      const dx = Math.abs(touch.clientX-contentTouch.x);
      if (sheetContent.scrollTop > 1 || dy < -7 || dx > 16 && dx > dy) contentTouch = undefined;
      else if (dy > 12 && dy > dx) beginSheetDrag(contentTouch.id,contentTouch.y);
    }
    if (drag?.id !== touch.identifier) return;
    if (event.cancelable) event.preventDefault();
    moveSheetDrag(touch.identifier,touch.clientY);
  },{passive:false});
  for (const type of ['touchend','touchcancel']) {
    surface.addEventListener(type,event => {
      for (const touch of event.changedTouches) {
        if (contentTouch?.id === touch.identifier) contentTouch = undefined;
        finishSheetDrag(touch.identifier,touch.clientY,event.type === 'touchend');
      }
    },{passive:true});
  }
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
  for (const layer of [canvas,globeCanvas,effectsCanvas]) {
    layer.width = Math.round(width * ratio);
    layer.height = Math.round(height * ratio);
  }
  context.setTransform(ratio,0,0,ratio,0,0);
  effects.setTransform(ratio,0,0,ratio,0,0);
  update();
}).observe(sky);

function pinToViewport() {
  const screen = window.visualViewport;
  if (!screen?.width || !screen.height) return;
  for (const [name,value] of Object.entries({
    left:screen.offsetLeft,top:screen.offsetTop,width:screen.width,height:screen.height
  })) viewport.style.setProperty('--screen-'+name,value+'px');
}
window.visualViewport?.addEventListener('resize',pinToViewport);
window.visualViewport?.addEventListener('scroll',pinToViewport);
window.addEventListener?.('pageshow',pinToViewport);
pinToViewport();

for (const type of ['touchstart','touchmove','gesturestart','gesturechange']) {
  sky.addEventListener(type,event => {
    if (event.cancelable && (type.startsWith('gesture') || event.touches?.length > 1)) event.preventDefault();
  },{passive:false});
}

initGlobes();
selectBody(selected);
