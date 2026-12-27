"""Ekstrak body respons yang tersedia dari chat.openference.com.har.

Aset dengan status 304 tidak memiliki body di HAR; untuk itu gunakan
scripts/download-chatbot-assets.cmd yang disediakan terpisah.
"""
from __future__ import annotations

import base64
import json
import re
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HAR = ROOT.parent / "chat.openference.com.har"
OUT = ROOT / "extracted"


def safe_name(url: str) -> str:
    p = urllib.parse.urlparse(url)
    path = p.path.strip("/")
    if not path:
        return "index.html"
    # only keep safe relative path components
    parts = [seg for seg in path.split("/") if re.fullmatch(r"[A-Za-z0-9._-]+", seg)]
    return "/".join(parts) if parts else "index.html"


def main() -> None:
    har = json.loads(HAR.read_text(encoding="utf-8"))
    entries = har.get("log", {}).get("entries", [])
    written: list[tuple[int, str, str, int]] = []
    skipped: list[tuple[int, str, int]] = []

    for idx, entry in enumerate(entries):
        req = entry.get("request", {})
        resp = entry.get("response", {})
        url = req.get("url", "")
        host = urllib.parse.urlparse(url).netloc
        if host != "chat.openference.com":
            continue
        status = resp.get("status")
        content = resp.get("content", {})
        text = content.get("text") or ""
        encoding = content.get("encoding")
        if status == 304 or not text:
            skipped.append((idx, url, status))
            continue
        raw = base64.b64decode(text) if encoding == "base64" else text.encode("utf-8")
        rel = safe_name(url)
        if rel.startswith("api/"):
            # simpan setiap sampel respons API agar tidak saling menimpa
            rel = f"samples/{idx:02d}-{rel.replace('/', '_')}"
        target = OUT / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        written.append((idx, rel, content.get("mimeType") or "", len(raw)))

    print("Diekstrak dari HAR:")
    for idx, rel, mime, size in written:
        print(f"  [{idx:2d}] {rel:60s} {size:9d} B  {mime}")
    print("\nTidak ada body di HAR (perlu download):")
    for idx, url, status in skipped:
        print(f"  [{idx:2d}] {url}  (status {status})")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()
