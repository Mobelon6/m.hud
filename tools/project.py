#!/usr/bin/env python3
"""Dio Combat HUD: exact baseline import and repeatable local checks (stdlib only)."""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
ZIP_SHA = 'fdf0d666a68ade4ae40201aee3691b4f51d3c9fe5eb16b51a27f22c7022e62d1'
BASELINE_SHA = 'b83ad50ccd73c00ce83eaab1f36b70eadd6d8eeba86a4808a94bc5a0508e248e'
BASELINE_COUNT = 134
BASELINE_DIRS = ('assets', 'gpt', 'lang', 'scripts', 'styles', 'tests')
BASELINE_FILES = ('LICENSE', 'module.json')
RUNTIME_DIRS = ('assets', 'lang', 'scripts', 'styles')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def inventory_sha(entries):
    lines = ''.join(f'{digest(data)}  {name}\n' for name, data in sorted(entries.items()))
    return digest(lines.encode('utf-8'))


def safe_path(root, name):
    relative = PurePosixPath(name)
    require(not relative.is_absolute() and '..' not in relative.parts and '\\' not in name,
            f'Unsafe path: {name}')
    path = root.joinpath(*relative.parts)
    require(path.resolve().is_relative_to(root), f'Path escapes repository: {name}')
    return path


def assert_baseline(entries):
    require(len(entries) == BASELINE_COUNT, f'Expected {BASELINE_COUNT} files, got {len(entries)}')
    actual = inventory_sha(entries)
    require(actual == BASELINE_SHA, f'Baseline differs: {actual}')
    print(f'PASS: exact baseline, {len(entries)} files, inventory SHA-256 {actual}')


def read_archive(archive):
    require(digest(archive.read_bytes()) == ZIP_SHA, 'Archive SHA-256 differs from original 0.2.519')
    entries = {}
    with zipfile.ZipFile(archive) as source:
        require(source.testzip() is None, 'ZIP CRC check failed')
        for item in source.infolist():
            if item.is_dir():
                continue
            name = 'gpt/BASELINE-README.md' if item.filename == 'README.md' else item.filename
            require(name not in entries, f'Duplicate archive path: {name}')
            entries[name] = source.read(item)
    assert_baseline(entries)
    return entries


def repo_entries(root):
    entries = {}
    for name in BASELINE_FILES:
        path = safe_path(root, name)
        require(path.is_file() and not path.is_symlink(), f'Missing/nonregular file: {name}')
        entries[name] = path.read_bytes()
    for name in BASELINE_DIRS:
        folder = safe_path(root, name)
        require(folder.is_dir() and not folder.is_symlink(), f'Missing/nonregular directory: {name}')
        for path in folder.rglob('*'):
            require(not path.is_symlink(), f'Symlink not supported in baseline: {path}')
            if path.is_file():
                entries[path.relative_to(root).as_posix()] = path.read_bytes()
    return entries


def import_baseline(root, archive):
    entries = read_archive(archive)
    # Preflight all destinations. Never overwrite existing source changes.
    for name, data in entries.items():
        path = safe_path(root, name)
        require(not path.is_symlink(), f'Symlink destination: {name}')
        if path.exists():
            require(path.is_file() and path.read_bytes() == data, f'Existing file differs: {name}')
    for name in BASELINE_DIRS:
        folder = safe_path(root, name)
        if folder.exists():
            require(folder.is_dir() and not folder.is_symlink(), f'Invalid destination: {name}')
            for path in folder.rglob('*'):
                require(not path.is_symlink(), f'Symlink destination: {path}')
                if path.is_file():
                    require(path.relative_to(root).as_posix() in entries, f'Unexpected baseline file: {path}')
    for name, data in entries.items():
        path = safe_path(root, name)
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open('xb') as output:
                output.write(data)
    assert_baseline(repo_entries(root))


