import {planetVectors} from './planet-vectors.mjs?v=1';
import {DAY} from './orbits.mjs?v=longrange1';

// Interpolate each coordinate with both the tabulated position and velocity.
export function planetState(id, time) {
  const series = planetVectors[id];
  if (!series) return null;
  const [first, interval, samples] = series;
  const index = (time / DAY + 2440587.5 - first) / interval;
  if (index < 0 || index > samples.length - 1) return null;
  const left = Math.min(Math.floor(index), samples.length - 2);
  const a = samples[left], b = samples[left + 1];
  const t = index - left, t2 = t * t, t3 = t2 * t;
  const p = [], v = [];
  for (let axis = 0; axis < 3; axis++) {
    const delta = b[axis] - a[axis];
    const m0 = a[axis + 3] * interval, m1 = b[axis + 3] * interval;
    p.push(a[axis] + (3 * t2 - 2 * t3) * delta
      + (t3 - 2 * t2 + t) * m0 + (t3 - t2) * m1);
    v.push(((6 * t - 6 * t2) * delta + (3 * t2 - 4 * t + 1) * m0
      + (3 * t2 - 2 * t) * m1) / interval);
  }
  return {p,v};
}
