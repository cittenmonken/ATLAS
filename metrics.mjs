import {gravityOf,physical} from './dynamics.mjs?v=playground1';

const SI_G = 6.67430e-11;
const DAY_SECONDS = 86400;

// NASA/JPL Solar System Dynamics: sidereal periods in days, with retrograde sign.
const rotations = {
  sun:25,mercury:58.6462,venus:-243.018,earth:.99726968,mars:1.02595676,
  jupiter:.41354,saturn:.44401,uranus:-.71833,neptune:.67125
};

const smallPhysical = {
  ceres:{mass:.000938416,radius:469.7,spin:.37809042},
  pluto:{mass:.0130246,radius:1188.3,spin:-6.3872},
  eris:{mass:.0166,radius:1200,spin:1.079},
  makemake:{mass:.0031,radius:714,spin:.937},
  haumea:{mass:.004006,radius:715,spin:.1631},
  vesta:{mass:.000259076,radius:262.7,spin:360/1617.333119}
};

// GM in km³/s² and mean radius in km, JPL Planetary Satellite Physical Parameters.
const moonGravity = {
  moon:[4902.800,1737.4],phobos:[.0007087,11.08],deimos:[.0000962,6.2],
  io:[5959.91547,1821.49],europa:[3202.71210,1560.80],
  ganymede:[9887.83275,2631.20],callisto:[7179.28340,2410.30],
  titan:[8978.13710,2574.76],enceladus:[7.2104,252.10],triton:[1428.49546,1352.60],charon:[105.86,606.0]
};

export function observationalPhysical(id) {
  return smallPhysical[id] ?? physical[id];
}

export function spinDays(body,state) {
  if (state?.kind || state?.rotationUnknown || state?.active === false) return null;
  return rotations[body.id] ?? smallPhysical[body.id]?.spin ?? null;
}

export function surfaceGravity(props,constants) {
  if (!props?.radius || props.kind === 'black-hole') return null;
  return (constants?.gravity ?? SI_G)*props.mass*1e24/(props.radius*1000)**2;
}

export function moonSpinDays(moon) {
  return {moon:27.321661,charon:6.3872}[moon.id] ?? null;
}

export function moonSurfaceGravity(moon,constants) {
  const data = moonGravity[moon.id];
  return data ? data[0]*1000/data[1]**2*((constants?.gravity ?? SI_G)/SI_G) : null;
}

export function orbitalPeriod(axis,totalMass,constants) {
  return Number.isFinite(axis) && axis > 0 && totalMass > 0
    ? 2*Math.PI*Math.sqrt(axis**3/(gravityOf(constants)*totalMass))
    : null;
}

export function renderSpin(time,period) {
  if (!period) return 0;
  return ((time / (DAY_SECONDS*1000) / period)%1)*2*Math.PI;
}
