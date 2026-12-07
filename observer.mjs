import {DAY,TAU} from './orbits.mjs?v=longrange1';
import {dot} from './space.mjs?v=aligned1';

const DEG = Math.PI/180;
const OBLIQUITY = 23.43928*DEG;
const J2000 = Date.UTC(2000,0,1,12);
export const DEFAULT_OBSERVER = {latitude:35.68,longitude:140.03};

function equatorialToEcliptic([x,y,z]) {
  return [x,y*Math.cos(OBLIQUITY)+z*Math.sin(OBLIQUITY),z*Math.cos(OBLIQUITY)-y*Math.sin(OBLIQUITY)];
}

function spherical(angle,latitude) {
  return [Math.cos(latitude)*Math.cos(angle),Math.cos(latitude)*Math.sin(angle),Math.sin(latitude)];
}

export function localObserver(time,latitude,longitude) {
  const days=(time-J2000)/DAY;
  const centuries=days/36525;
  const angle=((280.46061837+360.98564736629*days+.0003875*centuries**2
    -.0000000258333*centuries**3+longitude)%360)*DEG;
  const lat=latitude*DEG;
  return {
    east:equatorialToEcliptic([-Math.sin(angle),Math.cos(angle),0]),
    north:equatorialToEcliptic([-Math.sin(lat)*Math.cos(angle),-Math.sin(lat)*Math.sin(angle),Math.cos(lat)]),
    up:equatorialToEcliptic(spherical(angle,lat))
  };
}

export function observerAxes(axes,observer) {
  const world = ([x,y,z])=>observer.east.map((value,i)=>x*value+y*observer.north[i]+z*observer.up[i]);
  return {right:world(axes.right),up:world(axes.up),front:world(axes.front)};
}

export function sunAltitude(direction,observer) {
  return Math.asin(Math.max(-1,Math.min(1,dot(direction,observer.up))))/DEG;
}

export function skyPeriod(altitude) {
  if (altitude>=-.833) return '昼';
  if (altitude>=-6) return '市民薄明';
  if (altitude>=-12) return '航海薄明';
  if (altitude>=-18) return '天文薄明';
  return '夜';
}

export function horizonMask(axes,up,frame,width,height,focal) {
  const gradientX=dot(axes.right,up)/focal;
  const gradientY=-dot(axes.up,up)/focal;
  const center=-dot(axes.front,up);
  const elevation=(x,y)=>center+(x-frame.cx)*gradientX+(y-frame.cy)*gradientY;
  const corners=[[0,0],[width,0],[width,height],[0,height]];
  const vertices=[];
  let left=corners.at(-1);
  for (const right of corners) {
    const a=elevation(...left), b=elevation(...right);
    if ((a>=0)!==(b>=0)) {
      const fraction=a/(a-b);
      vertices.push(left.map((value,i)=>value+(right[i]-value)*fraction));
    }
    if (b>=0) vertices.push(right);
    left=right;
  }
  return {vertices,elevation};
}

// ICRS to Galactic rotation as tabulated in the ESA Gaia documentation, transposed below.
const galacticBasis = [
  [-.0548755604162154,-.8734370902348850,-.4838350155487132],
  [.4941094278755837,-.4448296299600112,.7469822444972189],
  [-.8676661490190047,-.1980763734312015,.4559837761750669]
].map(equatorialToEcliptic);

export function galacticDirection(longitude,latitude) {
  const [x,y,z]=spherical(longitude,latitude);
  return galacticBasis[0].map((value,i)=>x*value+y*galacticBasis[1][i]+z*galacticBasis[2][i]);
}

function randomFrom(initial) {
  let seed=initial;
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

const skyRandom=randomFrom(281712);
export const milkyWayGlow = Array.from({length:5200},()=>{
  const longitude=(skyRandom()-.5)*TAU;
  const core=Math.exp(-4*(longitude/Math.PI)**2);
  const raw=skyRandom()+skyRandom()+skyRandom()-1.5;
  const dust=raw+(Math.sin(longitude*11)+Math.cos(longitude*23))*.13;
  const latitude=raw*(.18+.48*core);
  const bright=(.09+.3*core)*Math.min(1,Math.abs(dust)*4+.18);
  return {direction:galacticDirection(longitude,latitude),bright,size:.35+.55*skyRandom()};
});

const galaxyRandom=randomFrom(13652);
export const SOLAR_RADIUS_KPC = 8.2;
export const GALACTIC_ORBIT_MYR = 230;
export const galaxyStars = Array.from({length:3600},(_,i)=>{
  const core=i<500;
  const radius=core ? 2.15*galaxyRandom()**1.5 : 2+13*galaxyRandom()**1.42;
  const angle=core ? TAU*galaxyRandom() : (i%4)*TAU/4+Math.log(radius/2)*2.6+(galaxyRandom()-.5)*.64;
  const height=(galaxyRandom()+galaxyRandom()-1)*(core?1.2:.48);
  return {radius,angle,height,core,alpha:.13+.72*galaxyRandom(),size:.5+galaxyRandom()*1.3};
});

export function galacticAngle(radius,millionYears) {
  // Inner solid-body approximation, then approximately constant circular speed.
  return TAU*millionYears/GALACTIC_ORBIT_MYR*SOLAR_RADIUS_KPC/Math.max(2.5,radius);
}
