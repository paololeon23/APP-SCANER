import pymupdf
from collections import defaultdict

path = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\formatos\QB-GH-FOR-013_REGISTRO_DE_INSPECCION_DE_EXTINTORES.pdf"
doc = pymupdf.open(path)
page = doc[0]
blocks = page.get_text('dict')['blocks']
for b in blocks:
    if b.get('type') != 0:
        continue
    for line in b.get('lines', []):
        text = ''.join(s['text'] for s in line['spans']).strip()
        if not text:
            continue
        bbox = line['bbox']
        print(f'{bbox[1]:6.1f} | {text[:80]}')
doc.close()
