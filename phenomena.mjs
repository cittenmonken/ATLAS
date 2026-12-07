import {PHYSICAL_CONSTANTS} from './environment.mjs?v=constants1';
const AU_KM = 149597870.7;
const DAY_SECONDS = 86400;
const YEAR_DAYS = 365.25;
const SOLAR_RADIUS = 695700;
const SOLAR_MASS = 1988409.87;

const norm = vector => Math.hypot(...vector);
const sub = (a,b) => a.map((x,i) => x-b[i]);
const scale = (vector,factor) => vector.map(x => x*factor);
const dot = (a,b) => a.reduce((sum,x,i) => sum+x*b[i],0);
const clamp = (x,min,max) => Math.max(min,Math.min(max,x));

export const schwarzschildRadius = (mass,constants=PHYSICAL_CONSTANTS) =>
  2*constants.gravity*mass*1e24/constants.lightSpeed**2/1000;

export const stellarNames = {
  'expanded-star':'膨張した恒星',
  'red-giant':'赤色巨星',
  'red-supergiant':'赤色超巨星',
  'red-dwarf':'赤色矮星',
  'substellar':'低質量天体',
  'white-dwarf':'白色矮星',
  'black-hole':'ブラックホール',
  'neutron-star':'中性子星'
};

const lifetimes = [[.075,2e12],[.5,6e10],[1,1e10],[2,1.3e9],[8,4e7],[20,8e6],[60,3.8e6]];
const remnantKinds = new Set(['white-dwarf','neutron-star','black-hole']);

function lifetime(solarMasses) {
  if (solarMasses < .075) return Infinity;
  const i = lifetimes.findIndex(([mass]) => mass >= solarMasses);
  if (i === 0) return lifetimes[0][1]*YEAR_DAYS;
  const [m0,t0] = lifetimes[i < 0 ? lifetimes.length-2 : i-1];
  const [m1,t1] = lifetimes[i < 0 ? lifetimes.length-1 : i];
  const part = Math.log(solarMasses/m0)/Math.log(m1/m0);
  return t0*(t1/t0)**part*YEAR_DAYS;
}

export function stellarTimeLeft(state) {
  const clock = state.stellar;
  if (!clock || clock.finished || !Number.isFinite(clock.remaining)) return null;
  return Math.max(0,clock.remaining-(state.elapsed-clock.at));
}

export function stellarMassChanged(state, previousMass) {
  const clock = state.stellar;
  if (!clock || clock.finished) return;
  const sun = state.bodies.find(body => body.id === 'sun' && body.active);
  if (!sun || sun.mass === previousMass) return;
  const oldDuration = clock.lifetime;
  const fractionLeft = Number.isFinite(oldDuration) ? clamp(stellarTimeLeft(state)/oldDuration,0,1) : 1;
  clock.lifetime = lifetime(sun.mass/SOLAR_MASS);
  clock.remaining = Number.isFinite(clock.lifetime) ? fractionLeft*clock.lifetime : Infinity;
  clock.at = state.elapsed;
  clock.initialMass = sun.mass;
}

export function startStellarClock() {
  const span = lifetime(1);
  return {at:0,remaining:span*.543,lifetime:span,initialMass:SOLAR_MASS,finished:false};
}

export function setLateStellarAge(state) {
  const left = stellarTimeLeft(state);
  if (left === null || left <= 30) return false;
  state.stellar.at = state.elapsed;
  state.stellar.remaining = 30;
  return true;
}

function stellarEvent(state,sun,type,metadata={}) {
  state.events.push({type,at:state.elapsed,subject:sun.id,place:[...sun.p],kind:sun.kind,radiusAfter:sun.radius,massAfter:sun.mass,...metadata});
}

function propagateBlast(state) {
  const shell = state.blast;
  if (!shell) return;
  const front = (state.elapsed-shell.at)*shell.speed;
  for (const body of state.bodies) {
    if (body.id === 'sun' || !body.active || shell.hit.has(body.id)) continue;
    const relative = sub(body.p,shell.origin);
    const distance = norm(relative);
    if (distance > front || distance === 0) continue;
    shell.hit.add(body.id);
    const intercepted = shell.ejecta*Math.min(.5,(body.radius/(2*distance*AU_KM))**2);
    const change = .25*shell.speed*intercepted/(body.mass+intercepted);
    body.v = body.v.map((v,i) => v+relative[i]/distance*change);
    state.events.push({type:'blast-hit',at:state.elapsed,place:[...body.p],subject:body.id,deltaV:change*AU_KM/DAY_SECONDS});
  }
}

