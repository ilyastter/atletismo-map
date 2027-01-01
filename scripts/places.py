"""Rebuild the local postal index from GeoNames ES.zip (CC BY 4.0)."""
import json
import sys
import zipfile
from pathlib import Path

places = []
with zipfile.ZipFile(sys.argv[1]) as archive:
    for line in archive.read('ES.txt').decode().splitlines():
        _, code, town, _, region, province, _, municipality, _, lat, lon, *_ = line.split('\t')
        if region != 'AN':
            continue
        if municipality and town.casefold() == municipality.casefold():
            town = municipality
        places.append([code, town, province, float(lat), float(lon)])
assert len(places) > 2000
Path('public/places.json').write_text(json.dumps(sorted(places), ensure_ascii=False))
