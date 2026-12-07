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

export function deepSkyCatalog(stars) {
  const featured = [
    [32349,'シリウス','190,213,255'],[91262,'ベガ','186,215,255'],
    [24436,'リゲル','166,197,255'],[11767,'北極星','255,233,196']
  ].flatMap(([hip,name,tone])=>{
    const star=stars.find(row=>row[4]===hip && row[2]>0);
    return star ? [{id:'hip'+hip,name,kind:'恒星',ra:star[0],dec:star[1],
      distance:Math.round(star[2]*LIGHT_YEARS_PER_PC*10)/10,shape:'star',tone}] : [];
  });
  return [...catalog,...featured].map(entry=>{
    const direction=eclipticDirection([entry.ra,entry.dec]);
    return {...entry,direction,vector:direction.map(value=>value*entry.distance)};
  });
}
