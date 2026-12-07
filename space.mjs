export const DEFAULT_YAW = -0.42;
export const DEFAULT_ELEVATION = 0.96;
export const TOP_ELEVATION = Math.PI / 2;
export const MAX_ZOOM = 200;
export const MAX_SOLAR_ZOOM = 2_000_000;
export const SOLAR_UNIT_AU = 60;
export const STELLAR_UNIT_LY = 20;
export const AU_PER_LIGHT_YEAR = 63241.077;

export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const pixelsPerUnit = (width,height,zoom,frame) => Math.min(width,frame?.height ?? height)*.43*zoom;
export const solarPoint = vector => vector.map(value=>value/SOLAR_UNIT_AU);
export const stellarPoint = vector => vector.map(value=>value/STELLAR_UNIT_LY);

export function sceneFrame(width,height,header,footer) {
  const top = Math.min(Math.max(0,header),height*.36);
  const bottom = Math.min(Math.max(0,footer),height*.30);
  const usable = Math.max(1,height-top-bottom);
  return {cx:width/2,cy:top+usable/2,height:usable,top,bottom:top+usable};
}

export function camera(yaw,elevation) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const height = Math.sin(elevation), horizontal = Math.cos(elevation);
  return {
    right:[c,s,0],
    up:[-s*height,c*height,horizontal],
    front:[s*horizontal,-c*horizontal,height]
  };
}

export function projectDisplay(vector,axes,target,zoom,width,height,frame) {
  const relative = vector.map((component,i)=>component-target[i]);
  const scale = pixelsPerUnit(width,height,zoom,frame);
  return {
    x:(frame?.cx ?? width/2)+dot(relative,axes.right)*scale,
    y:(frame?.cy ?? height/2)-dot(relative,axes.up)*scale,
    depth:dot(relative,axes.front),perspective:1,visible:true
  };
}

export function skyProjection(direction,axes,zoom,width,height,frame) {
  const forward = -dot(direction,axes.front);
  const focal = Math.min(width,frame?.height ?? height)*.5*zoom;
  const depth = Math.max(.025,forward);
  return {
    x:(frame?.cx ?? width/2)+dot(direction,axes.right)*focal/depth,
    y:(frame?.cy ?? height/2)-dot(direction,axes.up)*focal/depth,
    visible:forward>.025
  };
}

export function panTarget(target,axes,dx,dy,scale) {
  return target.map((component,i)=>component+(-dx*axes.right[i]+dy*axes.up[i])/scale);
}

export function scaleBar(unitsPerPixel,wanted=68) {
  const units = wanted*unitsPerPixel;
  const decade = 10**Math.floor(Math.log10(units));
  const tick = [1,2,5].filter(value=>value*decade<=units).at(-1)??1;
  const length = tick*decade;
  return {length,pixels:length/unitsPerPixel};
}

export function fitRadiusZoom(radiusAu,fraction) {
  return Math.max(1,Math.min(MAX_SOLAR_ZOOM,fraction*SOLAR_UNIT_AU/(.43*radiusAu)));
}

export function clipSegment(a,b,width,height) {
  if (Math.max(a.x,b.x)<0 || Math.min(a.x,b.x)>width
    || Math.max(a.y,b.y)<0 || Math.min(a.y,b.y)>height) return null;
  if (a.x>=0 && a.x<=width && b.x>=0 && b.x<=width && a.y>=0 && a.y<=height && b.y>=0 && b.y<=height) {
    return [a.x,a.y,b.x,b.y];
  }
  const dx = b.x-a.x, dy = b.y-a.y;
  let enter = 0, leave = 1;
  for (const [delta,margin] of [[-dx,a.x],[dx,width-a.x],[-dy,a.y],[dy,height-a.y]]) {
    if (delta === 0) {
      if (margin < 0) return null;
      continue;
    }
    const edge = margin/delta;
    if (delta < 0) enter = Math.max(enter,edge);
    else leave = Math.min(leave,edge);
    if (enter > leave) return null;
  }
  return [a.x+enter*dx,a.y+enter*dy,a.x+leave*dx,a.y+leave*dy];
}

// A single pinhole camera for nearby objects and directions at infinity.
export function solarCamera(zoom,width,height,frame,offset) {
  const lens=Math.min(zoom,6);
  return {
    cx:frame.cx+offset[0], cy:frame.cy+offset[1],
    focal:Math.min(width,frame.height)*.60*lens,
    distance:(.60/.43)*lens/zoom
  };
}
export function solarProjection(vector,axes,target,view) {
  const relative=vector.map((x,i)=>x-target[i]);
  const depth=dot(relative,axes.front);
  const forward=view.distance-depth;
  const magnification=view.focal/Math.max(view.distance*.0001,forward);
  return {x:view.cx+dot(relative,axes.right)*magnification,y:view.cy-dot(relative,axes.up)*magnification,
    depth,perspective:view.distance/forward,visible:forward>view.distance*.0001};
}
