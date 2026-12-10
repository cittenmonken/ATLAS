import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from "node:crypto";
import {galacticDiskOpacity,galacticFrame,GALAXY_UNIT_PC,SUN_HEIGHT_PC} from "../galactic-frame.mjs";
import {decodeLocalStars,starInSky} from "../local-stars.mjs";
import {advance,AU_KM,G,mechanicalEnergy,physical,schwarzschildRadius} from '../dynamics.mjs';
import {PHYSICAL_CONSTANTS} from '../environment.mjs';
import {circularVelocity,validCustomBody} from '../playground.mjs';
import {smallBodies} from '../small-bodies.mjs';
import {constellations} from '../zodiac.mjs';
import {observedStars} from '../observed-stars.mjs';
import {deepSkyCatalog} from '../deep-sky.mjs';
import {decodeFaintStars,faintStarCount,solarStarCount} from '../faint-stars.mjs';
import {solveKepler} from '../orbits.mjs';
import {daysFromTdbEpoch} from '../time-scale.mjs';
import {camera,dot,sceneFrame,solarCamera,solarProjection,skyProjection} from '../space.mjs';
import {galacticDirection} from '../observer.mjs';
import {milkyWayIntensity,solarOverview} from '../solar-milky-way.mjs';

function binary(distance,speed,blackHoleMass) {
  const sun={id:'sun',...physical.sun,p:[0,0,0],v:[0,0,0],active:true};
  const hole={id:'custom-hole',active:true,custom:true,kind:'black-hole',
    mass:blackHoleMass,radius:schwarzschildRadius(blackHoleMass),p:[distance,0,0],v:speed};
  return {time:Date.UTC(2026,11,9), elapsed:0,bodies:[sun,hole],events:[],debris:[]};
}

test('a custom black hole at a circular initial speed does not disappear',()=>{
  const distance=.08;
  const holeMass=physical.sun.mass;
  const mu=G*(physical.sun.mass+holeMass);
  const state=binary(distance,circularVelocity([distance,0,0],mu),holeMass);
  const before=mechanicalEnergy(state.bodies);
  const period=2*Math.PI*Math.sqrt(distance**3/mu);
  assert.ok(Math.abs(advance(state,period*8,5000)-period*8)<1e-8);
  assert.ok(state.bodies.every(body=>body.active));
  assert.equal(state.events.length,0);
  const separation=Math.hypot(...state.bodies[1].p.map((value,i)=>value-state.bodies[0].p[i]));
  assert.ok(Math.abs(separation-distance)/distance<.002);
  assert.ok(Math.abs(mechanicalEnergy(state.bodies)/before-1)<1e-6);
});

test('a custom black hole on a close plunge captures the Sun and grows',()=>{
  const state=binary(.07,[-80*86400/AU_KM,0,0],physical.sun.mass*10);
  advance(state,12,5000);
  assert.equal(state.bodies[0].active,false);
  assert.equal(state.bodies[1].active,true);
  assert.ok(Math.abs(state.bodies[1].mass/(physical.sun.mass*11)-1)<1e-14);
  assert.equal(state.bodies[1].radius,schwarzschildRadius(state.bodies[1].mass));
  assert.equal(state.events[0].type,'capture');
  assert.equal(state.events[0].tidal,true);
});

test('a light black hole crossing a stellar surface does not instantly eat the star',()=>{
  const state=binary(.008,[-100*86400/AU_KM,0,0],physical.earth.mass);
  state.allowNewtonianApproximation=true;
  advance(state,2,500);
  assert.equal(state.lastIssue,'compact-interior');
  assert.ok(state.bodies.every(body=>body.active));
  assert.equal(state.events.length,0);
});

test('the Newtonian speed warning can be accepted without disabling numerical checks',()=>{
  const state=binary(1,[0,0,0],physical.earth.mass);
  state.environment={constants:{...PHYSICAL_CONSTANTS,lightSpeed:300}};
  const draft=structuredClone(state);
  advance(draft,1);
  assert.equal(draft.lastIssue,'relativity');

  state.allowNewtonianApproximation=true;
  assert.ok(advance(state,1)>.99);
  assert.equal(state.lastIssue,'');

  state.bodies[1].v[0]=Infinity;
  assert.equal(advance(state,1),0);
  assert.equal(state.lastIssue,'non-finite');
});

test('Kepler solver converges for highly eccentric bound orbits',()=>{
  for (const eccentricity of [0,.2,.95,.999999999]) {
    for (const mean of [-Math.PI,-.1,-.00001,0,1e-12,.001,.3,Math.PI,9.2]) {
      const anomaly=solveKepler(mean,eccentricity);
      assert.ok(Math.abs(anomaly-eccentricity*Math.sin(anomaly)-mean)<1e-12);
    }
  }
});

