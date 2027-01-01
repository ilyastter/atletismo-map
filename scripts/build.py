"""Source adapters yield event dictionaries. Publish only validated snapshots."""
import datetime as dt
import io
import json
import re
import sys
from statistics import median
import unicodedata
import urllib.request
from urllib.parse import urlsplit
import zipfile
from zoneinfo import ZoneInfo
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


DORSAL_URL = 'https://publicapi.dorsalchip.es/api/ProximosEventos?pagina={}&elementosporpagina=100'
PROVINCE_NAMES = {key(p): p for p in PROVINCES}
CORRECTIONS = json.loads(Path(__file__).with_name('corrections.json').read_text())
SYNONYMS = {(province, key(alias)): name
            for province, aliases in json.loads((PUBLIC / 'aliases.json').read_text()).items()
            for alias, name in aliases.items()}
SIMA_PATH = PUBLIC / 'sima.json'
SIMA = {(row[1], key(row[0])): row
        for row in json.loads(SIMA_PATH.read_text()).values()} if SIMA_PATH.exists() else {}
SOURCE_HOSTS = {'FAA': {'atletismofaa.es', 'www.atletismofaa.es'},
                'Dorsalchip': {'dorsalchip.es', 'www.dorsalchip.es'}}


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
        if province not in PROVINCES or row['C'].casefold().startswith('asamblea general'):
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


def download(url):
    with urllib.request.urlopen(url, timeout=45) as response:
        return response.read()


def dorsal_rows():
    seen = set()
    for page in range(100):
        payload = json.loads(download(DORSAL_URL.format(page)))
        rows = payload['Result']
        if not isinstance(rows, list) or payload.get('IsFaulted'):
            raise ValueError('Invalid Dorsalchip response')
        for row in rows:
            if row['uid'] in seen:
                raise ValueError('Dorsalchip repeated a page or event')
            seen.add(row['uid'])
            yield row
        if len(rows) < 100:
            return
    raise ValueError('Incomplete Dorsalchip pagination')


def discipline(title):
    if re.search(r'\b(trail|cxm|ultratrail)\b|desafío la capitana', title, re.I):
        return 'Trail'
    if re.search(r'\b(marcha|nordic walking)\b', title, re.I):
        return 'Marcha'
    if re.search(r'\b(maratón|carrera urbana|carrera popular|san silvestre)\b', title, re.I):
        return 'Ruta'
    return 'Otros'


MADRID = ZoneInfo('Europe/Madrid')


def registration_time(value, closing=False):
    if not value:
        return ''
    instant = dt.datetime.fromisoformat(value.replace('Z', '+00:00'))
    if len(value) == 10 and closing:
        instant = instant.replace(hour=23, minute=59, second=59, microsecond=999000)
    if instant.tzinfo is None:
        instant = instant.replace(tzinfo=MADRID)
    return instant.astimezone(MADRID).isoformat()


def dorsalchip(rows):
    for row in rows:
        province = PROVINCE_NAMES.get(key(row['provincia'] or ''))
        title = row['nombre'].strip()
        if not province or re.search(r'\b(socios|renovaci[oó]n|entradas|espectadores|federados|'
                                     r'ciclismo|btt|mtb|natación|triatlón|hybrid|travesía)\b', title, re.I):
            continue
        start = dt.date.fromisoformat(row['fecha'][:10]).isoformat()
        status = {'abierta': 'Inscripciones abiertas', 'cerrada': 'Inscripciones cerradas',
                  'futura': 'Próximamente'}.get(row.get('estadoInscripcion'), '')
        yield dict(source='Dorsalchip', uid=row['uid'], title=title, url=row['URL_CARRERA'],
                   start=start, end=start, town=(row['poblacion'] or '').strip(), province=province,
                   sport=discipline(title), level='', status=status,
                   opensAt=registration_time(row.get('inscripcionDesde')),
                   closesAt=registration_time(row.get('inscripcionHasta'), closing=True))


def slug(event):
    return urlsplit(event['url']).path.rstrip('/').split('/')[-1]


