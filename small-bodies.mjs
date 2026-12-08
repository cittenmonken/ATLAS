import {jplSmallBodies} from './jpl-small-bodies.mjs';

// Epoch JD TDB and elements [a(au),e,i,node,periapsis,M,n(deg/day)]. Data sources are in README.
const featured = [
  {"id":"ceres","name":"ケレス","en":"Ceres","group":"dwarf","color":"#aebdc4","size":4,"number":1,"epoch":2461200.5,"orbit":[2.77,0.0797,10.6,80.2,73.3,274,0.214]},
  {"id":"eris","name":"エリス","en":"Eris","group":"dwarf","color":"#d5dbf3","size":5,"number":136199,"epoch":2461200.5,"orbit":[67.9,0.438,43.9,36,151,212,0.00176]},
  {"id":"haumea","name":"ハウメア","en":"Haumea","group":"dwarf","color":"#b6c6f3","size":5,"number":136108,"epoch":2461200.5,"orbit":[43.1,0.194,28.2,122,241,223,0.00349]},
  {"id":"makemake","name":"マケマケ","en":"Makemake","group":"dwarf","color":"#d59d87","size":5,"number":136472,"epoch":2461200.5,"orbit":[45.6,0.159,29,79.3,297,170,0.0032]},
  {"id":"sedna","name":"セドナ","en":"Sedna","group":"outer","color":"#d18e77","size":4,"number":90377,"epoch":2461200.5,"orbit":[543.7195289104732,0.8598824585187618,11.92527582847476,144.5061662673739,311.0987725939751,358.5956944005428,0.00007773948799642578]},
  {"id":"quaoar","name":"クワオアー","en":"Quaoar","group":"outer","color":"#baa8d6","size":4,"number":50000,"epoch":2461200.5,"orbit":[43.15617648834794,0.03520023677935285,7.991575801906905,188.9191248447958,163.2090510089555,292.8487574745446,0.003476479182765016]},
  {"id":"orcus","name":"オルクス","en":"Orcus","group":"outer","color":"#b6c9d8","size":4,"number":90482,"epoch":2461200.5,"orbit":[39.37686537914865,0.2205240628250881,20.55681019612,268.4053519455824,73.56848606705262,189.0972913554275,0.003988800931399829]},
  {"id":"arrokoth","name":"アロコス","en":"Arrokoth","group":"outer","color":"#e4a68a","size":3,"number":486958,"epoch":2461200.5,"orbit":[44.05257835991367,0.03555717645015258,2.450613924655929,159.0377267890618,188.8507463365642,310.9839309924138,0.003370909362685521]},
  {"id":"gonggong","name":"ゴンゴン","en":"Gonggong","group":"outer","color":"#c98e92","size":4,"number":225088,"epoch":2461200.5,"orbit":[66.86661190417512,0.5042505839963521,30.89906425181774,336.8383161203474,206.623184530824,111.6647979473153,0.001802561522887205]},
  {"id":"vesta","name":"ベスタ","en":"Vesta","group":"asteroid","color":"#bfa997","size":4,"number":4,"epoch":2461200.5,"orbit":[2.361366,0.0902037,7.14393,103.70135,151.46856,81.19019,0.27161836]},
  {"id":"pluto","name":"冥王星","en":"Pluto","group":"dwarf","color":"#dec2a6","size":5,"number":134340,"epoch":2451545,"orbit":[39.48168677,0.24880766,17.14175,110.30347,113.76328999999998,14.86205000000001,0.003975265017667844]},
  {"id":"pallas","name":"パラス","en":"Pallas","group":"asteroid","color":"#c4b4a5","size":3,"number":2,"epoch":2461200.5,"orbit":[2.769559,0.2307001,34.93279,172.88661,310.96993,254.24963,0.2138396]},
  {"id":"eros","name":"エロス","en":"Eros","group":"asteroid","color":"#c4b4a5","size":3,"number":433,"epoch":2461200.5,"orbit":[1.458244,0.222878,10.82855,304.26797,178.91814,62.51145,0.5597150425430125]},
  {"id":"bennu","name":"ベンヌ","en":"Bennu","group":"asteroid","color":"#c4b4a5","size":3,"number":101955,"epoch":2460000.5,"orbit":[1.125996,0.203719,6.0339,1.9973,65.3366,162.57668,0.8249108285043504]},
  {"id":"ryugu","name":"リュウグウ","en":"Ryugu","group":"asteroid","color":"#bdab9e","size":3,"number":162173,"epoch":2461200.5,"orbit":[1.19,0.191,5.87,251,212,62.3,0.758]},
  {"id":"itokawa","name":"イトカワ","en":"Itokawa","group":"asteroid","color":"#d1bda5","size":3,"number":25143,"epoch":2461200.5,"orbit":[1.32,0.28,1.62,69.1,163,171,0.647]},
  // Illustrative JPL element-table snapshots. MJD converted to JD; n from the two-body period.
  ...[
    ['juno','ジュノー','Juno',3,55400,2.6700912,.25498122,12.98211,169.91138,248.10807,32.0960832],
    ['1927-la','1927 LA','1927 LA',null,25051,3.3440715,.33361827,17.63150,191.71742,341.10951,45.7201727],
    ['1935-uz','1935 UZ','1935 UZ',null,28097,2.1575113,.25129007,4.75775,134.51847,281.18859,342.3961099],
    ['a-2018-v3','A/2018 V3','A/2018 V3',null,58643,121.4442887,.98897009,164.97713,308.65536,3.49875,359.9324692]
  ].map(([id,name,en,number,epoch,a,e,i,node,w,m])=>({
    id,name,en,number,group:a>30?'outer':'asteroid',size:3,color:'#c4ac97',epoch:epoch+2400000.5,
    orbit:[a,e,i,node,w,m,.9856076686/a**1.5]
  }))
];

const existing=new Set(featured.map(body=>String(body.number ?? body.name)));
const extra=jplSmallBodies.filter(([designation])=>!existing.has(designation))
  .map(([designation,name,type,epoch,...orbit])=>({
    id:'sbdb-'+designation.toLowerCase().replace(/[^a-z0-9]+/g,'-'),designation,
    name:name ? designation+' '+name : designation,
    en:name ?? designation,number:/^\d+$/.test(designation) ? Number(designation) : null,
    group:type==='TNO'?'outer':'asteroid',orbitClass:type,epoch,orbit,
    size:3,color:type==='TNO'?'#aeb9dd':'#c4ac97',catalogOnly:true
  }));
export const smallBodies=[...featured,...extra];
