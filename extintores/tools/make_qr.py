"""Genera QR de instalación con logo QBerries.
Uso:
  python tools/make_qr.py
  python tools/make_qr.py https://tu-sitio.netlify.app/
"""
from pathlib import Path
import sys
import qrcode
from qrcode.constants import ERROR_CORRECT_H
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_URL = "https://qberries-extintores.netlify.app/"
OUT = ROOT / "assets" / "qr-instalar.png"
LOGO = ROOT / "assets" / "logo-qberries.png"


def make(url: str) -> Path:
    qr = qrcode.QRCode(version=None, error_correction=ERROR_CORRECT_H, box_size=18, border=2)
    qr.add_data(url.rstrip("/") + "/")
    qr.make(fit=True)
    img = qr.make_image(fill_color="#14301C", back_color="white").convert("RGBA")

    logo = Image.open(LOGO).convert("RGBA")
    qr_w, qr_h = img.size
    logo_size = int(qr_w * 0.22)
    logo = logo.resize((logo_size, logo_size), Image.Resampling.LANCZOS)
    pad = Image.new("RGBA", (logo_size + 24, logo_size + 24), (255, 255, 255, 255))
    draw = ImageDraw.Draw(pad)
    draw.rounded_rectangle([0, 0, pad.size[0] - 1, pad.size[1] - 1], radius=18, fill=(255, 255, 255, 255))
    pad.paste(logo, (12, 12), logo)
    pos = ((qr_w - pad.size[0]) // 2, (qr_h - pad.size[1]) // 2)
    img.paste(pad, pos, pad)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG")
    return OUT


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_URL
    path = make(url)
    print(path)
    print(url)
