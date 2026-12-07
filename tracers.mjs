import {DAY} from './orbits.mjs';
import {belts,beltPoint,moons,moonPoint} from './catalog.mjs?v=catalog1';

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
  const satellites=new Map(moons.filter(moon=>hostById.has(moon.host)).map(moon=>[
      moon.id,create(date=>moonPoint(moon,date).map(x=>x/auKm),hostById.get(moon.host))
    ]));
  return {belt, moons:satellites, active:[...belt,...satellites.values()]};
}

function field(p,bodies,phase,g,auKm) {
  let x=0,y=0,z=0, interval=Infinity;
  for (const body of bodies) {
    const a=body.start,b=body.end;
    const dx=a[0]+(b[0]-a[0])*phase-p[0];
    const dy=a[1]+(b[1]-a[1])*phase-p[1];
    const dz=a[2]+(b[2]-a[2])*phase-p[2];
    const r2=dx*dx+dy*dy+dz*dz;
    if (r2<=(body.radius/auKm)**2) return {hit:body.id};
    const time2 = r2*Math.sqrt(r2)/(g*body.mass);
    const pull = 1/time2;
    x+=dx*pull;y+=dy*pull;z+=dz*pull;
    interval=Math.min(interval,time2);
  }
  return {a:[x,y,z],interval:Math.sqrt(interval)};
}

export function advanceTracers(tracers,primary,step,g,auKm,sweptContact) {
  for (const tracer of tracers) {
    if (!tracer.active) continue;
    let elapsed=0;
    let before=field(tracer.p,primary,0,g,auKm);
    while (elapsed<step && !before.hit) {
      const h=Math.min(step-elapsed,Math.max(step/96,.085*before.interval));
      const half=add(tracer.v,before.a,h/2);
      const next=add(tracer.p,half,h);
      const startPhase=elapsed/step;
      const duration=h/step;
      const travel=difference(next,tracer.p);
      for (const body of primary) {
        const displacement=difference(body.end,body.start);
        const relative=difference(tracer.p,add(body.start,displacement,startPhase));
        if (sweptContact(relative,add(travel,displacement,-duration),body.radius/auKm)!==null) {
          before={hit:body.id};
          break;
        }
      }
      if (before.hit) break;
      elapsed+=h;
      before=field(next,primary,Math.min(1,elapsed/step),g,auKm);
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
