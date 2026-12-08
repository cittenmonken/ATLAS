// UTC-to-TT offsets from IERS Bulletin C; future epochs use the last announced offset.
const leapDates=[
  [1972,7],[1973,1],[1974,1],[1975,1],[1976,1],[1977,1],[1978,1],[1979,1],[1980,1],
  [1981,7],[1982,7],[1983,7],[1985,7],[1988,1],[1990,1],[1991,1],[1992,7],[1993,7],
  [1994,7],[1996,1],[1997,7],[1999,1],[2006,1],[2009,1],[2012,7],[2015,7],[2017,1]
].map(([year,month])=>Date.UTC(year,month-1,1));
const MODERN_UTC=Date.UTC(1972,0,1);
const DAY=86400000;
const UNIX_JD=2440587.5;

export function daysFromTdbEpoch(milliseconds,epoch) {
  const utcDays=milliseconds/DAY;
  const offsetDays=utcDays-(epoch-UNIX_JD);
  if (milliseconds<MODERN_UTC) return offsetDays; // Historical dates retain the model's time approximation.
  let offset=10;
  for (const leap of leapDates) {
    if (milliseconds<leap) break;
    offset++;
  }
  const tt=offset+32.184;
  const centuries=(utcDays-(2451545-UNIX_JD)+tt/86400)/36525;
  const anomaly=(357.528+35999.050*centuries)*Math.PI/180;
  const correction=.001658*Math.sin(anomaly+.0167*Math.sin(anomaly));
  return offsetDays+(tt+correction)/86400;
}