def check_diagnostics_zip(root):
    # Exercise the actual exporter and core with synthetic data; independently
    # decode the resulting archive using Python's standard ZIP implementation.
    if not (root / 'scripts/diagnostics/local-report.js').exists():
        return
    source = """
import { createDiagnosticsCore } from './scripts/diagnostics/core.js';
import { createLocalReportTools } from './scripts/diagnostics/local-report.js';
const core = createDiagnosticsCore({ sessionId: 'zip-test', clientId: 'gm-test' });
core.setIdentity({ worldId: 'test-world', userId: 'test-gm', role: 4 });
core.setEnvironment({ partial: false, moduleVersion: '0.2.521', foundryVersion: '14.368',
  systemId: 'dnd5e', systemVersion: '6.0.5', packages: [] });
core.capture('Кириллица 🎲');
core.recordEvent('synthetic');
core.setExtended(true);
core.measure('test', 12);
const tools = createLocalReportTools();
process.stdout.write(tools.zip(tools.reportFiles(core.snapshot()), s => new TextEncoder().encode(s)));
"""
    raw = subprocess.check_output(['node', '--input-type=module', '--eval', source], cwd=root)
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        require(archive.testzip() is None, 'Diagnostic ZIP CRC check failed')
        names = {'manifest.json', 'environment.json', 'errors.json', 'events.json', 'performance.json'}
        require(len(archive.namelist()) == len(names) and set(archive.namelist()) == names, 'Unexpected diagnostic ZIP entries')
        data = {name: json.loads(archive.read(name).decode('utf-8')) for name in names}
        require(data['manifest.json']['coverage'] == 'local-client-only' and
                data['manifest.json']['otherClientsIncluded'] is False, 'Diagnostic archive coverage incorrect')
        require(data['errors.json'][0]['error']['message'] == 'Кириллица 🎲', 'Diagnostic ZIP UTF-8 roundtrip failed')
        require(data['events.json'][0]['event'] == 'synthetic', 'Diagnostic event missing')
        require(data['performance.json'][0]['totalMs'] == 12, 'Diagnostic performance metric missing')
        require(data['environment.json']['systemId'] == 'dnd5e', 'Diagnostic environment missing')
    combined_source = source.replace(
        "process.stdout.write(tools.zip(tools.reportFiles(core.snapshot()), s => new TextEncoder().encode(s)));",
        """
const s = core.snapshot();
const client = {...s, scope:{worldId:'test-world',userId:'test-gm'},local:true,server:true};
const remote = {...s, sessionId:'remote-session',clientId:'remote-client',scope:{worldId:'test-world',userId:'player'},local:false,server:true,
  errors:s.errors.map(r=>({...r,recordId:'remote-session:remote-client:1',clientId:'remote-client',sessionId:'remote-session',userId:'player'}))};
const collected = {target:'worlds/test-world/dio-diagnostics-test-world',reports:[client,remote],unavailable:['offline'],failures:[]};
process.stdout.write(tools.zip(tools.combinedReportFiles(s,collected), x => new TextEncoder().encode(x)));
""")
    raw = subprocess.check_output(['node', '--input-type=module', '--eval', combined_source], cwd=root)
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        require(archive.testzip() is None and set(archive.namelist()) == names, 'Combined diagnostic ZIP integrity failed')
        data = {name: json.loads(archive.read(name).decode('utf-8')) for name in names}
        require(data['manifest.json']['coverage'] == 'world-server-and-local' and
                data['manifest.json']['otherClientsIncluded'] is True and
                data['manifest.json']['unavailableClients'] == ['offline'], 'Combined manifest coverage incorrect')
        require(len(data['errors.json']) == 2 and data['errors.json'][1]['error']['message'] == 'Кириллица 🎲',
                'Combined report UTF-8 or remote record missing')
        require(len(data['events.json']) == 2 and len(data['environment.json']) == 2 and
                data['performance.json'][1]['performance'][0]['totalMs'] == 12, 'Combined diagnostic groups missing')
    print('PASS: local and combined diagnostic ZIP independently decoded, five JSON files, UTF-8 and CRC', flush=True)


