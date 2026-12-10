import {applyGasDrag,modelIssue,PHYSICAL_CONSTANTS} from './environment.mjs?v=newton-warning1';
import {advanceTracers} from './tracers.mjs?v=observations1';
import {DAY, MIN, MAX, LONG_MAX, elements, position} from './orbits.mjs?v=observations1';
import {planetState} from './ephemeris.mjs?v=2';
import {detectFlybys, evolveStar, schwarzschildRadius, startStellarClock, stellarMassChanged} from './phenomena.mjs?v=constants1';

export {schwarzschildRadius};

export const AU_KM = 149597870.7;
export const LIMITS = {minMass:1e-24,mass:1.8e10,minRadius:.001,radius:6.75e11,velocityFactor:750};
export const G = PHYSICAL_CONSTANTS.gravity * 1e24 * 86400 ** 2 / (AU_KM * 1000) ** 3;
export const gravityOf = constants => G*((constants?.gravity ?? PHYSICAL_CONSTANTS.gravity)/PHYSICAL_CONSTANTS.gravity);
export const physical = {
  sun: {mass:1988409.87, radius:695700},
  mercury: {mass:.330103, radius:2439.4},
  venus: {mass:4.86731, radius:6051.8},
  earth: {mass:5.97217, radius:6371.0084},
  mars: {mass:.641691, radius:3389.50},
  jupiter: {mass:1898.125, radius:69911},
  saturn: {mass:568.317, radius:58232},
  uranus: {mass:86.8099, radius:25362},
  neptune: {mass:102.4092, radius:24622}
};

