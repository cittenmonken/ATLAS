import {galacticDiskOpacity,galacticFrame,GALAXY_UNIT_PC} from './galactic-frame.mjs?v=2';
import {createLocalStarMap,decodeLocalStars,drawStellarSurface,starInSky} from './local-stars.mjs?v=1';
import {daysFromTdbEpoch} from './time-scale.mjs';
import {observedStars} from './observed-stars.mjs';
import {createFaintStarLayer,decodeFaintStars,solarStarCount} from './faint-stars.mjs?v=3';
import {createSolarMilkyWay,solarOverview} from './solar-milky-way.mjs?v=extended3';
import {deepSkyCatalog} from './deep-sky.mjs?v=sky-depth1';
import {DEFAULT_OBSERVER,localObserver,observerAxes,sunAltitude,skyPeriod,horizonMask,galacticDirection,galaxyStars,galacticAngle,milkyWayGlow,SOLAR_RADIUS_KPC} from './observer.mjs?v=galaxy1';
import {DEFAULT_ENVIRONMENT,PHYSICAL_CONSTANTS,equilibriumTemperature,modelIssue,validConstants,validEnvironment} from './environment.mjs?v=newton-warning1';
import {probes} from './probes.mjs?v=horizons1';
import {planetState} from './ephemeris.mjs?v=2';
import {CUSTOM_LIMITS,CUSTOM_LOOKS,circularVelocity,drawCustomSphere,launchVelocity,screenPlanePoint,validCustomBody} from './playground.mjs?v=5';
import {initializeTracers} from './tracers.mjs?v=observations1';
import {DAY, JST, MIN, MAX, LONG_MAX, TAU, planets, elements, nominalErrors, orbitPoint, position} from './orbits.mjs?v=observations1';

import {AU_PER_LIGHT_YEAR,camera,DEFAULT_ELEVATION,DEFAULT_YAW,MAX_SOLAR_ZOOM,MAX_ZOOM,SOLAR_UNIT_AU,STELLAR_UNIT_LY,TOP_ELEVATION,
  clipSegment,dot,fitRadiusZoom,panTarget,pixelsPerUnit,projectDisplay,scaleBar,sceneFrame,skyProjection,solarPoint,stellarPoint,solarCamera,solarProjection} from './space.mjs?v=aligned1';
import {nearbyStars} from './nearby-stars.mjs?v=realspace1';
import {createGlobes} from './globes.mjs?v=extended-graphics2';
import {constellations,eclipticDirection,LIGHT_YEARS_PER_PC,stars as catalogStars,stellarPosition} from './zodiac.mjs?v=catalog1';
import {belts,beltPoint,forHost,moons,moonPoint,rings,smallBodies,smallOrbit} from './catalog.mjs?v=observations1';
import {advance, applyProperties, AU_KM, gravityOf, instantaneous,mechanicalEnergy,schwarzschildRadius,LIMITS,orbitEllipse,physical,startExperiment} from './dynamics.mjs?v=newton-warning1';

import {setLateStellarAge,stellarNames,stellarTimeLeft} from './phenomena.mjs?v=constants1';
import {drawBlackHole,drawBlastFront,drawDebris,drawTransient} from './effects.mjs?v=inspector1';

import {moonSpinDays,moonSurfaceGravity,observationalPhysical,orbitalPeriod,renderSpin,spinDays,surfaceGravity} from './metrics.mjs?v=settings3';

const get = id => document.getElementById(id);
let extendedGraphics=false;
try{extendedGraphics=localStorage.getItem('atlas-extended-graphics')==='true'}catch{}

get('hercules-return').hidden=new URLSearchParams(location.search).get('from')!=='hercules';
const sceneModes = get('scene-modes');
const sky = get('sky');
const canvas = get('map');
const globeCanvas = get('globes');
const effectsCanvas = get('effects');
const effects = effectsCanvas.getContext('2d');
const viewport = get('viewport');
const wideScreen = window.matchMedia?.('(min-width: 740px) and (min-height: 480px), (orientation: landscape)');
const compactMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
let globes;
const context = canvas.getContext('2d');
const sun = {id:'sun', name:'太陽', en:'Sun', color:'#ffd178', size:14};
const bodies = [sun, ...planets];
const createdBodies = new Map();
let createdSequence = 0;
let orbitSketch;
const earth = bodies.find(body=>body.id==='earth');
let physicsMs;
const stellarRenderId = {'red-giant':10,'red-supergiant':10,'expanded-star':10,'red-dwarf':11,'substellar':11,'neutron-star':12,'white-dwarf':12};
const controls = new Map();
const visible = [];
let selected = planets[2];
let showBodyHud = false;
let viewMode = 'solar';
const savedScenes = new Map();
let viewFrame;
let solarView;
let solarOffset = [0,0];
let viewOffset = [0,0];
let stellarHighlight;
let stellarHits = [];
let skyHits = [];
let skySelection;
let starSelection;
let moonSystem;
let moonSelection;
let moonCloseup = false;
const eventRows = [];
let replayEvent;
let selectedEventButton;
let target = [0,0,0];
let tracking;
let trackingView;
let observerLocation=DEFAULT_OBSERVER;
let galaxyTime=0;
let galaxyRunning=false;
let galaxyFrame=0;
let galaxyPrevious;
let deepSelection;
let deepHits=[];
let galaxySolarOffset=[0,0];
const GALAXY_UNIT_LY=GALAXY_UNIT_PC*LIGHT_YEARS_PER_PC;
const GALAXY_UNIT_AU=GALAXY_UNIT_LY*AU_PER_LIGHT_YEAR;
const GALAXY_ZOOM_EXPONENT=2*Math.log(10);
const INITIAL_GALAXY_ZOOM=1.5;
const MIN_GALAXY_ZOOM=.26;
const MIN_STELLAR_ZOOM=.0000005;
const CONNECT_SOLAR_ZOOM=.65;
const galaxyMagnification=control=>INITIAL_GALAXY_ZOOM*(control/INITIAL_GALAXY_ZOOM)**GALAXY_ZOOM_EXPONENT;
const solarPreviewZoom=control=>galaxyMagnification(control)*SOLAR_UNIT_AU/GALAXY_UNIT_AU;
const controlForSolar=solarZoom=>INITIAL_GALAXY_ZOOM*(solarZoom*GALAXY_UNIT_AU/(SOLAR_UNIT_AU*INITIAL_GALAXY_ZOOM))**(1/GALAXY_ZOOM_EXPONENT);
let slowCalculationMs=0;
let experiment;
let environment = DEFAULT_ENVIRONMENT;
let savedView;
let trails = new Map();
let nextSample = 0;
let flashes = [];
let flashFrame = 0;
let {yaw,elevation}=solarOverview;
let focus = false;
let zoom = 1;
let allowLongRange=false;
let pendingLongRange;
let time = today();
let running = false;
let frame = 0;
let previous;
let width, height;
let cachedTime;
let pathDate;
let orbits;
const physicalFormat = new Intl.NumberFormat('ja-JP', {maximumSignificantDigits:7});
const directions = catalogStars.map(eclipticDirection);
const constellationHip=new Set(catalogStars.map(star=>star[4]));
function stellarColor(bv) {
  if (bv===null || bv===undefined) return '#e7eaf3';
  if (bv<.1) return '#bcdaff';
  if (bv<.42) return '#dce8ff';
  if (bv<.74) return '#fff4dd';
  if (bv<1.25) return '#ffd09a';
  return '#ffae79';
}
const stellarCatalog=observedStars.map(([hip,ra,dec,magnitude,bv])=>({
  hip,direction:eclipticDirection([ra,dec]),magnitude,color:stellarColor(bv),
  radius:Math.min(3.35, .52+1.02*10**(-.18*magnitude)),
  alpha:Math.max(.18,Math.min(1,1.37*10**(-.13*magnitude)))
}));
const starColorByHip=new Map(stellarCatalog.map(star=>[star.hip,star.color]));
const backgroundStars=stellarCatalog.filter(star=>!constellationHip.has(star.hip));
const solarStars={filename:'athyg-v32-solar.txt',count:solarStarCount,brightnessLimit:14};
const nightStars={filename:'hyg-v41-sky.txt'};
let solarMilkyWay;
let localStars;
let localStarMap;
let localStarRequest;
let localStarRetryAt=0;
let localStarSelection;
let localMapVisible=false;
let catalogSkyView;
function loadLocalStars() {
  if (!solarStars.data) {loadBackgroundStars(solarStars);return;}
  if (localStarRequest || localStars || Date.now()<localStarRetryAt) return;
  localStarRequest=fetch(new URL('./athyg-v32-local.bin',import.meta.url)).then(response=>{
    if (!response.ok) throw new Error('Star positions unavailable');
    return response.arrayBuffer();
  }).then(buffer=>{
    localStars=decodeLocalStars(buffer,solarStars.data.vectors);
    localStarMap=createLocalStarMap(localStars,solarStars.data.styles);
    if (['solar','galaxy','stars'].includes(viewMode)) draw();
  }).catch(()=>{
    localStarRetryAt=Date.now()+30_000;
  }).finally(()=>{
    localStarRequest=undefined;
  });
}
function loadBackgroundStars(catalog) {
  if (catalog.request || catalog.layer || Date.now()<(catalog.retryAt ?? 0)) return;
  catalog.request=fetch(new URL(catalog.filename,import.meta.url)).then(response=>{
    if (!response.ok) throw new Error('Star catalog unavailable');
    return response.text();
  }).then(data=>{
    catalog.data=decodeFaintStars(data,catalog.count,catalog.brightnessLimit);
    catalog.layer=createFaintStarLayer(catalog.data);
    if (catalog===solarStars ? ['solar','stars','galaxy'].includes(viewMode) : viewMode==='earth' || viewMode==='sky') draw();
  }).catch(()=>{
    catalog.retryAt=Date.now()+30_000;
  }).finally(()=>{
    catalog.request=undefined;
  });
}
let searchedStar;
const skyFigures = constellations.map(figure=>{
  const points = [...new Set(figure.lines.flat())];
  const center = points.reduce((sum,id)=>sum.map((value,i)=>value+directions[id][i]/points.length),[0,0,0]);
  const length = Math.hypot(...center);
  return {...figure,points,center:center.map(value=>value/length)};
});
const measuredStars = [...new Map([...nearbyStars,...catalogStars].filter(star=>star[2]).map(star=>[
  star[4] ?? star.slice(0,2).join(','),star
])).values()].map(star=>({star,vector:stellarPoint(stellarPosition(star))}));
const deepObjects=deepSkyCatalog([...nearbyStars,...catalogStars]);
const deepById=new Map(deepObjects.map(entry=>[entry.id,entry]));
const stellarNeighborhood=measuredStars.map(entry=>({star:entry.star,offset:entry.vector.map(value=>value*STELLAR_UNIT_LY/GALAXY_UNIT_LY)}));
const galaxyObjects=deepObjects.filter(entry=>entry.vector).map(entry=>({entry,offset:entry.vector.map(value=>value/GALAXY_UNIT_LY)}));
const featuredSmallBodies=smallBodies.filter(body=>!body.catalogOnly);
function visibleSmallBodies() {
  return selected.catalogOnly ? [...featuredSmallBodies,selected] : featuredSmallBodies;
}
const extraBodies = new Map(smallBodies.map(body=>[body.id,body]));
const probeById = new Map(probes.map(body=>[body.id,body]));
const moonById = new Map(moons.map(moon=>[moon.id,moon]));

function probePosition(probe,time) {
  const jd=2440587.5+daysFromTdbEpoch(time,2440587.5);
  const rows=probe.samples;
  if (jd<rows[0][0] || jd>rows.at(-1)[0]) return null;
  let lo=0, hi=rows.length-1;
  while (hi-lo>1) {
    const mid=(lo+hi)>>1;
    if (rows[mid][0]<=jd) lo=mid;
    else hi=mid;
  }
  const a=rows[lo], b=rows[hi], fraction=(jd-a[0])/(b[0]-a[0]);
  return a.slice(1).map((value,i)=>value+(b[i+1]-value)*fraction);
}

function fillOptions(select,options,placeholder) {
  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = placeholder;
  select.replaceChildren(empty);
  for (const [value,label] of options) {
    const entry = document.createElement('option');
    entry.value = String(value);
    entry.textContent = label;
    select.append(entry);
  }
}

fillOptions(get('constellation-select'),skyFigures.slice().sort((a,b)=>a.name.localeCompare(b.name,'ja')).map(group=>[group.id,group.name]),'星座を選択');
fillOptions(get('deep-select'),deepObjects.map(entry=>[entry.id,[entry.designation===entry.name?'':entry.designation,entry.name].filter(Boolean).join(' · ')]),'天体を選択');
const groupNames = {dwarf:'準惑星',outer:'外縁天体',asteroid:'小惑星'};
fillOptions(get('small-select'),smallBodies.slice().sort((a,b)=>a.group.localeCompare(b.group)).map(body=>[body.id,groupNames[body.group]+' · '+body.name]),'天体を選択');

fillOptions(get('probe-select'),probes.map(body=>[body.id,body.name]),'探査機を選択');
fillOptions(get('all-moons'),moons.map(moon=>[moon.id,bodyName(moon.host)+' · '+moon.name]),'衛星を選択');

const quickBody = get('quick-body');
const quickOptions = new Map();
const createdOptions = document.createElement('optgroup');
createdOptions.label='宇宙遊泳';
for (const [label,options] of [
  ['太陽・惑星',bodies],['準惑星',smallBodies.filter(body=>body.group==='dwarf')],
  ['小惑星',smallBodies.filter(body=>body.group==='asteroid')],
  ['太陽系外縁天体',smallBodies.filter(body=>body.group==='outer')],
  ['衛星',moons],['探査機',probes]
]) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const body of options) {
    const option = document.createElement('option');
    option.value = body.id;
    option.textContent = body.host ? body.name+'（'+bodyName(body.host)+'）' : body.name;
    group.append(option);
    quickOptions.set(body.id,option);
  }
  quickBody.append(group);
}
quickBody.value = selected.id;

function addBodyControl(body,group) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.setProperty('--body', body.color);
  dot.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.textContent = body.name;
  button.append(dot, name);
  button.addEventListener('click', () => {
    if (createdBodies.has(body.id)) setScene('solar');
    selectBody(body);
  });
  controls.set(body.id, button);
  group.append(button);
}
for (const body of bodies) addBodyControl(body,get('bodies'));

function today() {
  return clamp(Math.floor((Date.now() + JST) / DAY) * DAY - JST);
}

function clamp(value) {
  return Math.min(allowLongRange ? LONG_MAX : MAX, Math.max(MIN,value));
}

function setStatus(message = '') {
  get('status').textContent = message;
  get('status').hidden = !message;
}

function selectBody(body,explicit=true) {
  if (moonSystem && moonSystem !== body) closeMoonSystem();
  selected = body;
  closeObjectPopup();
  if (explicit) showBodyHud = true;
  if (quickOptions.has(body.id)) quickBody.value = body.id;
  if (body.group) get('small-select').value = body.id;
  else get('small-select').value = '';
  get('probe-select').value = probeById.has(body.id) ? body.id : '';
  get('all-moons').value = '';
  syncMoons();
  if (focus && getState(body)?.active === false) toggleFocus();
  for (const [id, button] of controls) button.setAttribute('aria-pressed', String(id === body.id));
  syncProperties();
  update();
}

function getState(body) {
  return experiment?.bodies.find(entry => entry.id === body.id);
}

function project(vector, axes, origin = target) {
  return solarProjection(solarPoint(vector),axes,origin,solarView);
}

function drawPath(points,axes,color,lineWidth) {
  context.beginPath();
  let previous;
  let lastEnd;
  const origin = target;
  for (const vector of points) {
    const mark = project(vector,axes,origin);
    if (previous) {
      const segment = previous.visible && mark.visible && clipSegment(previous,mark,width,height);
      if (segment) {
        const [x0,y0,x1,y1] = segment;
        if (!lastEnd || lastEnd.x !== x0 || lastEnd.y !== y0) context.moveTo(x0,y0);
        context.lineTo(x1,y1);
        lastEnd = {x:x1,y:y1};
      } else lastEnd = undefined;
    }
    previous = mark;
  }
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.stroke();
}

function strongestPrimary(body) {
  let best, pull = 0;
  for (const candidate of experiment.bodies) {
    if (!candidate.active || candidate === body) continue;
    const distance = Math.hypot(...candidate.p.map((x,i)=>x-body.p[i]));
    const strength = candidate.mass/distance**2;
    if (strength>pull) { best=candidate; pull=strength; }
  }
  return best;
}

function referenceEllipse(sample) {
  const a=sample(0), b=sample(Math.PI), c=sample(Math.PI/2);
  const center=a.map((x,i)=>(x+b[i])/2);
  return {center,major:a.map((x,i)=>x-center[i]),minor:c.map((x,i)=>x-center[i])};
}

function drawEllipse({center,major,minor},projectPoint,color,lineWidth,inPerspective=false) {
  if (inPerspective) {
    const at = t=>projectPoint(center.map((x,i)=>x+major[i]*Math.cos(t)+minor[i]*Math.sin(t)));
    const n=64;
    context.beginPath();
    function segment(a,b,pa,pb,level) {
      const mid=(a+b)/2;
      const pm=at(mid);
      if (level<5 && (pa.visible !== pm.visible || pb.visible !== pm.visible ||
        (pm.visible && Math.hypot(pm.x-(pa.x+pb.x)/2,pm.y-(pa.y+pb.y)/2)>.32
          && (clipSegment(pa,pb,width,height) || clipSegment(pa,pm,width,height) || clipSegment(pm,pb,width,height))))) {
        segment(a,mid,pa,pm,level+1);segment(mid,b,pm,pb,level+1);
      } else if (pa.visible && pb.visible) {
        const line=clipSegment(pa,pb,width,height);
        if (line) {context.moveTo(line[0],line[1]);context.lineTo(line[2],line[3]);}
      }
    }
    let previous=at(0);
    for (let i=1;i<=n;i++) {
      const point=at(i*TAU/n);
      segment((i-1)*TAU/n,i*TAU/n,previous,point,0);
      previous=point;
    }
    context.strokeStyle=color;
    context.lineWidth=lineWidth;
    context.stroke();
    return;
  }
  const origin=projectPoint(center);
  const vector=offset=>{
    const p=projectPoint(center.map((x,i)=>x+offset[i]));
    return [p.x-origin.x,p.y-origin.y];
  };
  const [ax,ay]=vector(major), [bx,by]=vector(minor);
  const point=t=>[origin.x+ax*Math.cos(t)+bx*Math.sin(t),origin.y+ay*Math.cos(t)+by*Math.sin(t)];
  const slope=t=>[-ax*Math.sin(t)+bx*Math.cos(t),-ay*Math.sin(t)+by*Math.cos(t)];
  const segments=16, dt=TAU/segments, handle=4/3*Math.tan(dt/4);
  context.beginPath();
  context.moveTo(...point(0));
  for (let i=0;i<segments;i++) {
    const t=i*dt, a=point(t), b=point(t+dt), da=slope(t), db=slope(t+dt);
    context.bezierCurveTo(a[0]+handle*da[0],a[1]+handle*da[1],b[0]-handle*db[0],b[1]-handle*db[1],...b);
  }
  context.closePath();
  context.strokeStyle=color;
  context.lineWidth=lineWidth;
  context.stroke();
}

function drawObservedStars(axes,frame,focal,cutoff,opacity) {
  for (const star of backgroundStars) {
    if (star.magnitude>cutoff) break;
    const forward=-dot(star.direction,axes.front);
    if (forward<.025) continue;
    const scale=focal/forward;
    const x=frame.cx+dot(star.direction,axes.right)*scale;
    const y=frame.cy-dot(star.direction,axes.up)*scale;
    if (x<0 || x>width || y<viewFrame.top || y>viewFrame.bottom) continue;
    context.globalAlpha=star.alpha*opacity;
    context.fillStyle=star.color;
    const r=star.radius;
    if (r<.82) context.fillRect(x-r,y-r,r*2,r*2);
    else {
      context.beginPath();context.arc(x,y,r,0,TAU);context.fill();
      if (star.magnitude<.5) {
        context.globalAlpha*=.22;
        context.fillRect(x-r*2,y-.4,r*4,.8);
        context.fillRect(x-.4,y-r*2,.8,r*4);
      }
    }
  }
}

