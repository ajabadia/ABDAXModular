#!/usr/bin/env python3
"""Oraculo Nord Modular G1 (g1run.exe) para calibracion A/B contra ABDModular.

Ejecuta g1run.exe como proceso externo (instrumento de medida) pasando la ROM
del Nord Modular OS v3.03b y un patch .pch de prueba.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys

DEFAULT_G1RUN = os.environ.get(
    "ABDM_G1RUN_EXE",
    r"D:\desarrollos\ABDSynths\_RESOURCES\nord modular\G1-Emu-main\build-windows\app\Release\g1run.exe",
)
DEFAULT_OS_UPDATE = os.environ.get(
    "ABDM_G1_ROM_SRC",
    r"D:\desarrollos\ABDSynths\_RESOURCES\nord modular\Nord Modular OS v3.03b Update\Nord Modular OS v3.03b Update.exe",
)


def main() -> int:
    parser = argparse.ArgumentParser(description="Oraculo G1-Emu (g1run.exe) para ABDModular")
    parser.add_argument("--g1run", default=DEFAULT_G1RUN, help="Ruta a g1run.exe")
    parser.add_argument("--rom", default=DEFAULT_OS_UPDATE, help="Ruta a la ROM o Nord Modular OS v3.03b Update.exe")
    parser.add_argument("--list-devices", action="store_true", help="Lista dispositivos de audio/MIDI")
    parser.add_argument("extra", nargs=argparse.REMAINDER, help="Argumentos extra para g1run.exe")
    args = parser.parse_args()

    if not os.path.isfile(args.g1run):
        print(f"ERROR: no existe g1run.exe en {args.g1run}", file=sys.stderr)
        return 1

    cmd = [args.g1run]
    if args.list_devices:
        cmd.append("--list-devices")
    else:
        cmd.append(args.rom)
    cmd.extend(args.extra)

    print("Ejecutando:", " ".join(f'"{c}"' if " " in c else c for c in cmd))
    return subprocess.call(cmd)


if __name__ == "__main__":
    raise SystemExit(main())
