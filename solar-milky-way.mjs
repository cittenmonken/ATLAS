import {galacticDirection} from './observer.mjs?v=galaxy1';
import {dot} from './space.mjs?v=aligned1';
import {solarPlaneTilt} from './galactic-frame.mjs?v=1';

const galacticCenter=galacticDirection(0,0);
const galacticRotation=galacticDirection(Math.PI/2,0);
const galacticNorth=galacticDirection(0,Math.PI/2);
const overviewDirection=galacticDirection(-Math.PI/6,-Math.PI/15);

// Sagittarius and the inner Galactic disk are in frame without hiding the orbits edge-on.
export const solarOverview={
  yaw:Math.atan2(-overviewDirection[0],overviewDirection[1]),
  elevation:Math.asin(-overviewDirection[2])
};

export function milkyWayIntensity(longitude,latitude) {
  const innerGalaxy=Math.exp(-1.8*(longitude/.9)**2);
  const planeLatitude=Math.atan2(-Math.sin(solarPlaneTilt)*Math.cos(longitude),Math.cos(solarPlaneTilt));
  const band=latitude-planeLatitude+.018*Math.sin(8*longitude)+.011*Math.sin(21*longitude);
  const haze=Math.exp(-.5*(band/(.16+.12*innerGalaxy))**2);
  const disk=Math.exp(-.5*((band-.05)/(.066+.042*innerGalaxy))**2);
  const dust=Math.exp(-.5*((band+.012*Math.sin(28*longitude))/.030)**2);
  const structure=.88+.08*Math.sin(17*longitude+35*latitude)+.04*Math.cos(41*longitude-16*latitude);
  return (.24*haze+(.18+.18*innerGalaxy)*disk)*structure*(1-.43*dust)+.10*haze*innerGalaxy;
}

export function createSolarMilkyWay() {
  const canvas=document.createElement('canvas');
  const layer=canvas.getContext('2d');
  let previousProjection;
  let pixels;
  return (context,axes,view,width,height)=>{
    const {right,up,front}=axes;
    const {cx,cy,focal}=view;
    const extended=document.getElementById('extended-graphics')?.checked===true;
    const projection=[...right,...up,...front,cx,cy,focal,width,height,extended];
    if (!previousProjection || projection.some((value,i)=>value!==previousProjection[i])) {
      previousProjection=projection;
      const scale=(extended?420:250)/Math.max(width,height);
      const columns=Math.max(1,Math.round(width*scale)), rows=Math.max(1,Math.round(height*scale));
      if (canvas.width!==columns || canvas.height!==rows || !pixels) {
        canvas.width=columns;
        canvas.height=rows;
        pixels=layer.createImageData(columns,rows);
      }
      const projectAxis=axis=>[dot(right,axis),dot(up,axis),-dot(front,axis)];
      const [rx,ux,fx]=projectAxis(galacticCenter);
      const [ry,uy,fy]=projectAxis(galacticRotation);
      const [rz,uz,fz]=projectAxis(galacticNorth);
      const {data}=pixels;
      for (let row=0;row<rows;row++) {
        const y=(cy-(row+.5)*height/rows)/focal;
        for (let column=0;column<columns;column++) {
          const x=((column+.5)*width/columns-cx)/focal;
          const zGal=rz*x+uz*y+fz;
          // Directions farther than 39° from the plane have no visible glow.
          const index=(row*columns+column)*4;
          if (zGal*zGal>.40*(1+x*x+y*y)) {
            data[index+3]=0;
            continue;
          }
          const xGal=rx*x+ux*y+fx, yGal=ry*x+uy*y+fy;
          const longitude=Math.atan2(yGal,xGal);
          const latitude=Math.atan2(zGal,Math.hypot(xGal,yGal));
          const warmth=Math.max(0,1-Math.abs(longitude)/1.4);
          data[index]=125+67*warmth;
          data[index+1]=148+24*warmth;
          data[index+2]=188-30*warmth;
          let intensity=milkyWayIntensity(longitude,latitude);
          if(extended){
            const filament=Math.sin(67*longitude+19*latitude+2*Math.sin(13*longitude))*Math.cos(93*latitude-11*longitude);
            const fine=Math.sin(153*longitude+71*latitude)*Math.cos(121*latitude-39*longitude);
            intensity*=.94+.13*filament+.05*fine;
          }
          data[index+3]=255*intensity;
        }
      }
      layer.putImageData(pixels,0,0);
    }
    context.drawImage(canvas,0,0,width,height);
  };
}