function drawSky(axes,background=false,opacity=1,view=solarView,solarBackdrop=background && viewMode==='solar',catalogOpacity=1) {
  const frame = background ? {...viewFrame,cx:view.cx,cy:view.cy} : viewFrame;
  const skyZoom = background ? view.focal/(Math.min(width,viewFrame.height)*.5) : zoom;
  const projectDirection = direction=>skyProjection(direction,axes,skyZoom,width,height,frame);
  const zodiacVisible = get('zodiac-visible').checked;
  const otherVisible = get('other-constellations-visible').checked;
  const starsVisible = get('stars-visible').checked;
  const labels = [];
  context.font = '600 12px system-ui';
  const projected = directions.map(direction=>projectDirection(direction));
  const rendered = new Set();
  skyHits = [];
  context.save();
  const focal=Math.min(width,viewFrame.height)*.5*skyZoom;
  const showCatalog=solarBackdrop ? get('solar-stars-visible').checked : !background && get('faint-stars-visible').checked;
  if (showCatalog && catalogOpacity>.005 && (solarBackdrop || starsVisible)) {
    const catalog=solarBackdrop ? solarStars : nightStars;
    if (catalog.layer) {
      if (solarBackdrop && catalogOpacity*opacity>.2) catalogSkyView={axes,view,frame};
      context.globalAlpha=(solarBackdrop ? .96 : 1)*opacity*catalogOpacity;
      catalog.layer(context,axes,frame,focal,width,height);
    } else loadBackgroundStars(catalog);
  }
  if (starsVisible) drawObservedStars(axes,frame,focal,
    background && !solarBackdrop ? 4.9 : 6,(background ? .75 : 1)*opacity);
  context.globalAlpha = (background ? .56 : 1)*opacity;

  for (const figure of skyFigures) {
    const {name,lines,points,center,id} = figure;
    const showLines = figure.zodiac ? zodiacVisible : otherVisible;
    const active = id === skySelection;
    if (showLines) for (const line of lines) {
      context.beginPath();
      for (let index=1;index<line.length;index++) {
        const first = directions[line[index-1]],second = directions[line[index]];
        const a = -dot(first,axes.front), b = -dot(second,axes.front);
        const edge = .026;
        if (a<=edge && b<=edge) continue;
        let before = projected[line[index-1]],after = projected[line[index]];
        if (a<=edge || b<=edge) {
          const ratio = (edge-a)/(b-a);
          const point = first.map((value,i)=>value+(second[i]-value)*ratio);
          const mark = projectDirection(point);
          if (a<=edge) before = mark;
          else after = mark;
        }
        const clipped = clipSegment(before,after,width,height);
        if (!clipped) continue;
        context.moveTo(clipped[0],clipped[1]);
        context.lineTo(clipped[2],clipped[3]);
      }
      context.strokeStyle = active ? '#e7bbff' : '#b38debb0';
      context.lineWidth = active ? 1.7 : .92;
      context.setLineDash(active ? [7,3] : [4,5]);
      context.stroke();
      context.setLineDash([]);
    }
    if (starsVisible) for (const star of points) {
      if (rendered.has(star)) continue;
      rendered.add(star);
      const {x,y,visible} = projected[star];
      if (!visible || x<0 || x>width || y<viewFrame.top || y>viewFrame.bottom) continue;
      skyHits.push({x,y,star});
      const magnitude = catalogStars[star][5] ?? 4;
      const size = star === starSelection ? 4 : Math.min(4,1+2*10**(-.17*magnitude));
      context.fillStyle = star === starSelection ? '#77d0ff' : starColorByHip.get(catalogStars[star][4]) ?? '#eaf2ff';
      context.beginPath();
      context.arc(x,y,size*.57,0,TAU);
      context.fill();
    }
    if (!showLines) continue;
    const {x,y,visible} = projectDirection(center);
    const labelWidth = context.measureText(name).width;
    const left = x-labelWidth/2;
    if (!visible || left<4 || left+labelWidth>width-4 || y<viewFrame.top || y>viewFrame.bottom) continue;
    const offset = [14,-11,28,-25].find(dy=>labels.every(label=>
      Math.abs(x-label.x)>(labelWidth+label.width)/2+4 || Math.abs(y+dy-label.y)>14));
    if (offset === undefined) continue;
    labels.push({x,y:y+offset,width:labelWidth});
    context.lineWidth = 4;
    context.strokeStyle = '#000';
    context.strokeText(name,left,y+offset);
    context.fillStyle = active ? '#e7bbff' : '#c5addd';
    context.fillText(name,left,y+offset);
  }
  if (searchedStar && !background) {
    const mark=projectDirection(searchedStar.direction);
    if (mark.visible) {
      context.strokeStyle='#9edfff';
      context.lineWidth=1;
      context.beginPath();context.arc(mark.x,mark.y,8,0,TAU);context.stroke();
      context.fillStyle='#e6f4ff';
      context.fillText('HIP '+searchedStar.hip,mark.x+12,mark.y+4);
    }
  }
  context.restore();
}

const smooth = (lower,upper,value)=>{
  const p=Math.min(1,Math.max(0,(value-lower)/(upper-lower)));
  return p*p*(3-2*p);
};
const mixColor=(a,b,amount)=>a.map((value,i)=>Math.round(value+(b[i]-value)*amount));
const rgb=color=>'rgb('+color.join(',')+')';
const relativeTo=(point,origin)=>point.map((x,i)=>x-origin[i]);
const unitDirection=vector=>{
  const length=Math.hypot(...vector);
  return length ? vector.map(x=>x/length) : null;
};

function localSky() {
  const earthCenter=bodyVector(earth);
  if (!earthCenter) return null;
  const {latitude,longitude}=observerLocation;
  const observer=localObserver(time,latitude,longitude);
  const radius=(getState(earth)?.radius ?? physical.earth.radius)/AU_KM;
  const origin=earthCenter.map((value,i)=>value+observer.up[i]*radius);
  const rawSun=bodyVector(sun);
  const sunlight=rawSun && getState(sun)?.kind!=='black-hole' ? unitDirection(relativeTo(rawSun,origin)) : null;
  return {observer,origin,earthCenter,sunlight,altitude:sunlight ? sunAltitude(sunlight,observer) : -90};
}

const galacticBand=Array.from({length:144},(_,i)=>{
  const angle=(i/144-.5)*TAU;
  return {direction:galacticDirection(angle,0),strength:.16+.44*Math.exp(-4*(angle/Math.PI)**2)};
});
let galacticHalo;
function milkyWayHalo() {
  if (galacticHalo) return galacticHalo;
  galacticHalo=document.createElement('canvas');
  galacticHalo.width=galacticHalo.height=64;
  const layer=galacticHalo.getContext('2d');
  const glow=layer.createRadialGradient(32,32,0,32,32,32);
  glow.addColorStop(0,'rgba(158,159,194,.18)');
  glow.addColorStop(.42,'rgba(124,131,173,.09)');
  glow.addColorStop(1,'rgba(100,114,160,0)');
  layer.fillStyle=glow;
  layer.fillRect(0,0,64,64);
  return galacticHalo;
}

function drawMilkyWay(axes,opacity,skyZoom=zoom,frame=viewFrame) {
  if (!get('milky-way-visible').checked || opacity<.015) return;
  context.save();
  const focal=Math.min(width,frame.height)*.5*skyZoom;
  for (const {direction,strength} of galacticBand) {
    const mark=skyProjection(direction,axes,skyZoom,width,height,frame);
    const depth=-dot(direction,axes.front);
    if (depth<.08) continue;
    const radius=Math.min(Math.max(width,height),focal*.16/depth);
    if (mark.x+radius<0 || mark.x-radius>width || mark.y+radius<0 || mark.y-radius>height) continue;
    context.globalAlpha=opacity*strength;
    context.drawImage(milkyWayHalo(),mark.x-radius,mark.y-radius,radius*2,radius*2);
  }
  context.globalAlpha=opacity;
  for (const {direction,bright,size} of milkyWayGlow) {
    const mark=skyProjection(direction,axes,skyZoom,width,height,frame);
    if (!mark.visible || mark.x<0 || mark.x>width || mark.y<0 || mark.y>height) continue;
    const spread=Math.min(5,size*(1.7+skyZoom*.58));
    context.fillStyle='rgba(159,167,202,'+(bright*.60)+')';
    context.fillRect(mark.x,mark.y,spread,spread);
    context.fillStyle='rgba(225,214,211,'+bright+')';
    context.fillRect(mark.x,mark.y,size,size);
  }
  context.restore();
}

function drawLunarPhase(x,y,radius,phase,angle,daylight) {
  context.save();
  context.translate(x,y);
  context.rotate(angle);
  context.fillStyle=daylight ? '#d7ddeb14' : '#191c2e';
  context.beginPath();context.arc(0,0,radius,0,TAU);context.fill();
  context.beginPath();
  context.arc(0,0,radius,-Math.PI/2,Math.PI/2);
  for (let i=1;i<=40;i++) {
    const t=Math.PI/2-Math.PI*i/40;
    context.lineTo(-phase*radius*Math.cos(t),radius*Math.sin(t));
  }
  context.closePath();
  context.fillStyle=daylight?'#e4e7eaca':'#e4ded3';
  context.fill();
  context.restore();
}

function drawEarthSky(cameraAxes) {
  const local=localSky();
  if (!local) return;
  const {observer,origin,earthCenter,sunlight,altitude}=local;
  const axes=observerAxes(cameraAxes,observer);
  const daylight=smooth(-7,10,altitude);
  const dusk=smooth(-19,-4,altitude)*(1-smooth(-2,9,altitude));
  const stars=1-smooth(-17,-4,altitude);
  const focal=Math.min(width,viewFrame.height)*.5*zoom;
  const horizon=horizonMask(axes,observer.up,viewFrame,width,height,focal);
  const celestial = direction=>skyProjection(direction,axes,zoom,width,height,viewFrame);
  const ground=context.createLinearGradient(0,0,0,height);
  ground.addColorStop(0,rgb(mixColor([30,35,42],[96,107,84],daylight)));
  ground.addColorStop(1,rgb(mixColor([9,13,18],[40,47,38],daylight)));
  context.fillStyle=ground;
  context.fillRect(0,0,width,height);
  if (horizon.vertices.length<3) return;
  context.save();
  context.beginPath();
  horizon.vertices.forEach(([x,y],i)=>i ? context.lineTo(x,y) : context.moveTo(x,y));
  context.closePath();
  context.clip();
  const gx=horizon.elevation(1,0)-horizon.elevation(0,0), gy=horizon.elevation(0,1)-horizon.elevation(0,0);
  const grad=Math.hypot(gx,gy);
  const horizonColor=mixColor(mixColor([6,10,22],[126,65,65],dusk),[188,218,235],daylight);
  const zenithColor=mixColor(mixColor([0,2,10],[19,31,69],dusk),[30,104,175],daylight);
  if (grad>1e-7) {
    const offset=horizon.elevation(viewFrame.cx,viewFrame.cy)/grad;
    const x=viewFrame.cx-offset*gx/grad, y=viewFrame.cy-offset*gy/grad;
    const reach=Math.max(focal,.35*height);
    const gradient=context.createLinearGradient(x,y,x+reach*gx/grad,y+reach*gy/grad);
    gradient.addColorStop(0,rgb(horizonColor));
    gradient.addColorStop(1,rgb(zenithColor));
    context.fillStyle=gradient;
  } else context.fillStyle=rgb(zenithColor);
  context.fillRect(0,0,width,height);
  if (sunlight && altitude>-18) {
    const mark=celestial(sunlight);
    const radius=focal*(.35+daylight*.12);
    if (mark.visible && Math.hypot(mark.x-viewFrame.cx,mark.y-viewFrame.cy)<Math.hypot(width,height)+radius) {
      const glow=context.createRadialGradient(mark.x,mark.y,0,mark.x,mark.y,radius);
      glow.addColorStop(0,'rgba(255,197,127,'+(.40*dusk+.30*daylight)+')');
      glow.addColorStop(1,'rgba(255,160,100,0)');
      context.fillStyle=glow;
      context.fillRect(mark.x-radius,mark.y-radius,radius*2,radius*2);
    }
  }
  drawMilkyWay(axes,stars*.78);
  if (stars>.035) {drawSky(axes,false,stars);drawDeepObjects(deepObjects,entry=>dot(entry.direction,observer.up)>0 ? celestial(entry.direction) : null,stars*.8);}
  const moon=forHost('earth')[0];
  const lunar=moonVector(moon);
  const moonPosition=lunar?.map((value,i)=>earthCenter[i]+value/AU_KM);
  const marks=bodies.filter(body=>body!==earth && (stars>.12 || body===sun || body.id==='venus'))
    .map(body=>[body,bodyVector(body)]);
  if (moonPosition) marks.push([moon,moonPosition]);
  for (const [body,vector] of marks) {
    if (!vector || (body===sun && !sunlight)) continue;
    const relative=relativeTo(vector,origin);
    const direction=unitDirection(relative);
    if (!direction) continue;
    const mark=celestial(direction);
    if (!mark.visible || mark.x<0 || mark.x>width || mark.y<0 || mark.y>height) continue;
    const above=dot(direction,observer.up);
    if (above<-.015) continue;
    const radius=body===sun || body===moon
      ? Math.max(2.4,focal*(body===sun ? (getState(sun)?.radius ?? physical.sun.radius) : 1737.4)
        /(Math.hypot(...relative)*AU_KM)) : 2.4;
    if (body===moon && sunlight) {
      const light=unitDirection(relativeTo(bodyVector(sun),moonPosition));
      const phase=light ? -dot(light,direction) : 0;
      const angle=Math.atan2(-dot(sunlight,axes.up)+dot(direction,axes.up)*dot(sunlight,direction),
        dot(sunlight,axes.right)-dot(direction,axes.right)*dot(sunlight,direction));
      drawLunarPhase(mark.x,mark.y,Math.min(radius,2*height),phase,angle,daylight>.5);
    } else {
      context.fillStyle=body===sun?'#fff3cf':(body.color ?? '#eee5da');
      context.beginPath();context.arc(mark.x,mark.y,Math.min(radius,2*height),0,TAU);context.fill();
    }
    if (above<0 || radius>height*.15) continue;
    context.font='600 12px system-ui';
    context.fillStyle=daylight>.55?'#142d47':'#e6ecfa';
    context.fillText(body.name,mark.x+radius+4,mark.y+4);
  }
  context.restore();
  const edge=horizon.vertices.filter(([x,y])=>Math.abs(horizon.elevation(x,y))<1e-8);
  if (edge.length>=2) {
    const [a,b]=edge;
    context.beginPath();context.moveTo(...a);context.lineTo(...b);
    context.lineWidth=3;context.strokeStyle='#152433';context.stroke();
    context.lineWidth=1;context.strokeStyle='#d4e6f7';context.stroke();
    const x=Math.max(14,Math.min(width-52,(a[0]+b[0])/2));
    const y=Math.max(14,Math.min(height-18,(a[1]+b[1])/2-8));
    context.font='600 12px system-ui';
    context.lineWidth=3;context.strokeText('地平線',x,y);
    context.fillStyle='#f2f8ff';context.fillText('地平線',x,y);
  }
}

function drawDeepSymbol(entry,x,y,emphasis) {
  const radius=(emphasis?19:10)*(extendedGraphics?1.25:1);
  const rgba=a=>'rgba('+entry.tone+','+a+')';
  if (entry.shape==='star') {
    context.fillStyle=rgba(.94);
    context.beginPath();context.arc(x,y,emphasis?3.6:2.2,0,TAU);context.fill();
    context.strokeStyle=rgba(.5);
    context.lineWidth=.8;
    context.beginPath();context.moveTo(x-radius*.44,y);context.lineTo(x+radius*.44,y);
    context.moveTo(x,y-radius*.44);context.lineTo(x,y+radius*.44);context.stroke();
    return;
  }
  context.save();
  context.translate(x,y);
  if (entry.shape==='disk' || entry.shape==='cloud') {
    context.rotate(-.43);
    context.scale(1,entry.shape==='disk'?.39:.68);
  }
  const glow=context.createRadialGradient(0,0,0,0,0,radius);
  const ring=entry.shape==='ring';
  glow.addColorStop(0,rgba(ring?.06:entry.shape==='cluster'?.24:.75));
  glow.addColorStop(ring?.53:.32,rgba(ring?.88:.40));
  glow.addColorStop(1,rgba(0));
  context.fillStyle=glow;
  context.fillRect(-radius,-radius,radius*2,radius*2);
  if (entry.shape==='cluster' || entry.shape==='globular') {
    const count=extendedGraphics?(entry.shape==='cluster'?48:96):(entry.shape==='cluster'?11:26);
    for (let i=0;i<count;i++) {
      const r=(.06+.84*(i/count)**(entry.shape==='globular'?1.7:.58))*radius;
      const t=i*2.39996;
      context.fillStyle=rgba(i%3?.64:.95);
      context.beginPath();context.arc(Math.cos(t)*r,Math.sin(t)*r,i%3?.65:1.05,0,TAU);context.fill();
    }
  } else if (entry.shape==='disk') {
    context.lineWidth=.62;
    for (let arm=0;arm<2;arm++) {
      context.strokeStyle=rgba(.44);
      context.beginPath();
      for (let i=0;i<22;i++) {
        const t=i*.18+arm*Math.PI, r=radius*(.15+i*.033);
        const px=Math.cos(t)*r, py=Math.sin(t)*r;
        if (i) context.lineTo(px,py); else context.moveTo(px,py);
      }
      context.stroke();
    }
  } else if (entry.shape==='nebula') {
    const plume=context.createRadialGradient(radius*.42,-radius*.34,0,radius*.42,-radius*.34,radius*.59);
    plume.addColorStop(0,'#92bede8b');plume.addColorStop(1,'#92bede00');
    context.fillStyle=plume;
    context.fillRect(-radius,-radius,radius*2,radius*2);
  }
  if(extendedGraphics && ['nebula','cloud','disk','ring'].includes(entry.shape)){
    for(let i=0;i<24;i++){
      const t=i*2.39996323,r=radius*.76*Math.sqrt((i+.5)/24);
      const px=Math.cos(t)*r,py=Math.sin(t)*r;
      const haze=context.createRadialGradient(px,py,0,px,py,radius*.34);
      haze.addColorStop(0,rgba(.12));haze.addColorStop(1,rgba(0));
      context.fillStyle=haze;context.fillRect(px-radius*.34,py-radius*.34,radius*.68,radius*.68);
    }
  }
  context.restore();
}

function drawDeepObjects(entries,projectObject,opacity=1) {
  if (!get('deep-visible').checked || opacity<.035) return;
  const marks=[];
  const labels=[];
  context.save();
  context.globalAlpha=opacity;
  for (const entry of entries) {
    const mark=projectObject(entry);
    if (!mark?.visible || mark.x<15 || mark.x>width-15 || mark.y<viewFrame.top || mark.y>viewFrame.bottom) continue;
    const emphasis=entry===deepSelection;
    if (!emphasis && marks.some(other=>(mark.x-other.x)**2+(mark.y-other.y)**2<225)) continue;
    drawDeepSymbol(entry,mark.x,mark.y,emphasis);
    marks.push({...mark,entry});
    const y=mark.y+4;
    context.font=(emphasis?'700 ':'600 ')+'11px system-ui';
    const w=context.measureText(entry.name).width;
    const x=mark.x+w+14>width ? mark.x-w-11 : mark.x+11;
    if (!emphasis && labels.some(label=>x<label.x+label.w+4 && x+w+4>label.x && Math.abs(y-label.y)<14)) continue;
    labels.push({x,y,w});
    context.strokeStyle='#050912';context.lineWidth=3;
    context.strokeText(entry.name,x,y);
    context.fillStyle=emphasis?'#fbf1d9':'#d2d9ee';
    context.fillText(entry.name,x,y);
  }
  deepHits.push(...marks);
  context.restore();
}

