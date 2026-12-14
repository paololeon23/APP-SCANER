import json
from pathlib import Path

data = json.loads(Path(r'c:\Users\CRISTOPHERPAOLOLEONA\Downloads\QBerries_Lector_DNI_PWA_Camara\extintores\_ejemplos_nov.json').read_text(encoding='utf-8'))
for item in data:
    print('='*70)
    print(item['file'], 'pages', item['pages'])
    t = item['content'][0]['text']
    print(t[:2800])
    print('---END---')
