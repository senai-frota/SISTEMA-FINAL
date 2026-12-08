from django.test import SimpleTestCase

from config.access_hosts import merge_unique, origins_from_hosts, split_hosts_and_origins


class AccessHostsHelpersTests(SimpleTestCase):
    def test_merge_unique_preserva_ordem(self):
        self.assertEqual(
            merge_unique(['a', 'b'], ['b', 'c'], ['']),
            ['a', 'b', 'c'],
        )

    def test_origins_from_hosts_http_https(self):
        origins = origins_from_hosts(['172.16.17.210', 'frota.local'])
        self.assertIn('http://172.16.17.210', origins)
        self.assertIn('https://172.16.17.210', origins)
        self.assertIn('http://frota.local', origins)
        self.assertIn('https://frota.local', origins)

    def test_origins_com_porta_extra(self):
        origins = origins_from_hosts(['10.0.0.5'], extra_ports=['8080', '80'])
        self.assertIn('http://10.0.0.5', origins)
        self.assertIn('http://10.0.0.5:8080', origins)
        self.assertNotIn('http://10.0.0.5:80', origins)

    def test_host_com_porta_explicita(self):
        origins = origins_from_hosts(['192.168.1.10:8080'])
        self.assertIn('http://192.168.1.10:8080', origins)
        self.assertIn('https://192.168.1.10:8080', origins)

    def test_split_hosts_and_origins(self):
        hosts, origins = split_hosts_and_origins([
            '10.0.0.1',
            'http://localhost',
            'https://frota.example/',
            '',
        ])
        self.assertEqual(hosts, ['10.0.0.1'])
        self.assertEqual(origins, ['http://localhost', 'https://frota.example'])