function drawGalaxy(axes) {
  const previewZoom=solarPreviewZoom(zoom);
  const magnification=galaxyMagnification(zoom);
  const sunAngle=galacticAngle(SOLAR_RADIUS_KPC,galaxyTime);
  const galaxy=galacticFrame(sunAngle);
  const sunVector=galaxy.sun;
  const diskAxes=galaxy.axes(axes);
  const radius=SOLAR_RADIUS_KPC/16;
  const scaleLy=GALAXY_UNIT_LY/magnification;
  const nearFrame={...viewFrame,
    cx:viewFrame.cx+galaxySolarOffset[0]*smooth(.04,CONNECT_SOLAR_ZOOM,previewZoom),
    cy:viewFrame.cy+galaxySolarOffset[1]*smooth(.04,CONNECT_SOLAR_ZOOM,previewZoom)};
  const diskOpacity=galacticDiskOpacity(scaleLy);
  const backgroundZoom=Math.max(previewZoom,.45-.25*smooth(-2,4,Math.log10(scaleLy)));
  const backgroundView=solarCamera(backgroundZoom,width,height,nearFrame,[0,0]);
  if (diskOpacity<.995) {
    context.save();
    context.globalAlpha=1-diskOpacity;
    drawSolarMilkyWay(axes,backgroundView);
    context.restore();
  }
  const skyOpacity=1-smooth(.3,25,scaleLy);
  const spatialStars=smooth(.7,22,scaleLy)*(1-smooth(1400,4000,scaleLy));
  if (skyOpacity>.005) drawSky(axes,true,skyOpacity,backgroundView,true,1-spatialStars);
  const follow=smooth(1.7,5.0,magnification);
  const panWeight=smooth(.20,.55,scaleLy);
  const centerTarget=target.map((value,i)=>value*panWeight+sunVector[i]*follow);
  const projectGalaxy=vector=>projectDisplay(vector,diskAxes,centerTarget,magnification,width,height,nearFrame);
  const localOpacity=smooth(6,35,magnification)*(1-smooth(.055,.32,previewZoom));
  if (spatialStars>.025 && get('solar-stars-visible').checked) {
    const centerPc=galaxy.inverse(centerTarget.map((component,i)=>component-sunVector[i])).map(value=>value*GALAXY_UNIT_PC);
    drawLocalStarMap(axes,centerPc,nearFrame,pixelsPerUnit(width,height,magnification,nearFrame)/GALAXY_UNIT_PC,spatialStars);
  }
  const center=projectGalaxy([0,0,0]);
  if (diskOpacity>.005) {
    context.save();
    context.globalAlpha=diskOpacity;
    const diskScale=pixelsPerUnit(width,height,magnification,nearFrame);
    const glowRadius=diskScale*.33;
    const pointScale=Math.min(1,diskScale/180);
    const glow=context.createRadialGradient(center.x,center.y,0,center.x,center.y,glowRadius);
    glow.addColorStop(0,'#ffe5adbe');glow.addColorStop(.28,'#e0b17860');glow.addColorStop(1,'#bd936d00');
    context.fillStyle=glow;
    context.fillRect(center.x-glowRadius,center.y-glowRadius,glowRadius*2,glowRadius*2);
    for (const star of galaxyStars) {
      const angle=star.angle+galacticAngle(star.radius,galaxyTime);
      const r=star.radius/16;
      const mark=projectGalaxy([r*Math.cos(angle),r*Math.sin(angle),star.height/16]);
      if (mark.x<0 || mark.x>width || mark.y<0 || mark.y>height) continue;
      context.fillStyle=star.core?'rgba(255,207,147,'+star.alpha+')':'rgba(166,192,249,'+star.alpha+')';
      const size=star.size*pointScale;
      context.fillRect(mark.x-size/2,mark.y-size/2,size,size);
    }
    drawEllipse({center:[0,0,0],major:[radius,0,0],minor:[0,radius,0]},projectGalaxy,'#edc87966',1);
    if (center.x>=12 && center.x<width-70 && center.y>=nearFrame.top && center.y<nearFrame.bottom) {
      context.font='600 11px system-ui';
      context.fillStyle='#f0d5ae';
      context.fillText('銀河中心',center.x+8,center.y-8);
    }
    context.restore();
  }
  if (localOpacity>.01) {
    context.save();
    context.globalAlpha=localOpacity;
    for (const {star,offset} of stellarNeighborhood) {
      const distance=star[2]*LIGHT_YEARS_PER_PC;
      if (distance>scaleLy*2.4 || distance<scaleLy*.003) continue;
      const mark=projectGalaxy(galaxy.transform(offset).map((x,i)=>x+sunVector[i]));
      if (mark.x<0 || mark.x>width || mark.y<viewFrame.top || mark.y>viewFrame.bottom) continue;
      const r=star[5]<1?2:1;
      context.fillStyle='#c1d6faaf';
      context.fillRect(mark.x-r/2,mark.y-r/2,r,r);
    }
    context.restore();
  }
  const candidates=galaxyObjects.filter(({entry})=>entry.distance>scaleLy*.012 && entry.distance<scaleLy*2.8);
  const offsets=new Map(candidates.map(({entry,offset})=>[entry.id,offset]));
  drawDeepObjects(candidates.map(item=>item.entry),entry=>projectGalaxy(galaxy.transform(offsets.get(entry.id)).map((x,i)=>x+sunVector[i])));
  const previewAlpha=smooth(.025,.32,previewZoom);
  if (previewAlpha>.005) drawSolarApproach(axes,previewZoom,previewAlpha,nearFrame);
  const mark=projectGalaxy(sunVector);
  const oortOuter=100000/GALAXY_UNIT_AU*pixelsPerUnit(width,height,magnification,viewFrame);
  const oortInner=oortOuter*.05;
  const shellAlpha=smooth(10,40,oortOuter)*(1-smooth(12,48,oortInner));
  if (shellAlpha>.02 && mark.x>=0 && mark.x<=width && mark.y>=0 && mark.y<=height) {
    context.save();
    context.globalAlpha=shellAlpha;
    context.strokeStyle='#8daee281';context.lineWidth=.85;
    for (const edge of [oortInner,oortOuter]) {
      if (edge<6 || edge>Math.hypot(width,height)) continue;
      context.beginPath();context.arc(mark.x,mark.y,edge,0,TAU);context.stroke();
    }
    context.font='600 11px system-ui';
    context.fillStyle='#a6bae0';
    context.fillText('オールトの雲（推定範囲）',Math.max(8,Math.min(mark.x-55,width-145)),mark.y+26);
    context.restore();
  }
  if (previewAlpha<.99 && mark.x>0 && mark.x<width && mark.y>viewFrame.top && mark.y<viewFrame.bottom) {
    context.save();
    context.globalAlpha=1-previewAlpha;
    context.fillStyle='#ffda86';
    context.beginPath();context.arc(mark.x,mark.y,3.5,0,TAU);context.fill();
    context.font='700 12px system-ui';
    context.strokeStyle='#080e1a';context.lineWidth=3;
    context.strokeText('太陽系',mark.x+8,mark.y+4);
    context.fillText('太陽系',mark.x+8,mark.y+4);
    context.restore();
  }
}

function drawSolarApproach(axes,previewZoom,opacity,frame) {
  const lens=solarCamera(previewZoom,width,height,frame,[0,0]);
  const projectNear=point=>solarProjection(solarPoint(point),axes,[0,0,0],lens);
  context.save();
  context.globalAlpha=opacity;
  const showSmall=get('small-visible').checked;
  const showPlanets=get('planets-visible').checked;
  const showOrbits=get('orbits-visible').checked;
  const markerScale=Math.min(1,previewZoom/CONNECT_SOLAR_ZOOM);
  if (get('belts-visible').checked) {
    for (const belt of belts) {
      for (const [i,particle] of belt.particles.entries()) {
        const tracer=belt.kind==='asteroid' ? experiment?.tracers?.belt[i] : undefined;
        if (tracer?.active===false) continue;
        const mark=projectNear(tracer?.p ?? beltPoint(particle,time));
        if (!mark.visible || mark.x<0 || mark.x>width || mark.y<0 || mark.y>height) continue;
        context.fillStyle='rgba('+belt.color.join(',')+','+particle.alpha+')';
        const size=1.1*markerScale;
        context.fillRect(mark.x-size/2,mark.y-size/2,size,size);
      }
    }
  }
  for (const body of [...(showPlanets ? bodies : []),...(showSmall ? visibleSmallBodies() : [])]) {
    const vector=bodyVector(body);
    if (!vector) continue;
    const state=getState(body);
    const primary=state?.active && strongestPrimary(state);
    const curve=state ? primary && orbitEllipse(state,primary,gravityOf(environment.constants)) : orbits.get(body.id)?.curve;
    if (showOrbits && curve) drawEllipse(curve,projectNear,'#69acc9a6',Math.max(.35,.85*markerScale),true);
    const mark=projectNear(vector);
    if (!mark.visible || mark.x<0 || mark.x>width || mark.y<0 || mark.y>height) continue;
    context.fillStyle=body.color;
    context.beginPath();context.arc(mark.x,mark.y,(body===sun?3.2:2)*markerScale,0,TAU);context.fill();
  }
  context.restore();
}

function drawRegionLabel(name,distance,axes,color,side=1,vertical=13) {
  const label=project(axes.right.map(value=>side*value*distance),axes);
  if (!label.visible || label.x<16 || label.x>width-16 || label.y<viewFrame.top || label.y>viewFrame.bottom) return;
  context.font='600 11px system-ui';
  const w=context.measureText(name).width;
  const x=Math.max(5,Math.min(width-w-5,label.x-w/2));
  context.strokeStyle='#050811';
  context.lineWidth=3;
  context.strokeText(name,x,label.y+vertical);
  context.fillStyle=color;
  context.fillText(name,x,label.y+vertical);
}

function drawBelts(axes) {
  if (zoom > 42) return;
  for (const belt of belts) {
    for (const [i,particle] of belt.particles.entries()) {
      const tracer = belt.kind==='asteroid' ? experiment?.tracers?.belt[i] : undefined;
      if (tracer?.active === false) continue;
      const {x,y,visible} = project(tracer?.p ?? beltPoint(particle,time),axes);
      if (!visible || x<0 || x>width || y<0 || y>height) continue;
      context.fillStyle = 'rgba('+belt.color.join(',')+','+particle.alpha+')';
      context.fillRect(x,y,1.1,1.1);
    }
    const distance = belt.kind === 'kuiper' ? 47 : 3.12;

    drawRegionLabel(belt.name,distance,axes,belt.kind==='asteroid'?'#e7b176':'#9dbde7',belt.kind==='asteroid'?-1:1);
  }
}

function setScene(next) {
  if (next === viewMode) return;
  closeObjectPopup();
  if (orbitSketch) stopSketch();
  if (focus || moonSystem) {
    ({target,zoom} = savedView);
    moonSystem = undefined;
    focus = false;
  }
  const exitingGalaxy=viewMode==='galaxy';
  savedScenes.set(viewMode,{target,zoom,yaw,elevation,viewOffset});
  viewMode = next;
  if (exitingGalaxy) setGalaxyRunning(false);
  tracking = undefined;
  trackingView = undefined;
  const saved = savedScenes.get(next);
  ({target,zoom,yaw,elevation,viewOffset} = saved ?? {
    target:[0,0,0],zoom:1,...(next==='solar' ? solarOverview : {yaw:DEFAULT_YAW,elevation:DEFAULT_ELEVATION}),viewOffset:[0,0]
  });
  if (next==='earth' && !saved) {
    yaw=Math.PI;
    elevation=-.27;
    zoom=.82;
  }
  if (next === 'sky' && !saved) {
    const direction = skyFigures.find(figure=>figure.id==='Ori').center;
    elevation = Math.asin(Math.max(-.998,Math.min(1,-direction[2])));
    yaw = Math.atan2(-direction[0],direction[1]);
    zoom = .88;
  }
  const note = get('star-scene-note');
  if (next === 'stars') {
    if (stellarHighlight) {
      note.textContent = stellarHighlight.label+' · 距離既知の星を表示';
    } else {
      const nearest = nearbyStars[0][2]*LIGHT_YEARS_PER_PC;
      note.textContent = 'プロキシマ・ケンタウリまで約 '+nearest.toFixed(3)+' 光年（'+
        Math.round(nearest*AU_PER_LIGHT_YEAR).toLocaleString('ja-JP')+' au）';
    }
    note.hidden = false;
  } else note.hidden = true;
}

function selectSkyDirection(direction) {
  setScene('sky');
  elevation = Math.asin(Math.max(-.998,Math.min(1,-direction[2])));
  yaw = Math.atan2(-direction[0],direction[1]);
  zoom = 1;
  const figure=skyFigures.find(entry=>entry.id===skySelection);
  if (figure) get(figure.zodiac?'zodiac-visible':'other-constellations-visible').checked=true;
  if (starSelection!==undefined) get('stars-visible').checked=true;
  update();
}

function starName(star) {
  return star[3] ?? (star[4] ? 'HIP '+star[4] : '赤経 '+(((star[0]%360)+360)%360).toFixed(2)+'°');
}

function writeStarReadout(star) {
  const dir = eclipticDirection(star);
  const longitude = ((Math.atan2(dir[1],dir[0])*180/Math.PI)%360+360)%360;
  const latitude = Math.asin(Math.max(-1,Math.min(1,dir[2])))*180/Math.PI;
  const position = stellarPosition(star);
  const theta = 'J2000黄経 '+longitude.toFixed(4)+'° · 黄緯 '+latitude.toFixed(4)+'°';
  get('star-readout').textContent = position
    ? starName(star)+' · '+theta+' · 太陽から約 '+(star[2]*LIGHT_YEARS_PER_PC).toPrecision(4)
      +' 光年 · XYZ（光年） '+position.map(value=>value.toFixed(2)).join(' / ')
    : starName(star)+' · '+theta+' · 距離未収録';
}

function drawLocalStarMap(axes,centerPc,frame,scale,opacity=1) {
  if (!localStarMap) {loadLocalStars();return;}
  context.save();
  context.globalAlpha=opacity;
  localStarMap.draw(context,axes,centerPc,frame,scale,width,height);
  context.restore();
  localMapVisible=true;
}
function drawStellarMap(axes) {
  if (get('solar-stars-visible').checked) {
    const pcPerUnit=STELLAR_UNIT_LY/LIGHT_YEARS_PER_PC;
    drawLocalStarMap(axes,target.map(value=>value*pcPerUnit),viewFrame,worldPixels()/pcPerUnit);
  }
  const marks = [];
  const projectedLimit = Math.max(width,viewFrame.height)/worldPixels()*1.12;
  const labels = [];
  const chosen = stellarHighlight?.vectors ?? [];
  const chosenIds = new Set(chosen.map(entry=>entry.star[4] ?? entry.star.slice(0,2).join(',')));
  const others = measuredStars.filter(entry=>!chosenIds.has(entry.star[4] ?? entry.star.slice(0,2).join(',')));
  for (const entry of [{sun:true,vector:[0,0,0]},...others,...chosen]) {
    const {star,vector} = entry;
    const separation = Math.hypot(...vector.map((value,i)=>value-target[i]));
    if (separation > projectedLimit) continue;
    const point = projectDisplay(vector,axes,target,zoom,width,height,viewFrame);
    if (point.x<0 || point.x>width || point.y<viewFrame.top || point.y>viewFrame.bottom) continue;
    const high = entry.sun || chosen.includes(entry);
    marks.push({...point,entry,high});
  }
  stellarHits = marks;
  drawDeepObjects(deepObjects,entry=>entry.vector && projectDisplay(stellarPoint(entry.vector),axes,target,zoom,width,height,viewFrame));
  for (const {x,y,entry,high} of marks) {
    const {sun,star} = entry;
    const radius = sun ? 3.2 : high ? 3 : star?.[5]<2 ? 2.1 : 1.25;
    context.fillStyle = sun ? '#ffd574' : high ? '#a7e6ff' : '#becae6b0';
    context.beginPath();context.arc(x,y,radius,0,TAU);context.fill();
  }
  for (const {x,y,entry,high} of [...marks].sort((a,b)=>Number(b.high)-Number(a.high))) {
    if (!high && (!entry.star?.[3] || entry.star[2]*LIGHT_YEARS_PER_PC>16)) continue;
    const name = entry.sun ? '太陽' : starName(entry.star);
    context.font = '11px system-ui';
    const w = context.measureText(name).width;
    const left = x+w+10>width ? x-w-7 : x+7;
    const ty = y+4;
    if (labels.some(label=>left<label.left+label.w+4 && left+w>label.left-4 && Math.abs(ty-label.y)<14)) continue;
    labels.push({left,w,y:ty});
    context.strokeStyle = '#000';
    context.lineWidth = 3;
    context.strokeText(name,left,ty);
    context.fillStyle = entry.sun ? '#ffe0a0' : high ? '#9ce4ff' : '#b6c6df';
    context.fillText(name,left,ty);
  }
}

function showStellarDepth(stars,label) {
  const vectors = stars.filter(star=>star[2]).map(star=>({star,vector:stellarPoint(stellarPosition(star))}));
  if (!vectors.length) return;
  setScene('stars');
  stellarHighlight = {vectors,label};
  target = vectors[0].vector.map((_,axis)=>
    vectors.reduce((total,entry)=>total+entry.vector[axis]/vectors.length,0));
  const span = Math.max(.25,...vectors.map(entry=>Math.hypot(...entry.vector.map((value,i)=>value-target[i]))));
  zoom = Math.max(MIN_STELLAR_ZOOM,Math.min(1,.90/span));
  const distances = vectors.map(entry=>entry.star[2]*LIGHT_YEARS_PER_PC);
  const note = get('star-scene-note');
  note.textContent = label+' · 太陽から '+Math.min(...distances).toPrecision(4)
    +(distances.length>1 ? '〜'+Math.max(...distances).toPrecision(4) : '')+' 光年';
  note.hidden = false;
  if (!wideScreen?.matches) setSheet(false);
  update();
}

function syncMoons() {
  const list = forHost(selected.id);
  moonSelection = undefined;
  moonCloseup = false;
  fillOptions(get('moon-select'),list.map(body=>[body.id,body.name]),list.length?'衛星を選択':'収録した衛星なし');
  get('moon-select').disabled = !list.length || getState(selected)?.active === false;
  get('moon-view').disabled = get('moon-select').disabled;
  get('moon-readout').textContent = list.length ? bodyName(selected.id)+' · 主要衛星 '+list.length+'個' : '';
}

function openMoonSystem(closeup=false) {
  if (!forHost(selected.id).length || getState(selected)?.active === false) return;
  setScene('solar');
  if (focus) toggleFocus();
  if (!moonSystem) savedView = {target,zoom};
  moonSystem = selected;
  moonCloseup = closeup;
  zoom = 1;
  target = [0,0,0];
  update();
  if (!wideScreen?.matches) setSheet(false);
}

function closeMoonSystem() {
  moonSystem = undefined;
  moonCloseup = false;
  syncMoons();
  ({target,zoom} = savedView);
}

function moonVector(moon) {
  if (moon.artificial && time<moon.launched) return null;
  const tracer = experiment?.tracers?.moons.get(moon.id);
  if (!tracer) return moonPoint(moon,time);
  const host = getState({id:moon.host});
  return tracer.active && host ? tracer.p.map((x,i)=>(x-host.p[i])*AU_KM) : null;
}

function drawMoonSystem(axes) {
  const host = moonSystem;
  if (moonCloseup && moonSelection) {
    if (globes) globes.draw([],axes,width,height,0);
    if (!moonVector(moonSelection)) return;
    const center=projectDisplay([0,0,0],axes,target,zoom,width,height,viewFrame);
    const size=Math.min(width,viewFrame.height)*.24*zoom;
    if (moonSelection.artificial) drawSpacecraft(moonSelection.id,center.x,center.y,size);
    else drawRock(moonSelection.id,center.x,center.y,size,moonSelection.id==='phobos'||moonSelection.id==='deimos');
    return;
  }
  const existing = forHost(host.id);
  const hostState = getState(host);
  const radius = hostState?.radius ?? observationalPhysical(host.id)?.radius ?? 1188.3;
  const outer = Math.max(...existing.map(moon=>moon.a*(1+moon.e)));
  const scaleKm = moonSelection ? Math.max(moonSelection.a*(1+moonSelection.e),radius*2.7) : outer;
  const toScreen = vector=>projectDisplay(vector.map(value=>value/scaleKm),axes,target,zoom,width,height,viewFrame);
  for (const moon of existing) {
    const vector = moonVector(moon);
    if (!vector) continue;
    const tracer = experiment?.tracers?.moons.get(moon.id);
    const color = moonSelection === moon ? '#94d9ffb0' : '#8ba1be65';
    if (tracer && hostState?.active) {
      const ellipse = orbitEllipse({...tracer,mass:0},hostState,gravityOf(environment.constants));
      if (ellipse) drawEllipse(ellipse,p=>toScreen(p.map((x,i)=>(x-hostState.p[i])*AU_KM)),color,1);
    } else {
      drawEllipse(referenceEllipse(angle=>moonPoint(moon,time,angle)),toScreen,color,1);
    }
    const point = toScreen(vector);
    if (!point.visible || point.x<0 || point.x>width || point.y<0 || point.y>height) continue;
    const size = moonSelection === moon ? 4 : 2.2;
    context.fillStyle = '#d4e5f8';
    context.beginPath();
    context.arc(point.x,point.y,size,0,TAU);
    context.fill();
    if (moon === moonSelection || existing.length <= 6) {
      context.font = '11px system-ui';
      context.fillText(moon.name,point.x+size+3,point.y+4);
    }
  }

  const center = toScreen([0,0,0]);
  if (!center.visible) {
    if (globes) globes.draw([],axes,width,height,0);
    return;
  }
  const vector = hostState?.p ?? orbits.get(host.id)?.position ?? [0,0,1];
  const direction = vector.map((value,i)=>(getState(sun)?.p[i] ?? 0)-value);
  const length = Math.hypot(...direction);
  const bodyMark = {
    body:host,...center,size:Math.max(2,worldPixels()*radius/scaleKm*center.perspective),
    light:length?direction.map(value=>value/length):[0,0,1],index:bodyRenderIndex(host),axes,
    spinAngle:renderSpin(time,spinDays(host,hostState))
  };
  if (globes) globes.draw([bodyMark],axes,width,height,((time/DAY)%17)/17*TAU);
  else flatSphere(bodyMark);
}

function bodyRenderIndex(body) {
  const index = bodies.indexOf(body);
  return index >= 0 ? index : 1;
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

function flatSphere({body,x,y,size,kind,axes}) {
  const gradient = context.createRadialGradient(x - size * .25, y - size * .35, size * .02, x, y, size);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(.29, kind === 'red-giant' ? '#f85a30' : kind === 'red-dwarf' ? '#da5238' : kind === 'neutron-star' ? '#a9d7ff' : body.color);
  gradient.addColorStop(1, body === sun ? '#dd7928' : '#15233b');
  const ringSpec = rings[body.id];
  function paintRings(foreground) {
    if (!ringSpec || !axes) return;
    const {basis,bands,radius} = ringSpec;
    for (const [inner,outer,alpha] of bands) {
      const r = (inner+outer)/(2*radius)*size;
      if (r > 10000) continue;
      context.beginPath();
      let connected=false;
      for (let i=0;i<=96;i++) {
        const angle = TAU*i/96;
        const offset = basis.x.map((v,k)=>r*(v*Math.cos(angle)+basis.y[k]*Math.sin(angle)));
        const px = x+dot(offset,axes.right), py = y-dot(offset,axes.up);
        if ((dot(offset,axes.front)>=0)!==foreground) {
          connected=false;
          continue;
        }
        if (connected) context.lineTo(px,py);
        else context.moveTo(px,py);
        connected=true;
      }
      context.strokeStyle = 'rgba(213,196,174,'+alpha+')';
      context.lineWidth = Math.max(.35,(outer-inner)*size/radius);
      context.stroke();
    }
  }
  paintRings(false);
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, size, 0, TAU);
  context.fill();
  paintRings(true);
}

