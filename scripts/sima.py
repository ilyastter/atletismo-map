"""Refresh the IECA/SIMA municipal centres needed by the local calendar."""
import html
import json
import re
import time
import urllib.request
from build import PUBLIC, key

BASE = 'https://www.juntadeandalucia.es/institutodeestadisticaycartografia/sima/'
PROVINCES = dict(zip('04 11 14 18 21 23 29 41'.split(),
                     'Almería Cádiz Córdoba Granada Huelva Jaén Málaga Sevilla'.split()))


def page(path):
    time.sleep(1)
    with urllib.request.urlopen(BASE + path, timeout=30) as response:
        return html.unescape(response.read().decode('latin1'))


def refresh(wanted):
    path = PUBLIC / 'sima.json'
    centres = json.loads(path.read_text()) if path.exists() else {}
    for code, province in PROVINCES.items():
        listing = page('provincia.htm?prov=' + code)
        towns = re.findall(r"ficha.htm\?mun=(\d{5})'>([^<]+)</a>", listing)
        if not towns:
            raise ValueError('Missing SIMA municipal index')
        for ident, name in towns:
            if ', ' in name:
                name = ' '.join(reversed(name.split(', ')))
            if (province, key(name)) not in wanted:
                continue
            doc = page('ficha.htm?mun=' + ident)
            coords = re.search(r"info.htm\?f=a06[^\n]*?class='c3'>([\d.]+),\s*(-[\d.]+)", doc)
            if not coords:
                raise ValueError(name)
            centres[ident] = [name, province, *map(float, coords.groups())]
            print(ident, name, flush=True)
    path.write_text(json.dumps(centres, sort_keys=True, ensure_ascii=False, indent=1)+'\n')


if __name__ == '__main__':
    events = json.loads((PUBLIC / 'events.json').read_text())['events']
    refresh({(e['province'], key(e['town'])) for e in events})
