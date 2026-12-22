"""Read physical coordinates in metres and run the local, read-only TS adapters."""
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
DEFAULT_ROOM = ROOT / "examples/room.json"


def coordinates(data):
    points = []
    for key in ("room_m", "source_m", "receiver_m"):
        v = np.asarray(data[key])
        if v.shape != (3,) or v.dtype.kind not in "iuf" or not np.isfinite(v).all() or min(v) <= 0:
            raise ValueError(f"{key} needs three finite positive numbers")
        points.append(v)
    size, src, mic = points
    if np.any(src >= size) or np.any(mic >= size) or np.array_equal(src, mic):
        raise ValueError("Source and receiver must be distinct points inside the room")
    return tuple(v.tolist() for v in points)


def read_room(path):
    data = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    size, src, mic = coordinates(data)
    count = data.get("students", 20)
    if type(count) is not int or count < 0:
        raise ValueError("students must be a nonnegative integer")
    return dict(room_m=size, source_m=src, receiver_m=mic, students=count)


def engine(mode, room, **options):
    # Pipe small JSON payloads. This also works in a source archive without Git.
    call = subprocess.run(
        ["node", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "engine_probe.mjs", "..", mode],
        cwd=ROOT, input=json.dumps(dict(**room, **options), allow_nan=False),
        text=True, encoding="utf-8", stdout=subprocess.PIPE, check=True)
    return json.loads(call.stdout)
