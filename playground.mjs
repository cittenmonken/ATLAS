// The preview materials are drawn from geometry and contain no imported artwork.
export const CUSTOM_LIMITS = Object.freeze({
  count:16, minMass:1, maxMass:1.8e32, minRadius:.001, maxRadius:6.75e9,
  distance:1e7, speed:60000
});
export const CUSTOM_LOOKS = Object.freeze({
  planet:'#74c9e4', star:'#ffd67c', moon:'#bfc2c9', 'red-giant':'#ff8249',
  'red-dwarf':'#dc5b48', 'black-hole':'#bc9cd8', soccer:'#f0f2e9', baseball:'#f5eee3'
});

export function screenPlanePoint(x,y,view,axes,target,unit) {
  const horizontal = (x-view.cx)*view.distance/view.focal;
  const vertical = (view.cy-y)*view.distance/view.focal;
  return target.map((value,i)=>(value+axes.right[i]*horizontal+axes.up[i]*vertical)*unit);
}

export function launchVelocity(path,speed) {
  if (path.length<2) return null;
  const start = path[0];
  const delta = path[1].map((value,i)=>value-start[i]);
  const length = Math.hypot(...delta);
  return length ? delta.map(value=>value/length*speed) : null;
}

export function validCustomBody({mass,radius,position,velocity,look,name}, previous) {
  const limits = CUSTOM_LIMITS;
  const wasRegular=previous && previous.look!=='black-hole';
  const withinTravelLimits=(vector,prior,limit)=>Math.hypot(...vector)<=limit
    || (prior && vector.every((value,i)=>value===prior[i]));
  return Boolean(name && Object.hasOwn(CUSTOM_LOOKS,look)
    && (look==='black-hole'
      ? Number.isFinite(mass) && mass>0 && Number.isFinite(radius) && radius>0
      : (mass>=limits.minMass && mass<=limits.maxMass || wasRegular && mass===previous.mass)
        && (radius>=limits.minRadius && radius<=limits.maxRadius || wasRegular && radius===previous.radius))
    && withinTravelLimits(position,previous?.position,limits.distance)
    && withinTravelLimits(velocity,previous?.velocity,limits.speed));
}

export function drawCustomSphere(ctx,mark) {
  const {x,y,size,body}=mark;
  if (!(size>0)) return;
  if (['star','red-giant','red-dwarf'].includes(body.look)) {
    const reach=size*(body.look==='red-giant'?2:1.5);
    const glow=ctx.createRadialGradient(x,y,size*.72,x,y,reach);
    glow.addColorStop(0,body.color+'aa');
    glow.addColorStop(1,body.color+'00');
    ctx.fillStyle=glow;
    ctx.fillRect(x-reach,y-reach,reach*2,reach*2);
  }
  const gradient=ctx.createRadialGradient(x-size*.28,y-size*.32,size*.07,x,y,size);
  gradient.addColorStop(0,'#fff');
  gradient.addColorStop(.46,body.color);
  gradient.addColorStop(1,body.look==='planet'?'#16243f':'#58606a');
  ctx.save();
  ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.clip();
  ctx.fillStyle=gradient;
  ctx.fillRect(x-size,y-size,size*2,size*2);
  ctx.translate(x,y);
  ctx.scale(size,size);
  if (body.look==='moon') {
    ctx.fillStyle='#50566488';
    for (const [cx,cy,r] of [[-.4,-.3,.17],[.22,.18,.26],[.52,-.49,.13],[-.5,.41,.11],[.14,.65,.09]]) {
      ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
    }
  } else if (body.look==='soccer') {
    ctx.fillStyle='#192331';
    for (const [cx,cy,r,angle] of [[-.13,-.2,.29,.2],[.72,-.34,.23,.4],[.44,.64,.21,.6],[-.67,.55,.21,.7],[-.78,-.46,.2,0]]) {
      ctx.beginPath();
      for (let i=0;i<5;i++) {
        const theta=angle+i*Math.PI*.4;
        const px=cx+r*Math.cos(theta),py=cy+r*Math.sin(theta);
        if (i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
      }
      ctx.closePath();ctx.fill();
    }
  } else if (body.look==='baseball') {
    ctx.strokeStyle='#a5293b';
    ctx.lineWidth=.026;
    for (const sign of [-1,1]) {
      ctx.beginPath();ctx.moveTo(sign*.69,-.82);
      ctx.quadraticCurveTo(sign*.16,0,sign*.69,.82);ctx.stroke();
      ctx.beginPath();
      for (let i=-7;i<=7;i++) {
        const y=i*.105,x=sign*(.425+.34*y*y);
        ctx.moveTo(x-.04,y-.024);ctx.lineTo(x+.04,y+.024);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Heliocentric circular initial speed in the plane nearest to the ecliptic.
export function circularVelocity(position,mu) {
  const length=Math.hypot(...position);
  if (!(length>0 && mu>0)) return null;
  const [x,y,z]=position;
  const tangent=Math.hypot(x,y)>1e-10*length ? [-y,x,0] : [z,0,-x];
  const speed=Math.sqrt(mu/length)/Math.hypot(...tangent);
  return tangent.map(value=>value*speed);
}