test('modern UTC is corrected using published leap seconds before interpolation',()=>{
  const j2000=daysFromTdbEpoch(Date.UTC(2000,0,1,12),2451545)*86400;
  const start2017=Date.UTC(2017,0,1);
  assert.ok(Math.abs(j2000-64.184)<.002);
  assert.ok(Math.abs((daysFromTdbEpoch(start2017,2457754.5)-daysFromTdbEpoch(start2017-1000,2457754.5))*86400-2)<1e-6);
  assert.ok(Math.abs(daysFromTdbEpoch(Date.UTC(2027,0,1),2461406.5)*86400-69.184)<.002);
});

test('validated observation catalogs retain dark-sky geometry and JPL designations',()=>{
  assert.equal(constellations.length,88);
  assert.ok(observedStars.length>5000);
  assert.equal(new Set(observedStars.map(row=>row[0])).size,observedStars.length);
  assert.ok(observedStars.every(([,ra,dec,mag])=>Math.abs(ra)<=360 && Math.abs(dec)<=90 && Number.isFinite(mag)));
  const sky=deepSkyCatalog([]);
  assert.equal(sky.filter(entry=>/^m\d+$/.test(entry.id)).length,110);
  assert.ok(sky.find(entry=>entry.id==='m42').photo.image.startsWith('https://cdn.esahubble.org/'));
  assert.equal(sky.find(entry=>entry.id==='m2').distance,37500);
  assert.ok(Math.abs(Math.hypot(...sky.find(entry=>entry.id==='m4').vector)-7200)<1e-8);
  assert.equal(sky.find(entry=>entry.id==='m3').distance,33300);
  assert.equal(sky.find(entry=>entry.id==='m40').vector,null);
  assert.equal(new Set(smallBodies.map(body=>body.id)).size,smallBodies.length);
  assert.ok(smallBodies.filter(body=>body.catalogOnly).length>200);
  assert.ok(smallBodies.some(body=>body.catalogOnly && body.designation==='2010 MY112' && !body.number));
});

test('the bundled HYG catalog decodes 100,000 valid, normalized star directions',()=>{
  const encoded=readFileSync(new URL('../hyg-v41-sky.txt',import.meta.url),'ascii');
  const {vectors,styles}=decodeFaintStars(encoded);
  assert.equal(faintStarCount,100_000);
  assert.equal(vectors.length,3*faintStarCount);
  assert.equal(styles.length,faintStarCount);
  for (let i=0;i<vectors.length;i+=3) {
    assert.ok(Math.abs(Math.hypot(vectors[i],vectors[i+1],vectors[i+2])-1)<1e-6);
  }
  assert.throws(()=>decodeFaintStars('AAAA'),/catalog length/);
});

test('the bundled solar catalog holds 150,000 local star directions',()=>{
  const encoded=readFileSync(new URL('../athyg-v32-solar.txt',import.meta.url),'ascii');
  const {vectors,styles}=decodeFaintStars(encoded,solarStarCount,14);
  assert.equal(styles.length,150_000);
  assert.equal(vectors.length,450_000);
  assert.ok(new Set(styles).size>24);
  const axes=camera(solarOverview.yaw,solarOverview.elevation);
  const width=390, height=844, frame=sceneFrame(width,height,180,130);
  let inView=0;
  for (let i=0;i<vectors.length;i+=3) {
    const vector=vectors.subarray(i,i+3);
    assert.ok(Math.abs(Math.hypot(...vector)-1)<1e-6);
    const star=skyProjection(vector,axes,1.2,width,height,frame);
    if (star.visible && star.x>=0 && star.x<width && star.y>=frame.top && star.y<frame.bottom) inView++;
  }
  assert.ok(inView>5_000);
});

test('the default solar camera can frame the Sun and the inner Milky Way together',()=>{
  const axes=camera(solarOverview.yaw,solarOverview.elevation);
  const forward=axes.front.map(component=>-component);
  const latitude=Math.asin(dot(forward,galacticDirection(0,Math.PI/2)));
  assert.ok(Math.abs(latitude+Math.PI/15)<1e-10);
  assert.ok(milkyWayIntensity(-Math.PI/6,.045)>.3);
  assert.ok(milkyWayIntensity(-Math.PI/6,1)<.005);
  for (const [width,height] of [[320,568],[390,844],[1024,768],[1366,768]]) {
    const frame=sceneFrame(width,height,160,130);
    const view=solarCamera(1,width,height,frame,[0,0]);
    const sun=solarProjection([0,0,0],axes,[0,0,0],view);
    const band=skyProjection(galacticDirection(-Math.PI/6,0),axes,1.2,width,height,frame);
    assert.ok(sun.visible && sun.x===frame.cx && sun.y===frame.cy);
    assert.ok(band.visible && band.x>0 && band.x<width && band.y>frame.top && band.y<frame.bottom);
    assert.ok(Math.hypot(sun.x-band.x,sun.y-band.y)>20);
  }
});