const magnitude = vector => Math.hypot(...vector);
const difference = (a, b) => a.map((value, axis) => value - b[axis]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function startExperiment(bodies, time) {
  const longRange=time>MAX;
  const early = Math.max(longRange ? MAX+1 : MIN,time-.02*DAY);
  const late = Math.min(longRange ? LONG_MAX : MAX,time+.02*DAY);
  const duration = (late - early) / DAY;
  return {
    time, elapsed:0, events:[], debris:[], encounters:new Map(), stellar:startStellarClock(),
    bodies:bodies.map(body => {
      const props = physical[body.id];
      if (body.id === 'sun') return {id:body.id, ...props, p:[0,0,0], v:[0,0,0], active:true};
      const ephemeris=planetState(body.id,time);
      if (ephemeris) return {id:body.id,...props,...ephemeris,active:true};
      const previous = position(elements(body,early,longRange));
      const next = position(elements(body,late,longRange));
      return {
        id:body.id, ...props, p:position(elements(body, time)),
        v:difference(next, previous).map(value => value / duration), active:true
      };
    })
  };
}

function contactDistance(a, b) {
  const blackHole = a.kind === 'black-hole' ? a : b.kind === 'black-hole' ? b : null;
  if (!blackHole) return (a.radius + b.radius) / AU_KM;
  const other = blackHole === a ? b : a;
  if (other.kind==='black-hole') return (a.radius+b.radius)/AU_KM;
  const tidal = other.radius * Math.cbrt(2 * blackHole.mass / other.mass);
  return Math.max(blackHole.radius + other.radius, tidal) / AU_KM;
}

function displace(a,b,normal,separation,center=a.p.map((value,i) => (value*a.mass+b.p[i]*b.mass)/(a.mass+b.mass))) {
  const mass = a.mass+b.mass;
  a.p = center.map((value,i) => value+normal[i]*separation*b.mass/mass);
  b.p = center.map((value,i) => value-normal[i]*separation*a.mass/mass);
}

function addDebris(state,center,velocity,impactDirection,mass,radius,speed,at) {
  if (!state.debris) return;
  const count = 12;
  const previous = state.debris.slice(Math.max(0,state.debris.length+count-96));
  state.debris = previous;
  for (let i=0;i<count/2;i++) {
    const phi = i*2.3999632297;
    const z = 1-(i+.5)/(count/2)*2;
    const transverse = Math.sqrt(1-z*z);
    const relative = [Math.cos(phi)*transverse,Math.sin(phi)*transverse,z];
    const biased = relative.map((value,k) => value+impactDirection[k]*.35);
    const direction = biased.map(value => value/magnitude(biased));
    const launch = speed*(.72+.23*i/(count/2));
    for (const sign of [-1,1]) {
      state.debris.push({
        p:center.map((value,k) => value+direction[k]*radius*1.12*sign),
        v:velocity.map((value,k) => value+direction[k]*launch*sign),
        mass:mass/count,born:at
      });
    }
  }
}

function interact(state,a,b,at,normal,forceContact=false) {
  const totalMass = a.mass+b.mass;
  const relative = difference(a.v,b.v);
  const speed = magnitude(relative);
  const closing = -dot(relative,normal);
  const cosine = speed ? Math.max(0,closing/speed) : 1;
  const angle = Math.acos(Math.min(1,cosine))*180/Math.PI;
  const radius = Math.cbrt(a.radius**3+b.radius**3);
  const radiusAu = radius/AU_KM;
  const g=gravityOf(state.environment?.constants);
  const binding = .6*g*totalMass/radiusAu;
  const reduced = a.mass*b.mass/totalMass;
  const specific = .5*(reduced/totalMass)*speed**2;
  const contact = contactDistance(a,b);
  const escape = Math.sqrt(2*g*totalMass/contact);
  const central = a.id === 'sun' || b.id === 'sun';
  const blackHole = a.kind === 'black-hole' && b.kind === 'black-hole' ? (a.mass>=b.mass ? a : b)
    : a.kind === 'black-hole' ? a : b.kind === 'black-hole' ? b : null;
  if (blackHole) {
    const other=blackHole===a?b:a;
    if (other.kind!=='black-hole' && blackHole.radius<other.radius && blackHole.mass*2<other.mass) {
      // The tidal estimate lies inside the extended body, where the point-mass exterior model fails.
      state.lastIssue='compact-interior';
      return;
    }
  }
  const tidal=Boolean(blackHole && [a,b].some(body=>body.kind!=='black-hole') && contact*AU_KM>(a.radius+b.radius)*(1+1e-10));
  const place = a.p.map((value,i) => (value*b.radius+b.p[i]*a.radius)/(a.radius+b.radius));
  const speedKm = speed*AU_KM/86400;
  const impact = {at,place,speedKm,angle,energy:specific*(AU_KM*1000/86400)**2,
    normal,incident: speed ? relative.map(value=>value/speed) : normal.map(value=>-value),
    participants:[a,b].map(body=>({id:body.id,p:[...body.p],radius:body.radius,kind:body.kind}))};

  if (!central && !blackHole && !forceContact && closing > 0 && angle > 55 && speed > 1.12*escape) {
    const impulse = 1.28*closing*reduced;
    for (let i=0;i<3;i++) {
      a.v[i] += impulse*normal[i]/a.mass;
      b.v[i] -= impulse*normal[i]/b.mass;
    }
    displace(a,b,normal,contact*1.000001);
    state.events.push({...impact,type:'hit-run',subject:a.id,target:b.id});
    return;
  }

  const survivor = blackHole ?? (a.id === 'sun' || (b.id !== 'sun' && a.mass >= b.mass) ? a : b);
  const removed = survivor === a ? b : a;
  const center = a.p.map((value,i) => (value*a.mass+b.p[i]*b.mass)/totalMass);
  const velocity = a.v.map((value,i) => (value*a.mass+b.v[i]*b.mass)/totalMass);
  const ratio = specific*(.25+.75*cosine*cosine)/binding;
  const ejected = central || blackHole || ratio < .28 ? 0 : Math.min(.90,(ratio-.28)*.43);
  const oldMass = survivor.mass;
  survivor.p = center;
  survivor.v = velocity;
  survivor.mass = totalMass*(1-ejected);
  survivor.rotationUnknown = true;
  if (blackHole) survivor.radius = schwarzschildRadius(survivor.mass,state.environment?.constants);
  else if (central) survivor.radius *= Math.cbrt(survivor.mass/oldMass);
  else survivor.radius = radius*Math.cbrt(1-ejected);
  if (survivor.id === 'sun') stellarMassChanged(state,oldMass);
  removed.active = false;
  if (removed.id==='sun' && state.stellar) state.stellar.finished=true;
  removed.mergedInto = survivor.id;
  removed.outcome = ejected ? 'fragmentation' : blackHole ? 'capture' : 'collision';
  if (ejected) addDebris(state,center,velocity,normal,totalMass*ejected,radiusAu,Math.min(speed*.45,escape*1.3),at);
  state.events.push({
    ...impact, type:removed.outcome, survivor:survivor.id, removed:removed.id,
    tidal,
    ejecta:totalMass*ejected, boundFraction:1-ejected
  });
}

function separationNormal(a,b) {
  const relative = difference(a.p,b.p);
  const length = magnitude(relative);
  return length > 0 ? relative.map(value => value/length) : [1,0,0];
}

export function resolveOverlaps(state,at) {
  let changed;
  do {
    changed = false;
    const active = state.bodies.filter(body => body.active);
    for (const [i,a] of active.entries()) {
      if (!a.active) continue;
      for (const b of active.slice(i+1)) {
        if (!b.active || magnitude(difference(a.p,b.p)) > contactDistance(a,b)) continue;
        interact(state,a,b,at,separationNormal(a,b),true);
        if (state.lastIssue) return;
        changed = true;
        break;
      }
    }
  } while (changed);
}

export function applyProperties(state, id, {mass, radius, velocityFactor}) {
  const body = state.bodies.find(entry => entry.id === id && entry.active);
  if (!body || !Number.isFinite(mass) || mass < LIMITS.minMass || mass > LIMITS.mass
    || !Number.isFinite(radius) || radius < LIMITS.minRadius || radius > LIMITS.radius
    || !Number.isFinite(velocityFactor) || velocityFactor < 0 || velocityFactor > LIMITS.velocityFactor) return false;
  const sun = state.bodies[0];
  const oldMass = body.mass;
  body.mass = mass;
  body.radius = body.kind === 'black-hole' ? schwarzschildRadius(mass,state.environment?.constants) : radius;
  body.v = body.v.map((value, axis) => {
    const frame = body === sun ? 0 : sun.v[axis];
    return frame + (value - frame) * velocityFactor;
  });
  if (mass>1.8e8 || radius>6.75e9 || velocityFactor>7.5) state.extremeProperties=true;
  if (body.id === 'sun') stellarMassChanged(state,oldMass);
  return true;
}

function forces(bodies, remaining, g, chooseStep=true) {
  const vectors = bodies.map(() => [0,0,0]);
  let step = Math.min(.5, remaining);
  for (let i=0; i<bodies.length; i++) {
    const a=bodies[i], ai=vectors[i];
    for (let j=i+1; j<bodies.length; j++) {
      const b=bodies[j], aj=vectors[j];
      const dx=b.p[0]-a.p[0], dy=b.p[1]-a.p[1], dz=b.p[2]-a.p[2];
      const squared=Math.max(1e-24,dx*dx+dy*dy+dz*dz);
      const distance=Math.sqrt(squared);
      const cube=squared*distance;
      const pullA=g*b.mass/cube, pullB=g*a.mass/cube;
      ai[0]+=pullA*dx; ai[1]+=pullA*dy; ai[2]+=pullA*dz;
      aj[0]-=pullB*dx; aj[1]-=pullB*dy; aj[2]-=pullB*dz;
      if (!chooseStep) continue;
      const dvx=b.v[0]-a.v[0], dvy=b.v[1]-a.v[1], dvz=b.v[2]-a.v[2];
      const relativeSpeed=Math.sqrt(dvx*dvx+dvy*dvy+dvz*dvz);
      const dynamicalTime=Math.sqrt(cube/(g*(a.mass+b.mass)));
      const travelTime=distance/relativeSpeed;
      step=Math.min(step,Math.max(1e-7,.025*Math.min(dynamicalTime,travelTime)));
    }
  }
  return {vectors,step};
}

function refreshHorizons(state) {
  const constants=state.environment?.constants;
  for (const body of state.bodies) {
    if (body.active && body.kind==='black-hole') body.radius=schwarzschildRadius(body.mass,constants);
  }
}

export function sweptContact(relative, travel, radius) {
  const c = dot(relative, relative) - radius ** 2;
  if (c <= 0) return 0;
  const a = dot(travel, travel), b = dot(relative, travel);
  const discriminant = b * b - a * c;
  if (a === 0 || b >= 0 || discriminant < 0) return null;
  const fraction = c / (-b + Math.sqrt(discriminant));
  return fraction <= 1 ? fraction : null;
}

function firstContact(bodies,step) {
  let nearest;
  for (let i=0;i<bodies.length;i++) {
    for (let j=i+1;j<bodies.length;j++) {
      const a = bodies[i], b = bodies[j];
      if (!a.active || !b.active) continue;
      const travel = difference(a.v,b.v).map(value => value*step);
      const fraction = sweptContact(difference(a.p,b.p),travel,contactDistance(a,b));
      if (fraction !== null && (!nearest || fraction < nearest.fraction)) nearest = {a,b,fraction};
    }
  }
  return nearest;
}

function drift(state,bodies,step) {
  let elapsed = 0;
  let events = 0;
  while (step-elapsed > 1e-12) {
    const available = step-elapsed;
    const contact = events < 2*bodies.length ? firstContact(bodies,available) : undefined;
    const interval = contact ? available*contact.fraction : available;
    for (const body of bodies) {
      if (body.active) body.p = body.p.map((value,axis) => value+body.v[axis]*interval);
    }
    elapsed += interval;
    if (contact) {
      const {a,b} = contact;
      interact(state,a,b,state.elapsed+elapsed,separationNormal(a,b));
      if (state.lastIssue) return;
      events++;
    }
  }
  resolveOverlaps(state,state.elapsed+step);
}

function traceDebris(state,active,step,g) {
  if (!state.debris?.length) return;
  const tracked = [];
  for (const piece of state.debris) {
    if (state.elapsed-piece.born > 180) continue;
    const force = [0,0,0];
    let intercepted = false;
    for (const body of active) {
      const delta = difference(body.p,piece.p);
      const distance = magnitude(delta);
      if (distance <= body.radius/AU_KM) {
        intercepted = true;
        break;
      }
      const pull = g*body.mass/distance**3;
      for (let i=0;i<3;i++) force[i] += delta[i]*pull;
    }
    if (intercepted) continue;
    piece.v = piece.v.map((value,i) => value+force[i]*step);
    piece.p = piece.p.map((value,i) => value+piece.v[i]*step);
    if (piece.p.every(Number.isFinite)) tracked.push(piece);
  }
  state.debris = tracked;
}

export function advance(state, days, stepLimit = 160, deadline = Infinity) {
  const g=gravityOf(state.environment?.constants);
  let remaining = days;
  state.lastSteps = 0;
  state.lastStepDays = undefined;
  state.lastIssue = modelIssue(state);
  if (state.lastIssue) return 0;
  if (remaining > 1e-10) {
    refreshHorizons(state);
    evolveStar(state);
    resolveOverlaps(state,state.elapsed);
    if (state.lastIssue) return 0;
  }
  for (let i=0; i<stepLimit && remaining>1e-10; i++) {
    if (i>0 && performance.now()>=deadline) break;
    const active = state.bodies.filter(body => body.active);
    state.lastSteps++;
    const starts = state.tracers && new Map(active.map(body=>[body.id,[...body.p]]));
    const {vectors,step} = forces(active, state.blast && state.elapsed-state.blast.at<14 ? Math.min(.075,remaining) : remaining,g);
    state.lastStepDays = step;
    for (const [j, body] of active.entries()) body.v = body.v.map((value,k) => value + vectors[j][k]*step*.5);
    const density=state.environment?.density;
    if (density) {
      const center=active.find(body=>body.id==='sun');
      const gasVelocity=center?.v ?? [0,0,0];
      for (const body of active) if (body!==center) applyGasDrag(body,gasVelocity,density,step);
    }
    drift(state, active, step);
    if (state.lastIssue) break;
    const survivors = active.filter(body => body.active);
    const after = forces(survivors, step,g,false).vectors;
    for (const [j, body] of survivors.entries()) body.v = body.v.map((value,k) => value + after[j][k]*step*.5);
    state.lastIssue=modelIssue(state);
    if (state.lastIssue) break;
    if (starts) {
      const primary = survivors.map(body=>({...body,start:starts.get(body.id),end:body.p}));
      advanceTracers(state.tracers.active,primary,step,g,AU_KM);
    }
    state.elapsed += step;
    traceDebris(state,survivors,step,g);
    evolveStar(state);
    resolveOverlaps(state,state.elapsed);
    if (state.lastIssue) break;
    detectFlybys(state,g);
    remaining -= step;
    state.lastIssue=modelIssue(state);
    if (state.lastIssue) break;
  }
  return days - remaining;
}

export function instantaneous(body, sun,g=G) {
  const p = difference(body.p, sun.p), v = difference(body.v, sun.v);
  const distance = magnitude(p), speed = magnitude(v);
  if (body === sun || distance === 0) return {p, distance, speed, axis:null, eccentricity:null};
  const mu = g * (sun.mass + body.mass);
  const inverseAxis = 2 / distance - speed ** 2 / mu;
  const eccentricity = magnitude(p.map((value, i) => {
    return (speed ** 2 / mu - 1 / distance) * value - dot(p, v) / mu * v[i];
  }));
  return {p, distance, speed, axis:Math.abs(inverseAxis) > 1e-12 ? 1/inverseAxis : null, eccentricity};
}

export function orbitEllipse(body,primary,g=G) {
  const relative = instantaneous(body,primary,g);
  const {axis,eccentricity,p,distance} = relative;
  if (!(axis>0 && eccentricity<1 && distance>0)) return null;
  const v = difference(body.v,primary.v);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const h = cross(p,v);
  const normalLength = magnitude(h);
  if (!normalLength) return null;
  const mu = g*(primary.mass+body.mass);
  const ex = cross(v,h).map((x,i)=>x/mu-p[i]/distance);
  const unit = eccentricity>1e-7 ? ex.map(x=>x/eccentricity) : p.map(x=>x/distance);
  const side = cross(h.map(x=>x/normalLength),unit);
  return {
    center:primary.p.map((x,i)=>x-axis*ex[i]),
    major:unit.map(x=>x*axis),
    minor:side.map(x=>x*axis*Math.sqrt(1-eccentricity**2))
  };
}

// Internal Newtonian orbital energy in the barycentric frame (no spin, gas or ejecta).
export function mechanicalEnergy(bodies,g=G) {
  const active=bodies.filter(body=>body.active);
  const mass=active.reduce((sum,body)=>sum+body.mass,0);
  const mean=[0,1,2].map(i=>active.reduce((sum,body)=>sum+body.mass*body.v[i],0)/mass);
  let energy=0;
  for (let i=0;i<active.length;i++) {
    const a=active[i];
    const relative=difference(a.v,mean);
    energy+=.5*a.mass*dot(relative,relative);
    for (let j=i+1;j<active.length;j++) {
      const b=active[j];
      const r=magnitude(difference(a.p,b.p));
      if (!(r>0)) return null;
      energy-=g*a.mass*b.mass/r;
    }
  }
  const unit=1e24*(AU_KM*1000/86400)**2;
  return energy*unit;
}
