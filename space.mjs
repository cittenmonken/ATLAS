export const DEFAULT_YAW = -0.42;
export const DEFAULT_ELEVATION = 0.96;
export const TOP_ELEVATION = Math.PI / 2;
export const MAX_ZOOM = 200;
const RADIUS = Math.log1p(33);
const MIN_DEPTH = 0.17;

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const pixelsPerUnit = (width, height, zoom) => Math.min(width, height) * .365 * zoom;

export function camera(yaw, elevation) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const height = Math.sin(elevation), horizontal = Math.cos(elevation);
  return {
    right:[c,s,0],
    up:[-s*height,c*height,horizontal],
    front:[s*horizontal,-c*horizontal,height]
  };
}

export function compress(vector) {
  const distance = Math.hypot(...vector);
  const scale = distance ? Math.log1p(distance) / (distance * RADIUS) : 1 / RADIUS;
  return vector.map(component => component * scale);
}

export function projectDisplay(vector, axes, target, zoom, width, height) {
  const relative = vector.map((component,i) => component-target[i]);
  const depth = dot(relative, axes.front);
  const denominator = 1 - depth / 5;
  const perspective = 1 / Math.max(MIN_DEPTH, denominator);
  const pixels = pixelsPerUnit(width, height, zoom) * perspective;
  return {
    x:width/2 + dot(relative, axes.right)*pixels,
    y:height/2 - dot(relative, axes.up)*pixels,
    depth, perspective, visible:denominator >= MIN_DEPTH
  };
}

export function panTarget(target, axes, dx, dy, scale) {
  const next = target.map((component,i) => component + (-dx*axes.right[i]+dy*axes.up[i])/scale);
  const length = Math.hypot(...next);
  return length > 4 ? next.map(value => value * 4 / length) : next;
}
