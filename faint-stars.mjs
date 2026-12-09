// Each record stores unsigned 16-bit RA and Dec, a 0.1-mag value
// offset by +2 mag, and a B−V palette index. Catalog metadata is in README.md.
import {eclipticDirection} from './zodiac.mjs?v=catalog1';

const recordSize=6;
export const faintStarCount=100_000;
export const solarStarCount=150_000;
export const starColors=['231,234,243','188,218,255','220,232,255','255,244,221','255,208,154','255,174,121'];

export function decodeFaintStars(encoded,count=faintStarCount,brightnessLimit=11) {
  const raw=atob(encoded);
  if (raw.length!==recordSize*count) throw new Error('Invalid star catalog length');
  const vectors=new Float32Array(count*3);
  const styles=new Uint8Array(count);
  const magnitudes=new Float32Array(count);
  for (let i=0;i<count;i++) {
    const p=i*recordSize;
    const ra=(raw.charCodeAt(p)*256+raw.charCodeAt(p+1))*360/65536;
    const dec=(raw.charCodeAt(p+2)*256+raw.charCodeAt(p+3))*180/65535-90;
    const magnitude=raw.charCodeAt(p+4)/10-2;
    const color=raw.charCodeAt(p+5);
    if (color>=starColors.length) throw new Error('Invalid star color index');
    vectors.set(eclipticDirection([ra,dec]),i*3);
    const brightness=Math.max(0,Math.min(7,Math.round(brightnessLimit-magnitude)));
    magnitudes[i]=magnitude;
    styles[i]=brightness*starColors.length+color;
  }
  return {vectors,styles,magnitudes};
}

export function createFaintStarLayer(catalog) {
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  const {vectors,styles}=catalog;
  const palette=Array.from({length:8*starColors.length},(_,i)=>
    'rgba('+starColors[i%starColors.length]+','+(.19+Math.floor(i/starColors.length)*.075)+')');
  let lastProjection;
  return (target,axes,frame,focal,width,height)=>{
    const {right,up,front}=axes;
    const projection=[...right,...up,...front,frame.cx,frame.cy,frame.top,frame.bottom,focal,width,height];
    if (!lastProjection || projection.some((value,i)=>value!==lastProjection[i])) {
      lastProjection=projection;
      if (canvas.width!==Math.ceil(width)) canvas.width=Math.ceil(width);
      if (canvas.height!==Math.ceil(height)) canvas.height=Math.ceil(height);
      ctx.clearRect(0,0,width,height);
      const left=-frame.cx/focal, rightEdge=(width-frame.cx)/focal;
      const bottom=(frame.cy-frame.bottom)/focal, top=(frame.cy-frame.top)/focal;
      let previousStyle=-1;
      for (let i=0;i<styles.length;i++) {
        const j=i*3, x=vectors[j], y=vectors[j+1], z=vectors[j+2];
        const depth=-(x*front[0]+y*front[1]+z*front[2]);
        if (depth<=.025) continue;
        const horizontal=x*right[0]+y*right[1]+z*right[2];
        if (horizontal<left*depth || horizontal>rightEdge*depth) continue;
        const vertical=x*up[0]+y*up[1]+z*up[2];
        if (vertical<bottom*depth || vertical>top*depth) continue;
        const style=styles[i];
        if (style!==previousStyle) ctx.fillStyle=palette[style];
        previousStyle=style;
        const radius=.48+Math.floor(style/starColors.length)*.06;
        const scale=focal/depth;
        ctx.fillRect(frame.cx+horizontal*scale-radius,frame.cy-vertical*scale-radius,radius*2,radius*2);
      }
    }
    target.drawImage(canvas,0,0);
  };
}
