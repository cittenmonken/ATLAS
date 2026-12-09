import {starColors} from './faint-stars.mjs?v=3';

const recordSize=6;
export function decodeLocalStars(buffer,directions) {
  const count=directions.length/3;
  const data=new DataView(buffer);
  if (data.byteLength!==count*recordSize) throw new Error('Invalid AT-HYG distance catalog length');
  const distances=new Float32Array(count);
  const ids=new Uint32Array(count);
  const positions=new Float32Array(directions.length);
  for (let i=0;i<count;i++) {
    const distance=data.getUint16(i*recordSize)*.01;
    const id=data.getUint32(i*recordSize+2);
    if (!distance || !id) throw new Error('Invalid AT-HYG record');
    distances[i]=distance;
    ids[i]=id;
    const j=i*3;
    for (let axis=0;axis<3;axis++) positions[j+axis]=directions[j+axis]*distance;
  }
  return {distances,ids,positions};
}

// Maps a position vector (parsecs) onto the screen. Cache the raster while the view is still.
export function createLocalStarMap(stars,styles) {
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  const colors=starColors.map(color=>color.split(',').map(Number));
  const {positions}=stars;
  let previous, pixels, hits;
  function draw(context,axes,center,frame,pixelsPerPc,width,height) {
    const {right,up,front}=axes;
    const projection=[...right,...up,...front,...center,frame.cx,frame.cy,frame.top,frame.bottom,pixelsPerPc,width,height];
    if (!previous || projection.some((n,i)=>n!==previous[i])) {
      previous=projection;
      const w=Math.ceil(width),h=Math.ceil(height);
      if (!pixels || w!==canvas.width || h!==canvas.height) {
        canvas.width=w;
        canvas.height=h;
        pixels=ctx.createImageData(w,h);
        hits=new Int32Array(w*h);
      }
      const data=pixels.data;
      data.fill(0);
      hits.fill(-1);
      const halfDepth=Math.max(width,frame.height)/pixelsPerPc;
      for (let i=0;i<styles.length;i++) {
        const j=i*3, x=positions[j]-center[0], y=positions[j+1]-center[1], z=positions[j+2]-center[2];
        if (Math.abs(x*front[0]+y*front[1]+z*front[2])>halfDepth) continue;
        const px=Math.round(frame.cx+(x*right[0]+y*right[1]+z*right[2])*pixelsPerPc);
        const py=Math.round(frame.cy-(x*up[0]+y*up[1]+z*up[2])*pixelsPerPc);
        if (px<1 || px>=w-1 || py<Math.max(1,frame.top) || py>=Math.min(h-1,frame.bottom)) continue;
        const p=py*w+px, index=p*4;
        const brightness=Math.floor(styles[i]/colors.length);
        const alpha=66+brightness*25;
        if (data[index+3]>alpha) continue;
        hits[p]=i;
        const color=colors[styles[i]%colors.length];
        for (let k=0;k<3;k++) data[index+k]=color[k];
        data[index+3]=alpha;
        if (brightness<5) continue;
        for (const adjacent of [p-1,p+1,p-w,p+w]) {
          const edge=adjacent*4;
          if (data[edge+3]>=alpha*.25) continue;
          for (let k=0;k<3;k++) data[edge+k]=color[k];
          data[edge+3]=alpha*.25;
        }
      }
      ctx.putImageData(pixels,0,0);
    }
    context.drawImage(canvas,0,0);
  }
  function pick(point) {
    if (!hits) return;
    let nearest=Infinity, index;
    for (let y=Math.max(0,Math.ceil(point.y-8));y<Math.min(canvas.height,point.y+8);y++) {
      for (let x=Math.max(0,Math.ceil(point.x-8));x<Math.min(canvas.width,point.x+8);x++) {
        const i=hits[y*canvas.width+x],distance=(x-point.x)**2+(y-point.y)**2;
        if (i<0 || distance>=nearest || distance>64) continue;
        nearest=distance;
        index=i;
      }
    }
    return index===undefined ? null : {index,distance:Math.sqrt(nearest)};
  }
  return {draw,pick};
}

export function starInSky(vectors,axes,view,point) {
  const x=(point.x-view.cx)/view.focal, y=(view.cy-point.y)/view.focal;
  const ray=axes.right.map((value,i)=>value*x+axes.up[i]*y-axes.front[i]);
  const norm=Math.hypot(...ray);
  const [a,b,c]=ray.map(value=>value/norm);
  let best=1/Math.hypot(1,7/view.focal), index;
  for (let i=0;i<vectors.length;i+=3) {
    const alignment=a*vectors[i]+b*vectors[i+1]+c*vectors[i+2];
    if (alignment<=best) continue;
    best=alignment;
    index=i/3;
  }
  return index;
}

export function drawStellarSurface(canvas,style,id) {
  const ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height,x=w/2,y=h/2,r=Math.min(w,h)*.30;
  const color=starColors[style%starColors.length].split(',').map(Number);
  const rgb=(factor,alpha=1)=>'rgba('+color.map(value=>Math.round(value*factor)).join(',')+','+alpha+')';
  ctx.clearRect(0,0,w,h);
  const halo=ctx.createRadialGradient(x,y,r*.88,x,y,r*1.65);
  halo.addColorStop(0,rgb(1,.60));halo.addColorStop(.22,rgb(1,.17));halo.addColorStop(1,rgb(1,0));
  ctx.fillStyle=halo;
  ctx.fillRect(0,0,w,h);
  const light=ctx.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,'#fffef8');light.addColorStop(.58,rgb(1));light.addColorStop(1,rgb(.48));
  ctx.save();
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.clip();
  ctx.fillStyle=light;
  ctx.fillRect(x-r,y-r,r*2,r*2);
  let state=id;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for (let i=0;i<1550;i++) {
    const radius=Math.sqrt(random()),angle=random()*Math.PI*2;
    const limb=Math.sqrt(1-radius*radius);
    const grain=r*(.004+.018*random());
    ctx.fillStyle=i%3===0 ? rgb(.35,.13*limb) : 'rgba(255,255,255,'+(.16*limb)+')';
    ctx.fillRect(x+r*radius*Math.cos(angle),y+r*radius*Math.sin(angle),grain,grain);
  }
  ctx.restore();
}
