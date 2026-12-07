const MIN_SPEED = 1e-30;
const AU_METERS = 149597870700;
export const DEFAULT_ENVIRONMENT = Object.freeze({temperature:2.725,density:0});
export const MAX_DENSITY = .001;

export function validEnvironment(temperature,density) {
  return Number.isFinite(temperature) && temperature>=0 && temperature<=3000
    && Number.isFinite(density) && density>=0 && density<=MAX_DENSITY;
}

// Ideal, uniformly reradiating blackbody with a fixed solar irradiance reference.
export function equilibriumTemperature(background,distanceAu,illuminated=true) {
  if (!(distanceAu>0)) return null;
  return Math.hypot(background**2,illuminated ? 278.3**2/distanceAu : 0)**.5;
}

// Exact update for quadratic drag over a substep with constant density and gas velocity.
export function applyGasDrag(body,gasVelocity,density,days) {
  if (!density || !body.mass || !body.radius || body.kind==='black-hole') return;
  const relative=body.v.map((value,i)=>value-gasVelocity[i]);
  const speed=Math.hypot(...relative);
  if (speed<MIN_SPEED) return;
  const area=Math.PI*(body.radius*1000)**2;
  const factor=1/(1+.5*density*area/(body.mass*1e24)*AU_METERS*speed*days);
  body.v=relative.map((value,i)=>gasVelocity[i]+value*factor);
}
