"""Automatiza la generacion de miniaturas en Gemini Web via Chrome CDP (0 tokens)."""
import argparse
import base64
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
SPECS_DIR = REPO_ROOT / "specs" / "modules"
ASSETS_DIR = REPO_ROOT.parent / "ABDShared" / "Assets" / "modules"
DEFAULT_TXT = REPO_ROOT / "docs" / "temp" / "imagenes.txt"
DEFAULT_URL = "https://gemini.google.com/app/3aa5e8efc52dce39"

MASTER_TEMPLATE = (
    "{module_name} Eurorack modular synth module, 1:1 square icon, front-facing studio product render, "
    "centered on solid dark #0d1117 background. Natural brushed steel side rails and dark matte anodized "
    "aluminum faceplate filling about 85% of vertical frame. Top and bottom corner mounting holes. "
    "Featuring: {description} High-quality hardware clarity with subtle warm amber and cyan LED accents, "
    "intricate technical graphics, metallic nut rings on 3.5mm jacks, and cinematic soft studio lighting "
    "with glints on metallic edges.\n"
    "intenta que la imagen sea muy representativa, que prevalezca que se entienda sobre la espectacularidad "
    "del diseño (que se puede mantener), si es necesario poner textos, título, ponlos.\n"
    "pon el nombre, en gris pero que contraste suficientemente con el fondo, a la izquierda del módulo, en "
    "el fondo libre (no verticalmente en el propio módulo, que puedes ponerlo en la cabecera con otros textos "
    "que consideres) girado 90 grados hacia la izquierda de forma que se lea verticalmente. procura que el "
    "texto caiga a peso en la vertical con el módulo\n"
    "IMPORTANTE: si el módulo emulado viene de un hardware icónico, haz que prevalezca su estética del "
    "hardware, que sea reconocible, pero no 100% igual"
)


def load_missing_specs() -> dict[str, str]:
    missing: dict[str, str] = {}
    for p in sorted(SPECS_DIR.glob("*.module.json")):
        mod_id = p.name.replace(".module.json", "")
        if (ASSETS_DIR / f"{mod_id}.webp").is_file():
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        missing[mod_id] = data.get("metadata", {}).get("name", mod_id)
    return missing


def parse_descriptions(txt_path: Path, target_ids: set[str]) -> dict[str, str]:
    lines = txt_path.read_text(encoding="utf-8", errors="replace").splitlines()
    id_pattern = re.compile(
        r"^(?:\d+\.\s*)?(" + "|".join(re.escape(i) for i in sorted(target_ids, key=len, reverse=True)) + r")(?:\.jpg|\.png)?\b\s*(?:\(|:)",
        re.IGNORECASE,
    )
    found: dict[str, str] = {}
    current_id: str | None = None
    buf: list[str] = []

    def flush() -> None:
        nonlocal current_id, buf
        if current_id:
            text = " ".join(part.strip() for part in buf if part.strip()).strip()
            if text:
                found[current_id] = text
        current_id = None
        buf = []

    for raw in lines:
        s = raw.strip()
        if s.startswith("[NOMBRE DEL MÓDULO]") or s.startswith("IMPORTANTE:"):
            flush()
            continue
        m = id_pattern.match(s)
        if m:
            flush()
            current_id = m.group(1).lower()
            after_colon = s.split(":", 1)[1].strip() if ":" in s else ""
            if after_colon:
                buf.append(after_colon)
        elif current_id is not None:
            if s:
                buf.append(s)
    flush()
    return found


def find_gemini_page(browser, target_url: str):
    for ctx in browser.contexts:
        for page in ctx.pages:
            if "gemini.google.com" in page.url:
                return page
    ctx = browser.contexts[0] if browser.contexts else browser.new_context(accept_downloads=True)
    page = ctx.new_page()
    page.goto(target_url, wait_until="domcontentloaded")
    return page


def wait_for_new_image(page, prev_srcs: set[str], timeout_s: int) -> str:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        imgs = page.evaluate(
            """() => Array.from(document.querySelectorAll('img')).map(img => ({
                src: img.currentSrc || img.src || '',
                w: img.naturalWidth || 0,
                h: img.naturalHeight || 0
            })).filter(x => x.w >= 256 && x.h >= 256 && x.src && !x.src.includes('avatar') && !x.src.includes('profile'))"""
        )
        for item in reversed(imgs):
            if item["src"] not in prev_srcs:
                return item["src"]
        time.sleep(2.0)
    raise TimeoutError(f"No aparecio imagen nueva tras {timeout_s}s")


def save_image_src(page, src: str, dest_no_ext: Path) -> Path:
    if src.startswith("data:"):
        header, b64 = src.split(",", 1)
        ext = ".jpg" if "jpeg" in header or "jpg" in header else ".webp" if "webp" in header else ".png"
        dest = dest_no_ext.with_suffix(ext)
        dest.write_bytes(base64.b64decode(b64))
        return dest

    if src.startswith("http"):
        resp = page.context.request.get(src)
        if resp.ok:
            mime = resp.headers.get("content-type", "image/png").lower()
            ext = ".jpg" if "jpeg" in mime or "jpg" in mime else ".webp" if "webp" in mime else ".png"
            dest = dest_no_ext.with_suffix(ext)
            dest.write_bytes(resp.body())
            return dest

    if src.startswith("blob:"):
        try:
            b64_data = page.evaluate(
                """async (url) => {
                    const res = await fetch(url);
                    const blob = await res.blob();
                    const buf = await blob.arrayBuffer();
                    const bytes = new Uint8Array(buf);
                    let bin = '';
                    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
                    return { mime: blob.type || 'image/png', b64: btoa(bin) };
                }""",
                src,
            )
            mime = b64_data.get("mime", "image/png")
            ext = ".jpg" if "jpeg" in mime or "jpg" in mime else ".webp" if "webp" in mime else ".png"
            dest = dest_no_ext.with_suffix(ext)
            dest.write_bytes(base64.b64decode(b64_data["b64"]))
            return dest
        except Exception:
            pass

    dest = dest_no_ext.with_suffix(".png")
    target = page.locator(f'img[src="{src}"]').first
    if target.count() > 0:
        target.scroll_into_view_if_needed()
        target.screenshot(path=str(dest), type="png")
    else:
        page.locator("img").last.screenshot(path=str(dest), type="png")
    return dest