function drawSpacecraft(id,x,y,r) {
  context.save();
  context.translate(x,y);
  context.rotate(-.29);
  context.scale(r,r);
  const metal=context.createLinearGradient(0,-.38,0,.38);
  metal.addColorStop(0,'#e4edf0');metal.addColorStop(.35,'#9cafb9');metal.addColorStop(1,'#384757');
  if (id==='iss') {
    context.fillStyle=metal;
    context.fillRect(-1.02,-.035,2.04,.07);
    context.fillRect(-.2,-.17,.4,.34);
    context.fillRect(-.08,-.32,.16,.64);
    for (const offset of [-.93,-.60,.43,.76]) {
      context.fillStyle='#ad8450';
      context.fillRect(offset,-.63,.17,1.26);
      context.fillStyle='#35456f';
      context.fillRect(offset+.015,-.61,.14,.59);
      context.fillRect(offset+.015,.02,.14,.59);
      context.fillStyle='#8a785e';
      for (let row=1;row<7;row++) context.fillRect(offset,-.63+row*.17,.17,.012);
    }
  } else {
    context.rotate(.32);
    context.fillStyle=metal;
    context.fillRect(-.18,-.12,.37,.54);
    context.fillRect(-.72,.12,.63,.045);
    context.fillRect(.12,.29,.51,.042);
    context.beginPath();context.ellipse(0,-.25,.55,.25,0,0,TAU);context.fill();
    context.strokeStyle='#dce8f1';context.lineWidth=.034;
    context.beginPath();context.moveTo(-.32,-.27);context.lineTo(0,-.54);context.lineTo(.32,-.27);context.stroke();
  }
  context.restore();
}

function drawRock(id,x,y,radius,irregular) {
  if (!(radius>0)) return;
  const seed=[...id].reduce((sum,c)=>Math.imul(sum,31)+c.charCodeAt(0),17);
  const phase=seed*.001+yaw;
  const sample=i=>.5+.5*Math.sin(seed+i*91.73+Math.sin(i*14.67)*93.17);
  context.save();
  context.beginPath();
  for (let i=0;i<96;i++) {
    const angle=i*TAU/96;
    const shape=irregular ? .82+.11*Math.cos(2*angle+phase)+.06*Math.sin(3*angle-phase)+.04*Math.cos(5*angle+phase) : 1;
    const px=x+radius*shape*Math.cos(angle), py=y+radius*shape*Math.sin(angle);
    if (i===0) context.moveTo(px,py); else context.lineTo(px,py);
  }
  context.closePath();
  context.clip();
  const shade=context.createRadialGradient(x-radius*.39,y-radius*.3,0,x,y,radius*1.08);
  const ice=extendedGraphics&&['europa','enceladus','tethys'].includes(id);
  const titan=extendedGraphics&&id==='titan';
  shade.addColorStop(0,titan?'#e8bd79':ice?'#e3edf0':irregular?'#cbb7a4':'#d6d4ca');
  shade.addColorStop(.56,titan?'#ac7941':ice?'#a6bac6':irregular?'#7e746a':'#9c9a91');
  shade.addColorStop(1,'#211f21');
  context.fillStyle=shade;
  context.fillRect(x-radius*1.04,y-radius*1.04,radius*2.08,radius*2.08);
  for (let i=0;i<(extendedGraphics?160:46);i++) {
    const angle=sample(i*3)*TAU+yaw, d=Math.sqrt(sample(i*3+1))*.91*radius;
    const px=x+d*Math.cos(angle), py=y+d*Math.sin(angle);
    const crater=radius*(.012+sample(i*3+2)**2*.095);
    context.fillStyle='#24232853';
    context.beginPath();context.arc(px,py,crater,0,TAU);context.fill();
    context.strokeStyle='#d7caba67';context.lineWidth=Math.max(.55,crater*.16);
    context.beginPath();context.arc(px,py,crater,.2,2.3);context.stroke();
  }
  context.restore();
}

function drawLabel({body, x, y, size, name}) {
  if (body === selected) {
    context.strokeStyle = body.color;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, size + 6, 0, TAU);
    context.stroke();
  }
  if (width < 490 && zoom < 2 && body !== selected && body !== sun) return;
  context.font = (body === selected ? '700 ' : '500 ') + '12px system-ui';
  const margin = size * (rings[body.id] ? 2.15 : 1) + 8;
  const labelWidth = context.measureText(name).width;
  const labelX = x + margin + labelWidth + 4 > width ? x - margin - labelWidth : x + margin;
  context.lineWidth = 3;
  context.strokeStyle = '#070d18';
  context.fillStyle = body === selected ? '#ecf8ff' : '#bdcde3';
  context.strokeText(name, labelX, y + 4);
  context.fillText(name, labelX, y + 4);
}

function bodyVector(body) {
  if (probeById.has(body.id)) {
    const vector=probePosition(body,time);
    const sunPosition=getState(sun)?.p;
    return vector && sunPosition ? vector.map((x,i)=>x+sunPosition[i]) : vector;
  }
  const custom = getState(body);
  if (custom?.active === false) return undefined;
  return custom?.p ?? (body === sun ? [0,0,0] : body.group ? position(smallOrbit(body,time)) : orbits?.get(body.id)?.position);
}

function followTarget() {
  if (!tracking || focus || moonSystem || viewMode !== 'solar') return;
  const vector = bodyVector(tracking.body);
  if (!vector) {
    tracking = undefined;
    return;
  }
  const anchor = solarPoint(vector);
  target = target.map((value,i)=>value+anchor[i]-tracking.anchor[i]);
  tracking.anchor = anchor;
}

function drawSolarMilkyWay(axes,view) {
  if (!get('milky-way-visible').checked) return;
  solarMilkyWay ??= createSolarMilkyWay();
  solarMilkyWay(context,axes,view,width,height);
}

