"""Synthetic negative checks for the production package gate (stdlib only)."""
import contextlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from project import runtime_entries, check_runtime_references


class PackageIntegrity(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.manifest = {'id': 'dio-combat-hud', 'esmodules': ['scripts/main.js'],
                         'styles': ['styles/hud.css'], 'languages': [
                             {'lang': 'en', 'path': 'lang/en.json'}, {'lang': 'ru', 'path': 'lang/ru.json'}]}
        self.write('module.json', json.dumps(self.manifest))
        self.write('LICENSE', 'synthetic')
        self.write('scripts/main.js', 'const icon = "modules/dio-combat-hud/assets/target.svg";')
        self.write('styles/hud.css', '.x { mask: url("../assets/target.svg"); }')
        self.write('assets/target.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>')
        self.write('lang/en.json', '{"HUD":{"Title":"Title"}}')
        self.write('lang/ru.json', '{"HUD":{"Title":"Заголовок"}}')

    def write(self, name, data):
        file = self.root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(data, encoding='utf-8')

    def validate(self):
        entries = runtime_entries(self.root, self.manifest)
        with contextlib.redirect_stdout(io.StringIO()):
            check_runtime_references(entries, self.manifest)
        return entries

    def test_valid(self):
        self.assertEqual(len(self.validate()), 7)

    def test_missing_asset(self):
        (self.root / 'assets/target.svg').unlink()
        with self.assertRaisesRegex(ValueError, 'Missing runtime resource'):
            self.validate()

    def test_missing_css_asset(self):
        self.write('styles/hud.css', '.x { mask: url("../assets/missing.svg"); }')
        with self.assertRaisesRegex(ValueError, 'Missing runtime resource'):
            self.validate()

    def test_invalid_svg(self):
        self.write('assets/target.svg', '<svg')
        with self.assertRaisesRegex(ValueError, 'Invalid SVG'):
            self.validate()

    def test_extra_report(self):
        self.write('lang/report.json', '{}')
        with self.assertRaisesRegex(ValueError, 'Unexpected runtime file'):
            self.validate()

    def test_unexpected_source_file(self):
        self.write('scripts/report.json', '{}')
        with self.assertRaisesRegex(ValueError, 'Unexpected runtime file'):
            self.validate()

    def test_case_collision(self):
        self.write('assets/TARGET.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>')
        with self.assertRaisesRegex(ValueError, 'Case-colliding'):
            self.validate()

    def test_localization_mismatch(self):
        self.write('lang/ru.json', '{"HUD":{"Other":"Заголовок"}}')
        with self.assertRaisesRegex(ValueError, 'Localization key mismatch'):
            self.validate()

    def test_missing_manifest_entry(self):
        (self.root / 'scripts/main.js').unlink()
        with self.assertRaisesRegex(ValueError, 'Manifest entry not packaged'):
            self.validate()


if __name__ == '__main__':
    unittest.main()