def ensure_cdp_browser(cdp_url: str) -> None:
    import os
    import urllib.request
    version_url = cdp_url.rstrip("/") + "/json/version"
    try:
        urllib.request.urlopen(version_url, timeout=1).close()
        return
    except Exception:
        pass
    candidates = [
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
        Path(os.environ.get("LOCALAPPDATA", "")) / r"Google\Chrome\Application\chrome.exe",
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
    ]
    exe = next((c for c in candidates if c.is_file()), None)
    if exe is None:
        print("No se encontro Chrome/Edge para lanzar CDP en", cdp_url)
        return
    user_dir = Path(r"C:\temp\chrome-cdp")
    user_dir.mkdir(parents=True, exist_ok=True)
    port = cdp_url.rstrip("/").rsplit(":", 1)[-1]
    subprocess.Popen([str(exe), f"--remote-debugging-port={port}", f"--user-data-dir={user_dir}"])
    for _ in range(20):
        time.sleep(0.5)
        try:
            urllib.request.urlopen(version_url, timeout=1).close()
            return
        except Exception:
            pass
    print("Aviso: el navegador no abrio el puerto CDP", port, "a tiempo.")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--txt", default=str(DEFAULT_TXT))
    parser.add_argument("--out", default=str(Path.home() / "Downloads"))
    parser.add_argument("--cdp", default="http://127.0.0.1:9222")
    parser.add_argument("--url", default=DEFAULT_URL)
    parser.add_argument("--timeout", type=int, default=120)
    parser.add_argument("--delay", type=float, default=3.0)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--only", default="")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--no-convert", action="store_true")
    args = parser.parse_args()

    missing = load_missing_specs()
    if not missing:
        print("0 modulos pendientes de miniatura.")
        return 0

    descs = parse_descriptions(Path(args.txt), set(missing.keys()))
    only_set = {x.strip() for x in args.only.split(",") if x.strip()}
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    queue = [
        (mod_id, missing[mod_id], descs[mod_id])
        for mod_id in missing
        if mod_id in descs
        and (not only_set or mod_id in only_set)
        and not any((out_dir / f"{mod_id}{ext}").is_file() for ext in (".jpg", ".jpeg", ".png", ".webp"))
    ]
    unmatched = [m for m in missing if m not in descs]
    print(f"Pendientes sin .webp: {len(missing)} | Por descargar: {len(queue)}")
    if unmatched:
        print("Sin descripcion en txt:", ", ".join(unmatched))
    if args.limit > 0:
        queue = queue[: args.limit]
    if args.dry_run:
        for i, (mod_id, name, desc) in enumerate(queue, 1):
            print(f"  {i:2d}. {mod_id} ({name}) -> {desc[:80]}...")
        return 0
    if not queue:
        print("Todas las imagenes del lote ya estan descargadas en", out_dir)
        if not args.no_convert:
            subprocess.run([sys.executable, str(REPO_ROOT / "scripts" / "convert_module_images.py"), "--src", str(out_dir)], check=True)
        return 0
    ensure_cdp_browser(args.cdp)
    with sync_playwright() as p:
        browser = p.chromium.connect_over_cdp(args.cdp)
        page = find_gemini_page(browser, args.url)
        page.bring_to_front()
        if page.locator(".cdk-overlay-backdrop-showing").count() > 0 or page.locator("div.ql-editor[contenteditable='true'], [contenteditable='true'][role='textbox']").count() == 0:
            input("Inicia sesion / cierra cualquier aviso en la ventana de Gemini y pulsa Enter aqui...")
        for idx, (mod_id, name, desc) in enumerate(queue, 1):
            prompt = MASTER_TEMPLATE.format(module_name=name, description=desc)
            prev_srcs = set(
                page.evaluate(
                    "() => Array.from(document.querySelectorAll('img')).map(i => i.currentSrc || i.src || '').filter(Boolean)"
                )
            )
            box = page.locator("div.ql-editor[contenteditable='true'], [contenteditable='true'][role='textbox']").first
            box.click()
            box.fill(prompt)
            time.sleep(0.4)
            send_btn = page.locator("button[aria-label*='Enviar'], button[aria-label*='Send'], button.send-button").first
            if send_btn.count() > 0:
                send_btn.click()
            else:
                box.press("Enter")
            print(f"[{idx}/{len(queue)}] Generando {mod_id}...", flush=True)
            img_src = wait_for_new_image(page, prev_srcs, args.timeout)
            saved = save_image_src(page, img_src, out_dir / mod_id)
            print(f"  -> Guardado: {saved}", flush=True)
            time.sleep(args.delay)

    if not args.no_convert:
        subprocess.run([sys.executable, str(REPO_ROOT / "scripts" / "convert_module_images.py"), "--src", str(out_dir)], check=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
