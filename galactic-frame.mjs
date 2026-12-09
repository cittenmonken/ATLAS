import {galacticDirection,SOLAR_RADIUS_KPC} from './observer.mjs?v=galaxy1';
import {dot} from './space.mjs?v=aligned1';

export const GALAXY_UNIT_PC=16000;
export const SUN_HEIGHT_PC=20.8;

export function galacticDiskOpacity(scaleLy) {
  const blend=Math.max(0,Math.min(1,(scaleLy-3500)/(16000-3500)));
  return blend*blend*(3-2*blend);
}
const height=SUN_HEIGHT_PC/GALAXY_UNIT_PC;
const radius=SOLAR_RADIUS_KPC/16;
export const solarPlaneTilt=Math.atan2(height,radius);
const cosTilt=Math.cos(solarPlaneTilt),sinTilt=Math.sin(solarPlaneTilt);
const center=galacticDirection(0,0);
const rotation=galacticDirection(Math.PI/2,0);
const north=galacticDirection(0,Math.PI/2);

// A right-handed rotation. The vector from the Sun to the modeled center is l=0, b=0.
export function galacticFrame(phase=0) {
  const c=Math.cos(phase), s=Math.sin(phase);
  const transform=vector=>{
    const longitudeZero=dot(vector,center), east=dot(vector,rotation), pole=dot(vector,north);
    const x=-cosTilt*longitudeZero-sinTilt*pole;
    const y=-east;
    return [c*x-s*y,s*x+c*y,-sinTilt*longitudeZero+cosTilt*pole];
  };
  const basis=[[1,0,0],[0,1,0],[0,0,1]].map(transform);
  const inverse=vector=>basis.map(axis=>dot(vector,axis));
  const axes=({right,up,front})=>({right:transform(right),up:transform(up),front:transform(front)});
  const sun=[radius*c,radius*s,height];
  return {transform,inverse,axes,sun};
}