export function evolveStar(state) {
  propagateBlast(state);
  const clock = state.stellar;
  const sun = state.bodies.find(body => body.id === 'sun' && body.active);
  if (!clock || !sun) return;
  const constants=state.environment?.constants;
  if (sun.kind==='black-hole') sun.radius=schwarzschildRadius(sun.mass,constants);
  if (remnantKinds.has(sun.kind)) return;
  const before = {kindBefore:sun.kind,radiusBefore:sun.radius,massBefore:sun.mass};
  const m = clock.initialMass/SOLAR_MASS;
  const horizon = schwarzschildRadius(sun.mass,constants);
  if (sun.radius <= horizon) {
    sun.kind = 'black-hole';
    sun.radius = horizon;
    clock.finished = true;
    stellarEvent(state,sun,'collapse',before);
    return;
  }

  const left = stellarTimeLeft(state);
  const fraction = left === null ? 1 : left/clock.lifetime;
  const canExpand = m >= .35;
  const late = canExpand && fraction < .08;
  const next = late ? m >= 8 ? 'red-supergiant' : 'red-giant'
    : m < .075 ? 'substellar' : m < .5 ? 'red-dwarf' : sun.radius > 10*SOLAR_RADIUS ? 'expanded-star' : undefined;
  if (late) {
    const progress = clamp(1-fraction/.08,0,1);
    const outerRadius = (m >= 8 ? Math.min(850,115+18*m) : Math.min(250,145*m**.52))*SOLAR_RADIUS;
    sun.radius = Math.max(sun.radius,outerRadius*progress**2);
  }
  sun.kind = next;
  if (before.kindBefore !== next && (late || next === 'red-dwarf' || next === 'expanded-star')) {
    stellarEvent(state,sun,'stellar-stage',before);
  }
  if (left !== 0) return;

  clock.finished = true;
  if (m < 8) {
    const finalMass = clamp(.109*m+.394,.15,1.35)*SOLAR_MASS;
    sun.mass = Math.min(finalMass,m*.93)*Math.min(1,sun.mass/clock.initialMass);
    sun.radius = 8500*(sun.mass/(.6*SOLAR_MASS))**(-1/3);
    sun.kind = 'white-dwarf';
    stellarEvent(state,sun,'envelope',before);
  } else if (m >= 25) {
    sun.mass *= .86;
    sun.kind = 'black-hole';
    sun.radius = schwarzschildRadius(sun.mass,constants);
    stellarEvent(state,sun,'collapse',before);
  } else {
    const remnantMass = clamp(1.35+.026*(m-8),1.35,1.85)*SOLAR_MASS;
    const ejecta = sun.mass-remnantMass;
    sun.mass = remnantMass;
    sun.radius = 12;
    sun.kind = 'neutron-star';
    state.blast = {at:state.elapsed,origin:[...sun.p],ejecta,speed:7000*DAY_SECONDS/AU_KM,hit:new Set()};
    stellarEvent(state,sun,'supernova',{...before,ejecta});
  }
}

export function detectFlybys(state, G) {
  const sun = state.bodies.find(body => body.id === 'sun' && body.active);
  if (!sun || !state.encounters) return;
  const planets = state.bodies.filter(body => body.active && body !== sun);
  for (const [i,a] of planets.entries()) {
    for (const b of planets.slice(i+1)) {
      const key = a.id+'|'+b.id;
      const target = a.mass >= b.mass ? a : b;
      const guest = target === a ? b : a;
      const relative = sub(guest.p,target.p), velocity = sub(guest.v,target.v);
      const distance = norm(relative);
      const approach = dot(relative,velocity) < 0;
      let encounter = state.encounters.get(key);
      if (encounter) {
        encounter.minimum = Math.min(encounter.minimum,distance);
        if (approach || distance < encounter.entry) continue;
        state.encounters.delete(key);
        if (encounter.minimum > encounter.entry*.78) continue;
        const incoming = encounter.velocity;
        const outgoing = sub(guest.v,sun.v);
        const angle = Math.acos(clamp(dot(incoming,outgoing)/(norm(incoming)*norm(outgoing)),-1,1))*180/Math.PI;
        if (angle < 2) continue;
        state.events.push({
          type:'flyby',at:state.elapsed,place:[...guest.p],subject:guest.id,target:target.id,
          closestKm:encounter.minimum*AU_KM,turn:angle,
          deltaV:(norm(outgoing)-norm(incoming))*AU_KM/DAY_SECONDS
        });
      } else {
        const threshold = .65*norm(sub(target.p,sun.p))*Math.cbrt(target.mass/(3*sun.mass));
        const unbound = norm(velocity)**2 > 2*G*(target.mass+guest.mass)/distance;
        if (distance < threshold && approach && unbound) {
          encounter = {entry:distance,minimum:distance,velocity:sub(guest.v,sun.v)};
          state.encounters.set(key,encounter);
        }
      }
    }
  }
}
