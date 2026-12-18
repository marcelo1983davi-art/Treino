"""Gera os PNGs do PWA a partir de icons/icon.svg.

Roda no GitHub Actions (runner tem rede para instalar o cairosvg);
localmente: pip install cairosvg && python3 scripts/gerar_icones.py
Os PNGs sao commitados pelo workflow .github/workflows/gerar-icones.yml,
porque o envio manual de codigo e somente texto UTF-8.
"""
from pathlib import Path
import cairosvg

ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / "icons" / "icon.svg"
SAIDAS = {
    "icon-192.png": 192,          # Chrome Android: minimo instalavel
    "icon-512.png": 512,          # Chrome Android: tela de abertura
    "icon-maskable-512.png": 512, # Android adaptativo (SVG ja tem area segura)
    "apple-touch-icon.png": 180,  # iPhone: icone na Tela de Inicio
}

for nome, tamanho in SAIDAS.items():
    destino = ROOT / "icons" / nome
    cairosvg.svg2png(url=str(SVG), write_to=str(destino),
                     output_width=tamanho, output_height=tamanho)
    print("gerado", destino.relative_to(ROOT), tamanho)
