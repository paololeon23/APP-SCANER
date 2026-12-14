import pymupdf
import os

base = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\formatos"
out = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\_pdf_extract.txt"

lines = []
for name in sorted(os.listdir(base)):
    if not name.lower().endswith('.pdf'):
        continue
    path = os.path.join(base, name)
    doc = pymupdf.open(path)
    lines.append('=' * 80)
    lines.append(f'{name} pages={doc.page_count}')
    for i, page in enumerate(doc):
        lines.append(f'--- page {i+1} size={page.rect.width:.1f}x{page.rect.height:.1f} ---')
        text = page.get_text('text')
        lines.append(text)
        # also dump drawings count / images
        lines.append(f'[images={len(page.get_images())} drawings={len(page.get_drawings())}]')
    doc.close()

with open(out, 'w', encoding='utf-8') as f:
    f.write('\n'.join(lines))
print('wrote', out, 'chars', sum(len(x) for x in lines))
