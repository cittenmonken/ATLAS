const TAU = 2*Math.PI;

function color(rgb,alpha) {
  return 'rgba('+rgb+','+Math.max(0,alpha)+')';
}

function projectedDirection(event,at,project,width) {
  const offset = Math.max(.0001,Math.hypot(...event.place)*.0001);
  const tip = project(event.place.map((value,i)=>value+event.incident[i]*offset));
  const dx = tip.x-at.x, dy = tip.y-at.y;
  return Math.hypot(dx,dy) > width*1e-7 ? Math.atan2(dy,dx) : -.48;
}

function heatGlow(context,x,y,r,alpha,blue=false) {
  const g = context.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color('255,255,253',alpha));
  g.addColorStop(.14,color(blue?'206,239,255':'255,232,176',alpha*.9));
  g.addColorStop(.4,color(blue?'82,163,255':'255,106,47',alpha*.48));
  g.addColorStop(1,color('100,43,29',0));
  context.fillStyle = g;
  context.fillRect(x-r,y-r,r*2,r*2);
}

function drawContact(context,burst,at,project,phase,reducedMotion) {
  const {x,y} = at;
  const scale = Math.min(1.35,.42+burst.speedKm/105+Math.log10(1+burst.energy)*.07);
  const reach = (burst.replay ? 146 : 94)*scale;
  const angle = projectedDirection(burst,at,project,reach);
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const incoming = burst.replay ? .23 : 0;
  if (phase < incoming) {
    const p = phase/incoming;
    for (const [i,body] of burst.participants.entries()) {
      const px = x+(i===0 ? -1 : 1)*ux*reach*(1-p)*.69;
      const py = y+(i===0 ? -1 : 1)*uy*reach*(1-p)*.69;
      const r = Math.max(7,reach*.21*Math.sqrt(body.radius/Math.max(...burst.participants.map(part=>part.radius))));
      const g = context.createRadialGradient(px-r*.28,py-r*.33,0,px,py,r);
      g.addColorStop(0,'#b3a190');
      g.addColorStop(.68,'#5c4d46');
      g.addColorStop(1,'#21191a');
      context.fillStyle = g;
      context.beginPath();context.arc(px,py,r,0,TAU);context.fill();
    }
    return;
  }
  const p = (phase-incoming)/(1-incoming);
  const fade = 1-p;
  const hot = Math.exp(-p*6);
  heatGlow(context,x,y,Math.max(6,reach*(.22+p*.35)),hot,burst.speedKm>85);
  if (reducedMotion) return;
  const ring = reach*(.15+p*.85);
  for (const [factor,alpha] of [[1,.65],[.88,.26],[.72,.17]]) {
    context.strokeStyle = color('255,182,121',fade*fade*alpha);
    context.lineWidth = 1.3+hot*2;
    context.beginPath();
    context.ellipse(x,y,Math.max(1,ring*factor),Math.max(1,ring*factor*(.65+.30*(90-burst.angle)/90)),angle,0,TAU);
    context.stroke();
  }
  const count = burst.type === 'hit-run' ? 20 : burst.type === 'fragmentation' ? 72 : 47;
  for (let i=0;i<count;i++) {
    const seed = (i*.61803398875)%1;
    const offset = (seed-.5)*(i%4===0 ? TAU : 1.65+burst.angle/55);
    const heading = angle+(i%5===0 ? Math.PI : 0)+offset;
    const drag = 1-Math.exp(-p*(1.2+seed));
    const travel = reach*(.38+(i*17%41)/32)*drag;
    const px = x+Math.cos(heading)*travel;
    const py = y+Math.sin(heading)*travel;
    context.strokeStyle = color(i%4===0?'255,246,207':i%3===0?'245,115,73':'255,178,105',fade**1.7*(.54+seed*.46));
    context.lineWidth = .7+seed*1.7;
    context.beginPath();
    context.moveTo(px,py);
    context.lineTo(x+(px-x)*(.71+seed*.19),y+(py-y)*(.71+seed*.19));
    context.stroke();
    if (i%7===0 && p<.44) heatGlow(context,px,py,2.4+seed*3,fade*.34);
  }
}

