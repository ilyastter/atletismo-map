"""Source adapters yield event dictionaries. Publish only validated snapshots."""
import datetime as dt
import io
import json
import re
import sys
from statistics import median
import unicodedata
import urllib.request
import zipfile
from pathlib import Path
from xml.etree import ElementTree

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
PLACES = json.loads((PUBLIC / 'places.json').read_text())
PROVINCES = {p[2] for p in PLACES}
URL = 'https://cms.faamanager.com/api/championships/export?season='


def key(value):
    return re.sub('[^a-z0-9]', '', unicodedata.normalize('NFD', value.lower()))


TOWNS = {}
for _, name, province, lat, lng in PLACES:
    TOWNS.setdefault((province, key(name)), set()).add((lat, lng))


def sheet(data):
    with zipfile.ZipFile(io.BytesIO(data)) as book:
        root = ElementTree.fromstring(book.read('xl/worksheets/sheet1.xml'))
        strings = []
        if 'xl/sharedStrings.xml' in book.namelist():
            strings = [''.join(el.itertext()) for el in ElementTree.fromstring(book.read('xl/sharedStrings.xml'))]
        for row in root.findall('.//{*}row'):
            values = {}
            for cell in row:
                text = ''.join(cell.itertext()).strip()
                if cell.get('t') == 's':
                    text = strings[int(text)]
                values[re.sub('[0-9]', '', cell.get('r'))] = text
            yield values


def date(serial):
    return (dt.date(1899, 12, 30) + dt.timedelta(days=int(float(serial)))).isoformat()


ALIASES = {'Guadalcacín-Jerez de la Frontera': 'Guadalcacín',
           'Villaricos-Cuevas del Almanzora': 'Villaricos',
           'Moraleda': 'Moraleda de Zafayona',
           'Ciudad Deportiva Carranque Javier Imbroda': 'Málaga',
           'Instalaciones Deportivas La Cartuja': 'Sevilla',
           'Estadio de la Juventud': 'Granada'}


def faa(data):
    rows = sheet(data)
    expected = ['Inicio', 'Fin', 'Competición', 'Instalación', 'Localidad', 'Provincia',
                'Especialidad', 'Nivel', 'Organiza', 'Estado', 'Más información']
    if next(rows) != dict(zip('ABCDEFGHIJK', expected)):
        raise ValueError('FAA columns changed')
    for row in rows:
        province = row.get('F')
        if province not in PROVINCES:
            continue
        town = row.get('E') or row.get('D') or ''
        town = ALIASES.get(town, town)
        if not town and ('Maratón' in row['C'] or 'Breakfast Run' in row['C']):
            for city in ('Sevilla', 'Málaga', 'Granada'):
                if city == province and city in row['C']:
                    town = city
        if not town and 'de Churriana' in row['C'] and province == 'Málaga':
            town = 'Málaga'
        if not town and 'ciudad de vélez' in row['C'].lower() and province == 'Málaga':
            town = 'Vélez-Málaga'
        if town == 'Villamanrique de la Condesa' and province == 'Córdoba':
            province = 'Sevilla'
        yield dict(source='FAA', title=row['C'], url=row['K'], start=date(row['A']),
                   end=date(row.get('B') or row['A']), town=town, province=province,
                   sport=row.get('G') or 'Otros', level=row.get('H', ''), status=row.get('J', ''))


def collect(sources):
    events = {}
    for source in sources:
        for event in source:
            if not event['url'].startswith('https://') or not event['title'] or event['end'] < event['start']:
                raise ValueError(event)
            points = TOWNS.get((event['province'], key(event['town'])), set())
            event.setdefault('point', [median(axis) for axis in zip(*points)] if points else None)
            events[event['url']] = event
    return sorted(events.values(), key=lambda e: (e['start'], e['title']))


def main():
    year = dt.date.today().year
    if len(sys.argv) > 1:
        data = Path(sys.argv[1]).read_bytes()
    else:
        with urllib.request.urlopen(URL + str(year), timeout=45) as response:
            data = response.read()
    events = collect([faa(data)])
    output = PUBLIC / 'events.json'
    old = json.loads(output.read_text()) if output.exists() else {}
    previous = old.get('events', [])
    if events and previous and previous[0]['start'][:4] == events[0]['start'][:4] and len(events) < len(previous)*.7:
        raise ValueError('Unexpected fall in event count')
    if not events or sum(bool(e['point']) for e in events) < len(events)*.5:
        raise ValueError('Insufficient locations')
    snapshot = {'updated': dt.datetime.now(dt.timezone.utc).isoformat(), 'events': events}
    output.write_text(json.dumps(snapshot, ensure_ascii=False, indent=1) + '\n')
    print(len(events), 'events,', sum(bool(e['point']) for e in events), 'located')
    print('Unresolved:', sorted({e['town'] for e in events if not e['point']}))


if __name__ == '__main__':
    main()
