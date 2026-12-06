export const DEFAULT_YAW = -0.42;
export const DEFAULT_ELEVATION = 0.86;
export const TOP_ELEVATION = Math.PI / 2;

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function camera(yaw, elevation) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const height = Math.sin(elevation), horizontal = Math.cos(elevation);
  return {
    right: [c, s, 0],
    up: [-s * height, c * height, horizontal],
    front: [s * horizontal, -c * horizontal, height]
  };
}

export function project(vector, axes, view, zoom, width, height) {
  const distance = Math.hypot(...vector);
  const radius = view === 'all' ? Math.log1p(33) : 1.9;
  const compression = view === 'all' && distance ? Math.log1p(distance) / distance : 1;
  const depth = dot(vector, axes.front) * compression / radius;
  const perspective = 1 / (1 - depth / 5);
  const pixels = Math.min(width, height) * .40 * zoom * perspective * compression / radius;
  return {
    x: width / 2 + dot(vector, axes.right) * pixels,
    y: height / 2 - dot(vector, axes.up) * pixels,
    depth, perspective
  };
}
