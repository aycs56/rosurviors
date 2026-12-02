"""Install verified, project-local Windows runtimes without changing global Python."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / 'var/runtime'


def verified_download(item, target, cached=None):
    def valid(path):
        if not path.is_file(): return False
        with path.open('rb') as stream:
            return hashlib.file_digest(stream, 'sha256').hexdigest() == item['sha256']
    if valid(target): return
    if cached and valid(cached): shutil.copy2(cached, target); return
    temporary = target.with_suffix('.download')
    urllib.request.urlretrieve(item['url'], temporary)
    if not valid(temporary):
        temporary.unlink(missing_ok=True)
        raise RuntimeError('Downloaded runtime checksum does not match the official release')
    temporary.replace(target)


def extract(archive, destination, prefixes=None):
    with zipfile.ZipFile(archive) as bundle:
        for member in bundle.infolist():
            if prefixes and not member.filename.startswith(prefixes): continue
            target = (destination / member.filename).resolve()
            if not target.is_relative_to(destination.resolve()): raise RuntimeError('Unsafe archive path')
            bundle.extract(member, destination)


def main():
    lock = json.loads((ROOT / 'deploy/runtime-lock.json').read_text('utf8'))
    RUNTIME.mkdir(parents=True, exist_ok=True)
    verified_download(lock['python'], RUNTIME / 'python.zip')
    if not (RUNTIME / 'python/python.exe').exists(): extract(RUNTIME / 'python.zip', RUNTIME / 'python')
    verified_download(lock['postgres'], RUNTIME / 'postgres.zip', ROOT / 'var/qa-postgres/postgres.zip')
    if not (RUNTIME / 'pgsql/bin/postgres.exe').exists():
        extract(RUNTIME / 'postgres.zip', RUNTIME, ('pgsql/bin/', 'pgsql/lib/', 'pgsql/share/'))
    verified_download(lock['winsw'], RUNTIME / 'YaoROService.exe')
    verified_download(lock['node'], RUNTIME / 'node.zip')
    node_directory = RUNTIME / ('node-v' + lock['node']['version'] + '-win-x64')
    if not (node_directory / 'node.exe').exists(): extract(RUNTIME / 'node.zip', RUNTIME)
    subprocess.run([str(RUNTIME / 'python/python.exe'), '-m', 'pip', 'install', '-r', str(ROOT / 'requirements.txt')], check=True)
    (RUNTIME / 'installed-runtimes.json').write_text(json.dumps(lock, indent=2), encoding='utf8')
    print('Project-local Python, PostgreSQL, Node.js and Windows service wrapper are ready.')


if __name__ == '__main__': main()
