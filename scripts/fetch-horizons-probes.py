"""Fetch ATLAS spacecraft trajectories directly from NASA/JPL Horizons."""
import csv
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ENDPOINT = "https://ssd.jpl.nasa.gov/api/horizons.api"
MISSIONS = (
    ("voyager1", "ボイジャー1号", "Voyager 1", "#75dfba", "-31", "1977-09-06"),
    ("voyager2", "ボイジャー2号", "Voyager 2", "#f4c982", "-32", "1977-08-21"),
    ("new_horizons", "ニュー・ホライズンズ", "New Horizons", "#a5ccff", "-98", "2006-01-20"),
)
STOP = "2050-01-01"


def julian_day(date):
    midnight = datetime.fromisoformat(date).replace(tzinfo=timezone.utc)
    return midnight.timestamp() / 86400 + 2440587.5


def fetch_vectors(target, start):
    params = {
        "format": "json", "COMMAND": target, "CENTER": "500@10",
        "MAKE_EPHEM": "YES", "OBJ_DATA": "NO", "EPHEM_TYPE": "VECTORS",
        "START_TIME": start, "STOP_TIME": STOP, "STEP_SIZE": "10 d",
        "REF_PLANE": "ECLIPTIC", "REF_SYSTEM": "ICRF", "OUT_UNITS": "AU-D",
        "VEC_TABLE": "1", "CSV_FORMAT": "YES", "VEC_CORR": "NONE", "TIME_TYPE": "TDB",
    }
    query = urlencode({
        key: value if key == "format" else f"'{value}'"
        for key, value in params.items()
    })
    request = Request(ENDPOINT + "?" + query, headers={
        "User-Agent": "ATLAS/1.0 (https://github.com/cittenmonken/ATLAS)",
        "Accept": "application/json",
    })
    with urlopen(request, timeout=40) as response:
        payload = json.load(response)
    if payload.get("error"):
        raise ValueError(payload["error"])
    header, table = payload["result"].split("$$SOE", 1)
    table, _ = table.split("$$EOE", 1)
    for expected in (f"({target})", "Sun (10)", "Ecliptic of J2000.0", "AU-D", "JDTDB"):
        if expected not in header:
            raise ValueError(f"Horizons header for {target} is missing {expected}\n{header}")
    points = []
    for row in csv.reader(table.strip().splitlines()):
        jd, x, y, z = (float(row[i]) for i in (0, 2, 3, 4))
        if not all(map(math.isfinite, (jd, x, y, z))):
            raise ValueError(f"Non-finite vector for {target}")
        points.append([jd, round(x, 10), round(y, 10), round(z, 10)])
    if len(points) < 1500 or points[0][0] != julian_day(start) or not 0 <= julian_day(STOP) - points[-1][0] < 10:
        raise ValueError(f"Unexpected Horizons coverage for {target}")
    if any(b[0] - a[0] != 10 for a, b in zip(points, points[1:])):
        raise ValueError(f"Unexpected cadence for {target}")
    return points


def main():
    missions = []
    for ident, ja, en, color, target, start in MISSIONS:
        points = fetch_vectors(target, start)
        missions.append(dict(id=ident, name=ja, en=en, color=color, samples=points))
        print(f"{en}: {len(points)} vectors, {points[0][0]}–{points[-1][0]} JD TDB")
    retrieved = datetime.now(timezone.utc).date()
    content = (
        f"// Source: NASA/JPL Horizons, directly retrieved {retrieved} (UTC).\n"
        "// Sun-centered geometric J2000 ecliptic vectors, JD TDB and AU.\n"
        "// Sampled every 10 days by Horizons; coordinates rounded to 10 decimal places by ATLAS.\n"
        "// Query parameters: scripts/fetch-horizons-probes.py\n"
        "export const probes = " + json.dumps(missions, ensure_ascii=False, separators=(",", ":")) + ";\n"
    )
    Path(sys.argv[1] if len(sys.argv) > 1 else "probes.mjs").write_text(content, encoding="utf-8")


if __name__ == "__main__":
    main()