test('the galactic frame preserves the camera projection and points from the Sun to the center',()=>{
  const axes=camera(solarOverview.yaw,solarOverview.elevation);
  const center=galacticDirection(0,0);
  const ring=[.001,.002,-.003];
  for (const phase of [0,.8,Math.PI,5.1]) {
    const frame=galacticFrame(phase);
    const diskCamera=frame.axes(axes);
    const transformedCenter=frame.transform(center);
    const sunDistance=Math.hypot(...frame.sun);
    for (const axis of ['right','up','front']) {
      assert.ok(Math.abs(dot(center,axes[axis])-dot(transformedCenter,diskCamera[axis]))<1e-12);
      assert.ok(Math.abs(dot(ring,axes[axis])-dot(frame.transform(ring),diskCamera[axis]))<1e-12);
    }
    assert.ok(Math.abs(frame.sun[2]*GALAXY_UNIT_PC-SUN_HEIGHT_PC)<1e-12);
    assert.ok(Math.hypot(...transformedCenter.map((x,i)=>x+frame.sun[i]/sunDistance))<1e-12);
    assert.ok(Math.hypot(...frame.inverse(frame.transform(ring)).map((x,i)=>x-ring[i]))<1e-12);
  }
});

test('AT-HYG distance records match all 150,000 directions and unique catalog IDs',()=>{
  const encoded=readFileSync(new URL('../athyg-v32-solar.txt',import.meta.url),'ascii');
  const bytes=readFileSync(new URL('../athyg-v32-local.bin',import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'fc55c6a17a993f9a034afa81f1db250db1e902673ab1cac65cf3313a4bbd485c');
  const {vectors}=decodeFaintStars(encoded,solarStarCount,14);
  const {ids,distances,positions}=decodeLocalStars(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),vectors);
  assert.equal(new Set(ids).size,solarStarCount);
  let low=Infinity,high=0;
  for (let i=0;i<distances.length;i++) {
    low=Math.min(low,distances[i]);high=Math.max(high,distances[i]);
    const j=i*3;
    assert.ok(Math.abs(Math.hypot(positions[j],positions[j+1],positions[j+2])-distances[i])<.00003);
  }
  assert.ok(Math.abs(low-4.97)<1e-5);
  assert.ok(high>=184.32 && high<=184.35);
  const axes=camera(solarOverview.yaw,solarOverview.elevation);
  const j=vectors.findIndex((_,i)=>i%3===0 && dot(vectors.subarray(i,i+3),axes.front)<-.99);
  assert.ok(j>=0);
  const vector=vectors.subarray(j,j+3), focal=200, cx=195, cy=420;
  const forward=-dot(vector,axes.front);
  const point={x:cx+focal*dot(vector,axes.right)/forward,y:cy-focal*dot(vector,axes.up)/forward};
  assert.equal(starInSky(vectors,axes,{cx,cy,focal},point),j/3);
});

test('the Milky Way band stays visible through the Oort cloud and blends into the galaxy disk',()=>{
  assert.equal(galacticDiskOpacity(1.58),0);
  assert.equal(galacticDiskOpacity(25),0);
  assert.equal(galacticDiskOpacity(3500),0);
  assert.equal(galacticDiskOpacity(9750),.5);
  assert.equal(galacticDiskOpacity(16000),1);
  assert.equal(galacticDiskOpacity(100000),1);
});

test('black-hole radii accept positive finite values outside the ordinary body limits',()=>{
  const body={name:'Test',position:[1,0,0],velocity:[0,0,0]};
  for (const radius of [1e-12,7e9]) {
    const mass=radius/schwarzschildRadius(1)*1e24;
    assert.equal(validCustomBody({...body,look:'black-hole',mass,radius}),true);
    assert.equal(validCustomBody({...body,look:'planet',mass,radius}),false);
  }
  for (const radius of [0,-1,NaN,Infinity]) {
    assert.equal(validCustomBody({...body,look:'black-hole',mass:1e24,radius}),false);
  }
});
