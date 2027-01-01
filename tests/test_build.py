import json
import unittest
from scripts.build import collect, PUBLIC, PROVINCES, date


class Calendar(unittest.TestCase):
    def test_calendar(self):
        events = json.loads((PUBLIC / 'events.json').read_text())['events']
        self.assertTrue(events)
        self.assertEqual(len(events), len(set(e['url'] for e in events)))
        for event in events:
            self.assertIn(event['province'], PROVINCES)
            self.assertTrue(event['url'].startswith('https://'))
            if event['point']:
                lat, lon = event['point']
                self.assertTrue(35.9 < lat < 38.8 and -7.6 < lon < -1.5)

    def test_multiple_sources(self):
        event = dict(title='Carrera', url='https://example.org/a', start='2027-01-03',
                     end='2027-01-03', province='Málaga', town='Antequera')
        other = dict(event, town='', url='https://example.org/b')
        result = collect([[event, event], [other]])
        self.assertEqual(len(result), 2)
        self.assertAlmostEqual(result[0]['point'][0], 37.02, places=2)
        self.assertIsNone(result[1]['point'])
        self.assertEqual(date('46390'), event['start'])

    def test_calendar_sources(self):
        events = json.loads((PUBLIC / 'events.json').read_text())['events']
        urls = [link['url'] for event in events for link in event['links']]
        self.assertEqual(len(urls), len(set(urls)))
        self.assertEqual({link['source'] for event in events for link in event['links']},
                         {'FAA', 'Dorsalchip'})
        for e in events:
            self.assertEqual(e['precision'] == 'pending', e['point'] is None)
            self.assertNotIn('Asamblea General', e['title'])
            if e['precision'] == 'venue':
                self.assertTrue(e['evidence'])

    def test_dorsalchip_and_aliases(self):
        from scripts.build import dorsalchip
        race = dict(uid='test', nombre='14 Desafío La Capitana', provincia='MÁLAGA ',
                    poblacion='Rincon', fecha='2027-01-17T00:00:00', estadoInscripcion='abierta',
                    inscripcionHasta='2027-01-07T23:55:00',
                    URL_CARRERA='https://www.dorsalchip.es/carrera/test.aspx')
        rows = [race, dict(race, nombre='Renovación Socios'), dict(race, provincia='Madrid'),
                dict(race, nombre='Entradas Espectadores')]
        self.assertEqual(len(list(dorsalchip(rows))), 1)
        event, = collect([dorsalchip(rows)])
        self.assertEqual(event['town'], 'Rincón de la Victoria')
        self.assertEqual(event['precision'], 'town')
        self.assertAlmostEqual(event['point'][0], 36.716, places=2)
        self.assertEqual(event['sport'], 'Trail')
        self.assertEqual(event['links'][0]['closesAt'], '2027-01-07T23:55:00+01:00')

    def test_identity_conflict_and_unrelated_race(self):
        a = dict(source='FAA', title='I Carrera Popular de Prueba', town='Málaga',
                 province='Málaga', start='2027-01-17', end='2027-01-17',
                 url='https://atletismofaa.es/campeonatos/i-carrera-nocturna-san-anton-de-churriana-2027')
        b = dict(a, source='Dorsalchip', title='Carrera Popular Prueba',
                 url='https://www.dorsalchip.es/carrera/example.aspx', status='')
        other = dict(b, title='Otra carrera', url='https://www.dorsalchip.es/carrera/other.aspx')
        events = collect([[b, other], [a]])
        self.assertEqual(len(events), 2)
        self.assertEqual([link['source'] for link in events[0]['links']], ['FAA', 'Dorsalchip'])
        changed = dict(b, start='2027-01-18', end='2027-01-18', uid='f9fde300-e0f4-42b4-8875-a069d9dcde3e')
        merged, = collect([[a], [changed]])
        self.assertEqual(merged['alternate'], changed['start'])

    def test_registration_times(self):
        from scripts.build import registration_time
        self.assertEqual(registration_time('2027-01-07T23:55:00'), '2027-01-07T23:55:00+01:00')
        self.assertEqual(registration_time('2027-06-07T12:00:00Z'), '2027-06-07T14:00:00+02:00')
        self.assertEqual(registration_time('2027-06-07', closing=True),
                         '2027-06-07T23:59:59.999000+02:00')
        self.assertEqual(registration_time(None), '')

    def test_verified_venue(self):
        race = dict(source='FAA', title='La Cal y el Olivo', province='Sevilla',
                    town='Arahal-Morón de la Frontera', start='2027-01-31', end='2027-01-31',
                    url='https://atletismofaa.es/campeonatos/43-media-maraton-la-cal-y-el-olivo-2027')
        event, = collect([[race]])
        self.assertEqual(event['precision'], 'venue')
        self.assertEqual(event['town'], 'Arahal')
