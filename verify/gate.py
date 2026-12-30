#!/usr/bin/env python3
"""Gate checks for Grumpy Granite (stdlib only, no PIL).
Run from the repo root:  python3 verify/gate.py  (exit 0 = all pass)
Checks: main.ts present, screenshots 3-4 / <=256 KiB / PNG-or-JPEG /
long side <=1280 / short side >=480, dossier <=1.5 MiB, main.ts
deterministic (two runs byte-identical), no network refs in game files,
vendor/makefun-game.ts unchanged vs the kit.
"""
import hashlib
import json
import os
import re
import struct
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIT_VENDOR = os.path.expanduser(
    "~/workspace/goals/entri-bounty-game-gratis-make-fun/curling/"
    "best-curling-game-20261228-2125-kit/starter/vendor/makefun-game.ts")
PASS = 0
FAIL = 0


def check(name, ok, detail=""):
    global PASS, FAIL
    if ok:
        PASS += 1
        print(f"PASS  {name}")
    else:
        FAIL += 1
        print(f"FAIL  {name} — {detail}")


def png_size(path):
    with open(path, "rb") as f:
        head = f.read(33)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    w, h = struct.unpack(">II", head[16:24])
    return (w, h)


def jpeg_size(path):
    with open(path, "rb") as f:
        data = f.read()
    if data[:2] != b"\xff\xd8":
        return None
    i = 2
    while i < len(data) - 9:
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", data[i + 5:i + 9])
            return (w, h)
        if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
            i += 2
            continue
        size = struct.unpack(">H", data[i + 2:i + 4])[0]
        i += 2 + size
    return None


def image_size(path):
    return png_size(path) or jpeg_size(path)


# 1. main.ts at the repo root.
check("main.ts exists at repo root",
      os.path.isfile(os.path.join(ROOT, "main.ts")))

# 2. Screenshots.
shots_dir = os.path.join(ROOT, "screenshots")
names = sorted(n for n in os.listdir(shots_dir)
               if not n.startswith(".") and os.path.isfile(os.path.join(shots_dir, n))) \
    if os.path.isdir(shots_dir) else []
check("screenshots: 3-4 images", 3 <= len(names) <= 4, f"found {len(names)}: {names}")
for name in names:
    p = os.path.join(shots_dir, name)
    size = os.path.getsize(p)
    dims = image_size(p)
    check(f"screenshot {name} <=256 KiB", size <= 262144, f"{size} bytes")
    check(f"screenshot {name} is PNG/JPEG", dims is not None, "unreadable header")
    if dims:
        w, h = dims
        check(f"screenshot {name} long side <=1280", max(w, h) <= 1280, f"{w}x{h}")
        check(f"screenshot {name} short side >=480", min(w, h) >= 480, f"{w}x{h}")

# 3. No network references in game files.
NET = re.compile(r"https?://|//[a-zA-Z0-9]|\bfetch\s*\(|XMLHttpRequest")
bad = []
for base, _, files in os.walk(os.path.join(ROOT, "game")):
    for fn in files:
        p = os.path.join(base, fn)
        with open(p, "r", errors="ignore") as f:
            text = f.read()
        if NET.search(text):
            bad.append(os.path.relpath(p, ROOT))
check("game files: no network references", not bad, f"{bad}")

# 4. vendor/makefun-game.ts unchanged vs the kit.
def sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()
v_repo = os.path.join(ROOT, "vendor", "makefun-game.ts")
check("vendor/makefun-game.ts unchanged vs kit",
      os.path.isfile(v_repo) and os.path.isfile(KIT_VENDOR)
      and sha(v_repo) == sha(KIT_VENDOR))

# 5. Determinism: run main.ts twice into two dirs, compare dossier bytes.
out1, out2 = "/tmp/gg-out1", "/tmp/gg-out2"
for d in (out1, out2):
    subprocess.run(["rm", "-rf", d], check=False)
env = dict(os.environ, MAKEFUN_OUTPUT_DIR=out1)
r1 = subprocess.run(["node", "main.ts"], cwd=ROOT, env=env,
                    capture_output=True, text=True)
env2 = dict(os.environ, MAKEFUN_OUTPUT_DIR=out2)
r2 = subprocess.run(["node", "main.ts"], cwd=ROOT, env=env2,
                    capture_output=True, text=True)
check("main.ts run 1 exit 0", r1.returncode == 0, r1.stderr.strip()[:300])
check("main.ts run 2 exit 0", r2.returncode == 0, r2.stderr.strip()[:300])
d1 = os.path.join(out1, "dossier.json")
d2 = os.path.join(out2, "dossier.json")
if os.path.isfile(d1) and os.path.isfile(d2):
    b1 = open(d1, "rb").read()
    b2 = open(d2, "rb").read()
    check("dossier byte-identical across two runs", b1 == b2,
          f"{len(b1)} vs {len(b2)} bytes")
    check("dossier <=1.5 MiB", len(b1) <= 1572864, f"{len(b1)} bytes")
    try:
        doc = json.loads(b1)
        check("dossier parses as JSON", True)
    except Exception as e:
        check("dossier parses as JSON", False, str(e))
else:
    check("dossier.json written by both runs", False, "missing file")

print(f"\n{PASS} passed, {FAIL} failed")
sys.exit(1 if FAIL else 0)
