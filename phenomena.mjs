import {AU_KM, physical, resolveOverlaps, schwarzschildRadius, startExperiment} from './dynamics.mjs';

const DAY_SECONDS = 86400;
const norm = vector => Math.hypot(...vector);
const add = (a,b) => a.map((x,i) => x+b[i]);
const sub = (a,b) => a.map((x,i) => x-b[i]);
const scale = (vector, factor) => vector.map(x => x*factor);
const unit = vector => scale(vector,1/norm(vector));
const dot = (a,b) => a.reduce((sum,value,i) => sum+value*b[i],0);
const toKmSec = auDay => auDay*AU_KM/DAY_SECONDS;

export const stellarNames = {
  'red-giant':'赤色巨星',
  'red-dwarf':'赤色矮星',
  'black-hole':'ブラックホール',
  'neutron-star':'中性子星'
};

export function scenario(bodies,time,kind,selectedId) {
  const state = startExperiment(bodies,time);
  const sun = state.bodies[0];
  state.scenario = kind;
  if (kind === 'impact') {
    const planet = state.bodies.find(body => body.id === selectedId && body.id !== 'sun') ?? state.bodies[3];
    const direction = unit(planet.p);
    planet.p = scale(direction,.103);
    planet.v = scale(direction,-.018);
    state.subject = planet.id;
    return state;
  }
  if (kind === 'flyby' || kind === 'swingby') {
    const jupiter = state.bodies.find(body => body.id === 'jupiter');
    const radial = unit(jupiter.p);
    const tangential = unit(sub(jupiter.v,scale(radial,dot(jupiter.v,radial))));
    const incoming = kind === 'swingby' ? radial : tangential;
    const side = kind === 'swingby' ? scale(tangential,-1) : radial;
    const offset = add(scale(incoming,-.043),scale(side,.0082));
    const probe = {
      id:'probe',mass:1e-21,radius:.005,active:true,
      p:add(jupiter.p,offset),v:add(jupiter.v,scale(incoming,8*DAY_SECONDS/AU_KM))
    };
    state.bodies.push(probe);
    state.encounter = {
      kind, initial:probe.v.slice(), min:norm(offset), startDistance:norm(offset), done:false
    };
    state.afterStep = monitorEncounter;
    return state;
  }
  if (kind === 'red-giant') {
    Object.assign(sun,{kind,mass:physical.sun.mass*.83,radius:AU_KM*1.055});
  } else if (kind === 'red-dwarf') {
    Object.assign(sun,{kind,mass:physical.sun.mass*.18,radius:physical.sun.radius*.23});
  } else if (kind === 'black-hole') {
    const mass = physical.sun.mass*6;
    Object.assign(sun,{kind,mass,radius:schwarzschildRadius(mass)});
    const planet = state.bodies.find(body => body.id === selectedId && body.id !== 'sun') ?? state.bodies[1];
    const direction = unit(planet.p);
    planet.p = scale(direction,.088);
    planet.v = scale(direction,-.014);
    state.subject = planet.id;
  } else if (kind === 'supernova') {
    const mass = physical.sun.mass*1.6;
    Object.assign(sun,{kind:'neutron-star',mass,radius:12});
    const ejecta = physical.sun.mass*12-mass;
    state.blast = {at:0,origin:[...sun.p],ejecta,speed:7000*DAY_SECONDS/AU_KM,hit:new Set()};
    state.events.push({type:'supernova',at:0,place:[...sun.p]});
    state.afterStep = propagateBlast;
  } else {
    return null;
  }
  resolveOverlaps(state,0);
  return state;
}

function monitorEncounter(state) {
  const data = state.encounter;
  if (data.done) return;
  const probe = state.bodies.find(body => body.id === 'probe');
  const jupiter = state.bodies.find(body => body.id === 'jupiter');
  if (!probe.active || !jupiter.active) return;
  const separation = norm(sub(probe.p,jupiter.p));
  if (separation < data.min) data.min = separation;
  if (separation < data.startDistance || data.min > data.startDistance*.8) return;
  data.done = true;
  const sun = state.bodies[0];
  const before = data.initial, after = sub(probe.v,sun.v);
  const turn = Math.acos(Math.min(1,Math.max(-1,dot(unit(before),unit(after)))))*180/Math.PI;
  state.events.push({
    type:'flyby',at:state.elapsed,place:[...probe.p],kind:data.kind,
    closestKm:data.min*AU_KM,turn,deltaV:toKmSec(norm(after)-norm(before))
  });
}

function propagateBlast(state) {
  const shell = state.blast;
  const front = (state.elapsed-shell.at)*shell.speed;
  for (const body of state.bodies) {
    if (body.id === 'sun' || !body.active || shell.hit.has(body.id)) continue;
    const relative = sub(body.p,shell.origin);
    const distance = norm(relative);
    if (distance > front || distance === 0) continue;
    shell.hit.add(body.id);
    const fraction = Math.min(.5,(body.radius/(2*distance*AU_KM))**2);
    const intercepted = shell.ejecta*fraction;
    // Idealized radial impulse with 25% momentum transfer to the target.
    const change = .25*shell.speed*intercepted/(body.mass+intercepted);
    body.v = add(body.v,scale(unit(relative),change));
    state.events.push({type:'blast-hit',at:state.elapsed,place:[...body.p],subject:body.id,deltaV:toKmSec(change)});
  }
}
