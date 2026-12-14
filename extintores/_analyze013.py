import pymupdf

path = r"c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\formatos\QB-GH-FOR-013_REGISTRO_DE_INSPECCION_DE_EXTINTORES.pdf"
doc = pymupdf.open(path)
page = doc[0]
print('page', page.rect)
# horizontal lines y positions
ys = sorted({round(d['rect'].y0, 1) for d in page.get_drawings() if abs(d['rect'].y1 - d['rect'].y0) < 1.2})
print('horiz-ish y count', len(ys))
print('y sample', ys[:40], '...', ys[-10:])
# vertical lines
xs = sorted({round(d['rect'].x0, 1) for d in page.get_drawings() if abs(d['rect'].x1 - d['rect'].x0) < 1.2})
print('vert-ish x count', len(xs))
print('x sample', xs)

# words with positions for header area
words = page.get_text('words')
# find N° DE EXTINTOR related
for w in words:
    t = w[4]
    if any(k in t.upper() for k in ['EXTINTOR', 'ANOMAL', 'ESTADO', 'OBS', 'CAPAC', 'HIDRO', 'VENC', 'CÓDIGO', 'AREA', 'ÁREA']):
        print(f'{w[4]!r} @ ({w[0]:.1f},{w[1]:.1f})-({w[2]:.1f},{w[3]:.1f})')
doc.close()
