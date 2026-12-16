"""Génère les icônes de l'application (icône C : colonne d'institution, fronton rouge).
Usage : python3 scripts/generate-icons.py   (nécessite Pillow)"""
from pathlib import Path
from PIL import Image, ImageDraw

S = 4096  # suréchantillonnage pour des bords nets
NAVY, DEEP, RED, WHITE = (15, 42, 74), (8, 26, 48), (214, 40, 57), (255, 255, 255)
OUT = Path(__file__).resolve().parent.parent / 'assets'


def background():
    im = Image.new('RGBA', (S, S))
    d = ImageDraw.Draw(im)
    for y in range(S):
        t = y / S
        d.line([(0, y), (S, y)], fill=tuple(int(NAVY[i] * (1 - t) + DEEP[i] * t) for i in range(3)) + (255,))
    return im


def column(im, k=1.0, color=WHITE, accent=RED):
    d = ImageDraw.Draw(im)
    P = lambda x, y: (S / 2 + (x - 0.5) * S * k, S / 2 + (y - 0.5) * S * k)
    d.polygon([P(0.22, 0.36), P(0.50, 0.20), P(0.78, 0.36)], fill=accent + (255,))
    d.rounded_rectangle([*P(0.22, 0.38), *P(0.78, 0.42)], radius=0.01 * S * k, fill=color + (255,))
    for x in (0.28, 0.455, 0.63):
        d.rounded_rectangle([*P(x, 0.45), *P(x + 0.09, 0.70)], radius=0.015 * S * k, fill=color + (255,))
    d.rounded_rectangle([*P(0.20, 0.73), *P(0.80, 0.78)], radius=0.01 * S * k, fill=color + (255,))
    return im


def save(im, name, size, mode='RGBA'):
    im.resize((size, size), Image.LANCZOS).convert(mode).save(OUT / name)


# iOS : 1024 x 1024, opaque (pas de transparence autorisée par Apple)
save(column(background()), 'icon.png', 1024, 'RGB')
save(column(background()), 'favicon.png', 48, 'RGB')
# Écran de démarrage : motif seul sur fond bleu marine (couleur dans app.json)
save(column(Image.new('RGBA', (S, S), (0, 0, 0, 0)), k=0.75), 'splash-icon.png', 1024)
# Android : icône adaptative (zone de sécurité : motif réduit)
save(column(Image.new('RGBA', (S, S), (0, 0, 0, 0)), k=0.6), 'android-icon-foreground.png', 512)
Image.new('RGB', (512, 512), NAVY).save(OUT / 'android-icon-background.png')
save(column(Image.new('RGBA', (S, S), (0, 0, 0, 0)), k=0.6, color=WHITE, accent=WHITE), 'android-icon-monochrome.png', 512)
print('icônes générées dans', OUT)
