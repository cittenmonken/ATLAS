import {messier} from './messier.mjs';
import {eclipticDirection,LIGHT_YEARS_PER_PC} from './zodiac.mjs?v=catalog1';

// Approximate catalog centres (J2000 degrees) and rounded distances in light-years.
const hubble='https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/';
const catalog = [
  {id:'lmc',name:'大マゼラン雲',kind:'不規則銀河',ra:80.89,dec:-69.76,distance:160000,shape:'cloud',tone:'171,188,235',source:'https://science.nasa.gov/earth/earth-observatory/the-galaxy-next-door/'},
  {id:'smc',name:'小マゼラン雲',kind:'不規則銀河',ra:13.19,dec:-72.83,distance:200000,shape:'cloud',tone:'169,201,233',source:'https://science.nasa.gov/missions/hubble/hubble-captures-a-neighbors-colorful-clouds/'},
  {id:'m31',name:'アンドロメダ銀河',kind:'渦巻銀河 · M31',ra:10.685,dec:41.269,distance:2500000,shape:'disk',tone:'206,190,170',source:hubble+'messier-31/'},
  {id:'m45',name:'プレアデス星団',kind:'散開星団 · M45',ra:56.85,dec:24.12,distance:445,shape:'cluster',tone:'163,202,255',source:hubble+'messier-45/'},
  {id:'m13',name:'ヘルクレス座球状星団',kind:'球状星団 · M13',ra:250.42,dec:36.46,distance:25000,shape:'globular',tone:'245,209,155',source:hubble+'messier-13/'},
  {id:'m42',name:'オリオン大星雲',kind:'散光星雲 · M42',ra:83.82,dec:-5.39,distance:1500,shape:'nebula',tone:'236,143,185',source:hubble+'messier-42/'},
  {id:'m57',name:'環状星雲',kind:'惑星状星雲 · M57',ra:283.40,dec:33.03,distance:2000,shape:'ring',tone:'124,215,219',source:hubble+'messier-57/'}
];

const profiles={
  snr:['超新星残骸','nebula','213,137,152'],
  gc:['球状星団','globular','239,217,178'],
  oc:['散開星団','cluster','174,206,255'],
  sfr:['星形成領域','nebula','226,147,172'],
  pn:['惑星状星雲','ring','132,215,205'],
  rn:['反射星雲','nebula','151,189,246'],
  s:['渦巻銀河','disk','220,196,186'],
  e:['楕円銀河','cloud','228,208,171'],
  i:['不規則銀河','cloud','168,193,234'],
  pos:['天体群','cluster','204,213,229']
};
// Heliocentric distances R_Sun (kpc), Harris 1996 (2010 edition), AJ 112, 1487.
const harris='https://physics.mcmaster.ca/Fac_Harris/mwgc.dat';
const globularKpc={
  m2:11.5,m3:10.2,m4:2.2,m5:7.5,m9:7.9,m10:4.4,m12:4.8,m14:9.3,
  m15:10.4,m19:8.8,m22:3.2,m28:5.5,m30:8.1,m53:17.9,m54:26.5,m55:5.4,
  m56:9.4,m62:6.8,m68:10.3,m69:8.8,m70:9.0,m71:4.0,m72:17.0,m75:20.9,
  m79:12.9,m80:10.0,m92:8.3,m107:6.4
};
const messierDistances={
  m6:[1600,'https://science.nasa.gov/image-article/apod-2025-july-19-messier-6/'],
  m7:[980,hubble+'messier-7/'],
  m11:[6200,hubble+'messier-11/'],
  m16:[7000,hubble+'messier-16/']
};
const named={
  m1:['かに星雲',6500],m8:['干潟星雲'],m16:['わし星雲'],m17:['オメガ星雲'],
  m20:['三裂星雲'],m27:['亜鈴状星雲'],m33:['さんかく座銀河'],m44:['プレセペ星団'],
  m51:['子持ち銀河',31000000],m81:['ボーデの銀河'],m82:['葉巻銀河',12000000],
  m87:['おとめ座A銀河'],m101:['回転花火銀河'],m104:['ソンブレロ銀河']
};
const photos={
  hip70890:['potw1343a','ESA/Hubble & NASA'],
  hip32349:['heic0516a','NASA, ESA, H. Bond (STScI) and M. Barstow (University of Leicester)'],
  m1:['heic0515a','NASA, ESA and Allison Loll/Jeff Hester (Arizona State University); acknowledgment: Davide De Martin (ESA/Hubble)'],
  m13:['opo0840a','NASA, ESA, and the Hubble Heritage Team (STScI/AURA)'],
  m31:['heic1502a','NASA, ESA, J. Dalcanton (University of Washington, USA), B. F. Williams (University of Washington, USA), L. C. Johnson (University of Washington, USA), the PHAT team, and R. Gendler'],
  m42:['heic0601a','NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team'],
  m51:['heic0506a','NASA, ESA, S. Beckwith (STScI), and the Hubble Heritage Team (STScI/AURA)'],
  m57:['heic1310a','NASA, ESA, and C. Robert O’Dell (Vanderbilt University)'],
  m82:['heic0604a','NASA, ESA, and the Hubble Heritage Team (STScI/AURA); acknowledgment: J. Gallagher (University of Wisconsin), M. Mountain (STScI) and P. Puxley (NSF)']
};

export function deepSkyCatalog(stars) {
  const featured = [
    [70890,'プロキシマ・ケンタウリ','245,148,111'],[32349,'シリウス','190,213,255'],[91262,'ベガ','186,215,255'],
    [24436,'リゲル','166,197,255'],[11767,'北極星','255,233,196']
  ].flatMap(([hip,name,tone])=>{
    const star=stars.find(row=>row[4]===hip && row[2]>0);
    return star ? [{id:'hip'+hip,name,kind:'恒星',ra:star[0],dec:star[1],
      distance:Math.round(star[2]*LIGHT_YEARS_PER_PC*10)/10,shape:'star',tone,magnitude:star[5],designation:'HIP '+hip,english:star[3]}] : [];
  });
  const existing=new Map(catalog.map(entry=>[entry.id,entry]));
  for (const [designation,alternate,english,type,magnitude,ra,dec] of messier) {
    const id=designation.toLowerCase();
    const [kind,shape,tone]=profiles[type] ?? profiles.pos;
    const [name,distance]=named[id] ?? [];
    const [measuredDistance,distanceSource]=globularKpc[id] ?
      [Math.round(globularKpc[id]*LIGHT_YEARS_PER_PC*10)*100,harris] : messierDistances[id] ?? [];
    const entry=existing.get(id) ?? {id,name:name ?? designation,kind,shape,tone,distance:measuredDistance ?? distance,ra,dec,
      source:distanceSource ?? 'https://science.nasa.gov/gallery/hubbles-messier-catalog/'};
    Object.assign(entry,{designation,alternate,english,magnitude});
    existing.set(id,entry);
  }
  return [...existing.values(),...featured].map(entry=>{
    const direction=eclipticDirection([entry.ra,entry.dec]);
    const [photo,credit]=photos[entry.id] ?? [];
    return {...entry,direction,vector:entry.distance ? direction.map(value=>value*entry.distance) : null,
      photo:photo && {image:'https://cdn.esahubble.org/archives/images/screen/'+photo+'.jpg',
        page:'https://esahubble.org/images/'+photo+'/',credit}};
  });
}
