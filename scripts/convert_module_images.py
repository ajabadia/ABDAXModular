"""Convierte y optimiza imagenes de modulos (.jpg/.png) a 512x512 .webp en ABDShared/Assets/modules."""
import argparse
from pathlib import Path
from PIL import Image, ImageOps

REPO_ROOT = Path(__file__).resolve().parent.parent
SPECS_DIR = REPO_ROOT / "specs" / "modules"
DEFAULT_OUT = REPO_ROOT.parent / "ABDShared" / "Assets" / "modules"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--src", default=str(Path.home() / "Downloads"))
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    parser.add_argument("--size", type=int, default=512)
    parser.add_argument("--quality", type=int, default=84)
    args = parser.parse_args()

    src_dir = Path(args.src)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    module_ids = sorted(p.name.replace(".module.json", "") for p in SPECS_DIR.glob("*.module.json"))
    converted = []
    for mod_id in module_ids:
        src_file = next((src_dir / f"{mod_id}{ext}" for ext in (".jpg", ".jpeg", ".png", ".webp") if (src_dir / f"{mod_id}{ext}").is_file()), None)
        if not src_file:
            continue
        with Image.open(src_file) as im:
            rgb = im.convert("RGB")
            fitted = ImageOps.fit(rgb, (args.size, args.size), method=Image.Resampling.LANCZOS)
            dest = out_dir / f"{mod_id}.webp"
            fitted.save(dest, format="WEBP", quality=args.quality, method=6)
            converted.append((mod_id, dest.stat().st_size))

    missing = [m for m in module_ids if not (out_dir / f"{m}.webp").is_file()]
    print(f"Convertidas: {len(converted)} | Total catalogo: {len(module_ids)} | Faltan: {len(missing)}")
    if missing:
        print("Pendientes:", ", ".join(missing))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
