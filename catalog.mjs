import {daysFromTdbEpoch} from './time-scale.mjs';
import {DAY,TAU,orbitPoint,position} from './orbits.mjs?v=observations1';
import {eclipticDirection} from './zodiac.mjs?v=catalog1';
import {moons} from './moons.mjs?v=observations1';
export {moons} from './moons.mjs?v=observations1';
export {smallBodies} from './small-bodies.mjs?v=observations1';

export const KM_PER_AU = 149597870.7;
const RAD = Math.PI/180;
const J2000 = Date.UTC(2000,0,1,12);
const degrees = value => ((value+180)%360+360)%360-180;
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = vector => {
  const length = Math.hypot(...vector);
  return vector.map(value => value/length);
};

// Approximate J2000 north/positive rotation poles, IAU WGCCRE and NASA Pluto fact sheet.
const poles = {mars:[317.68,52.89],jupiter:[268.06,64.50],saturn:[40.59,83.54],
  uranus:[77.31,15.18],neptune:[299.36,43.46],pluto:[132.99,-6.16]};

export function poleBasis(pole) {
  const normal = eclipticDirection(pole);
  const equator = eclipticDirection([0,90]);
  const x = unit(cross(equator,normal));
  return {x,y:cross(normal,x),normal};
}

const systemData = {
  jupiter:{radius:69911, bands:[[89400,123000,.12],[123000,128940,.62],[128940,181350,.13],[181350,221900,.08]],tone:[.67,.56,.44]},
  saturn:{radius:58232,bands:[[66900,74510,.06],[74658,91975,.29],[91975,117507,.91],
    [117507,122340,.075],[122340,133410,.68],[133735,136487,.62],
    [136527,136780,.58],[139800,139870,.36]],tone:[.86,.78,.67]},
  uranus:{radius:25362,bands:[[41836,41838,.44],[42233,42235,.48],[42570,42572,.46],
    [44713,44723,.57],[45655,45667,.57],[47175,47177,.40],[47625,47629,.55],
    [48296,48304,.48],[50023,50025,.35],[51101,51197,.78],[65400,69200,.12],[89200,106200,.06]],tone:[.54,.60,.65]},
  neptune:{radius:24622,bands:[[40900,42900,.14],[53150,53250,.41],[53200,57200,.12],
    [57550,57650,.24],[62905,62955,.62]],tone:[.63,.58,.52]}
};
export const rings = Object.fromEntries(Object.entries(systemData).map(([id,data]) => [
  id,{...data,basis:poleBasis(poles[id])}
]));
export const forHost = id => moons.filter(moon => moon.host === id);

export function smallOrbit(body,time) {
  const [a,e,i,node,w,m,n] = body.orbit;
  const days = daysFromTdbEpoch(time,body.epoch);
  return {a,e,inclination:i*RAD,node:node*RAD,periapsis:w*RAD,meanAnomaly:degrees(m+n*days)*RAD};
}

const moonBases = new Map(moons.map(moon => [moon.id,moon.plane === 'ecliptic' ? null : poleBasis(moon.pole ?? poles[moon.host])]));

export function moonOrbit(moon,time,massRatio=1) {
  const days = (time-J2000)/DAY;
  return {a:moon.a,e:moon.e,inclination:moon.i*RAD,node:moon.node*RAD,periapsis:moon.w*RAD,
    meanAnomaly:degrees(moon.m+360*days/moon.p*Math.sqrt(massRatio))*RAD};
}

export function moonPoint(moon,time,anomaly=null,massRatio=1) {
  const orbit = moonOrbit(moon,time,massRatio);
  const xyz = anomaly === null ? position(orbit) : orbitPoint(orbit,anomaly);
  const basis = moonBases.get(moon.id);
  return basis
    ? basis.x.map((value,i)=>value*xyz[0]+basis.y[i]*xyz[1]+basis.normal[i]*xyz[2])
    : xyz;
}

// Schematic belt tracers. The seeded distribution is visual only and has no object IDs.
function belt(count,inner,outer,tilt,seed) {
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  return Array.from({length:count},()=>{
    const a = inner+(outer-inner)*random();
    return {a,angle:random()*TAU,inclination:(random()-.5)*tilt,node:random()*TAU,alpha:.14+random()*.41};
  });
}

export const belts = [
  {name:'小惑星帯',kind:'asteroid',color:[214,177,135],particles:belt(330,2.1,3.3,.3,730)},
  {name:'カイパーベルト',kind:'kuiper',color:[150,180,219],particles:belt(560,30,55,.46,182)}
];

export function beltPoint(particle,time) {
  const {a,angle,inclination,node} = particle;
  const phase = angle+((time-J2000)/DAY/(365.25*a**1.5))*TAU;
  const x = a*Math.cos(phase), y = a*Math.sin(phase);
  return [x*Math.cos(node)-y*Math.cos(inclination)*Math.sin(node),
    x*Math.sin(node)+y*Math.cos(inclination)*Math.cos(node),y*Math.sin(inclination)];
}
