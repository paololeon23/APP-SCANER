import pymupdf
import os
import json

attach = r"c:\Users\CRISTOPHERPAOLOLEONA\.cursor\projects\c-Users-CRISTOPHERPAOLOLEONA-Downloads-QBerries-Lector-DNI-PWA-Camara\attachments\6ee47085-4328-4075-af56-a1247f276763"
fmt = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\formatos"
os.makedirs(fmt, exist_ok=True)

# copy latest attachments into formatos
for name in os.listdir(attach):
    if name.lower().endswith('.pdf'):
        src = os.path.join(attach, name)
        dst = os.path.join(fmt, name.replace('_1.pdf', '.pdf'))
        with open(src, 'rb') as fsrc, open(dst, 'wb') as fdst:
            fdst.write(fsrc.read())

out = []
for name in sorted(os.listdir(fmt)):
    if not name.lower().endswith('.pdf'):
        continue
    path = os.path.join(fmt, name)
    doc = pymupdf.open(path)
    page = doc[0]
    text = page.get_text('text')
    out.append({'file': name, 'w': page.rect.width, 'h': page.rect.height, 'text': text})
    doc.close()

out_path = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\_formats_text.json"
with open(out_path, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
print('wrote', out_path, 'n=', len(out))