export function drawTransient(context, bursts, project, reducedMotion, now) {
  for (const burst of bursts) {
    const hit = project(burst.place);
    if (!hit.visible) continue;
    const {x,y} = hit;
    const phase = Math.min(1,(now-burst.start)/burst.duration);
    if (phase >= 1) continue;
    if (burst.participants?.length && burst.type !== 'capture') {
      drawContact(context,burst,hit,project,phase,reducedMotion);
      continue;
    }
    const alpha = 1-phase;
    const rgb = ['supernova','envelope'].includes(burst.type) ? '169,213,255' :
      burst.type === 'capture' ? '210,153,255' : '255,154,78';
    const reach = (burst.type === 'supernova' ? 265 : 107)*(reducedMotion ? .32 : .19+phase*.81);
    const gradient = context.createRadialGradient(x,y,0,x,y,reach);
    gradient.addColorStop(0,color('255,245,225',alpha*.94));
    gradient.addColorStop(.18,color(rgb,alpha*.55));
    gradient.addColorStop(1,color(rgb,0));
    context.fillStyle = gradient;
    context.fillRect(x-reach,y-reach,reach*2,reach*2);
    if (reducedMotion) continue;

    context.strokeStyle = color(rgb,alpha*.82);
    context.lineWidth = 1.2+alpha*2;
    context.beginPath();
    context.arc(x,y,reach*.78,0,TAU);
    context.stroke();
    if (burst.type === 'blast-hit' || burst.type === 'envelope') continue;
    for (let i=0;i<36;i++) {
      const theta = (i*.61803398875 + (burst.place[0]%1)) * TAU;
      const speed = .28 + (i*29%37)/49;
      const travel = reach*phase*1.7*speed;
      const cross = Math.sin(theta)*(i%5===0 ? .71 : 1);
      const px = x+Math.cos(theta)*travel, py = y+cross*travel;
      context.strokeStyle = color(i%4===0 ? '255,244,192' : rgb,alpha*.86);
      context.lineWidth = i%4===0 ? 2.2 : 1;
      context.beginPath();
      context.moveTo(px,py);
      context.lineTo(x+(px-x)*.76,y+(py-y)*.76);
      context.stroke();
    }
  }
}

export function drawBlastFront(context, blast, elapsed, axes, project) {
  if (!blast || elapsed <= blast.at || elapsed-blast.at > 14) return;
  const radius = (elapsed-blast.at)*blast.speed;
  const opacity = .75*Math.max(.1,1-(elapsed-blast.at)/15);
  for (const [ratio,lineWidth] of [[1,2.4],[.91,8]]) {
    context.beginPath();
    let previous = false;
    for (let i=0;i<=100;i++) {
      const angle = TAU*i/100;
      const p = blast.origin.map((value,k) => value+radius*ratio*(axes.right[k]*Math.cos(angle)+axes.up[k]*Math.sin(angle)));
      const mark = project(p);
      if (mark.visible) {
        if (previous) context.lineTo(mark.x,mark.y);
        else context.moveTo(mark.x,mark.y);
      }
      previous = mark.visible;
    }
    context.lineWidth = lineWidth;
    context.strokeStyle = color('141,197,255',opacity*(ratio===1 ? .75 : .18));
    context.stroke();
  }
}

export function drawBlackHole(context, {x,y,size}, elevation, accreting) {
  const r = size;
  const glow = context.createRadialGradient(x,y,r*.80,x,y,r*2.45);
  glow.addColorStop(0,'rgba(0,0,0,0)');
  glow.addColorStop(.38,accreting ? '#f0a048a3' : '#7568816a');
  glow.addColorStop(1,'rgba(0,0,0,0)');
  context.fillStyle = glow;
  context.fillRect(x-r*2.45,y-r*2.45,r*4.9,r*4.9);
  context.fillStyle = '#000';
  context.beginPath();
  context.arc(x,y,r,0,TAU);
  context.fill();
  context.lineWidth = Math.max(1,r*.075);
  context.strokeStyle = accreting ? '#ffd38d' : '#aa99bd';
  context.beginPath();
  context.arc(x,y,r,0,TAU);
  context.stroke();
  if (!accreting) return;
  const flatten = .25+.58*Math.abs(Math.sin(elevation));
  for (let i=0;i<4;i++) {
    context.beginPath();
    context.ellipse(x,y,r*(1.30+i*.19),r*(1.30+i*.19)*flatten,-.25,0,TAU);
    context.strokeStyle = ['#fdefbb','#faad56','#dd663f','#955174'][i];
    context.stroke();
  }
}

export function drawDebris(context,debris,project) {
  if (!debris?.length) return;
  for (const piece of debris) {
    const mark = project(piece.p);
    if (!mark.visible) continue;
    context.fillStyle = '#ffc58de0';
    context.fillRect(mark.x-1.2,mark.y-1.2,2.4,2.4);
  }
}
