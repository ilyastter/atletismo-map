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