function draw() {
  if (!width || !height || !orbits) return;
  followTarget();
  const axes = camera(yaw,elevation);
  const headerHeight=get('atlas-header').offsetHeight
    +(get('events-panel').hidden ? 0 : (get('events-panel').querySelector?.('summary')?.offsetHeight ?? 35)+8);
  sky.style.setProperty('--top-controls-height',headerHeight+'px');
  viewFrame = sceneFrame(width,height,headerHeight+8,wideScreen?.matches ? 58 : get('sheet-header').offsetHeight+68);
  if (viewMode!=='solar') {
    viewFrame={...viewFrame,cx:viewFrame.cx+viewOffset[0],cy:viewFrame.cy+viewOffset[1]};
  }
  solarView = solarCamera(zoom,width,height,viewFrame,focus || moonSystem ? [0,0] : solarOffset);
  syncDistanceRuler();
  context.clearRect(0,0,width,height);
  effects.clearRect(0,0,width,height);
  visible.length = 0;
  deepHits=[];
  localMapVisible=false;
  catalogSkyView=undefined;
  if (viewMode !== 'solar') {
    if (globes) globes.draw([],axes,width,height,0);
    if (viewMode==='stars') drawStellarMap(axes);
    else if (viewMode==='galaxy') drawGalaxy(axes);
    else if (viewMode==='earth') drawEarthSky(axes);
    else {
      drawMilkyWay(axes,.57);drawSky(axes);
      drawDeepObjects(deepObjects,entry=>skyProjection(entry.direction,axes,zoom,width,height,viewFrame));
    }
    return;
  }
  drawSolarMilkyWay(axes,solarView);
  if (get('solar-stars-visible').checked) loadLocalStars();
  drawSky(axes,true);
  if (moonSystem) {
    drawMoonSystem(axes);
    return;
  }
  const showPlanets=get('planets-visible').checked;
  const showOrbits=get('orbits-visible').checked;
  if (!focus) {
    if (get('belts-visible').checked) drawBelts(axes);
    if (zoom<=4) {
      if (showPlanets) drawRegionLabel('太陽系・惑星',16,axes,'#94d6df',1,-20);
      if (get('small-visible').checked) drawRegionLabel('太陽系外縁天体',49,axes,'#ceb3ed',-1,33);
    }
    const tracked = showOrbits ? [...(showPlanets ? planets : []),...createdBodies.values(),
      ...(get('small-visible').checked ? visibleSmallBodies() : [])] : [];
    for (const body of tracked) {
      const path = trails.get(body.id);
      const state = getState(body);
      const primary = state?.active && strongestPrimary(state);
      const curve = state ? primary && orbitEllipse(state,primary,gravityOf(environment.constants)) : orbits.get(body.id)?.curve;
      if (curve) {
        drawEllipse(curve,vector=>project(vector,axes),body===selected?'#85def9e2':body.group?'#d8a3676b':'#69acc9a6',body===selected?1.4:.9,true);
      } else if (path?.length > 1) drawPath(path, axes, body === selected ? '#85def9e2' : body.group ? '#d8a3676b' : '#69acc9a6', body === selected ? 1.4 : .9);
    }
    if (showPlanets && showOrbits && experiment && trails.get('sun')?.length > 1) drawPath(trails.get('sun'), axes, '#e6ac635e', 1);
    drawBlastFront(context,experiment?.blast,experiment?.elapsed,axes,point => project(point,axes));
  }

  const sunState=getState(sun);
  const sunPosition=sunState?.kind==='black-hole' ? null : bodyVector(sun);
  const shown = focus ? [selected] : [
    ...(showPlanets ? bodies : []),
    ...createdBodies.values(),
    ...(get('small-visible').checked ? visibleSmallBodies() : []),
    ...(get('probes-visible').checked ? probes : [])
  ];
  if (!focus && showOrbits && get('probes-visible').checked && probeById.has(selected.id) && probePosition(selected,time)) {
    const jd=2440587.5+daysFromTdbEpoch(time,2440587.5);
    const path=selected.samples.filter(row=>row[0]<jd).map(row=>row.slice(1));
    path.push(probePosition(selected,time));
    const shift=getState(sun)?.p;
    drawPath(shift ? path.map(vec=>vec.map((x,i)=>x+shift[i])) : path,axes,'#77d8bd91',1.25);
  }
  if (!focus && get('satellites-visible').checked) {
    for (const moon of moons) {
      const host=bodies.find(item=>item.id===moon.host) ?? extraBodies.get(moon.host);
      const hostPosition=bodyVector(host);
      const vector=moonVector(moon);
      if (!hostPosition || !vector) continue;
      const center=project(hostPosition,axes);
      const mark=project(hostPosition.map((x,i)=>x+vector[i]/AU_KM),axes);
      if (!mark.visible || mark.x<0 || mark.x>width || mark.y<0 || mark.y>height ||
        Math.hypot(mark.x-center.x,mark.y-center.y)<12) continue;
      context.fillStyle='#d7e5f1';
      context.beginPath();context.arc(mark.x,mark.y,2.4,0,TAU);context.fill();
      if (host===selected) drawLabel({...mark,body:host,name:moon.name,size:2.4});
      visible.push({...mark,moon,size:2.4});
    }
  }
  const marks = shown.flatMap(body => {
    const custom = getState(body);
    if (custom?.active === false) return [];
    const vector = bodyVector(body);
    if (!vector) return [];
    const sunlight = sunPosition && sunPosition.map((component,i)=>component-vector[i]);
    const distance = sunlight ? Math.hypot(...sunlight) : 0;
    const pos = focus
      ? projectDisplay([0,0,0],axes,target,zoom,width,height,viewFrame)
      : project(vector, axes);
    if (!pos.visible) return [];
    const radiusKm = custom?.radius ?? observationalPhysical(body.id)?.radius;
    const physicalPixels = radiusKm ? pos.perspective*worldPixels()*radiusKm/(AU_KM*SOLAR_UNIT_AU) : 0;
    const fraction = rings[body.id] ? (body.id === 'saturn' ? .18 : .125) : .293;
    const marker = !focus && physicalPixels<2.2;
    const size = focus ? Math.min(width,viewFrame.height)*fraction*zoom
      : marker ? (body === selected || body === sun ? 3.2 : 2) : physicalPixels;
    const clip = size * (rings[body.id] ? 4.3 : 1);
    if (pos.x+clip < 0 || pos.x-clip > width || pos.y+clip < 0 || pos.y-clip > height) return [];
    return [{
      body,...pos,size,marker,kind:custom?.kind,name:bodyName(body.id),index:stellarRenderId[custom?.kind] ?? bodyRenderIndex(body),axes,spinAngle:renderSpin(time,spinDays(body,custom)),
      light:distance ? sunlight.map(value=>value/distance) : [0,0,0]
    }];
  }).sort((a,b) => a.depth-b.depth);

  for (const mark of marks) {
    const {body,x,y,size,kind,marker} = mark;
    if (marker && probeById.has(body.id)) {
      drawSpacecraft(body.id,x,y,body===selected ? 10 : 5.5);
    } else if (marker) {
      context.fillStyle = kind === 'black-hole' ? '#a995bf' : body.color;
      context.beginPath();context.arc(x,y,size,0,TAU);context.fill();
    } else if (body === sun && kind !== 'black-hole') solarGlow(x,y,size,['neutron-star','white-dwarf'].includes(kind));
    if (!marker && kind === 'black-hole') drawBlackHole(effects,mark,elevation,experiment.events.some(event => event.type==='capture' && event.survivor===body.id));
    else if (!marker && body.look==='black-hole') drawBlackHole(effects,mark,elevation,true);
    else if (!marker && body.look) drawCustomSphere(context,mark);
    else if (!marker && body.group==='asteroid') drawRock(body.id,x,y,size,true);
    else if (!marker && !globes) flatSphere(mark);
    if (focus || x < 0 || y < 0 || x > width || y > height) continue;
    visible.push(mark);
    if (!marker || body === sun || body === selected) drawLabel(mark);
  }
  {
    const center = focus ? bodyVector(selected) : null;
    const projection = point => center
      ? projectDisplay(solarPoint(point.map((value,i)=>value-center[i])),axes,target,zoom,width,height,viewFrame)
      : project(point,axes);
    if (!focus) drawDebris(effects,experiment?.debris,projection);
    drawTransient(effects,flashes,projection,compactMotion,performance.now());
  }
  if (globes) {
    const spheres = marks.filter(mark=>!mark.marker && mark.kind !== 'black-hole' && mark.body.group!=='asteroid' && !mark.body.look);
    globes.draw(spheres,axes,width,height,((time/DAY)%17)/17*TAU);
  }
  if (orbitSketch?.points.length) drawPath(orbitSketch.points,axes,'#7de0ff',2);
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

function formatPeriod(days) {
  if (days == null || !Number.isFinite(days)) return '—';
  const absolute = Math.abs(days);
  const value = absolute < 1 ? (absolute*24).toPrecision(4)+' 時間'
    : absolute > 730 ? (absolute/365.25).toPrecision(4)+' 年' : absolute.toPrecision(4)+' 日';
  return value+(days<0 ? '（逆行）' : '');
}

function fieldValue(id,value) {
  const field = get(id);
  if (field.textContent !== value) field.textContent = value;
}

function moonMetrics(host,moon) {
  const center = bodyVector(host) ?? [0,0,0];
  const sunPosition = bodyVector(sun) ?? [0,0,0];
  const hostState = getState(host);
  const tracer = experiment?.tracers?.moons.get(moon.id);
  const vector = moonVector(moon);
  if (!vector) {
    return {fields:Object.fromEntries(['radius','axis','eccentricity','gravity','orbit-period','spin-period','coords'].map(id=>[id,'—'])),
      result:tracer?.hit ? bodyName(tracer.hit)+'に接触' : '追跡終了'};
  }
  const orbit = tracer && hostState ? instantaneous({...tracer,mass:0},hostState,gravityOf(environment.constants)) : null;
  const coords = center.map((value,i)=>value-sunPosition[i]+vector[i]/AU_KM);
  const distance = Math.hypot(...coords);
  const gravity = moonSurfaceGravity(moon,environment.constants);
  const spin = moonSpinDays(moon);
  const period = orbit ? orbitalPeriod(orbit.axis,hostState.mass,environment.constants) : moon.p;
  return {
    fields:{radius:distance.toFixed(5)+' au',axis:orbit && !(orbit.axis>0) ? '—' : Math.round(orbit ? orbit.axis*AU_KM : moon.a).toLocaleString('ja-JP')+' km',
      eccentricity:(orbit?.eccentricity ?? moon.e).toFixed(5),gravity:gravity==null?'—':gravity.toPrecision(4)+' m/s²',
      'orbit-period':formatPeriod(period),'spin-period':formatPeriod(spin),
      coords:coords.map(value=>value.toFixed(5)).join(' / ')},
    currentDistance:Math.hypot(...vector),period
  };
}

function details(reference) {
  if (moonSystem && moonSelection) {
    const primary = bodyName(moonSystem.id);
    const moon = moonSelection;
    const {fields,currentDistance,period,result} = moonMetrics(moonSystem,moon);
    fieldValue('body-name',moon.name);
    fieldValue('body-en',moon.en+' · '+primary);
    get('planet-icon').style.setProperty('--body','#c4c8d0');
    for (const [id,value] of Object.entries(fields)) fieldValue(id,value);
    fieldValue('estimate',result ?? (moon.artificial
      ? 'NASA基準値の模式軌道 · 実際の位置や通過予測には使えません'
      : primary+'の衛星 · '+(experiment?.tracers?.moons.has(moon.id)?'重力実験':'JPL平均軌道要素')));
    const distance = result ?? primary+'から約 '+Math.round(currentDistance).toLocaleString('ja-JP')+' km';
    fieldValue('physical-readout',distance);
    fieldValue('moon-readout',moon.name+(moon.artificial?' · 模式軌道':'')+' · '+distance+(result?'':' · 公転周期 '+formatPeriod(period)));
    updateHud(fields,moon.name+' · '+primary);
    return;
  }
  if (probeById.has(selected.id)) {
    const point=probePosition(selected,time);
    const fields={radius:point?Math.hypot(...point).toFixed(5)+' au':'—',axis:'—',eccentricity:'—',gravity:'—',
      'orbit-period':'—','spin-period':'—',coords:point?point.map(x=>x.toFixed(5)).join(' / '):'—'};
    for (const [id,value] of Object.entries(fields)) fieldValue(id,value);
    fieldValue('body-name',selected.name);
    fieldValue('body-en',selected.en+' · 探査機');
    fieldValue('estimate',point?'JPL Horizonsの軌道データを補間 · 予測区間を含む':'この日付の軌道データなし');
    fieldValue('physical-readout','');
    get('planet-icon').style.setProperty('--body',selected.color);
    updateHud(fields,selected.name);
    return;
  }
  const custom = getState(selected);
  const active = custom?.active !== false;
  const realSun=getState(sun);
  const primary=custom && active ? (realSun?.active ? realSun : strongestPrimary(custom)) : null;
  const current=primary ? instantaneous(custom,primary,gravityOf(environment.constants)) : null;
  const observingOrbit = selected.group && experiment ? smallOrbit(selected,time) : reference?.elements;
  const coords = current?.p ?? (selected.group && experiment ? position(observingOrbit) : reference?.position) ?? [0,0,0];
  const props = custom ?? observationalPhysical(selected.id);
  const base = observingOrbit;
  const axis = current ? current.axis : base?.a;
  const ecc = current ? current.eccentricity : base?.e;
  const sec = spinDays(selected,custom);
  const period = selected === sun ? null : selected.group ? 360/selected.orbit[6] : orbitalPeriod(axis,
    (primary?.mass ?? physical.sun.mass)+(props?.mass ?? 0),environment.constants);
  const distance = Math.hypot(...coords);
  const gravity = surfaceGravity(props,environment.constants);
  const text = {
    radius:active && realSun?.active!==false ? distance.toFixed(5)+' au' : '—',
    axis:active&&axis!=null?axis.toFixed(5)+' au':'—',
    eccentricity:active&&ecc!=null?ecc.toFixed(5):'—',
    gravity:active&&gravity!=null?gravity.toPrecision(4)+' m/s²':'—',
    'orbit-period':active?formatPeriod(period):'—',
    'spin-period':active?formatPeriod(sec):'—',
    coords:active?coords.map(value=>value.toFixed(4)).join(' / '):'—'
  };
  fieldValue('body-name',bodyName(selected.id));
  fieldValue('body-en',custom?.kind?'恒星モデル':selected.en);
  get('planet-icon').style.setProperty('--body',selected.color);
  for (const [id,value] of Object.entries(text)) fieldValue(id,value);
  fieldValue('physical-readout',active&&props
    ? '質量 '+physicalFormat.format(props.mass)+' ×10²⁴ kg · 半径 '+physicalFormat.format(props.radius)+' km':'');
  if (!active) {
    fieldValue('estimate',custom.outcome === 'fragmentation'
      ? bodyName(custom.mergedInto)+'との衝突で破砕・消滅しました。'
      : bodyName(custom.mergedInto)+'との衝突で吸収されました。');
  } else if (current) {
    fieldValue('estimate',selected === sun?'重力実験 · '+bodyName('sun')
      :'重力実験 · '+bodyName(primary.id)+'を基準とした瞬間軌道 · 相対速度 '+(current.speed*AU_KM/86400).toFixed(2)+' km/s');
  } else {
    const error=nominalErrors(selected,time);
    fieldValue('estimate',reference?.ephemeris?'NASA/JPL Horizons · 位置・速度を補間':selected.group?groupNames[selected.group]+' · 二体近似の観測値':base
      ? (time>MAX?'長期近似 · ':'')+'JPL公称誤差　黄経 '+error[0]+'″ / 黄緯 '+error[1]+'″ / 距離 '
        +(error[2]*1000).toLocaleString('ja-JP')+' km'
      : '座標の原点');
  }
  updateHud(text);
}

function updateHud(values,name=bodyName(selected.id)) {
  const customSelected=createdBodies.has(selected.id);
  const editable=customSelected && Boolean(getState(selected)?.active);
  get('custom-body-actions').hidden=!customSelected;
  get('picker-edit-custom').disabled=!editable;
  const hud = get('body-hud');
  hud.hidden = !showBodyHud || viewMode!=='solar';
  if (hud.hidden) return;
  get('edit-custom-body').hidden = Boolean(moonSystem) || !editable;
  if (getState(selected)?.active === false) name += '（消滅）';
  fieldValue('hud-name',name);
  fieldValue('hud-time',new Date(time+JST).toISOString().slice(0,19).replace('T',' ')+' JST');
  fieldValue('hud-distance',values.radius);
  fieldValue('hud-eccentricity',values.eccentricity);
  fieldValue('hud-gravity',values.gravity);
  fieldValue('hud-period',values['orbit-period']);
  fieldValue('hud-spin',values['spin-period']);
}

function bodyName(id) {
  if (id === 'sun') return stellarNames[getState(sun)?.kind] ?? sun.name;
  return createdBodies.get(id)?.name ?? bodies.find(body=>body.id===id)?.name ?? extraBodies.get(id)?.name ?? probeById.get(id)?.name ?? id;
}

function update() {
  const date = new Date(time+JST).toISOString().slice(0,10);
  if (get('date').value !== date) get('date').value = date;
  get('long-range-note').hidden=Boolean(experiment) || time<=MAX;
  writeSheetTime(sheetSimulation,time);
  writeSheetTime(playbackSimulation,time,true);
  get('focus-body').setAttribute('aria-pressed',String(focus));
  get('focus-body').textContent = focus ? '軌道に戻る' : '天体を拡大';
  get('focus-body').disabled = getState(selected)?.active === false;
  get('moon-view').setAttribute('aria-pressed',String(Boolean(moonSystem)));
  get('moon-view').textContent = moonSystem ? '軌道に戻る' : '天体の衛星へ';
  get('exit-focus').hidden = viewMode!=='galaxy' && (viewMode!=='solar' || (!focus && !moonSystem && !trackingView));
  get('exit-focus').textContent = viewMode==='galaxy' ? '← 太陽系に戻る' : moonCloseup ? '← 衛星系に戻る' : '← 拡大前に戻る';
  get('view-galaxy').hidden = viewMode!=='galaxy';
  if (sceneModes.value !== viewMode) sceneModes.value = viewMode;
  get('observer-time').disabled=Boolean(experiment);
  get('observer-now').disabled=Boolean(experiment);
  get('view-earth').disabled = !bodyVector(earth) && Boolean(experiment);
  get('center-body').disabled = viewMode !== 'solar' || getState(selected)?.active === false;
  const quick = viewMode === 'solar' || viewMode === 'earth' || viewMode === 'galaxy';
  get('quick-zoom').hidden = !quick;
  get('quick-zoom-row').hidden = viewMode !== 'solar';
  sky.toggleAttribute('data-quick',quick);
  get('scale-note').textContent = viewMode==='galaxy' ? '天の川銀河 · 回転の模式モデル'
    : viewMode === 'earth' ? (bodyVector(earth) ? '観測地点から見る空' : '地球が消滅したため視点を使用できません')
    : viewMode === 'stars' ? '恒星空間 · J2000 · 光年'
    : viewMode === 'sky' ? '太陽から見た方向 · J2000'
    : moonSystem ? (moonCloseup && moonSelection ? moonSelection.name+' · 表面の模式拡大' : moonSystem.name+' · 衛星系')
    : focus ? bodyName(selected.id)+' · 拡大表示'
    : tracking ? bodyName(tracking.body.id)+'を追尾中'
    : experiment ? '重力実験 · 距離比を維持' : '太陽系 · 縮小して天の川銀河へ';
  updateStellarReadout();
  if (!experiment && (time!==cachedTime || selected.catalogOnly && !orbits?.has(selected.id))) {
    cachedTime = time;
    const dateKey = (time>MAX?'long:':'standard:')+Math.floor(time/(DAY*30));
    const previous = orbits;
    orbits = new Map([...planets,...visibleSmallBodies()].map(body => {
      const orbit = body.group ? smallOrbit(body,time) : elements(body,time);
      const ephemeris = planetState(body.id,time);
      const origin={p:[0,0,0],v:[0,0,0],mass:physical.sun.mass};
      const previousOrbit=previous?.get(body.id);
      const curve = dateKey === pathDate && previousOrbit?.ephemeris===Boolean(ephemeris) && previousOrbit.curve
        ? previousOrbit.curve
        : (ephemeris && orbitEllipse({...ephemeris,mass:physical[body.id].mass},origin))
          ?? referenceEllipse(angle=>orbitPoint(orbit,angle));
      const currentOrbit=ephemeris && instantaneous({...ephemeris,mass:physical[body.id].mass},origin);
      const displayElements=currentOrbit ? {...orbit,a:currentOrbit.axis,e:currentOrbit.eccentricity} : orbit;
      return [body.id,{elements:displayElements,position:ephemeris?.p ?? position(orbit),curve,ephemeris:Boolean(ephemeris)}];
    }));
    pathDate = dateKey;
  }
  updateObserverStatus();
  draw();
  details(orbits.get(selected.id));
  if (sheetOpen && activeSheetTab==='calculation') updateProcessing();
  updateEnvironment();
}

function rotate(dx, dy) {
  yaw = (yaw-dx*.008)%TAU;
  elevation = Math.min(TOP_ELEVATION,Math.max(-1.52,elevation+dy*.007));
  draw();
}

function worldPixels() {
  return pixelsPerUnit(width,height,zoom,viewFrame);
}

function syncDistanceRuler() {
  const ruler = get('distance-scale');
  ruler.hidden = viewMode === 'sky' || viewMode === 'earth' || focus || Boolean(moonSystem);
  if (ruler.hidden) return;
  const stellarView=viewMode==='stars', galaxyView=viewMode==='galaxy';
  const lyPerPixel=GALAXY_UNIT_LY/pixelsPerUnit(width,height,galaxyMagnification(zoom),viewFrame);
  const formation=lyPerPixel*68;
  const [units,label]=galaxyView ? formation>=LIGHT_YEARS_PER_PC*1e6 ? [lyPerPixel/(LIGHT_YEARS_PER_PC*1e6),'Mpc']
    : formation>=LIGHT_YEARS_PER_PC*1e3 ? [lyPerPixel/(LIGHT_YEARS_PER_PC*1e3),'kpc']
    : formation>=.15 ? [lyPerPixel,'光年'] : [lyPerPixel*AU_PER_LIGHT_YEAR,'au']
    : [stellarView?STELLAR_UNIT_LY/worldPixels():SOLAR_UNIT_AU/worldPixels(),stellarView?'光年':'au'];
  const {length,pixels}=scaleBar(units);
  get('distance-line').style.width=String(pixels)+'px';
  get('distance-number').textContent=String(Number(length.toPrecision(7)))+' '+label;
}

function pan(dx,dy,keepAngle=false) {
  if (keepAngle && viewMode!=='solar') {
    viewOffset=[viewOffset[0]+dx,viewOffset[1]+dy];
    return;
  }
  if (viewMode === 'sky' || viewMode === 'earth') {
    yaw = (yaw-dx*.006)%TAU;
    elevation = Math.min(TOP_ELEVATION,Math.max(-TOP_ELEVATION,elevation+dy*.006));
    return;
  }
  if (viewMode === 'solar' && !focus && !moonSystem) {
    solarOffset=[solarOffset[0]+dx,solarOffset[1]+dy];
    return;
  }
  if (viewMode==='galaxy' && solarPreviewZoom(zoom)>.02) return;
  const scale=viewMode==='galaxy' ? pixelsPerUnit(width,height,galaxyMagnification(zoom),viewFrame) : worldPixels();
  const axes=camera(yaw,elevation);
  const worldAxes=viewMode==='galaxy' ? galacticFrame(galacticAngle(SOLAR_RADIUS_KPC,galaxyTime)).axes(axes) : axes;
  target = panTarget(target,worldAxes,dx,dy,scale);
}

function zoomAt(value,x=viewFrame?.cx ?? width/2,y=viewFrame?.cy ?? height/2) {
  if (viewMode==='solar' && !focus && !moonSystem && !tracking && value<CONNECT_SOLAR_ZOOM) {
    openGalaxy(controlForSolar(Math.max(.025,value)));
    return;
  }
  if (viewMode==='galaxy') {
    if (solarPreviewZoom(value)>=CONNECT_SOLAR_ZOOM) {
      enterSolarFromGalaxy(Math.min(MAX_SOLAR_ZOOM,solarPreviewZoom(value)));
      return;
    }
    zoom=Math.max(MIN_GALAXY_ZOOM,value);
    updateGalaxyScaleNote();
    return;
  }
  const previous = zoom;
  const min = viewMode==='stars' ? MIN_STELLAR_ZOOM : .48;
  const max = focus || viewMode === 'sky' || viewMode === 'earth' ? 10 : viewMode === 'solar' && !moonSystem ? MAX_SOLAR_ZOOM : MAX_ZOOM;
  zoom = Math.max(min,Math.min(max,value));
  if (viewMode==='solar' && !focus && !moonSystem && zoom!==previous) {
    const cx=viewFrame?.cx ?? width/2, cy=viewFrame?.cy ?? height/2;
    const ratio=Math.min(zoom,6)/Math.min(previous,6);
    solarOffset=[(x-cx)*(1-ratio)+solarOffset[0]*ratio,(y-cy)*(1-ratio)+solarOffset[1]*ratio];
  } else if (zoom !== previous && viewMode !== 'sky' && viewMode !== 'earth') {
    pan((x-(viewFrame?.cx ?? width/2))*(1-zoom/previous),(y-(viewFrame?.cy ?? height/2))*(1-zoom/previous));
  }
}

function changeZoom(value, x, y) {
  zoomAt(value,x,y);
  draw();
}

function toggleFocus() {
  setScene('solar');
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
  const central = selected === sun;
  for (const id of ['mass','physical-radius','velocity-factor','apply-properties']) get(id).disabled = removed || !data;
  if (state?.kind === 'black-hole') get('physical-radius').disabled = true;
  get('mass-unit').textContent = central ? '質量（太陽質量）' : '質量（10²⁴ kg）';
  get('mass').max = central ? String(LIMITS.mass/physical.sun.mass) : String(LIMITS.mass);
  get('mass').min = String(central ? LIMITS.minMass/physical.sun.mass : LIMITS.minMass);
  get('physical-radius').min = String(LIMITS.minRadius);
  get('mass').value = data ? String(central ? data.mass/physical.sun.mass : data.mass) : '';
  get('physical-radius').value = data ? String(data.radius) : '';
  get('velocity-factor').value = '1';
  get('reset-experiment').hidden = !experiment;
  get('stellar-control').hidden = !experiment;
  for (const id of ['date','prev','today']) get(id).disabled = Boolean(experiment);
}

function updateStellarReadout() {
  if (!experiment) return;
  const left = stellarTimeLeft(experiment);
  const suffix = left === null ? 'このモデルで進行する寿命なし'
    : left > 730 ? '終末まで約 '+physicalFormat.format(left/365.25)+' 年'
    : '終末まで約 '+Math.ceil(left)+' 日';
  get('stellar-clock').textContent = '中心星 · '+bodyName('sun')+' · '+suffix;
  get('late-age').disabled = left === null || left <= 30;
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

function impactName(id,event) {
  const kind = event.participants?.find(body=>body.id===id)?.kind;
  if (id === 'sun') return stellarNames[kind] ?? sun.name;
  return bodyName(id);
}

function eventLabels(event) {
  const removed = event.removed ? impactName(event.removed,event) : '';
  const survivor = event.survivor ? impactName(event.survivor,event) : '';
  const subject = event.subject ? impactName(event.subject,event) : '';
  const before = stellarNames[event.kindBefore] ?? sun.name;
  const after = stellarNames[event.kind] ?? '主系列星';
  const impactData = Number.isFinite(event.speedKm)
    ? '接触速度 '+event.speedKm.toFixed(2)+' km/s · 衝突角 '+event.angle.toFixed(1)+'°'
    : '';
  switch (event.type) {
    case 'moon-impact': return [moonById.get(event.subject).name+'が'+bodyName(event.target)+'に接触・消滅',
      '重力実験で衛星の追跡を終了しました。'];
    case 'belt-impact': return ['小惑星帯 · '+event.count+'粒子が'+bodyName(event.target)+'に接触・消滅',
      '小惑星帯を代表する粒子の接触を集計しました。'];
    case 'stellar-stage': return [
      before+' → '+after,
      event.kind === 'red-dwarf' ? '変更した質量で赤色矮星に分類されました。'
        : '中心星の半径と色が変化しました。'
    ];
    case 'supernova': return [before+'の超新星爆発 → '+after,'噴出物が外側へ拡大します。'];
    case 'envelope': return [before+'が外層を放出 → 白色矮星','中心星の外層が失われ、白色矮星が残りました。'];
    case 'collapse': return [before+'が重力崩壊 → ブラックホール','崩壊後は地平面を持つ天体として計算します。'];
    case 'blast-hit': return [subject+'に超新星の噴出物が到達','太陽系内での速度変化 '+event.deltaV.toPrecision(2)+' km/s'];
    case 'fragmentation': return [
      removed+'と'+survivor+'が高速衝突 · '+removed+'が破砕・消滅',
      impactData+' · '+Math.round((1-event.boundFraction)*100)+'%が破片になりました。'
    ];
    case 'hit-run': return [subject+'と'+impactName(event.target,event)+'がかすめ衝突',impactData+' · 両天体が残りました。'];
    case 'flyby': return [subject+'が'+impactName(event.target,event)+'を接近通過',
      '最接近 '+Math.round(event.closestKm).toLocaleString('ja-JP')+' km · 進行方向 '+event.turn.toFixed(1)
      +'°変化 · 太陽基準の速度 '+(event.deltaV>=0 ? '+' : '')+event.deltaV.toFixed(2)+' km/s'];
    case 'capture': return [event.tidal ? removed+'が'+survivor+'の潮汐力で破壊' : removed+'が'+survivor+'に捕獲',
      impactData+(event.tidal ? ' · 破壊された質量は簡略モデルで即時加算します。' : '')];
    default: return [removed+'が'+survivor+'に衝突・合体 · '+removed+'が消滅',impactData];
  }
}

const replayTypes = new Set(['collision','fragmentation','hit-run','capture','stellar-stage','collapse','supernova','envelope']);

function chooseEvent(event,detail='',button) {
  selectedEventButton?.setAttribute('aria-pressed','false');
  selectedEventButton=button;
  selectedEventButton?.setAttribute('aria-pressed','true');
  const element = get('event-detail');
  fieldValue('event-detail',detail);
  element.hidden = !detail;
  const canReplay = Boolean(event && replayTypes.has(event.type));
  replayEvent = canReplay ? event : undefined;
  get('replay-impact').hidden = !canReplay;
}

function eventGroups(event) {
  if (event.type==='moon-impact') return ['moon'];
  if (event.type==='belt-impact') return ['small'];
  const ids=[event.subject,event.target,event.removed,event.survivor,...(event.participants ?? []).map(body=>body.id)];
  const types=[];
  if (ids.includes('sun') || ['stellar-stage','supernova','envelope','collapse'].includes(event.type)) types.push('star');
  if (ids.some(id=>createdBodies.has(id) || planets.some(body=>body.id===id))) types.push('planet');
  return types;
}

function updateEventFilter() {
  const filter=get('event-filter').value || 'all';
  let matches=0;
  for (const {item,groups} of eventRows) {
    item.hidden=filter!=='all' && !groups.includes(filter);
    if (!item.hidden) matches++;
  }
  get('no-events').hidden=matches>0;
}

get('event-filter').addEventListener('change',()=>{
  chooseEvent();
  updateEventFilter();
});

function collectTracerImpacts() {
  const tracers=experiment.tracers;
  if (!tracers) return;
  for (const [id,tracer] of tracers.moons) {
    if (!tracer.hit || tracer.reported) continue;
    tracer.reported=true;
    experiment.events.push({type:'moon-impact',subject:id,target:tracer.hit,at:experiment.elapsed});
  }
  const counts = new Map();
  for (const tracer of tracers.belt) {
    if (!tracer.hit || tracer.reported) continue;
    tracer.reported=true;
    counts.set(tracer.hit,(counts.get(tracer.hit) ?? 0)+1);
  }
  for (const [target,count] of counts) {
    experiment.events.push({type:'belt-impact',target,count,at:experiment.elapsed});
  }
}

function recordEvents(since) {
  if (experiment.events.length === since) return;
  for (const event of experiment.events.slice(since)) {
    const [title,detail] = eventLabels(event);
    const iso = new Date(experiment.time+event.at*DAY+JST).toISOString();
    const timestamp = iso.slice(0,19).replace('T',' ')+' JST';
    const item = document.createElement('li');
    const button = document.createElement('button');
    const stamp = document.createElement('time');
    stamp.dateTime = iso.slice(0,-1)+'+09:00';
    stamp.textContent = timestamp;
    button.type = 'button';
    button.append(stamp,title);
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>chooseEvent(event,detail,button));
    item.append(button);
    const groups=eventGroups(event);
    eventRows.unshift({item,groups});
    get('impact-list').prepend(item);
    get('events-panel').hidden=false;
    if (eventRows.length>180) {
      const archived=eventRows.pop().item;
      if (archived.firstElementChild===selectedEventButton) chooseEvent();
      archived.remove();
    }
    get('impact-list').hidden = false;
    fieldValue('impact-note',title);
    get('impact-note').hidden = false;
    if (event.removed) {
      controls.get(event.removed)?.setAttribute('data-merged','');
      const option = quickOptions.get(event.removed);
      if (option) option.disabled = true;
      trails.delete(event.removed);
    }
    if (replayTypes.has(event.type) || event.type === 'blast-hit') {
      const duration = event.type === 'blast-hit' ? 750 : event.type === 'stellar-stage' ? 3600 : 2860;
      const colors = event.participants?.map(body=>bodies.find(entry=>entry.id===body.id)?.color ?? '#bb9f8f');
      flashes.push({...event,colors,start:performance.now(),duration});
    }
  }
  if (getState(selected)?.active === false) {
    if (focus) toggleFocus();
    if (moonSystem) closeMoonSystem();
    syncMoons();
  }
  updateEventFilter();
  syncProperties();
  animateImpacts();
}

function resetEffects() {
  cancelAnimationFrame(flashFrame);
  flashFrame = 0;
  trails = new Map();
  nextSample = 0;
  flashes = [];
  chooseEvent();
  get('impact-list').replaceChildren();
  eventRows.length=0;
  get('events-panel').open=false;
  get('events-panel').hidden=true;
  get('event-filter').value='all';
  get('impact-list').hidden = true;
  get('impact-note').hidden = true;
  for (const button of controls.values()) button.removeAttribute('data-merged');
  for (const option of quickOptions.values()) option.disabled = false;
}

function updateProcessing() {
  const tracers=experiment?.tracers;
  const counted = values => values?.reduce((sum,entry)=>sum+Number(entry.active),0) ?? 0;
  const resourceEntries = performance.getEntriesByType?.('resource') ?? [];
  const decoded = resourceEntries.reduce((sum,entry)=>sum+(entry.decodedBodySize || 0),0);
  const numericBytes = 8*(6*((experiment?.bodies.length ?? 0)+(tracers?.active.length ?? 0)
    +(experiment?.debris.length ?? 0))+18*(orbits?.size ?? 0)+3*[...trails.values()].reduce((sum,path)=>sum+path.length,0));
  const formatBytes = bytes=>bytes<1024 ? bytes+' B' : (bytes/1024).toFixed(1)+' KiB';
  const horizons = planetState('earth',time)!==null;
  fieldValue('processing-mode',experiment
    ? '重力実験 · '+(running?'進行中':'停止中')+' · 計算対象 '+counted(experiment.bodies)+' 体 · 小惑星帯 '+counted(tracers?.belt)+'/'+(tracers?.belt.length ?? 0)
      +' 粒子 · 衛星 '+counted(tracers?.active.slice(tracers.belt.length))+'/'+(tracers?.moons.size ?? 0)+' 体を追跡中'
    : '標準軌道 · '+(running?'進行中':'停止中')+' · '+(horizons?'Horizons補間とケプラー軌道':'ケプラー軌道'));
  fieldValue('processing-data','軌道・位置・速度の数値データ '+formatBytes(numericBytes)
    +' · 読み込んだリソース（展開後） '+(decoded ? formatBytes(decoded) : '取得不可'));
  const step=experiment?.lastStepDays;
  fieldValue('processing-time',step===undefined?'':`直近の処理 ${physicsMs.toFixed(1)} ms · ${experiment.lastSteps} ステップ · 最後の Δt ${(step*86400).toPrecision(4)} 秒`);
  const vector=bodyVector(selected);
  const coordinates=vector ? ' · XYZ（au） '+vector.map(value=>value.toPrecision(5)).join(' / ') : '';
  const gravity=experiment ? 'G = '+environment.constants.gravity.toExponential(5)+' m³/(kg·s²) · ' : '';
  fieldValue('processing-values',gravity+bodyName(selected.id)+coordinates);
  const energy=experiment && mechanicalEnergy(experiment.bodies,gravityOf(environment.constants));
  fieldValue('processing-energy',Number.isFinite(energy) ? '主要天体の軌道エネルギー（重心系） '+energy.toExponential(4)+' J' : '');
  get('equations-standard').hidden=Boolean(experiment);
  get('equations-experiment').hidden=!experiment;
  get('equation-horizons').hidden=!horizons;
}

get('measure-ping').addEventListener('click',async()=>{
  const button = get('measure-ping');
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),5000);
  button.disabled = true;
  fieldValue('processing-ping','HTTPS応答時間を測定中…');
  const start = performance.now();
  try {
    const response = await fetch('./favicon.svg',{cache:'no-store',signal:controller.signal});
    if (!response.ok) throw new Error(String(response.status));
    await response.arrayBuffer();
    fieldValue('processing-ping','HTTPS往復 '+(performance.now()-start).toFixed(0)+' ms（配信元への応答時間）');
  } catch {
    fieldValue('processing-ping','応答時間を取得できませんでした。');
  } finally {
    clearTimeout(timeout);
    button.disabled = false;
  }
});

