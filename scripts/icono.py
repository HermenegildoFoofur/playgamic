#!/usr/bin/env python3
"""Iconos de Playgamic sin dependencias: PNG 16..512 y favicon.ico.

Dibuja un cuadrado redondeado con degradado azul y la ficha (meeple) en blanco.
Se dibuja cada tamaño por separado con supermuestreo para que los bordes salgan
suaves. Uso: python3 scripts/icono.py public
"""
import math
import os
import struct
import sys
import zlib

A = (0, 122, 255)      # acento claro
B = (0, 179, 199)      # turquesa
RADIO = 28 / 128       # esquina redondeada, en fracción del lado

# Meeple sobre rejilla de 0..128
CABEZA = (64.0, 31.0, 13.0)
CUERPO = [(53, 44), (75, 44), (80, 54), (99, 56), (99, 74), (82, 74),
          (88, 112), (40, 112), (46, 74), (29, 74), (29, 56), (48, 54)]


def en_poligono(x, y, puntos):
    dentro = False
    n = len(puntos)
    for i in range(n):
        x1, y1 = puntos[i]
        x2, y2 = puntos[(i + 1) % n]
        if (y1 > y) != (y2 > y):
            xx = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
            if xx > x:
                dentro = not dentro
    return dentro


def muestra(lado, x, y):
    """Devuelve (r, g, b, a) para el punto (x, y) en píxeles."""
    fx, fy = x / lado, y / lado
    # esquina redondeada
    dx = min(fx, 1 - fx)
    dy = min(fy, 1 - fy)
    alfa = 1.0
    if dx < RADIO and dy < RADIO:
        alfa = max(0.0, min(1.0, (RADIO - math.hypot(RADIO - dx, RADIO - dy)) * lado + 0.5))
    t = fx * 0.6 + fy * 0.4
    r = A[0] + (B[0] - A[0]) * t
    g = A[1] + (B[1] - A[1]) * t
    b = A[2] + (B[2] - A[2]) * t
    # glifo en coordenadas 0..128
    gx, gy = fx * 128, fy * 128
    if math.hypot(gx - CABEZA[0], gy - CABEZA[1]) <= CABEZA[2] or en_poligono(gx, gy, CUERPO):
        r = g = b = 255.0
    return r, g, b, alfa


def render(lado, ss=4):
    px = []
    for py in range(lado):
        fila = []
        for pxx in range(lado):
            sr = sg = sb = sa = 0.0
            for i in range(ss):
                for j in range(ss):
                    r, g, b, a = muestra(lado, pxx + (j + 0.5) / ss, py + (i + 0.5) / ss)
                    sr += r * a
                    sg += g * a
                    sb += b * a
                    sa += a
            n = ss * ss
            if sa > 0:
                fila += [int(sr / sa), int(sg / sa), int(sb / sa), int(255 * sa / n)]
            else:
                fila += [0, 0, 0, 0]
        px.append(bytes(fila))
    return px


def escribir_png(ruta, lado, filas):
    crudo = b''.join(b'\x00' + f for f in filas)

    def trozo(tipo, cuerpo):
        return struct.pack('>I', len(cuerpo)) + tipo + cuerpo + struct.pack('>I', zlib.crc32(tipo + cuerpo) & 0xffffffff)

    cab = struct.pack('>IIBBBBB', lado, lado, 8, 6, 0, 0, 0)
    with open(ruta, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + trozo(b'IHDR', cab) + trozo(b'IDAT', zlib.compress(crudo, 9)) + trozo(b'IEND', b''))


def escribir_ico(ruta, lista):
    cab = struct.pack('<HHH', 0, 1, len(lista))
    off = 6 + 16 * len(lista)
    ent, trozos = b'', []
    for lado, ruta_png in lista:
        datos = open(ruta_png, 'rb').read()
        ancho = 0 if lado >= 256 else lado
        ent += struct.pack('<BBBBHHII', ancho, ancho, 0, 0, 1, 32, len(datos), off)
        off += len(datos)
        trozos.append(datos)
    with open(ruta, 'wb') as f:
        f.write(cab + ent + b''.join(trozos))


def main():
    destino = sys.argv[1] if len(sys.argv) > 1 else 'public'
    os.makedirs(destino, exist_ok=True)
    hechos = []
    for lado in (512, 256, 192, 180, 128, 64, 48, 32, 16):
        ruta = os.path.join(destino, f'icono-{lado}.png')
        escribir_png(ruta, lado, render(lado))
        hechos.append((lado, ruta))
    escribir_ico(os.path.join(destino, 'favicon.ico'), [x for x in hechos if x[0] <= 256])
    # nombres que esperan el HTML y el manifiesto
    os.replace(os.path.join(destino, 'icono-180.png'), os.path.join(destino, 'apple-touch-icon.png'))
    for lado in (256, 128, 64, 48, 32, 16):
        os.remove(os.path.join(destino, f'icono-{lado}.png'))
    print('iconos listos en', destino)


if __name__ == '__main__':
    main()