def locate(event):
    province = event['province']
    town = event['town']
    town = SYNONYMS.get((province, key(town)), town)
    lookup = province, key(town)
    override = CORRECTIONS['venues'].get(slug(event)) if event.get('source') == 'FAA' else None
    if override:
        event.update(override)
        precision = 'venue'
    elif lookup in SIMA:
        name, _, lat, lng = SIMA[lookup]
        event.update(town=name, point=[lat, lng])
        precision = 'town'
    else:
        points = TOWNS.get(lookup)
        event.update(town=town, point=[median(axis) for axis in zip(*points)] if points else None)
        precision = 'town' if points else 'pending'
    event['precision'] = precision
    if event['point']:
        lat, lng = event['point']
        if not (35.9 < lat < 38.8 and -7.6 < lng < -1.5):
            raise ValueError('Point outside Andalucía bounds: ' + event['title'])


def same_race(a, b):
    # Never infer identity from just a town and a date.
    if a['province'] != b['province']:
        return False
    if CORRECTIONS['matches'].get(b.get('uid')) == slug(a):
        return True
    if not a['town'] or key(a['town']) != key(b['town']) or a['start'] != b['start']:
        return False
    def normalized(title):
        return key(re.sub(r'^\s*(?:[IVXL]+|\d+[ªº]?)\s+|\b(?:de|del|20\d\d)\b', '', title))
    return normalized(a['title']) == normalized(b['title'])


def link(event):
    return {k: event[k] for k in ('source', 'url', 'start', 'opensAt', 'closesAt', 'status', 'title') if k in event}


def collect(sources):
    events = {}
    for source in sources:
        for record in source:
            event = record.copy()
            parsed = urlsplit(event['url'])
            if (parsed.scheme != 'https' or not parsed.hostname or not event['title']
                    or event['end'] < event['start']):
                raise ValueError(event)
            allowed = SOURCE_HOSTS.get(event.get('source'))
            if allowed and parsed.hostname not in allowed:
                raise ValueError('Unexpected source host: ' + parsed.hostname)
            locate(event)
            event['links'] = [link(event)]
            events[event['url']] = event
    official = [e for e in events.values() if e.get('source') == 'FAA']
    for other in list(events.values()):
        if other.get('source') != 'Dorsalchip':
            continue
        matches = [e for e in official if same_race(e, other)]
        if len(matches) != 1:
            continue
        event = matches[0]
        if len(event['links']) != 1:
            continue
        event['links'].append(link(other))
        if other['start'] != event['start']:
            event['alternate'] = other['start']
            print('Different dates:', event['title'], event['start'], other['start'])
        if other['status']:
            event['status'] = other['status']
        if not event['point'] and other['point']:
            for field in ('town', 'point', 'precision'):
                event[field] = other[field]
        del events[other['url']]
    return sorted(events.values(), key=lambda e: (e['start'], e['title']))


def main():
    year = dt.date.today().year
    data = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else download(URL + str(year))
    rows = json.loads(Path(sys.argv[2]).read_bytes())['Result'] if len(sys.argv) > 2 else dorsal_rows()
    official, extra = list(faa(data)), list(dorsalchip(rows))
    if not official or not extra:
        raise ValueError('Source empty, keep previous deployment')
    events = collect([official, extra])
    output = PUBLIC / 'events.json'
    old = json.loads(output.read_text()) if output.exists() else {}
    previous = [e for e in old.get('events', []) if e['source'] == 'FAA']
    if previous and previous[0]['start'][:4] == official[0]['start'][:4] and len(official) < len(previous)*.7:
        raise ValueError('Unexpected fall in FAA event count')
    located = sum(bool(e['point']) for e in events)
    if located < len(events)*.5:
        raise ValueError('Insufficient locations')
    snapshot = {'schema': 2, 'updated': dt.datetime.now(dt.timezone.utc).isoformat(), 'events': events}
    output.write_text(json.dumps(snapshot, ensure_ascii=False, indent=1) + '\n')
    print(len(official), 'FAA,', len(extra), 'Dorsalchip,', len(events), 'unique,', located, 'located')
    print('Unresolved:', sorted({e['town'] for e in events if not e['point']}))


if __name__ == '__main__':
    main()