function updateEnvironment() {
  const constants=environment.constants;
  const changed=Object.entries(constants).filter(([key,value])=>value!==PHYSICAL_CONSTANTS[key]);
  const notation={gravity:'G',lightSpeed:'c',radiation:'σ'};
  fieldValue('environment-state','適用中 '+environment.temperature+' K · '+environment.density+' kg/m³'
    +changed.map(([key,value])=>' · '+notation[key]+' '+value.toPrecision(5)).join(''));
  const center=bodyVector(sun);
  const primary=moonSystem && moonSelection ? bodyVector(moonSystem) : null;
  const selectedPosition=moonSystem && moonSelection
    ? primary && moonVector(moonSelection)?.map((x,i)=>x/AU_KM+primary[i])
    : bodyVector(selected);
  const distance=selectedPosition && center ? Math.hypot(...selectedPosition.map((x,i)=>x-center[i])) : 0;
  const temperature=!center && selectedPosition ? environment.temperature
    : equilibriumTemperature(environment.temperature,distance,getState(sun)?.kind!=='black-hole',environment.constants.radiation);
  const name=moonSystem && moonSelection ? moonSelection.name : bodyName(selected.id);
  fieldValue('environment-equilibrium',temperature!==null
    ? name+'の推定平衡温度 '+temperature.toFixed(1)+' K'
    : '推定平衡温度 —（中心星または位置データなし）');
}

const constantFields = Object.keys(PHYSICAL_CONSTANTS);
const calculationMessages = {
  bounds:'温度は0〜3000 K、密度は0〜0.001 kg/m³、各定数は標準値の10⁻⁶〜10⁶倍の範囲で指定してください。入力前の状態から再開できます。',
  relativity:'天体または爆発の衝撃波の速度が、設定した光速の30%以上になりました。ATLASがニュートン力学の近似範囲の目安としている速度を超えています。続行すると同じモデルで計算するため、軌道や衝突の結果に大きな誤差が生じる場合があります。',
  'compact-interior':'小さなブラックホールが天体の内部に入る位置に達しました。内部の密度や降着を扱う計算が必要なため、直前の状態で停止しました。',
  'non-finite':'この条件では有効な数値を保てませんでした。最後に計算できた状態で停止しました。定数や天体の設定を戻して再開できます。',
  budget:'指定した進行倍率に計算が追いつきませんでした。最後に計算できた状態で停止しました。倍率を下げるか、定数や天体の設定を調整してください。'
};

const calculationDialog=get('calculation-dialog');
const continueCalculation=get('continue-calculation');
let pendingCalculation;

function showCalculationIssue(reason,resume) {
  setRunning(false);
  pendingCalculation=reason==='relativity' ? resume : undefined;
  continueCalculation.hidden=!pendingCalculation;
  fieldValue('calculation-title',pendingCalculation ? 'ニュートン力学の近似範囲を超えました' : '計算を一時停止しました');
  fieldValue('calculation-reason',calculationMessages[reason]);
  if (!calculationDialog.open) calculationDialog.showModal();
}

calculationDialog.addEventListener('close',()=>{
  if (!calculationDialog.open) pendingCalculation=undefined;
});
continueCalculation.addEventListener('click',()=>{
  const resume=pendingCalculation;
  pendingCalculation=undefined;
  calculationDialog.close();
  resume?.();
});

function applyCalculationSettings(state,apply) {
  const issue=modelIssue(state);
  if (!issue) {
    apply();
    return;
  }
  if (issue==='relativity') {
    showCalculationIssue(issue,()=>{
      state.allowNewtonianApproximation=true;
      apply();
      setScene('solar');
      setRunning(true);
      update();
    });
  } else showCalculationIssue(issue);
}

function fillConstants(constants) {
  for (const key of constantFields) get('constant-'+key).value=String(constants[key]);
}

function applyEnvironment(restoreConstants=false) {
  const temperature=restoreConstants ? environment.temperature : get('environment-temperature').valueAsNumber;
  const density=restoreConstants ? environment.density : get('environment-density').valueAsNumber;
  const constants=restoreConstants ? PHYSICAL_CONSTANTS
    : Object.fromEntries(constantFields.map(key=>[key,get('constant-'+key).valueAsNumber]));
  if (!validEnvironment(temperature,density) || !validConstants(constants)) {
    showCalculationIssue('bounds');
    return;
  }
  const next={temperature,density,constants};
  const usesExperiment=density || experiment || constants.gravity!==PHYSICAL_CONSTANTS.gravity || constants.lightSpeed!==PHYSICAL_CONSTANTS.lightSpeed;
  const state=usesExperiment ? {...(experiment ?? startExperiment(bodies,time)),environment:next} : undefined;
  const apply=()=>{
    setRunning(false);
    environment=next;
    if (state) {
      experiment=state;
      experiment.tracers ??= initializeTracers(experiment,AU_KM);
      syncProperties();
      samplePaths(true);
    }
    fillConstants(constants);
    if (restoreConstants) {
      get('environment-temperature').value=String(temperature);
      get('environment-density').value=String(density);
    }
    update();
  };
  if (state) applyCalculationSettings(state,apply);
  else apply();
}

get('environment-form').addEventListener('submit',event=>{
  event.preventDefault();
  applyEnvironment();
});
get('reset-constants').addEventListener('click',()=>applyEnvironment(true));

function evolve(days,resume) {
  if (!experiment) {
    time = clamp(time+days*DAY);
    return days;
  }
  const since = experiment.events.length;
  const started = performance.now();
  const draft=structuredClone({...experiment,events:[]});
  const elapsed = advance(draft,days,160,started+28);
  physicsMs = performance.now()-started;
  if (draft.lastIssue) {
    showCalculationIssue(draft.lastIssue,()=>{
      experiment.allowNewtonianApproximation=true;
      resume();
    });
    return 0;
  }
  draft.events=experiment.events.concat(draft.events);
  experiment=draft;
  time = experiment.time+experiment.elapsed*DAY;
  samplePaths();
  collectTracerImpacts();
  recordEvents(since);
  return elapsed;
}

function setRunning(play) {
  running = play;
  slowCalculationMs=0;
  cancelAnimationFrame(frame);
  previous = undefined;
  get('play').setAttribute('aria-label', play ? '一時停止' : '再生');
  get('play-icon').textContent = play ? '❚❚' : '▶';
  if (viewMode!=='galaxy') {
    get('quick-play').textContent = play ? '❚❚ 停止' : '▶ 再生';
    get('quick-play').setAttribute('aria-pressed',String(play));
  }
  if (play) frame = requestAnimationFrame(tick);
  else animateImpacts();
  if (sheetOpen && activeSheetTab==='calculation') updateProcessing();
}

function requestLongRange(next,resume) {
  setRunning(false);
  pendingLongRange={next,resume};
  setStatus('標準モデルは2050年末までです。');
  const dialog=get('long-range-dialog');
  if (!dialog.open) dialog.showModal();
}

get('long-range-dialog').addEventListener('close',()=>{pendingLongRange=undefined;});
get('continue-long-range').addEventListener('click',()=>{
  if (!pendingLongRange) return;
  const {next,resume}=pendingLongRange;
  pendingLongRange=undefined;
  allowLongRange=true;
  get('long-range-dialog').close();
  time=clamp(next);
  setStatus('');
  update();
  if (resume && time<LONG_MAX) setRunning(true);
});

