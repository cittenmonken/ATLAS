import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {advance,AU_KM,G,mechanicalEnergy,physical,schwarzschildRadius} from '../dynamics.mjs';
import {circularVelocity} from '../playground.mjs';
import {smallBodies} from '../small-bodies.mjs';
import {constellations} from '../zodiac.mjs';
import {observedStars} from '../observed-stars.mjs';
import {deepSkyCatalog} from '../deep-sky.mjs';
import {decodeFaintStars,faintStarCount} from '../faint-stars.mjs';
import {solveKepler} from '../orbits.mjs';
import {daysFromTdbEpoch} from '../time-scale.mjs';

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
  advance(state,2,500);
  assert.equal(state.lastIssue,'compact-interior');
  assert.ok(state.bodies.every(body=>body.active));
  assert.equal(state.events.length,0);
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
