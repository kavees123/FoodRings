"""Create the standalone CoFID module. Requires Python 3 and openpyxl."""
from collections import Counter
from hashlib import sha256
import json
import math
from pathlib import Path
import sys
from urllib.request import urlopen
from io import BytesIO

from openpyxl import load_workbook

HERE = Path(__file__).resolve().parent
TARGET = HERE.parents[1] / 'app/src/main/assets/world.js'
URL = 'https://assets.publishing.service.gov.uk/media/60538b91e90e07527df82ae4/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx'
DIGEST = '436e9445ef2adb2a75f3d7edd51302de3adad25385f9795fc94ba58bd030e97d'
NUTRIENTS = {
    'KCALS': 'kcal', 'PROT': 'protein', 'CHO': 'carbs', 'FAT': 'fat',
    'AOACFIB': 'fibre', 'TOTSUG': 'sugar', 'NA': 'sodium',
    'SATFOD': 'satFat', 'FODTRANS': 'transFat', 'MONOFOD': 'monoFat',
    'POLYFOD': 'polyFat', 'CHOL': 'cholesterol', 'K': 'potassium',
    'CA': 'calcium', 'FE': 'iron', 'MG': 'magnesium', 'P': 'phosphorus',
    'ZN': 'zinc', 'THIA': 'vitaminB1', 'RIBO': 'vitaminB2', 'NIAC': 'vitaminB3',
    'PANTO': 'vitaminB5', 'VITB6': 'vitaminB6', 'VITB12': 'vitaminB12',
    'VITC': 'vitaminC', 'VITD': 'vitaminD', 'VITE': 'vitaminE',
    'FOLT': 'folate', 'WATER': 'water',
}

def amount(value):
    if value in ('Tr', 'N', None, ''):
        return None
    n = float(value)
    if not math.isfinite(n) or n < 0:
        raise ValueError(value)
    return int(n) if n.is_integer() else n

def convert(data):
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError('Unexpected workbook. Review the release before updating the checksum.')
    workbook = load_workbook(BytesIO(data), read_only=True, data_only=True)
    tables = {}
    fields = set()
    for sheet in ('1.3 Proximates', '1.4 Inorganics', '1.5 Vitamins'):
        rows = workbook[sheet].iter_rows(values_only=True)
        next(rows)
        columns = {name: i for i,name in enumerate(next(rows)) if name in NUTRIENTS}
        assert not fields.intersection(columns)
        fields.update(columns)
        next(rows)
        for row in rows:
            code, name, _, group = row[:4]
            if group.startswith('Q'):  # These use ml, not grams.
                continue
            name = ' '.join(name.split())
            record = tables.setdefault((code, name), {'name':name, 'group':group})
            assert record['name'] == name and record['group'] == group
            record.update({key: amount(row[i]) for key,i in columns.items()})
    assert fields == set(NUTRIENTS)
    filtered = [(code,r['name'],*[r[k] for k in NUTRIENTS])
                for (code, _), r in tables.items()
                if all(r[key] is not None for key in ('KCALS','PROT','CHO','FAT'))]
    counts = Counter(row[1].casefold() for row in filtered)
    return [r for r in filtered if counts[r[1].casefold()] == 1]

if __name__ == '__main__':
    data = Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urlopen(URL, timeout=45).read()
    foods = convert(data)
    js = (HERE / 'lookup.js.in').read_text(encoding='utf-8')
    rows = ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',',':')) for r in foods)
    js = js.replace('/*KEYS*/', json.dumps(list(NUTRIENTS.values()))).replace('/*ROWS*/',rows)
    assert len(js.encode('utf-8')) < 4_000_000
    TARGET.write_text(js, encoding='utf-8')
    print(f'Wrote {len(foods)} CoFID foods to {TARGET} ({TARGET.stat().st_size} bytes)')