def check(root):
    manifest = json.loads((root / 'module.json').read_text(encoding='utf-8'))
    require(manifest.get('id') == 'dio-combat-hud', 'Unexpected module ID')
    require(manifest.get('socket') is True, 'Module socket must remain enabled')
    require(bool(manifest.get('version')), 'Missing module version')
    for name in manifest.get('esmodules', []) + manifest.get('scripts', []) + manifest.get('styles', []) + [x['path'] for x in manifest.get('languages', [])]:
        require(safe_path(root, name).is_file(), f'Manifest path missing: {name}')
    for path in sorted((root / 'lang').glob('*.json')):
        json.loads(path.read_text(encoding='utf-8'))
    scripts = sorted((root / 'scripts').rglob('*.js'))
    require(bool(scripts), 'No JS source files')
    tests = sorted((root / 'tests').glob('*.cjs'))
    for path in scripts:
        subprocess.run(['node', '--input-type=module', '--check'], input=path.read_bytes(), check=True, cwd=root)
    for path in tests:
        subprocess.run(['node', '--check', str(path)], check=True, cwd=root)
    print(f'PASS: manifest, JSON, JS syntax ({len(scripts)} source + {len(tests)} test files)', flush=True)
    # The independent ZIP decoder remains useful even if a gameplay suite fails.
    # Both gates must pass before packaging can proceed.
    suite_result = subprocess.run(['node', 'tests/run-all.cjs'], cwd=root, check=False)
    check_diagnostics_zip(root)
    suite_result.check_returncode()


def package(root, output):
    # Package only runtime files. Extend this allowlist if new runtime directories
    # (templates, packs, etc.) are introduced; do not ship diagnostics or dev files.
    check(root)
    manifest = json.loads((root / 'module.json').read_text(encoding='utf-8'))
    entries = {name: (root / name).read_bytes() for name in BASELINE_FILES}
    for folder in RUNTIME_DIRS:
        for path in sorted((root / folder).rglob('*')):
            require(not path.is_symlink(), f'Symlink in runtime: {path}')
            if path.is_file():
                entries[path.relative_to(root).as_posix()] = path.read_bytes()
    for name in manifest.get('esmodules', []) + manifest.get('scripts', []) + manifest.get('styles', []) + [x['path'] for x in manifest.get('languages', [])]:
        require(name in entries, f'Manifest entry not packaged: {name}')
    output = output or (root / 'dist' / f"dio-combat-hud-{manifest['version']}.zip")
    output = output.resolve()
    require(not output.exists(), f'Output already exists: {output}')
    require(output.suffix.lower() == '.zip', 'Output must be a ZIP file')
    require(all(not output.is_relative_to(root / folder) for folder in RUNTIME_DIRS), 'Do not write inside runtime directories')
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name, data in sorted(entries.items()):
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(output) as archive:
        require(archive.testzip() is None, 'Packaged ZIP CRC failed')
        require(set(archive.namelist()) == set(entries), 'Packaged paths differ')
        require(all(archive.read(name) == data for name, data in entries.items()), 'Packaged bytes differ')
    print(f'PASS: package {output}, {len(entries)} runtime files, SHA-256 {digest(output.read_bytes())}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    commands = parser.add_subparsers(dest='command', required=True)
    imp = commands.add_parser('import-baseline')
    imp.add_argument('archive', type=Path)
    commands.add_parser('verify-baseline')
    commands.add_parser('check')
    pack = commands.add_parser('package')
    pack.add_argument('--output', type=Path)
    args = parser.parse_args()
    root = args.root.resolve()
    require(root.is_dir(), f'Repository root does not exist: {root}')
    if args.command == 'import-baseline':
        import_baseline(root, args.archive)
    elif args.command == 'verify-baseline':
        assert_baseline(repo_entries(root))
    elif args.command == 'check':
        check(root)
    else:
        package(root, args.output)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError, zipfile.BadZipFile) as exc:
        print(f'FAIL: {exc}', file=sys.stderr)
        sys.exit(1)
