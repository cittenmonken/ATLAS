// NASA/JPL Solar System Dynamics, Approximate Positions of the Planets, Table 1.
// Each pair contains [a, e, I, L, longitude of perihelion, longitude of ascending node] at J2000 and its rate per Julian century.
export const planets = [
  {id:'mercury', name:'水星', en:'Mercury', color:'#c8b7a1', size:5, nominal:[15, 1, 1], base:[.38709927,.20563593,7.00497902,252.25032350,77.45779628,48.33076593], rate:[.00000037,.00001906,-.00594749,149472.67411175,.16047689,-.12534081]},
  {id:'venus', name:'金星', en:'Venus', color:'#efcb85', size:8, nominal:[20, 1, 4], base:[.72333566,.00677672,3.39467605,181.97909950,131.60246718,76.67984255], rate:[.00000390,-.00004107,-.00078890,58517.81538729,.00268329,-.27769418]},
  {id:'earth', name:'地球', en:'Earth–Moon barycenter', color:'#73beff', size:9, nominal:[20, 8, 6], base:[1.00000261,.01671123,-.00001531,100.46457166,102.93768193,0], rate:[.00000562,-.00004392,-.01294668,35999.37244981,.32327364,0]},
  {id:'mars', name:'火星', en:'Mars', color:'#ff9475', size:7, nominal:[40, 2, 25], base:[1.52371034,.09339410,1.84969142,-4.55343205,-23.94362959,49.55953891], rate:[.00001847,.00007882,-.00813131,19140.30268499,.44441088,-.29257343]},
  {id:'jupiter', name:'木星', en:'Jupiter', color:'#e4aa85', size:15, nominal:[400, 10, 600], base:[5.20288700,.04838624,1.30439695,34.39644051,14.72847983,100.47390909], rate:[-.00011607,-.00013253,-.00183714,3034.74612775,.21252668,.20469106]},
  {id:'saturn', name:'土星', en:'Saturn', color:'#f1d69a', size:13, nominal:[600, 25, 1500], base:[9.53667594,.05386179,2.48599187,49.95424423,92.59887831,113.66242448], rate:[-.00125060,-.00050991,.00193609,1222.49362201,-.41897216,-.28867794]},
  {id:'uranus', name:'天王星', en:'Uranus', color:'#83dedc', size:10, nominal:[50, 2, 1000], base:[19.18916464,.04725744,.77263783,313.23810451,170.95427630,74.01692503], rate:[-.00196176,-.00004397,-.00242939,428.48202785,.40805281,.04240589]},
  {id:'neptune', name:'海王星', en:'Neptune', color:'#819cff', size:10, nominal:[10, 1, 200], base:[30.06992276,.00859048,1.77004347,-55.12002969,44.96476227,131.78422574], rate:[.00026291,.00005105,.00035372,218.45945325,-.32241464,-.00508664]}
];

export const DAY = 86400000;
export const JST = 9 * DAY / 24;
export const MIN = Date.UTC(1800, 0, 1) - JST;
export const MAX = Date.UTC(2051, 0, 1) - JST - 1;
const radians = Math.PI / 180;
export const TAU = 2 * Math.PI;

export function elements(body, time) {
  const centuries = (time / DAY + 2440587.5 - 2451545) / 36525;
  const [a, e, inclination, longitude, perihelion, node] =
    body.base.map((value, index) => value + body.rate[index] * centuries);
  return {
    a, e, inclination: inclination * radians, node: node * radians,
    periapsis: (perihelion - node) * radians,
    meanAnomaly: ((((longitude - perihelion) + 180) % 360 + 360) % 360 - 180) * radians
  };
}

export function solveKepler(meanAnomaly, eccentricity) {
  let anomaly = meanAnomaly + eccentricity * Math.sin(meanAnomaly);
  for (let i = 0; i < 16; i++) {
    const correction = (anomaly - eccentricity * Math.sin(anomaly) - meanAnomaly)
      / (1 - eccentricity * Math.cos(anomaly));
    anomaly -= correction;
    if (Math.abs(correction) < 1e-13) break;
  }
  return anomaly;
}

export function orbitPoint(orbit, anomaly) {
  const x = orbit.a * (Math.cos(anomaly) - orbit.e);
  const y = orbit.a * Math.sqrt(1 - orbit.e ** 2) * Math.sin(anomaly);
  const across = x * Math.cos(orbit.periapsis) - y * Math.sin(orbit.periapsis);
  const along = x * Math.sin(orbit.periapsis) + y * Math.cos(orbit.periapsis);
  const projected = along * Math.cos(orbit.inclination);
  return [
    across * Math.cos(orbit.node) - projected * Math.sin(orbit.node),
    across * Math.sin(orbit.node) + projected * Math.cos(orbit.node),
    along * Math.sin(orbit.inclination)
  ];
}

export function position(orbit) {
  return orbitPoint(orbit, solveKepler(orbit.meanAnomaly, orbit.e));
}
