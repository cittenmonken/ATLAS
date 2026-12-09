#!/usr/bin/env python3
"""Pack the 150,000 nearest eligible AT-HYG v3.2 stars for the solar backdrop."""

import argparse
import base64
import csv
import gzip
import heapq
import itertools
import math
import struct
import textwrap
from pathlib import Path

COUNT = 150_000
HEADER = ("id", "hyg", "hip", "ra", "dec", "dist", "mag", "ci")
RECORD = struct.Struct(">HHBB")


def read_stars(parts):
    fields = None
    for path in parts:
        with gzip.open(path, "rt", encoding="utf-8", newline="") as source:
            rows = csv.reader(source)
            first = next(rows)
            if first[0] == "id":
                fields = dict(zip(HEADER, (first.index(name) for name in HEADER)))
            else:
                if fields is None:
                    raise ValueError("The first AT-HYG part must supply the header")
                rows = itertools.chain([first], rows)
            for row in rows:
                if row[fields["hyg"]] or row[fields["hip"]]:
                    continue
                coordinates = [row[fields[name]] for name in ("ra", "dec", "dist", "mag")]
                if not all(coordinates):
                    continue
                ra, dec, distance, magnitude = map(float, coordinates)
                if not (0 <= ra < 24 and -90 <= dec <= 90 and 0 < distance < 100_000 and -2 <= magnitude <= 20):
                    continue
                color = row[fields["ci"]]
                yield distance, int(row[fields["id"]]), ra, dec, magnitude, float(color) if color else None


def color_index(bv):
    if bv is None or not math.isfinite(bv):
        return 0
    return 1 + sum(bv >= boundary for boundary in (0.1, 0.42, 0.74, 1.25))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("parts", nargs=2, type=Path)
    parser.add_argument("--output", type=Path, default=Path("athyg-v32-solar.txt"))
    parser.add_argument("--positions", type=Path, default=Path("athyg-v32-local.bin"),
                        help="Big-endian distance (0.01 pc) and AT-HYG ID for each backdrop row")
    args = parser.parse_args()
    stars = heapq.nsmallest(COUNT, read_stars(args.parts))
    if len(stars) != COUNT or len({star[1] for star in stars}) != COUNT:
        raise ValueError("Expected 150,000 unique AT-HYG stars")
    stars.sort(key=lambda star: (-star[4], star[1]))
    binary = b"".join(
        RECORD.pack(
            round(ra * 65536 / 24) % 65536,
            round((dec + 90) * 65535 / 180),
            round((mag + 2) * 10),
            color_index(bv),
        )
        for _, _, ra, dec, mag, bv in stars
    )
    args.output.write_text(
        "\n".join(textwrap.wrap(base64.b64encode(binary).decode("ascii"), 120)) + "\n",
        encoding="ascii",
    )
    positions = struct.Struct(">HI")
    args.positions.write_bytes(b"".join(
        positions.pack(round(distance * 100), identifier)
        for distance, identifier, *_ in stars
    ))
    distances = [star[0] for star in stars]
    print(f"{len(stars):,} stars, {min(distances):g}–{max(distances):g} pc; "
          f"magnitude {stars[-1][4]:g}–{stars[0][4]:g}")


if __name__ == "__main__":
    main()
