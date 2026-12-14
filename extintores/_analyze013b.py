import pymupdf

path = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\formatos\QB-GH-FOR-013_REGISTRO_DE_INSPECCION_DE_EXTINTORES.pdf"
doc = pymupdf.open(path)
page = doc[0]
# Find tall thin vertical lines that span the table body (row separators often horizontal)
hs = []
for d in page.get_drawings():
    r = d['rect']
    w = r.width
    h = r.height
    # horizontal lines: wide and short
    if w > 100 and h < 1.5:
        hs.append((round(r.y0, 2), round(r.x0, 1), round(r.x1, 1), round(w, 1)))
hs = sorted(set(hs))
print('horizontal lines', len(hs))
for item in hs:
    print(item)

# Extract logo and extintor images from PDF
for i, img in enumerate(page.get_images(full=True)):
    xref = img[0]
    pix = pymupdf.Pixmap(doc, xref)
    if pix.n > 4:
        pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
    out = fr"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\_pdf_previews\013_img_{i}.png"
    pix.save(out)
    print('img', i, pix.width, pix.height, '->', out)
doc.close()
