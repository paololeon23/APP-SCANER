import pymupdf
import os

base = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\formatos"
out_dir = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\_pdf_previews"
os.makedirs(out_dir, exist_ok=True)

for name in sorted(os.listdir(base)):
    if not name.lower().endswith('.pdf'):
        continue
    path = os.path.join(base, name)
    doc = pymupdf.open(path)
    page = doc[0]
    # high-res preview
    pix = page.get_pixmap(matrix=pymupdf.Matrix(1.6, 1.6), alpha=False)
    code = name.split('_')[0] if '_' in name else name[:20]
    out = os.path.join(out_dir, f'{code}_p1.png')
    pix.save(out)
    print('saved', out, pix.width, pix.height)
    doc.close()
