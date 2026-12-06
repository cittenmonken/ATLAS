const TAU = 2*Math.PI;

function color(rgb,alpha) {
  return 'rgba('+rgb+','+Math.max(0,alpha)+')';
}

export function drawTransient(context, bursts, project, reducedMotion, now) {
  for (const burst of bursts) {
    const hit = project(burst.place);
    if (!hit.visible) continue;
    const {x,y} = hit;
    const phase = Math.min(1,(now-burst.start)/burst.duration);
    if (phase >= 1) continue;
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
