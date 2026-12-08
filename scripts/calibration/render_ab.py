#!/usr/bin/env python3
"""Pipeline A/B para comparar Nord Modular G1 (.pch) contra ABDModular (.abdmod).

1. Convierte un .pch a .abdmod usando WebUI/src/io/pchImporter.mjs (Node).
2. Compara dos WAVs (G1 vs ABDModular) usando scripts/calibration/compare.py.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def convert_pch(pch_path: str, out_abdmod: str) -> None:
    js = f"""
import fs from 'node:fs';
import {{ importPchToAbdmod }} from './WebUI/src/io/pchImporter.mjs';
import {{ loadSpecs }} from './scripts/generate_registry.mjs';
const pch = fs.readFileSync({pch_path!r}, 'utf8');
const specs = loadSpecs();
const res = importPchToAbdmod(pch, specs, {{ name: {os.path.basename(pch_path)!r} }});
fs.writeFileSync({out_abdmod!r}, JSON.stringify(res.patch, null, 2));
console.log('Convertido:', res.patch.rack.modules.length, 'modulos,', res.patch.cables.length, 'cables');
"""
    subprocess.check_call(["node", "--input-type=module", "-e", js], cwd=ROOT)


def main() -> int:
    parser = argparse.ArgumentParser(description="Pipeline A/B G1 (.pch) vs ABDModular")
    parser.add_argument("--pch", help="Ruta al .pch de origen")
    parser.add_argument("--out-abdmod", default=os.path.join(ROOT, "scratch", "ab_test", "patch.abdmod"))
    parser.add_argument("--g1-wav", help="WAV de referencia de G1-Emu")
    parser.add_argument("--abdm-wav", help="WAV renderizado por ABDModular")
    args = parser.parse_args()

    if args.pch:
        os.makedirs(os.path.dirname(args.out_abdmod), exist_ok=True)
        convert_pch(args.pch, args.out_abdmod)

    if args.g1_wav and args.abdm_wav:
        cmp_script = os.path.join(os.path.dirname(__file__), "compare.py")
        return subprocess.call([sys.executable, cmp_script, args.g1_wav, args.abdm_wav])

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
