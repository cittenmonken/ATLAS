"""Generate the browser's planetary state vectors directly from JPL Horizons."""
import csv
import json
import math
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

START = "2025-01-01"
STOP = "2031-01-01"
MISSIONS = {"mercury": (199, 1), "venus": (299, 2), "earth": (3, 2),
            "mars": (4, 2), "jupiter": (5, 4), "saturn": (6, 4),
            "uranus": (7, 4), "neptune": (8, 4)}


def vectors(target, days):
    settings = dict(COMMAND=target, CENTER="500@10", MAKE_EPHEM="YES",
                    OBJ_DATA="NO", EPHEM_TYPE="VECTORS", START_TIME=START,
                    STOP_TIME=STOP, STEP_SIZE=f"{days} d", REF_PLANE="ECLIPTIC",
                    REF_SYSTEM="ICRF", OUT_UNITS="AU-D", VEC_TABLE=2,
                    CSV_FORMAT="YES", VEC_CORR="NONE", TIME_TYPE="TDB")
    query = urlencode(dict(format="json", **{k: f"'{v}'" for k, v in settings.items()}))
    request = Request("https://ssd.jpl.nasa.gov/api/horizons.api?" + query,
                      headers={"User-Agent": "ATLAS/1.0 (https://github.com/cittenmonken/ATLAS)"})
    with urlopen(request, timeout=40) as response:
        payload = json.load(response)
    if payload.get("error"):
        raise ValueError(payload["error"])
    header, block = payload["result"].split("$$SOE", 1)
    if not all(word in header for word in (f"({target})", "Sun (10)", "Ecliptic of J2000.0", "AU-D", "JDTDB")):
        raise ValueError(f"Unexpected coordinate system or target {target}")
    rows = csv.reader(block.split("$$EOE", 1)[0].strip().splitlines())
    first = None
    result = []
    for row in rows:
        jd, *vector = [float(row[0]), *map(float, row[2:8])]
        if first is None:
            first = jd
        if len(vector) != 6 or not all(map(math.isfinite, vector)) or jd != first + days * len(result):
            raise ValueError(f"Malformed vector for {target} at {jd} JD TDB")
        result.append([round(value, 12) for value in vector])
    if first != 2460676.5 or len(result) < 500:
        raise ValueError(f"Unexpected ephemeris coverage for {target}")
    print(f"{target}: {len(result)} samples, {first}–{first + (len(result)-1)*days} JD TDB")
    return [first, days, result]


if __name__ == "__main__":
    catalog = {planet: vectors(*query) for planet, query in MISSIONS.items()}
    date = datetime.now(timezone.utc).date()
    export = json.dumps(catalog, separators=(",", ":"))
    header = f"// NASA/JPL Solar System Dynamics · Horizons. Retrieved {date} (UTC).\n"
    Path("planet-vectors.mjs").write_text(header + "export const planetVectors = " + export + ";\n", encoding="utf-8")
