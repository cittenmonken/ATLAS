const MIN_SPEED = 1e-30;
const AU_METERS = 149597870700;
export const PHYSICAL_CONSTANTS = Object.freeze({gravity:6.67430e-11,lightSpeed:299792458,radiation:5.670374419e-8});
export const DEFAULT_ENVIRONMENT = Object.freeze({temperature:2.725,density:0,constants:PHYSICAL_CONSTANTS});
export const CONSTANT_MULTIPLIER_LIMITS = Object.freeze({min:1e-6,max:1e6});

export function validConstants(constants) {
  return Object.entries(PHYSICAL_CONSTANTS).every(([key,value])=>{
    const ratio=constants[key]/value;
    return Number.isFinite(ratio) && ratio>=CONSTANT_MULTIPLIER_LIMITS.min && ratio<=CONSTANT_MULTIPLIER_LIMITS.max;
  });
}
export function usesCustomGravity(constants) {
  return constants.gravity!==PHYSICAL_CONSTANTS.gravity || constants.lightSpeed!==PHYSICAL_CONSTANTS.lightSpeed;
}

export function modelIssue(state) {
  const constants=state.environment?.constants ?? PHYSICAL_CONSTANTS;
  if (!Number.isFinite(state.elapsed) || Math.abs(state.time+state.elapsed*86400000)>8.64e15 ||
      state.bodies.some(body=>!body.p.every(Number.isFinite) || !body.v.every(Number.isFinite)
        || !Number.isFinite(body.mass) || !Number.isFinite(body.radius))) return 'non-finite';
  if (state.allowNewtonianApproximation) return '';
  if (state.extremeProperties || usesCustomGravity(constants) || state.bodies.some(body=>body.active && body.custom)) {
    const center=state.bodies[0].v;
    const maxSpeed=.3*constants.lightSpeed*86400/AU_METERS;
    if (state.bodies.some(body=>body.active && Math.hypot(...body.v.map((value,i)=>value-center[i]))>=maxSpeed)
      || (state.blast?.speed ?? 0)>=maxSpeed) return 'relativity';
  }
  return '';
}
export const MAX_DENSITY = .001;

export function validEnvironment(temperature,density) {
  return Number.isFinite(temperature) && temperature>=0 && temperature<=3000
    && Number.isFinite(density) && density>=0 && density<=MAX_DENSITY;
}

// Ideal, uniformly reradiating blackbody with a fixed solar irradiance reference.
export function equilibriumTemperature(background,distanceAu,illuminated=true,radiation=PHYSICAL_CONSTANTS.radiation) {
  if (!(distanceAu>0)) return null;
  return Math.hypot(background**2,illuminated ? 278.3**2/distanceAu*Math.sqrt(PHYSICAL_CONSTANTS.radiation/radiation) : 0)**.5;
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
