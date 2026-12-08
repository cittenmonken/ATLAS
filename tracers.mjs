import {DAY} from './orbits.mjs?v=observations1';
import {belts,beltPoint,moons,moonPoint} from './catalog.mjs?v=observations1';

const difference = (a,b) => a.map((x,i)=>x-b[i]);
const add = (a,b,scale=1) => a.map((x,i)=>x+b[i]*scale);

export function initializeTracers(state,auKm) {
  const hostById = new Map(state.bodies.map(body=>[body.id,body]));
  const create = (sample,host) => {
    const delta = .0002;
    const velocity = difference(sample(state.time+delta*DAY),sample(state.time-delta*DAY));
    return {p:add(host.p,sample(state.time)),v:add(host.v,velocity,1/(2*delta)),active:true};
  };
  const sun = hostById.get('sun');
  const belt=belts[0].particles.map(particle=>create(date=>beltPoint(particle,date),sun));
  const satellites=new Map(moons.filter(moon=>!moon.artificial && hostById.has(moon.host)).map(moon=>[
      moon.id,create(date=>moonPoint(moon,date).map(x=>x/auKm),hostById.get(moon.host))
    ]));
  return {belt, moons:satellites, active:[...belt,...satellites.values()]};
}

function field(p,bodies,phase) {
  let x=0,y=0,z=0, interval=Infinity;
  for (const body of bodies) {
    const dx=body.x+body.dx*phase-p[0];
    const dy=body.y+body.dy*phase-p[1];
    const dz=body.z+body.dz*phase-p[2];
    const r2=dx*dx+dy*dy+dz*dz;
    if (r2<=body.radius2) return {hit:body.id};
    const time2 = r2*Math.sqrt(r2)/body.mu;
    const pull = 1/time2;
    x+=dx*pull; y+=dy*pull; z+=dz*pull;
    interval=Math.min(interval,time2);
  }
  return {a:[x,y,z],interval:Math.sqrt(interval)};
}

function segmentHit(start,end,phase,span,bodies) {
  const tx=end[0]-start[0], ty=end[1]-start[1], tz=end[2]-start[2];
  for (const body of bodies) {
    const x=start[0]-body.x-body.dx*phase, vx=tx-body.dx*span;
    const y=start[1]-body.y-body.dy*phase, vy=ty-body.dy*span;
    const z=start[2]-body.z-body.dz*phase, vz=tz-body.dz*span;
    const approach=x*vx+y*vy+z*vz;
    if (approach>=0) continue;
    const length=vx*vx+vy*vy+vz*vz;
    const t=Math.min(1,-approach/length);
    const dx=x+t*vx, dy=y+t*vy, dz=z+t*vz;
    if (dx*dx+dy*dy+dz*dz<=body.radius2) return body.id;
  }
}

export function advanceTracers(tracers,primary,step,g,auKm) {
  const sources=primary.map(({id,start,end,mass,radius})=>({
    id,x:start[0],y:start[1],z:start[2],
    dx:end[0]-start[0],dy:end[1]-start[1],dz:end[2]-start[2],
    mu:g*mass,radius2:(radius/auKm)**2
  }));
  for (const tracer of tracers) {
    if (!tracer.active) continue;
    let elapsed=0;
    let before=field(tracer.p,sources,0);
    while (elapsed<step && !before.hit) {
      const h=Math.min(step-elapsed,Math.max(step/96,.085*before.interval));
      const half=add(tracer.v,before.a,h/2);
      const next=add(tracer.p,half,h);
      const hit=segmentHit(tracer.p,next,elapsed/step,h/step,sources);
      if (hit) {
        before={hit};
        break;
      }
      elapsed+=h;
      before=field(next,sources,Math.min(1,elapsed/step));
      if (!before.hit) {
        tracer.p=next;
        tracer.v=add(half,before.a,h/2);
      }
    }
    if (before.hit || !tracer.p.every(Number.isFinite) || !tracer.v.every(Number.isFinite)) {
      tracer.active=false;
      tracer.hit=before.hit;
    }
  }
}