function tick(now) {
  if (!running) return;
  if (previous !== undefined) {
    const days = Math.min((now-previous)/1000,.1)*Number(get('speed').value);
    const elapsed=evolve(days,()=>setRunning(true));
    if (!running) {update();return;}
    const fallingBehind=elapsed<days*.7 || (experiment && physicsMs>=50);
    slowCalculationMs=fallingBehind ? slowCalculationMs+Math.min(now-previous,100) : 0;
    if (slowCalculationMs>1300 || (experiment && physicsMs>=250)) {
      showCalculationIssue('budget');
      update();
      return;
    }
    if (!experiment && !allowLongRange && time===MAX) {
      requestLongRange(MAX+1,true);
      update();
      return;
    }
    if (!experiment && time===LONG_MAX) {
      setRunning(false);
      setStatus('長期近似の上限（3000年末）に達しました。');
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
  if (!allowLongRange && value>MAX && value<=LONG_MAX) {
    requestLongRange(value,false);
    update();
    return;
  }
  time = clamp(value);
  setStatus(value<MIN || value>LONG_MAX ? '1800年から3000年までの日付を指定してください。' : '');
  update();
}

function updateObserverStatus() {
  const earthView=viewMode==='earth', galaxyView=viewMode==='galaxy';
  get('observer-status').hidden=!earthView;
  get('deep-sky-selection').hidden=!deepSelection || !['stars','sky','earth','galaxy'].includes(viewMode);
  get('galaxy-clock').hidden=!galaxyView;
  if (!galaxyView) {
    const date=new Date(time+JST);
    if (document.activeElement!==get('observer-time')) get('observer-time').value=date.toISOString().slice(11,16);
  }
  if (earthView) {
    const local=localSky();
    const timestamp=new Date(time+JST).toISOString().slice(0,16).replace('T',' ');
    const location=observerLocation.latitude===DEFAULT_OBSERVER.latitude && observerLocation.longitude===DEFAULT_OBSERVER.longitude
      ? '習志野付近' : observerLocation.latitude.toFixed(2)+'°, '+observerLocation.longitude.toFixed(2)+'°';
    if (local) fieldValue('observer-status','地表から観測 · '+location+' · '+timestamp+' JST · '+skyPeriod(local.altitude)+' · 太陽高度 '+local.altitude.toFixed(1)+'°');
  }
  if (galaxyView) {
    fieldValue('galaxy-clock','経過 '+galaxyTime.toFixed(1)+' 百万年 · 太陽系の一周 約2億3000万年');
    updateGalaxyScaleNote();
  }
}

function updateGalaxyScaleNote() {
  const size=GALAXY_UNIT_LY/galaxyMagnification(zoom);
  const stage=size>110000?'近傍銀河':size>4000?'天の川銀河':size>70?'太陽系周辺の星雲・星団'
    :size>2?'太陽に近い恒星':size>.08?'オールトの雲のスケール':'太陽系の外縁';
  fieldValue('scale-note',stage+' · 拡大で太陽系へ');
}

function openGalaxy(fromZoom=null) {
  if (viewMode==='galaxy') return;
  const orientation={yaw,elevation};
  galaxySolarOffset=fromZoom===null ? [0,0] : solarOffset;
  setRunning(false);
  setScene('galaxy');
  target=[0,0,0];
  zoom=fromZoom ?? INITIAL_GALAXY_ZOOM;
  if (fromZoom!==null) ({yaw,elevation}=orientation);
  if (!wideScreen?.matches) setSheet(false);
  setGalaxyRunning(false);
  update();
}

function enterSolarFromGalaxy(solarZoom=.85) {
  const orientation={yaw,elevation};
  const near=solarPreviewZoom(zoom)>.12;
  setScene('solar');
  ({yaw,elevation}=near ? orientation : solarOverview);
  tracking=undefined;
  trackingView=undefined;
  solarOffset=near ? galaxySolarOffset : [0,0];
  target=[0,0,0];
  zoom=solarZoom;
  update();
}

function setGalaxyRunning(play) {
  galaxyRunning=play;
  galaxyPrevious=undefined;
  cancelAnimationFrame(galaxyFrame);
  const active=viewMode==='galaxy';
  get('quick-play').textContent=active ? (play?'❚❚ 銀河停止':'▶ 銀河を回転') : '▶ 再生';
  get('quick-play').setAttribute('aria-pressed',String(play));
  get('play').setAttribute('aria-label', active && play ? '銀河の回転を停止' : '再生');
  get('play-icon').textContent=active && play ? '❚❚' : '▶';
  if (play) galaxyFrame=requestAnimationFrame(tickGalaxy);
}

function tickGalaxy(now) {
  if (!galaxyRunning || viewMode!=='galaxy') return;
  if (galaxyPrevious!==undefined) galaxyTime+=Math.min(.1,(now-galaxyPrevious)/1000)*10;
  galaxyPrevious=now;
  updateObserverStatus();
  draw();
  galaxyFrame=requestAnimationFrame(tickGalaxy);
}

function loadObserverLocation() {
  const latitude=get('observer-latitude').valueAsNumber;
  const longitude=get('observer-longitude').valueAsNumber;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180) return false;
  observerLocation={latitude,longitude};
  return true;
}

get('observer-time').addEventListener('focus',()=>{if (running) setRunning(false);});
get('observer-form').addEventListener('submit',event=>{
  event.preventDefault();
  if (!loadObserverLocation()) return;
  const [hours,minutes]=get('observer-time').value.split(':').map(Number);
  const todayJst=Math.floor((time+JST)/DAY)*DAY-JST;
  setScene('earth');
  if (!experiment && Number.isFinite(hours) && Number.isFinite(minutes)) setTime(todayJst+(hours*60+minutes)*60000);
  else update();
  if (!wideScreen?.matches) setSheet(false);
});
get('observer-now').addEventListener('click',()=>{
  if (experiment || !loadObserverLocation()) return;
  setScene('earth');
  setTime(Date.now());
  if (!wideScreen?.matches) setSheet(false);
});
get('observer-sun').addEventListener('click',()=>{
  if (!loadObserverLocation()) return;
  setScene('earth');
  const local=localSky();
  if (local?.sunlight) {
    const {sunlight,observer}=local;
    yaw=Math.atan2(-dot(sunlight,observer.east),dot(sunlight,observer.north));
    elevation=-Math.asin(Math.min(1,Math.max(-1,dot(sunlight,observer.up))));
  }
  update();
  if (!wideScreen?.matches) setSheet(false);
});
get('open-galaxy').addEventListener('click',()=>openGalaxy());
get('deep-visible').addEventListener('change',draw);

function showDeepInfo(entry) {
  deepSelection=entry;
  get('deep-select').value=entry?.id ?? '';
  for (const id of ['deep-sky-view','deep-space-view']) {
    const available=Boolean(entry && (id!=='deep-space-view' || entry.vector));
    get(id).disabled=!available;
    get(id).title=available ? '' : entry ? '距離が未収録のため、星空で方向を確認できます。' : '天体を選択すると使えます。';
  }
  get('deep-readout').hidden=!entry;
  get('deep-source').hidden=!entry?.source;
  if (entry?.source) get('deep-source').href=entry.source;
  const caption=entry ? [entry.name,entry.kind,entry.designation!==entry.name ? entry.designation : '',
    entry.distance ? '約 '+entry.distance.toLocaleString('ja-JP')+' 光年' : '距離未収録',
    Number.isFinite(entry.magnitude) ? '見かけの等級 '+entry.magnitude : ''].filter(Boolean).join(' · ') : '';
  fieldValue('deep-readout',caption);
  fieldValue('deep-sky-selection',caption);
  get('deep-sky-selection').hidden=!entry || !['stars','sky','earth','galaxy'].includes(viewMode);
}

const objectPopup=get('object-popup');
const objectPhoto=get('object-photo');
const objectPhotoLink=get('object-photo-link');
const objectCredit=get('object-credit');
const objectStarSurface=get('object-star-surface');
const objectStarSpace=get('object-star-space');
objectStarSpace.addEventListener('click',()=>{
  if (localStarSelection===undefined) return;
  const index=localStarSelection;
  const position=localStars.positions.slice(index*3,index*3+3);
  setScene('stars');
  stellarHighlight=undefined;
  target=Array.from(position,value=>value*LIGHT_YEARS_PER_PC/STELLAR_UNIT_LY);
  zoom=1;
  fieldValue('star-scene-note','AT-HYG '+localStars.ids[index]+' · 視点の中心');
  get('star-scene-note').hidden=false;
  closeObjectPopup();
  update();
});
function showLocalStar(index,point) {
  if (index===undefined || !localStars) return;
  const distance=localStars.distances[index]*LIGHT_YEARS_PER_PC;
  const entry={name:'AT-HYG '+localStars.ids[index],kind:'恒星',distance:Number(distance.toFixed(2)),
    magnitude:Number(solarStars.data.magnitudes[index].toFixed(1))};
  showObjectPopup(entry,point.x,point.y);
  localStarSelection=index;
  drawStellarSurface(objectStarSurface,solarStars.data.styles[index],localStars.ids[index]);
  objectStarSurface.hidden=false;
  objectStarSpace.hidden=false;
  fieldValue('object-credit','光球は観測色に基づく模式表示 · 半径・表面模様は未収録');
  objectCredit.hidden=false;
  positionObjectPopup(point.x,point.y);
}
function closeObjectPopup() {
  objectPopup.hidden=true;
  objectPhoto.removeAttribute('src');
}
get('object-close').addEventListener('click',closeObjectPopup);
objectPhoto.addEventListener('error',()=>{
  objectPhotoLink.hidden=true;
  objectCredit.hidden=true;
});
function showObjectPopup(entry,x,y) {
  objectStarSurface.hidden=true;
  objectStarSpace.hidden=true;
  localStarSelection=undefined;
  fieldValue('object-name',entry.name);
  fieldValue('object-detail',[entry.kind,entry.designation===entry.name ? '' : entry.designation,
    Number.isFinite(entry.magnitude) ? entry.magnitude+' 等' : '',
    entry.distance ? '約 '+entry.distance.toLocaleString('ja-JP')+' 光年' : '方向表示'].filter(Boolean).join(' · '));
  objectPhotoLink.hidden=!entry.photo;
  objectCredit.hidden=!entry.photo;
  if (entry.photo) {
    objectPhotoLink.href=entry.photo.page;
    objectPhoto.alt=entry.name+'のハッブル宇宙望遠鏡画像';
    objectPhoto.src=entry.photo.image;
    fieldValue('object-credit',entry.photo.credit+' · CC BY 4.0');
  } else objectPhoto.removeAttribute('src');
  showBodyHud=false;
  get('body-hud').hidden=true;
  objectPopup.hidden=false;
  objectPopup.scrollTop=0;
  positionObjectPopup(x,y);
}
function positionObjectPopup(x,y) {
  objectPopup.style.setProperty('--popup-left',Math.max(8,Math.min(width-(objectPopup.offsetWidth || 208)-8,x+12))+'px');
  objectPopup.style.setProperty('--popup-top',Math.max(8,Math.min(height-(objectPopup.offsetHeight || 210)-8,y-12))+'px');
}

const normalizeSearch=text=>String(text ?? '').normalize('NFKC').toLowerCase().replace(/[\s-]+/g,'');
const objectIndex=[
  ...deepObjects.map(entry=>({label:[entry.name,entry.designation===entry.name?'':entry.designation,entry.alternate].filter(Boolean).join(' · '),
    aliases:entry.english,select:'deep-select',value:entry.id})),
  ...smallBodies.map(body=>({label:body.name,aliases:[body.en,body.number,body.designation].join(' '),select:'small-select',value:body.id})),
  ...moons.map(moon=>({label:moon.name,aliases:moon.en,select:'all-moons',value:moon.id})),
  ...probes.map(probe=>({label:probe.name,aliases:probe.en,select:'probe-select',value:probe.id})),
  ...skyFigures.map(figure=>({label:figure.name,aliases:figure.id,select:'constellation-select',value:figure.id})),
  ...stellarCatalog.map(star=>({label:'HIP '+star.hip,value:star}))
].map(entry=>({...entry,key:normalizeSearch([entry.label,entry.aliases].join(' '))}));
const objectResults=get('object-results');
get('object-query').addEventListener('input',event=>{
  const query=normalizeSearch(event.currentTarget.value);
  const matches=query ? objectIndex.filter(entry=>entry.key.includes(query)) : [];
  get('object-results-label').hidden=!matches.length;
  get('object-search-count').hidden=!query;
  fieldValue('object-search-count',matches.length>30 ? matches.length+' 件 · 上位30件を表示' : matches.length+' 件');
  fillOptions(objectResults,matches.slice(0,30).map(entry=>[objectIndex.indexOf(entry),entry.label]),'結果を選択');
});
get('object-query').addEventListener('keydown',event=>{
  if (event.key==='Enter' && !get('object-results-label').hidden) {
    event.preventDefault();
    objectResults.focus();
  }
});
objectResults.addEventListener('change',()=>{
  const entry=objectResults.value==='' ? null : objectIndex[Number(objectResults.value)];
  if (!entry) return;
  if (entry.select) {
    const select=get(entry.select);
    select.value=String(entry.value);
    select.dispatchEvent(new Event('change'));
    return;
  }
  searchedStar=entry.value;
  get('stars-visible').checked=true;
  selectSkyDirection(searchedStar.direction);
  if (!wideScreen?.matches) setSheet(false);
});

get('deep-select').addEventListener('change',event=>{
  showDeepInfo(deepById.get(event.currentTarget.value));
  draw();
});
get('deep-sky-view').addEventListener('click',()=>{
  if (!deepSelection) return;
  get('deep-visible').checked=true;
  selectSkyDirection(deepSelection.direction);
  if (!wideScreen?.matches) setSheet(false);
});
get('deep-space-view').addEventListener('click',()=>{
  if (!deepSelection?.vector) return;
  get('deep-visible').checked=true;
  setScene('stars');
  stellarHighlight=undefined;
  target=stellarPoint(deepSelection.vector);
  zoom=1;
  get('star-scene-note').hidden=true;
  update();
  if (!wideScreen?.matches) setSheet(false);
});
get('milky-way-visible').addEventListener('change',draw);
get('faint-stars-visible').addEventListener('change',draw);
get('solar-stars-visible').addEventListener('change',draw);
get('solar-milky-way').addEventListener('click',()=>{
  setScene('solar');
  if (moonSystem) closeMoonSystem();
  if (focus) toggleFocus();
  tracking=undefined;
  trackingView=undefined;
  const position=bodyVector(sun);
  target=position ? solarPoint(position) : [0,0,0];
  solarOffset=[0,0];
  ({yaw,elevation}=solarOverview);
  zoom=1;
  get('milky-way-visible').checked=true;
  get('planets-visible').checked=true;
  if (!wideScreen?.matches) setSheet(false);
  update();
});


sceneModes.addEventListener('change',()=>{
  const next=sceneModes.value;
  if (next==='solar' && viewMode==='galaxy') {enterSolarFromGalaxy();return;}
  setScene(next);
  update();
});
get('center-body').addEventListener('click',()=>{
  setScene('solar');
  if (moonSystem) closeMoonSystem();
  if (focus) toggleFocus();
  const vector = bodyVector(selected);
  if (!vector) return;
  tracking = undefined;
  target = solarPoint(vector);
  solarOffset = [0,0];
  if (!wideScreen?.matches) setSheet(false);
  update();
});
function chooseMoon(moon,closeup=false) {
  const host=bodies.find(body=>body.id===moon.host) ?? extraBodies.get(moon.host);
  if (!host || getState(host)?.active===false) return;
  if (moon.artificial && time<moon.launched) {
    setStatus('この日付は '+moon.name+' の打ち上げ前です。');
    return;
  }
  selectBody(host);
  moonSelection=moon;
  get('all-moons').value=moon.id;
  get('moon-select').value=moon.id;
  if (closeup) quickBody.value=moon.id;
  openMoonSystem(closeup);
}

function chooseProbe(probe) {
  setScene('solar');
  if (focus) toggleFocus();
  get('probes-visible').checked=true;
  selectBody(probe);
  const vector=bodyVector(probe);
  if (vector) {
    trackingView ??= {target,zoom,solarOffset};
    tracking={body:probe,anchor:solarPoint(vector)};
    target=tracking.anchor;
    solarOffset=[0,0];
    zoom=2.2;
    setStatus();
  } else {
    tracking=undefined;
    setStatus('選択した探査機は、この日付の軌道データがありません。');
  }
  update();
}

get('all-moons').addEventListener('change',event=>{
  const moon=moonById.get(event.currentTarget.value);
  if (moon) chooseMoon(moon);
});
get('probe-select').addEventListener('change',event=>{
  const probe=probeById.get(event.currentTarget.value);
  if (probe) chooseProbe(probe);
});
get('zoom-body').addEventListener('click',()=>{
  const id=quickBody.value;
  const moon=moonById.get(id), probe=probeById.get(id);
  if (moon) {chooseMoon(moon,true);return;}
  if (probe) {chooseProbe(probe);return;}
  const body = createdBodies.get(id) ?? bodies.find(entry=>entry.id===id) ?? extraBodies.get(id);
  if (!body) return;
  if (moonSystem) closeMoonSystem();
  if (focus) toggleFocus();
  const vector = bodyVector(body);
  if (!vector) return;
  const radius = getState(body)?.radius ?? observationalPhysical(body.id)?.radius;
  get('small-visible').checked ||= Boolean(body.group);
  selectBody(body);
  if (body.group==='asteroid' || !radius) {
    if (!focus) toggleFocus();
    return;
  }
  const anchor = solarPoint(vector);
  trackingView ??= {target,zoom,solarOffset};
  tracking = {body,anchor};
  solarOffset = [0,0];
  target = anchor;
  const fraction = rings[body.id] ? (body.id === 'saturn' ? .15 : .105) : .225;
  zoom = fitRadiusZoom(radius/AU_KM,fraction);
  update();
});
get('open-star-sky').addEventListener('click',()=>{
  setScene('sky');
  if (!wideScreen?.matches) setSheet(false);
  update();
});
get('hide-hud').addEventListener('click',()=>{
  showBodyHud = false;
  get('body-hud').hidden = true;
});
get('constellation-select').addEventListener('change',event=>{
  const figure = skyFigures.find(entry=>entry.id===event.currentTarget.value);
  skySelection = figure?.id;
  starSelection = undefined;
  get('show-star').disabled = true;
  get('show-depth').disabled = !figure?.points.some(id=>catalogStars[id][2]);
  const starSelect = get('star-select');
  starSelect.disabled = !figure;
  fillOptions(starSelect,figure?.points.map(id=>{
    const star = catalogStars[id];
    return [id,star[3] ?? (star[4] ? 'HIP '+star[4] : '赤経 '+(((star[0]%360)+360)%360).toFixed(2)+'°')];
  }) ?? [],'星を選択');
  if (!figure) {
    get('star-readout').textContent = '星を選ぶと、太陽から見た方向と既知の距離を表示します。';
    draw();
    return;
  }
  get('star-readout').textContent = figure.name+' · 太陽からの距離を収録した星 '
    +figure.points.filter(id=>catalogStars[id][2]).length+'／'+figure.points.length+'個';
  selectSkyDirection(figure.center);
});
get('star-select').addEventListener('change',event=>{
  const value = event.currentTarget.value;
  starSelection = value === '' ? undefined : Number(value);
  const star = catalogStars[starSelection];
  get('show-star').disabled = !star?.[2];
  if (!star) {
    draw();
    return;
  }
  writeStarReadout(star);
  selectSkyDirection(directions[starSelection]);
});
get('show-depth').addEventListener('click',()=>{
  const figure = skyFigures.find(entry=>entry.id===skySelection);
  if (figure) showStellarDepth(figure.points.map(id=>catalogStars[id]),figure.name);
});
get('show-star').addEventListener('click',()=>{
  const star = catalogStars[starSelection];
  if (star?.[2]) showStellarDepth([star],starName(star));
});
for (const id of ['planets-visible','orbits-visible','small-visible','belts-visible','probes-visible',
  'satellites-visible','stars-visible','zodiac-visible','other-constellations-visible']) get(id).addEventListener('change',draw);
get('small-select').addEventListener('change',event=>{
  const body = extraBodies.get(event.currentTarget.value);
  if (!body) return;
  setScene('solar');
  get('small-visible').checked = true;
  selectBody(body);
  if (!experiment) {
    tracking = undefined;
    target = solarPoint(bodyVector(body));
    solarOffset = [0,0];
    zoom = Math.max(1,zoom);
    update();
  }
});
get('moon-view').addEventListener('click',()=>{
  if (moonSystem) {
    closeMoonSystem();
    update();
  } else openMoonSystem();
});
get('moon-select').addEventListener('change',event=>{
  moonSelection = forHost(selected.id).find(body=>body.id===event.currentTarget.value);
  if (moonSelection) {
    showBodyHud = true;
    openMoonSystem();
  } else if (moonSystem) {
    fieldValue('moon-readout',bodyName(moonSystem.id)+' · 主要衛星 '+forHost(moonSystem.id).length+'個');
    update();
  }
});
get('properties').addEventListener('focusin', event => {
  if (event.target.tagName === 'INPUT' && running) setRunning(false);
});
get('properties').addEventListener('submit', event => {
  event.preventDefault();
  if (selected.group) return;
  setScene('solar');
  const state = experiment ? structuredClone(experiment) : startExperiment(bodies,time);
  state.environment=environment;
  if (!state.tracers) state.tracers = initializeTracers(state,AU_KM);
  const values = {
    mass:get('mass').valueAsNumber*(selected === sun ? physical.sun.mass : 1),
    radius:get('physical-radius').valueAsNumber,
    velocityFactor:get('velocity-factor').valueAsNumber
  };
  if (!applyProperties(state,selected.id,values)) {
    get('experiment-result').textContent = '質量・半径・速度倍率を入力欄の範囲内で指定してください。';
    return;
  }
  applyCalculationSettings(state,()=>{
    setRunning(false);
    setStatus();
    experiment = state;
    samplePaths(true);
    syncProperties();
    get('experiment-result').textContent = '値を反映しました。再生または「+1日」で重力実験を進められます。';
    update();
  });
});
get('late-age').addEventListener('click',() => {
  if (!experiment || !setLateStellarAge(experiment)) return;
  setRunning(false);
  get('experiment-result').textContent = '中心星の年齢を調整しました。再生すると、その質量に応じた進化が始まります。';
  update();
});
get('replay-impact').addEventListener('click',()=>{
  if (!replayEvent) return;
  get('events-panel').open=false;
  setScene('solar');
  setRunning(false);
  if (moonSystem) closeMoonSystem();
  if (focus) toggleFocus();
  tracking = undefined;
  target = solarPoint(replayEvent.place);
  solarOffset = [0,0];
  zoom = Math.max(9,zoom);
  const colors = replayEvent.participants?.map(body=>bodies.find(entry=>entry.id===body.id)?.color ?? '#bb9f8f');
  const [title] = eventLabels(replayEvent);
  fieldValue('impact-note',title);
  flashes = [{...replayEvent,colors,start:performance.now(),duration:3900,replay:true}];
  if (!wideScreen?.matches) setSheet(false);
  update();
  animateImpacts();
});
function resetExperiment(nextTime=time) {
  const referenceTime=clamp(nextTime);
  setScene('solar');
  setRunning(false);
  resetEffects();
  experiment = undefined;
  if (createdBodies.has(selected.id)) selected = earth;
  for (const id of createdBodies.keys()) {
    quickOptions.delete(id);
    controls.delete(id);
  }
  get('custom-bodies').replaceChildren();
  get('custom-picker').hidden=true;
  createdBodies.clear();
  createdOptions.replaceChildren();
  createdOptions.remove?.();
  quickBody.value=selected.id;
  environment = DEFAULT_ENVIRONMENT;
  fillConstants(PHYSICAL_CONSTANTS);
  trackingView=undefined;
  get('environment-temperature').value=String(environment.temperature);
  get('environment-density').value=String(environment.density);
  tracking = undefined;
  cachedTime = undefined;
  focus = false;
  moonSystem = undefined;
  target = [0,0,0];
  solarOffset = [0,0];
  zoom = 1;
  get('experiment-result').textContent = referenceTime === nextTime
    ? '指定時刻の標準モデルに戻しました。'
    : '現在使用できる軌道モデルの最終日に戻しました。';
  time = referenceTime;
  syncProperties();
  setStatus();
  update();
}
get('reset-experiment').addEventListener('click',()=>resetExperiment());
get('focus-body').addEventListener('click', () => {
  if (probeById.has(selected.id)) {
    const vector=bodyVector(selected);
    if (vector) {
      tracking={body:selected,anchor:solarPoint(vector)};
      target=tracking.anchor;
      solarOffset=[0,0];
      zoom=Math.max(zoom,4);
      update();
    }
    return;
  }
  if (moonSystem && moonSelection) {openMoonSystem(true);return;}
  if (moonSystem) closeMoonSystem();
  toggleFocus();
  if (!wideScreen?.matches) setSheet(false);
});
get('exit-focus').addEventListener('click', () => {
  if (viewMode==='galaxy') {enterSolarFromGalaxy();return;}
  if (moonCloseup && moonSelection) {
    moonCloseup=false;
    zoom=1;
    target=[0,0,0];
    update();
  } else if (moonSystem) {
    closeMoonSystem();
    update();
  } else if (focus) {
    toggleFocus();
  } else if (trackingView) {
    ({target,zoom,solarOffset}=trackingView);
    tracking=undefined;
    trackingView=undefined;
    update();
  }
  sky.focus({preventScroll:true});
});
for (const id of ['play','quick-play']) {
  get(id).addEventListener('click',()=>{
    if (viewMode==='galaxy') {setGalaxyRunning(!galaxyRunning);return;}
    setStatus();
    setRunning(!running);
  });
}
get('prev').addEventListener('click', () => setTime(time - DAY));
function stepForward() {
  if (!experiment) {
    setTime(time+DAY);
    return;
  }
  setRunning(false);
  const days=evolve(1,stepForward);
  if (!calculationDialog.open) {
    if (days<.01 || physicsMs>=250) showCalculationIssue('budget');
    else setStatus(days < 1-1e-9 ? '接近中の天体を細かい刻みで計算しています。' : '');
  }
  update();
}
get('next').addEventListener('click',stepForward);
get('today').addEventListener('click', () => setTime(today()));
const resetTimeDialog=get('reset-time-dialog');
get('reset-time').addEventListener('click',()=>{
  if (galaxyRunning) setGalaxyRunning(false);
  if (!experiment) {
    setTime(Date.now());
    return;
  }
  setRunning(false);
  resetTimeDialog.returnValue='';
  resetTimeDialog.showModal();
});
resetTimeDialog.addEventListener('close',()=>{
  if (resetTimeDialog.returnValue==='reset') {
    resetExperiment(Date.now());
    setStatus('現在時刻（JST）に戻しました。');
  }
});
get('date').addEventListener('change', event => {
  const input = event.currentTarget;
  if (!input.validity.valid || !Number.isFinite(input.valueAsNumber) || input.value.length !== 10) {
    setRunning(false);
    setStatus('1800年1月1日から3000年12月31日までの日付を指定してください。');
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
const playground = get('playground-dialog');
const playgroundForm = get('playground-form');
const coordinateFields = ['custom-x','custom-y','custom-z'];
const velocityFields = ['custom-vx','custom-vy','custom-vz'];
const readVector = fields => fields.map(id=>get(id).valueAsNumber);
const customFields = ['custom-name','custom-look','custom-mass','custom-radius','black-hole-radius',...coordinateFields,...velocityFields];
let editingBody;
let creationDraft;

function stopSketch() {
  orbitSketch=undefined;
  get('orbit-sketch-tools').hidden=true;
  draw();
}

function openPlayground(body) {
  if (orbitSketch) stopSketch();
  if (body) {
    const state=getState(body);
    if (!state?.active) return;
    setRunning(false);
    creationDraft ??= customFields.map(id=>get(id).value);
    const center=getState(sun);
    const position=relativeTo(state.p,center.p);
    const velocity=relativeTo(state.v,center.v).map(value=>value*AU_KM/86400);
    const values=[body.name,body.look,state.mass*1e24,state.radius,'',...position,...velocity];
    customFields.forEach((id,i)=>{get(id).value=String(values[i]);});
  } else if (creationDraft) {
    customFields.forEach((id,i)=>{get(id).value=creationDraft[i];});
    creationDraft=undefined;
  }
  editingBody=body;
  playgroundForm.noValidate=Boolean(body);
  get('custom-sketch-controls').hidden=Boolean(body);
  fieldValue('playground-title',body?'カスタム天体を編集':'宇宙遊泳');
  fieldValue('custom-position-label',body?'太陽を基準にした位置（au）':'初期位置（au）');
  fieldValue('custom-velocity-label',body?'太陽を基準にした速度（km/s）':'初速度（km/s）');
  fieldValue('custom-circular',body?'円軌道の速度を使う':'円軌道の初速度を使う');
  fieldValue('custom-submit',body?'変更を保存':'天体を配置');
  updateCustomRadius();
  fieldValue('custom-status','');
  playground.showModal();
}
get('playground-settings').addEventListener('click',()=>openPlayground());
for (const id of ['edit-custom-body','picker-edit-custom']) {
  get(id).addEventListener('click',()=>{
    const body=createdBodies.get(selected.id);
    if (body) openPlayground(body);
  });
}
get('picker-delete-custom').addEventListener('click',()=>{
  const body=createdBodies.get(selected.id);
  if (!body || !window.confirm('「'+body.name+'」を削除しますか？')) return;
  setRunning(false);
  if (focus) toggleFocus();
  if (tracking?.body.id===body.id) {
    tracking=undefined;
    trackingView=undefined;
  }
  experiment.bodies=experiment.bodies.filter(entry=>entry.id!==body.id);
  createdBodies.delete(body.id);
  trails.delete(body.id);
  quickOptions.get(body.id).remove();
  quickOptions.delete(body.id);
  controls.get(body.id).remove();
  controls.delete(body.id);
  if (!createdBodies.size) {
    createdOptions.remove();
    get('custom-picker').hidden=true;
  }
  selectBody(earth,false);
  showBodyHud=false;
  get('body-hud').hidden=true;
  fieldValue('experiment-result',body.name+'を削除しました。');
  (get('custom-bodies').querySelector('button') ?? controls.get(earth.id)).focus({preventScroll:true});
});
get('custom-close').addEventListener('click',()=>playground.close());
get('orbit-sketch-cancel').addEventListener('click',()=>{
  stopSketch();
  playground.showModal();
});
get('custom-sketch').addEventListener('click',()=>{
  if (!velocityFields.every(id=>get(id).validity.valid)) {
    fieldValue('custom-status','初速を入力してください。');
    return;
  }
  setRunning(false);
  setScene('solar');
  if (moonSystem) closeMoonSystem();
  if (focus) toggleFocus();
  tracking=undefined;
  trackingView=undefined;
  setSheet(false);
  playground.close();
  orbitSketch={points:[]};
  get('orbit-sketch-tools').hidden=false;
  update();
});

function sketchPoint(event) {
  const frame = sky.getBoundingClientRect();
  return screenPlanePoint(event.clientX-frame.left,event.clientY-frame.top,
    solarView,camera(yaw,elevation),target,SOLAR_UNIT_AU);
}

function finishSketch(event) {
  if (orbitSketch.id!==event.pointerId) return;
  if (event.type!=='pointerup') {
    orbitSketch={points:[]};
    draw();
    return;
  }
  const points=orbitSketch.points;
  if (points.length===1) points.push(sketchPoint(event));
  const speed=Math.hypot(...readVector(velocityFields));
  const velocity=launchVelocity(points,speed);
  if (velocity) {
    const sunPosition=getState(sun)?.p ?? [0,0,0];
    const position=relativeTo(points[0],sunPosition);
    for (const [fields,values] of [[coordinateFields,position],[velocityFields,velocity]]) {
      fields.forEach((id,i)=>{get(id).value=String(Number(values[i].toPrecision(10)));});
    }
  }
  stopSketch();
  fieldValue('custom-status',velocity?'画面から初期位置と進行方向を設定しました。':'開始地点から少し離れた位置までなぞってください。');
  playground.showModal();
}

const customMass=get('custom-mass');
const blackHoleRadius=get('black-hole-radius');
const hasBlackHoleRadius=()=>blackHoleRadius.value!=='' || blackHoleRadius.validity.badInput;

function customBlackHole() {
  const constants=environment.constants;
  if (hasBlackHoleRadius()) {
    const radius=blackHoleRadius.valueAsNumber;
    const mass=radius/schwarzschildRadius(1,constants)*1e24;
    return {mass,radius};
  }
  const mass=customMass.valueAsNumber;
  return {mass,radius:schwarzschildRadius(mass/1e24,constants)};
}

function updateCustomRadius() {
  const compact=get('custom-look').value==='black-hole';
  get('custom-radius-field').hidden=compact;
  get('custom-radius').disabled=compact;
  get('black-hole-radius-field').hidden=!compact;
  blackHoleRadius.disabled=!compact;
  customMass.disabled=compact && hasBlackHoleRadius();
  if (compact) {
    customMass.min='0';
    customMass.removeAttribute('max');
    const {mass,radius}=customBlackHole();
    const valid=Number.isFinite(mass) && mass>0 && Number.isFinite(radius) && radius>0;
    fieldValue('custom-physics',valid
      ? (hasBlackHoleRadius() ? '半径から求めた質量 '+mass.toExponential(5)+' kg。' : '質量から求めた事象の地平面の半径 '+radius.toPrecision(6)+' km。')
      : '計算できる正の質量または半径を入力してください。');
  } else {
    customMass.min=String(CUSTOM_LIMITS.minMass);
    customMass.max=String(CUSTOM_LIMITS.maxMass);
    fieldValue('custom-physics','');
  }
}
get('custom-look').addEventListener('change',updateCustomRadius);
customMass.addEventListener('input',updateCustomRadius);
blackHoleRadius.addEventListener('input',updateCustomRadius);
get('custom-circular').addEventListener('click',()=>{
  const position=readVector(coordinateFields);
  const mass=get('custom-look').value==='black-hole' ? customBlackHole().mass : customMass.valueAsNumber;
  const totalMass=(getState(sun)?.mass ?? physical.sun.mass)+mass/1e24;
  const velocity=circularVelocity(position,gravityOf(environment.constants)*totalMass);
  const kmPerSecond=velocity?.map(value=>value*AU_KM/86400);
  if (!kmPerSecond || Math.hypot(...kmPerSecond)>CUSTOM_LIMITS.speed) {
    fieldValue('custom-status','この位置・質量では円軌道の初速度を設定できません。');
    return;
  }
  velocityFields.forEach((id,i)=>{get(id).value=String(Number(kmPerSecond[i].toPrecision(10)));});
  fieldValue('custom-status','太陽と作成天体の二体近似で、円軌道の初速度を設定しました。');
});

playgroundForm.addEventListener('submit',event=>{
  event.preventDefault();
  const name=get('custom-name').value.trim();
  const look=get('custom-look').value;
  const isBlackHole=look==='black-hole';
  const {mass,radius}=isBlackHole ? customBlackHole()
    : {mass:customMass.valueAsNumber,radius:get('custom-radius').valueAsNumber};
  const position=readVector(coordinateFields);
  const velocity=readVector(velocityFields);
  const existing=editingBody && getState(editingBody);
  if (editingBody && !existing?.active) {
    fieldValue('custom-status','この天体は編集できなくなりました。');
    return;
  }
  const state=experiment ?? startExperiment(bodies,time);
  const center=state.bodies[0];
  const prior=existing && {look:editingBody.look,mass:existing.mass*1e24,radius:existing.radius,
    position:relativeTo(existing.p,center.p),velocity:relativeTo(existing.v,center.v).map(value=>value*AU_KM/86400)};
  if (!validCustomBody({name,look,mass,radius,position,velocity},prior)) {
    fieldValue('custom-status','質量・半径・名前を確認してください。位置は原点から1,000万 au以内、初速は60,000 km/s以下です。');
    return;
  }
  if (!existing && createdBodies.size>=CUSTOM_LIMITS.count) {
    fieldValue('custom-status','配置できる天体は16個です。「天体を選択」からカスタム天体を削除できます。');
    return;
  }
  const id=existing?.id ?? 'atlas-custom-'+(createdSequence+1);
  const positionChanged=!prior || position.some((value,i)=>value!==prior.position[i]);
  const velocityChanged=!prior || velocity.some((value,i)=>value!==prior.velocity[i]);
  const sameMass=prior && mass===prior.mass;
  const sameBlackHole=isBlackHole && prior?.look==='black-hole' && sameMass && !hasBlackHoleRadius();
  const candidate={...existing,id,mass:sameMass ? existing.mass : mass/1e24,
    radius:sameBlackHole ? existing.radius : radius,active:true,custom:true,kind:isBlackHole?'black-hole':undefined,
    p:positionChanged ? position.map((value,i)=>value+center.p[i]) : existing.p,
    v:velocityChanged ? velocity.map((value,i)=>value*86400/AU_KM+center.v[i]) : existing.v};
  const overlap=(positionChanged || existing.radius!==candidate.radius) && state.bodies.find(entry=>entry.active
    && entry.id!==id && Math.hypot(...entry.p.map((value,i)=>value-candidate.p[i]))*AU_KM<entry.radius+candidate.radius);
  if (overlap) {
    fieldValue('custom-status',bodyName(overlap.id)+'と位置が重なっています。中心間の距離を広げてください。');
    return;
  }
  const nextBodies=existing ? state.bodies.map(entry=>entry===existing ? candidate : entry) : [...state.bodies,candidate];
  const proposed={...state,environment,bodies:nextBodies};
  applyCalculationSettings(proposed,()=>{
    if (existing) {
      Object.assign(existing,candidate);
      experiment.allowNewtonianApproximation=proposed.allowNewtonianApproximation;
      Object.assign(editingBody,{name,look,color:CUSTOM_LOOKS[look]});
      quickOptions.get(id).textContent=name;
      const button=controls.get(id);
      button.lastElementChild.textContent=name;
      button.firstElementChild.style.setProperty('--body',editingBody.color);
      if (positionChanged) trails.set(id,[[...candidate.p]]);
      playground.close();
      selectBody(editingBody);
      fieldValue('experiment-result',name+'の変更を保存しました。');
      return;
    }
    const body={id,name,look,en:'宇宙遊泳で作成',color:CUSTOM_LOOKS[look]};
    createdSequence++;
    proposed.tracers ??= initializeTracers(proposed,AU_KM);
    experiment=proposed;
    createdBodies.set(id,body);
    addBodyControl(body,get('custom-bodies'));
    get('custom-picker').hidden=false;
    if (createdBodies.size===1) quickBody.append(createdOptions);
    const option=document.createElement('option');
    option.value=id;
    option.textContent=name;
    createdOptions.append(option);
    quickOptions.set(id,option);
    setRunning(false);
    setScene('solar');
    if (moonSystem) closeMoonSystem();
    if (focus) toggleFocus();
    tracking=undefined;
    trackingView=undefined;
    target=solarPoint(candidate.p);
    solarOffset=[0,0];
    setStatus();
    samplePaths(true);
    playground.close();
    selectBody(body);
    get('experiment-result').textContent=name+'を配置しました。再生すると軌道の計算を開始します。';
  });
});

sky.addEventListener('contextmenu',event=>{
  if (!event.target.closest('button,select,label,a')) event.preventDefault();
});
sky.addEventListener('pointerdown', event => {
  const rightDrag=event.pointerType==='mouse' && event.button===2;
  if (event.target.closest('button,select,label,#object-popup,#body-hud') || (event.button!==0 && !rightDrag)) return;
  closeObjectPopup();
  if (orbitSketch) {
    if (rightDrag) return;
    if (orbitSketch.id!==undefined) return;
    sky.setPointerCapture(event.pointerId);
    orbitSketch={id:event.pointerId,points:[sketchPoint(event)],x:event.clientX,y:event.clientY};
    draw();
    return;
  }
  sky.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, {x:event.clientX, y:event.clientY, rightDrag});
  if (pointers.size === 1) moved = false;
  else moved = true;
});
sky.addEventListener('pointermove', event => {
  if (orbitSketch) {
    if (orbitSketch.id===event.pointerId && orbitSketch.points.length<200
      && Math.hypot(event.clientX-orbitSketch.x,event.clientY-orbitSketch.y)>=5) {
      orbitSketch.points.push(sketchPoint(event));
      orbitSketch.x=event.clientX;
      orbitSketch.y=event.clientY;
      draw();
    }
    return;
  }
  const before = pointers.get(event.pointerId);
  if (!before) return;
  const next = {x:event.clientX, y:event.clientY, rightDrag:before.rightDrag};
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
    if (before.rightDrag) {pan(dx,dy,true);draw();}
    else rotate(dx,dy);
  }
  pointers.set(event.pointerId, next);
  sky.dataset.dragging = '';
});
function endPointer(event) {
  if (orbitSketch) {
    finishSketch(event);
    return;
  }
  const wasRightDrag=pointers.get(event.pointerId)?.rightDrag;
  if (!pointers.delete(event.pointerId)) return;
  if (!pointers.size) delete sky.dataset.dragging;
  if (moved || wasRightDrag || event.type !== 'pointerup') return;
  const origin = sky.getBoundingClientRect();
  const point = {x:event.clientX-origin.left,y:event.clientY-origin.top};
  if (['stars','sky','earth','galaxy'].includes(viewMode)) {
    const hit=deepHits.reduce((nearest,mark)=>{
      const distance=Math.hypot(mark.x-point.x,mark.y-point.y);
      return distance<(nearest?.distance ?? 14) ? {distance,mark} : nearest;
    },null)?.mark;
    if (hit) {
      showDeepInfo(hit.entry);
      showObjectPopup(hit.entry,hit.x,hit.y);
      draw();
      return;
    }
  }
  const localHit=localMapVisible ? localStarMap.pick(point) : null;
  if (viewMode === 'stars') {
    const hit = stellarHits.map(mark=>({mark,distance:Math.hypot(mark.x-point.x,mark.y-point.y)}))
      .sort((a,b)=>a.distance-b.distance)[0];
    if (localHit && localHit.distance<(hit?.distance ?? Infinity)) showLocalStar(localHit.index,point);
    else if (hit?.distance<=15) {
      const item = hit.mark.entry;
      const caption = get('star-scene-note');
      caption.textContent = item.sun ? '太陽 · 原点' : starName(item.star)+' · 太陽から約 '
        +(item.star[2]*LIGHT_YEARS_PER_PC).toPrecision(4)+' 光年';
      caption.hidden = false;
      if (!item.sun) writeStarReadout(item.star);
    }
    return;
  }
  if (viewMode==='galaxy') {
    if (localHit) showLocalStar(localHit.index,point);
    else showSkyCatalogStar(point);
    return;
  }
  if (viewMode === 'sky') {
    const nearby = skyHits.map(mark=>({mark,distance:Math.hypot(mark.x-point.x,mark.y-point.y)}))
      .sort((a,b)=>a.distance-b.distance)[0];
    if (nearby?.distance<=15) {
      starSelection = nearby.mark.star;
      const star = catalogStars[starSelection];
      writeStarReadout(star);
      get('show-star').disabled = !star[2];
      const note = get('star-scene-note');
      note.textContent = starName(star)+(star[2] ? ' · 太陽から約 '+(star[2]*LIGHT_YEARS_PER_PC).toPrecision(4)+' 光年' : ' · 距離未収録');
      note.hidden = false;
      draw();
    }
    return;
  }
  const target = visible.map(mark=>({mark,distance:Math.hypot(mark.x-point.x,mark.y-point.y)}))
    .filter(candidate=>candidate.distance<=Math.max(candidate.mark.size+7,16))
    .sort((a,b)=>a.distance-b.distance||b.mark.depth-a.mark.depth)[0]?.mark;
  if (target?.moon) chooseMoon(target.moon);
  else if (target) selectBody(target.body);
  else if (!focus && !moonSystem) showSkyCatalogStar(point);
}
function showSkyCatalogStar(point) {
  if (!catalogSkyView || !localStars) return;
  const {axes,view,frame}=catalogSkyView;
  if (point.y<frame.top || point.y>=frame.bottom) return;
  const index=starInSky(solarStars.data.vectors,axes,view,point);
  showLocalStar(index,point);
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) sky.addEventListener(name, endPointer);
sky.addEventListener('wheel', event => {
  event.preventDefault();
  if (orbitSketch) return;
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
  if (orbitSketch) {
    if (event.key==='Escape') get('orbit-sketch-cancel').click();
    return;
  }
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
const sheetContent = get('sheet-content');
const sheetScroll = get('sheet-scroll');
const sheetNow = get('sheet-now');
const sheetSimulation = get('sheet-simulation');
const playbackSimulation = get('playback-simulation');
const sheetTabs = ['playback','environment','bodies','info','layers','search','calculation','other'].map(key=>({
  key,button:get('tab-'+key),panel:get('panel-'+key)
}));
let sheetOpen = false;
let activeSheetTab='playback';
let sheetFocusFrame;
let sheetStop;
let drag;
let contentTouch;
let suppressClick = false;

function writeSheetTime(element, milliseconds, timeOnly=false) {
  const local=new Date(milliseconds+JST).toISOString().slice(0,19);
  const label=local.replaceAll('-','/').replace('T',' ');
  const text=timeOnly ? local.slice(11) : label;
  if (element.dateTime===local+'+09:00') return;
  element.textContent=text;
  element.dateTime=local+'+09:00';
  element.title=label+' JST';
}

function selectSheetTab(active) {
  activeSheetTab=active.key;
  for (const tab of sheetTabs) {
    const selected=tab===active;
    tab.button.setAttribute('aria-selected',String(selected));
    tab.button.tabIndex=selected ? 0 : -1;
    tab.panel.hidden=!selected;
  }
  get('sheet-body-picker').hidden=active.key!=='bodies' && active.key!=='info';
  sheetScroll.scrollTop=0;
  active.button.scrollIntoView({block:'nearest',inline:'nearest'});
  if (active.key==='calculation') updateProcessing();
}

for (const [index,tab] of sheetTabs.entries()) {
  tab.button.addEventListener('click',()=>selectSheetTab(tab));
  tab.button.addEventListener('keydown',event=>{
    const last=sheetTabs.length-1;
    const next={ArrowRight:(index+1)%(last+1),ArrowLeft:(index+last)%(last+1),Home:0,End:last}[event.key];
    if (next===undefined) return;
    event.preventDefault();
    selectSheetTab(sheetTabs[next]);
    sheetTabs[next].button.focus({preventScroll:true});
  });
}

function clearSheetDrag() {
  drag = undefined;
  contentTouch = undefined;
  delete sheet.dataset.dragging;
  if (sheetStop===undefined) sheet.style.removeProperty('--sheet-stop');
  else sheet.style.setProperty('--sheet-stop',sheetStop+'px');
  sheetContent.hidden = !sheetOpen;
}

function setSheet(open, height) {
  sheetStop=open ? height : undefined;
  clearSheetDrag();
  sheetOpen = open;
  if (!open && (document.activeElement === sheetClose || sheetContent.contains(document.activeElement))) {
    handle.focus({preventScroll:true});
  }
  sheet.toggleAttribute('data-open',open);
  handle.setAttribute('aria-expanded',String(open));
  sheetClose.hidden = !open;
  writeSheetTime(sheetNow,Date.now());
  writeSheetTime(sheetSimulation,time);
  writeSheetTime(playbackSimulation,time,true);
  viewport.toggleAttribute('data-panel-open',open);
  sheetContent.inert = !open;
  sheetContent.hidden = !open;
  if (open && activeSheetTab==='calculation') updateProcessing();
}

function beginSheetDrag(id, y) {
  if (drag || wideScreen?.matches) return false;
  const min = sheetHeader.offsetHeight+1;
  const max = Math.max(min,Math.min(viewport.clientHeight*.84,750));
  const initial=sheet.getBoundingClientRect().height || sheet.offsetHeight;
  drag = {id,start:y,min,max,initial,height:initial,closing:!sheetOpen && initial>min+5};
  sheet.dataset.dragging = '';
  sheetContent.hidden = false;
  sheet.style.setProperty('--sheet-stop',initial+'px');
  return true;
}

function moveSheetDrag(id, y) {
  if (drag?.id !== id) return;
  drag.height = Math.min(drag.max,Math.max(drag.min,drag.initial+drag.start-y));
  sheet.style.setProperty('--sheet-stop',drag.height+'px');
}

function finishSheetDrag(id, y, complete) {
  if (drag?.id !== id) return;
  const delta = y-drag.start;
  const {min,max,height,closing}=drag;
  const hold=complete && (Math.abs(delta)>6 || closing);
  suppressClick = !complete || hold;
  clearSheetDrag();
  if (hold) {
    const visibleHeight=!sheetOpen && delta<0 ? Math.min(max,Math.max(height,min+100)) : height;
    const closeThreshold=delta>0 ? 19 : 7;
    setSheet(visibleHeight>min+closeThreshold,visibleHeight>=max-5 ? undefined : visibleHeight);
  }
}

handle.addEventListener('click', event => {
  if (!suppressClick || event.detail === 0) setSheet(!sheetOpen);
  suppressClick = false;
});
sheetClose.addEventListener('click',event=>{
  const swipeClick=suppressClick && event.detail>0;
  suppressClick=false;
  if (!swipeClick) setSheet(false);
});

let headerPointer;
sheetHeader.addEventListener('click',event=>{
  if (event.target.closest('#sheet-close,#sheet-handle')) return;
  if (!suppressClick) setSheet(!sheetOpen);
  suppressClick=false;
});
sheetHeader.addEventListener('pointerdown', event => {
  if (event.button !== 0 || headerPointer) return;
  suppressClick = false;
  const side = Boolean(wideScreen?.matches);
  if (!side && !beginSheetDrag(event.pointerId,event.clientY)) return;
  // Keep the original target so button clicks and the full drag both survive leaving the header.
  const captureTarget=event.target;
  headerPointer = {id:event.pointerId,x:event.clientX,y:event.clientY,side,axis:null,captureTarget};
  captureTarget.setPointerCapture?.(event.pointerId);
});
sheetHeader.addEventListener('pointermove', event => {
  if (headerPointer?.id !== event.pointerId) return;
  const {x,y,side} = headerPointer;
  const dx=event.clientX-x;
  const dy=event.clientY-y;
  if (!headerPointer.axis) {
    if (Math.max(Math.abs(dx),Math.abs(dy))<5) return;
    if (!side && Math.abs(dx)>Math.abs(dy)) return;
    headerPointer.axis=side && Math.abs(dx)>Math.abs(dy) ? 'x' : 'y';
  }
  if (!side) {
    moveSheetDrag(event.pointerId,event.clientY);
    return;
  }
  const closingDistance=headerPointer.axis==='x'?dx:dy;
  sheet.dataset.dragging='';
  sheet.style.setProperty('--sheet-shift',Math.max(0,Math.min(96,sheetOpen ? closingDistance : 34+closingDistance))+'px');
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) {
  sheetHeader.addEventListener(type,event=>{
    if (headerPointer?.id!==event.pointerId
      || type==='lostpointercapture' && event.target!==headerPointer.captureTarget) return;
    const {x,y,side,axis}=headerPointer;
    headerPointer=undefined;
    const complete=type==='pointerup';
    if (!side) {
      const wasClosing=drag?.closing;
      if (complete && axis) moveSheetDrag(event.pointerId,event.clientY);
      finishSheetDrag(event.pointerId,event.clientY,complete && Boolean(axis || wasClosing));
      if (complete && !axis && !wasClosing) suppressClick=false;
      return;
    }
    delete sheet.dataset.dragging;
    sheet.style.removeProperty('--sheet-shift');
    if (!axis) return;
    suppressClick=true;
    const distance=axis==='x'?event.clientX-x:event.clientY-y;
    if (complete && Math.abs(distance)>=18) setSheet(distance<0);
  });
}

sheetScroll.addEventListener('touchstart', event => {
  if (event.touches.length !== 1 || sheetScroll.scrollTop > 1
    || event.target.closest('input,select,textarea')) return;
  const touch = event.changedTouches[0];
  contentTouch = {id:touch.identifier,x:touch.clientX,y:touch.clientY};
},{passive:true});

for (const surface of [sheetScroll]) {
  surface.addEventListener('touchmove', event => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    if (!drag && contentTouch?.id === touch.identifier) {
      const dy = touch.clientY-contentTouch.y;
      const dx = Math.abs(touch.clientX-contentTouch.x);
      if (sheetScroll.scrollTop > 1 || dy < -7 || dx > 16 && dx > dy) contentTouch = undefined;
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
  const openKey=wideScreen?.matches?'ArrowLeft':'ArrowUp';
  const closeKey=wideScreen?.matches?'ArrowRight':'ArrowDown';
  if (event.key!==openKey && event.key!==closeKey) return;
  event.preventDefault();
  setSheet(event.key===openKey);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && sheetOpen) {
    setSheet(false);
    handle.focus({preventScroll:true});
  }
});

wideScreen?.addEventListener?.('change',()=>setSheet(sheetOpen));
setSheet(Boolean(wideScreen?.matches));
window.setInterval?.(()=>writeSheetTime(sheetNow,Date.now()),250);
window.addEventListener?.('pageshow',()=>writeSheetTime(sheetNow,Date.now()));

function revealSheetInput() {
  const input=document.activeElement;
  if (!sheetOpen || !input?.matches?.('input,textarea,select') || !sheetScroll.contains(input)) return;
  cancelAnimationFrame(sheetFocusFrame);
  sheetFocusFrame=requestAnimationFrame(()=>{
    if (document.activeElement!==input || !sheetOpen) return;
    const frame=sheetScroll.getBoundingClientRect();
    const field=input.getBoundingClientRect();
    if (field.bottom>frame.bottom-10) sheetScroll.scrollTop+=field.bottom-frame.bottom+10;
    else if (field.top<frame.top+10) sheetScroll.scrollTop+=field.top-frame.top-10;
  });
}
sheetScroll.addEventListener('focusin',revealSheetInput);

new ResizeObserver(([entry])=>{
  sky.style.setProperty('--sheet-height',entry.target.offsetHeight+'px');
}).observe(sheet);
function resizeGraphics() {
  const ratio = Math.min(window.devicePixelRatio || 1, extendedGraphics ? 3 : 2);
  for (const layer of [canvas,globeCanvas,effectsCanvas]) {
    layer.width = Math.round(width * ratio);
    layer.height = Math.round(height * ratio);
  }
  context.setTransform(ratio,0,0,ratio,0,0);
  effects.setTransform(ratio,0,0,ratio,0,0);
  update();
}
new ResizeObserver(([entry])=>{({width,height}=entry.contentRect);resizeGraphics()}).observe(sky);
const graphicsToggle=get('extended-graphics');
if(graphicsToggle){graphicsToggle.checked=extendedGraphics;graphicsToggle.addEventListener('change',()=>{extendedGraphics=graphicsToggle.checked;try{localStorage.setItem('atlas-extended-graphics',String(extendedGraphics))}catch{}if(width&&height)resizeGraphics()});}

function pinToViewport() {
  const screen = window.visualViewport;
  if (!screen?.width || !screen.height) return;
  for (const [name,value] of Object.entries({
    left:screen.offsetLeft,top:screen.offsetTop,width:screen.width,height:screen.height
  })) viewport.style.setProperty('--screen-'+name,value+'px');
  const layoutHeight=Math.max(window.innerHeight ?? 0,document.documentElement?.clientHeight ?? 0);
  viewport.toggleAttribute('data-keyboard',layoutHeight-screen.height>90);
  revealSheetInput();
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
selectBody(selected,false);
