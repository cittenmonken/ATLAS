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

// JPL Table 2a and 2b. Additional terms use b, c, s, f (angles in degrees).
const longRangeElements = {
  mercury: {
    base:[.38709843,.20563661,7.00559432,252.25166724,77.45771895,48.33961819],
    rate:[0,.00002123,-.00590158,149472.67486623,.15940013,-.12214182],nominal:[20,15,1]
  },
  venus: {
    base:[.72332102,.00676399,3.39777545,181.97970850,131.76755713,76.67261496],
    rate:[-.00000026,-.00005107,.00043494,58517.81560260,.05679648,-.27274174],nominal:[40,15,8]
  },
  earth: {
    base:[1.00000018,.01673163,-.00054346,100.46691572,102.93005885,-5.11260389],
    rate:[-.00000003,-.00003661,-.01337178,35999.37306329,.31795260,-.24123856],nominal:[40,15,15]
  },
  mars: {
    base:[1.52371243,.09336511,1.85181869,-4.56813164,-23.91744784,49.71320984],
    rate:[.00000097,.00009149,-.00724757,19140.29934243,.45223625,-.26852431],nominal:[100,40,30]
  },
  jupiter: {
    base:[5.20248019,.04853590,1.29861416,34.33479152,14.27495244,100.29282654],
    rate:[-.00002864,.00018026,-.00322699,3034.90371757,.18199196,.13024619],
    correction:[-.00012452,.06064060,-.35635438,38.35125000],nominal:[600,100,1000]
  },
  saturn: {
    base:[9.54149883,.05550825,2.49424102,50.07571329,92.86136063,113.63998702],
    rate:[-.00003065,-.00032044,.00451969,1222.11494724,.54179478,-.25015002],
    correction:[.00025899,-.13434469,.87320147,38.35125000],nominal:[1000,100,4000]
  },
  uranus: {
    base:[19.18797948,.04685740,.77298127,314.20276625,172.43404441,73.96250215],
    rate:[-.00020455,-.00001550,-.00180155,428.49512595,.09266985,.05739699],
    correction:[.00058331,-.97731848,.17689245,7.67025000],nominal:[2000,30,8000]
  },
  neptune: {
    base:[30.06952752,.00895439,1.77005520,304.22289287,46.68158724,131.78635853],
    rate:[.00006447,.00000818,.00022400,218.46515314,.01009938,-.00606302],
    correction:[-.00041348,.68346318,-.10162547,7.67025000],nominal:[400,15,4000]
  }
};

export const DAY = 86400000;
export const JST = 9 * DAY / 24;
export const MIN = Date.UTC(1800, 0, 1) - JST;
export const MAX = Date.UTC(2051, 0, 1) - JST - 1;
export const LONG_MAX = Date.UTC(3001, 0, 1) - JST - 1;
const radians = Math.PI / 180;
export const TAU = 2 * Math.PI;

export function nominalErrors(body,time) {
  return time>MAX ? longRangeElements[body.id]?.nominal ?? body.nominal : body.nominal;
}

export function elements(body, time, longRange=time>MAX) {
  const centuries = (time / DAY + 2440587.5 - 2451545) / 36525;
  const table = (longRange && longRangeElements[body.id]) || body;
  const [a, e, inclination, longitude, perihelion, node] =
    table.base.map((value,index)=>value+table.rate[index]*centuries);
  const [b,c,s,f]=table.correction ?? [0,0,0,0];
  const phase=f*centuries*radians;
  const mean=longitude-perihelion+b*centuries**2+c*Math.cos(phase)+s*Math.sin(phase);
  return {
    a, e, inclination: inclination * radians, node: node * radians,
    periapsis: (perihelion - node) * radians,
    meanAnomaly: (((mean + 180) % 360 + 360) % 360 - 180) * radians
  };
}

export function solveKepler(meanAnomaly, eccentricity) {
  if (!Number.isFinite(meanAnomaly) || !(eccentricity>=0 && eccentricity<1)) return NaN;
  const turns=Math.round(meanAnomaly/TAU)*TAU;
  const mean=meanAnomaly-turns;
  let lower=mean-eccentricity, upper=mean+eccentricity;
  let anomaly=mean+eccentricity*Math.sin(mean);
  for (let i=0;i<60;i++) {
    const residual=anomaly-eccentricity*Math.sin(anomaly)-mean;
    if (residual===0) return anomaly+turns;
    if (residual>0) upper=anomaly; else lower=anomaly;
    const correction=residual/(1-eccentricity*Math.cos(anomaly));
    if (Math.abs(correction)<1e-13 || upper-lower<1e-13) return anomaly+turns;
    const candidate=anomaly-correction;
    anomaly=candidate>lower && candidate<upper ? candidate : (lower+upper)*.5;
  }
  return anomaly+turns;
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
