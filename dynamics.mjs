import {DAY, MIN, MAX, elements, position} from './orbits.mjs';

export const AU_KM = 149597870.7;
export const G = 6.67430e-11 * 1e24 * 86400 ** 2 / (AU_KM * 1000) ** 3;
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
  const early = Math.max(MIN, time - .02 * DAY), late = Math.min(MAX, time + .02 * DAY);
  const duration = (late - early) / DAY;
  return {
    time, elapsed:0, events:[],
    bodies:bodies.map(body => {
      const props = physical[body.id];
      if (body.id === 'sun') return {id:body.id, ...props, p:[0,0,0], v:[0,0,0], active:true};
      const previous = position(elements(body, early));
      const next = position(elements(body, late));
      return {
        id:body.id, ...props, p:position(elements(body, time)),
        v:difference(next, previous).map(value => value / duration), active:true
      };
    })
  };
}

export const schwarzschildRadius = mass => 2 * 6.67430e-11 * mass * 1e24 / 299792458 ** 2 / 1000;

function contactDistance(a, b) {
  const blackHole = a.kind === 'black-hole' ? a : b.kind === 'black-hole' ? b : null;
  if (!blackHole) return (a.radius + b.radius) / AU_KM;
  const other = blackHole === a ? b : a;
  const tidal = other.radius * Math.cbrt(2 * blackHole.mass / other.mass);
  const capture = other.id === 'probe' ? blackHole.radius + other.radius : tidal;
  return Math.max(blackHole.radius + other.radius, capture) / AU_KM;
}

function merge(state, a, b, at, place) {
  const survivor = a.id === 'sun' || (b.id !== 'sun' && a.mass >= b.mass) ? a : b;
  const removed = survivor === a ? b : a;
  const mass = a.mass + b.mass;
  for (let axis = 0; axis < 3; axis++) {
    survivor.p[axis] = (a.p[axis] * a.mass + b.p[axis] * b.mass) / mass;
    survivor.v[axis] = (a.v[axis] * a.mass + b.v[axis] * b.mass) / mass;
  }
  survivor.radius = survivor.kind === 'black-hole' ? schwarzschildRadius(mass) : Math.cbrt(a.radius ** 3 + b.radius ** 3);
  survivor.mass = mass;
  removed.active = false;
  removed.mergedInto = survivor.id;
  state.events.push({type:survivor.kind === 'black-hole' ? 'capture' : 'collision', at, survivor:survivor.id, removed:removed.id, place});
}

export function resolveOverlaps(state, at) {
  // Expand the merged sphere before testing for any further contacts.
  let changed;
  do {
    changed = false;
    const active = state.bodies.filter(body => body.active);
    for (const [i, a] of active.entries()) {
      if (!a.active) continue;
      for (const b of active.slice(i+1)) {
        if (!b.active || magnitude(difference(a.p, b.p)) > contactDistance(a,b)) continue;
        const place = a.p.map((value, axis) => (value + b.p[axis]) / 2);
        merge(state, a, b, at, place);
        changed = true;
        break;
      }
    }
  } while (changed);
}

export function applyProperties(state, id, {mass, radius, velocityFactor}) {
  const body = state.bodies.find(entry => entry.id === id && entry.active);
  if (!body || !Number.isFinite(mass) || mass <= 0 || mass > 2e7
    || !Number.isFinite(radius) || radius < 1 || radius > 4.5e9
    || !Number.isFinite(velocityFactor) || velocityFactor < 0 || velocityFactor > 5) return false;
  const sun = state.bodies[0];
  body.mass = mass;
  body.radius = body.kind === 'black-hole' ? schwarzschildRadius(mass) : radius;
  body.v = body.v.map((value, axis) => {
    const frame = body === sun ? 0 : sun.v[axis];
    return frame + (value - frame) * velocityFactor;
  });
  resolveOverlaps(state, state.elapsed);
  return true;
}

function forces(bodies, remaining) {
  const vectors = bodies.map(() => [0,0,0]);
  let step = Math.min(.5, remaining);
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      const delta = difference(b.p, a.p);
      const distance = Math.max(1e-12, magnitude(delta));
      const factor = G / (distance ** 3);
      for (let k = 0; k < 3; k++) {
        vectors[i][k] += factor * b.mass * delta[k];
        vectors[j][k] -= factor * a.mass * delta[k];
      }
      const speed = magnitude(difference(a.v, b.v));
      const dynamicalTime = Math.sqrt(distance ** 3 / (G * (a.mass + b.mass)));
      const travelTime = speed > 0 ? distance / speed : Infinity;
      step = Math.min(step, Math.max(1e-7, .08 * Math.min(dynamicalTime, travelTime)));
    }
  }
  return {vectors, step};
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

function drift(state, bodies, step) {
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      const travel = difference(a.v, b.v).map(value => value * step);
      const fraction = sweptContact(difference(a.p, b.p), travel, contactDistance(a,b));
      if (fraction === null) continue;
      const place = a.p.map((value, axis) => {
        const first = value + a.v[axis] * step * fraction;
        const second = b.p[axis] + b.v[axis] * step * fraction;
        return (first * b.radius + second * a.radius) / (a.radius + b.radius);
      });
      contacts.push({a,b,fraction,place});
    }
  }
  for (const body of bodies) body.p = body.p.map((value, axis) => value + body.v[axis] * step);
  contacts.sort((a,b) => a.fraction - b.fraction);
  for (const {a,b,fraction,place} of contacts) {
    if (a.active && b.active) merge(state, a, b, state.elapsed + fraction * step, place);
  }
  resolveOverlaps(state, state.elapsed + step);
}

export function advance(state, days, stepLimit = 160) {
  let remaining = days;
  for (let i=0; i<stepLimit && remaining>1e-10; i++) {
    const active = state.bodies.filter(body => body.active);
    const {vectors,step} = forces(active, state.blast && state.elapsed-state.blast.at<14 ? Math.min(.075,remaining) : remaining);
    for (const [j, body] of active.entries()) body.v = body.v.map((value,k) => value + vectors[j][k]*step*.5);
    drift(state, active, step);
    const survivors = active.filter(body => body.active);
    const after = forces(survivors, step).vectors;
    for (const [j, body] of survivors.entries()) body.v = body.v.map((value,k) => value + after[j][k]*step*.5);
    state.elapsed += step;
    state.afterStep?.(state);
    remaining -= step;
  }
  return days - remaining;
}

export function instantaneous(body, sun) {
  const p = difference(body.p, sun.p), v = difference(body.v, sun.v);
  const distance = magnitude(p), speed = magnitude(v);
  if (body === sun || distance === 0) return {p, distance, speed, axis:null, eccentricity:null};
  const mu = G * (sun.mass + body.mass);
  const inverseAxis = 2 / distance - speed ** 2 / mu;
  const eccentricity = magnitude(p.map((value, i) => {
    return (speed ** 2 / mu - 1 / distance) * value - dot(p, v) / mu * v[i];
  }));
  return {p, distance, speed, axis:Math.abs(inverseAxis) > 1e-12 ? 1/inverseAxis : null, eccentricity};
}
