"""Project-owned Windows native stack and bounded health supervisor."""
import argparse
import ctypes
from datetime import datetime, timezone
import json
import logging
from logging.handlers import RotatingFileHandler
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
import webbrowser
import xml.etree.ElementTree as ET

from service_monitor import CHECK_INTERVAL_SECONDS, RecoveryPolicy

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / 'var/runtime'
PYTHON = RUNTIME / 'python/python.exe'
PG = RUNTIME / 'pgsql/bin'
DATA = ROOT / 'var/postgres/data'
CONFIG = ROOT / 'var/private/runtime.json'
RUN = ROOT / 'var/run'
LOGS = ROOT / 'var/logs'
SERVICE = 'YaoROPrivateService'
WRAPPER = RUNTIME / 'YaoROService.exe'
NODE = RUNTIME / 'node-v24.19.0-win-x64/node.exe'
HIDDEN = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


def config():
    value = json.loads(CONFIG.read_text('utf8'))
    if value.get('mode') != 'native': raise RuntimeError('Native service configuration is missing')
    return value


def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf8', dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        json.dump(value, stream, ensure_ascii=True, indent=2)
        stream.flush(); os.fsync(stream.fileno())
    try: os.replace(temporary, path)
    finally: temporary.unlink(missing_ok=True)


def state(status, **extra):
    atomic_json(RUN / 'state.json', {'status':status, 'pid':os.getpid(),
        'checked_at':datetime.now(timezone.utc).isoformat(), 'interval_seconds':CHECK_INTERVAL_SECONDS, **extra})


def port_free(port):
    with socket.socket() as test:
        try: test.bind(('127.0.0.1', port)); return True
        except OSError: return False


def healthy(settings):
    request = urllib.request.Request(f"http://127.0.0.1:{settings['web_port']}/access/health", headers={'X-Health-Key':settings['health_key']})
    try:
        with urllib.request.urlopen(request, timeout=6) as response:
            return response.status == 200 and json.load(response).get('ok') is True
    except Exception: return False


def wait_until(probe, seconds):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if probe(): return True
        if (RUN / 'stop').exists(): return False
        time.sleep(1)
    return False


class Stack:
    def __init__(self, settings):
        self.settings = settings
        self.web = None
        self.pg = None

    def spawn(self, command, log_name):
        LOGS.mkdir(parents=True, exist_ok=True)
        path = LOGS / log_name
        if path.exists() and path.stat().st_size > 5 * 1024 * 1024:
            previous = path.with_suffix(path.suffix + '.1')
            previous.unlink(missing_ok=True); path.replace(previous)
        env = {**os.environ, 'PYTHONUNBUFFERED':'1', 'PYTHONIOENCODING':'utf-8'}
        with path.open('ab') as stream:
            return subprocess.Popen([str(x) for x in command], cwd=ROOT, env=env, stdin=subprocess.DEVNULL,
                                    stdout=stream, stderr=subprocess.STDOUT, creationflags=HIDDEN)

    def pg_running(self):
        result = subprocess.run([str(PG/'pg_ctl.exe'), '-D', str(DATA), 'status'], capture_output=True, creationflags=HIDDEN)
        return result.returncode == 0

    def pg_ready(self):
        result = subprocess.run([str(PG/'pg_isready.exe'), '-h','127.0.0.1','-p',str(self.settings['db_port']),'-t','2'],
                                capture_output=True, creationflags=HIDDEN)
        return self.pg_running() and result.returncode == 0

    def start_database(self):
        if self.pg_ready(): return
        if self.pg_running(): self.stop_database()
        if not port_free(self.settings['db_port']): raise RuntimeError('Database port is occupied by another process; nothing was stopped')
        self.pg = self.spawn([PG/'postgres.exe','-D',DATA,'-h','127.0.0.1','-p',self.settings['db_port']], 'postgres.log')
        if not wait_until(self.pg_ready, 30): raise RuntimeError('PostgreSQL did not become ready; see var/logs/postgres.log')

    def stop_database(self):
        if self.pg_running():
            result = subprocess.run([str(PG/'pg_ctl.exe'),'-D',str(DATA),'stop','-m','fast','-w','-t','25'],
                                    capture_output=True, creationflags=HIDDEN, timeout=30)
            if result.returncode: raise RuntimeError('Could not stop project PostgreSQL gracefully')
        if self.pg:
            self.pg.wait(timeout=5); self.pg = None

    def stop_web(self):
        if self.web:
            if self.web.poll() is None:
                self.web.terminate()
                self.web.wait(timeout=15)
            self.web = None

    def restart(self):
        try:
            self.stop_web()
            self.start_database()
            if not port_free(self.settings['web_port']): raise RuntimeError('Game port is occupied by another process; nothing was stopped')
            self.web = self.spawn([PYTHON, '-X', 'utf8', ROOT/'scripts/serve-native.py'], 'game.log')
            if not wait_until(lambda: healthy(self.settings), 30): raise RuntimeError('Game did not become healthy; see var/logs/game.log')
        except Exception as error:
            logging.error('Recovery failed: %s', str(error))
            raise

    def stop(self):
        self.stop_web()
        self.stop_database()


def prepare_data():
    import psycopg
    if not CONFIG.exists():
        if not NODE.exists(): raise RuntimeError('Project-local Node.js is missing; run install-runtime.py')
        password = secrets.token_hex(32)
        settings = {'version':1,'mode':'native','db_port':55433,'web_port':8787,
            'database_url':f'postgresql://coffee:{password}@127.0.0.1:55433/coffee',
            'database_password':password,'health_key':secrets.token_urlsafe(32),
            'public_origin':'https://rosurviors.desktoppetstudio.com','node':str(NODE)}
        CONFIG.parent.mkdir(parents=True, exist_ok=True)
        with CONFIG.open('x', encoding='utf8') as stream: json.dump(settings, stream, indent=2)
    settings = config()
    RUN.mkdir(parents=True, exist_ok=True); (RUN/'stop').unlink(missing_ok=True)
    if not (DATA/'PG_VERSION').exists():
        if DATA.exists() and any(DATA.iterdir()): raise RuntimeError('Incomplete database directory retained for inspection; no data was deleted')
        DATA.parent.mkdir(parents=True, exist_ok=True)
        temporary = CONFIG.parent/'pg-init.pw'
        with temporary.open('x', encoding='ascii') as stream: stream.write(settings['database_password'])
        try:
            subprocess.run([str(PG/'initdb.exe'),'-D',str(DATA),'-U','coffee','--auth=scram-sha-256',
                            '--pwfile='+str(temporary),'--encoding=UTF8','--locale=C'],check=True,creationflags=HIDDEN)
        finally: temporary.unlink(missing_ok=True)
    stack = Stack(settings)
    try:
        stack.start_database()
        with psycopg.connect(host='127.0.0.1',port=settings['db_port'],user='coffee',password=settings['database_password'],dbname='postgres',autocommit=True,connect_timeout=3) as con:
            if not con.execute("SELECT 1 FROM pg_database WHERE datname='coffee'").fetchone(): con.execute('CREATE DATABASE coffee')
    finally: stack.stop()
    subprocess.run([str(PYTHON),'-X','utf8',str(ROOT/'scripts/prepare-client.py')],cwd=ROOT,
                   env={**os.environ,'COFFEE_PUBLIC_ORIGIN':settings['public_origin']},check=True)
    service_xml()
    atomic_json(RUN/'setup-complete.json',{'version':1,'completed_at':datetime.now(timezone.utc).isoformat()})
    print('Native production database is ready; QA data was not copied.')


def setup():
    if not (RUNTIME/'installed-runtimes.json').exists() or not NODE.exists():
        subprocess.run([sys.executable,'-X','utf8',str(ROOT/'scripts/install-runtime.py')],check=True)
    if not CONFIG.exists() or not (DATA/'PG_VERSION').exists() or not (RUN/'setup-complete.json').exists():
        if supervisor_running():stop()
        subprocess.run([str(PYTHON),'-X','utf8',str(Path(__file__).resolve()),'setup-data'],check=True)
    else:
        settings=config()
        if settings.get('node') != str(NODE):
            settings['node']=str(NODE);atomic_json(CONFIG,settings)
        service_xml()


def service_xml():
    service = ET.Element('service')
    entries = {'id':SERVICE,'name':'Yao RO Private Game','description':'Private RO game; health check every 10 minutes; at most 3 recovery attempts.',
        'executable':str(PYTHON),'startarguments':subprocess.list2cmdline(['-X','utf8',str(ROOT/'scripts/windows-service.py'),'supervise']),
        'workingdirectory':str(ROOT),'startmode':'Automatic','stopexecutable':str(PYTHON),
        'stoparguments':subprocess.list2cmdline([str(ROOT/'scripts/windows-service.py'),'signal-stop']),
        'stoptimeout':'45 sec','stopparentprocessfirst':'true','logpath':str(LOGS)}
    for key, value in entries.items(): ET.SubElement(service,key).text=value
    account=ET.SubElement(service,'serviceaccount')
    ET.SubElement(account,'domain').text='NT AUTHORITY';ET.SubElement(account,'user').text='LocalService'
    for _ in range(3): ET.SubElement(service,'onfailure',{'action':'restart','delay':'10 sec'})
    ET.SubElement(service,'onfailure',{'action':'none'})
    ET.SubElement(service,'log',{'mode':'roll-by-size'}).append(ET.Element('sizeThreshold'))
    service.find('log/sizeThreshold').text='5120'
    ET.SubElement(service.find('log'),'keepFiles').text='3'
    ET.indent(service)
    RUNTIME.mkdir(parents=True,exist_ok=True)
    ET.ElementTree(service).write(RUNTIME/'YaoROService.xml',encoding='utf-8',xml_declaration=True)


def installed():
    return subprocess.run(['sc.exe','query',SERVICE],capture_output=True,creationflags=HIDDEN).returncode==0


def supervisor_running():
    import msvcrt
    path = RUN/'service.lock'
    if not path.exists(): return False
    with path.open('r+b') as lock:
        try: msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError: return True
        msvcrt.locking(lock.fileno(),msvcrt.LK_UNLCK,1)
    return False


def supervise():
    import msvcrt
    RUN.mkdir(parents=True,exist_ok=True);LOGS.mkdir(parents=True,exist_ok=True)
    lock=(RUN/'service.lock').open('a+b')
    if lock.tell()==0:lock.write(b'0');lock.flush()
    lock.seek(0)
    try:msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
    except OSError:lock.close();return
    (RUN/'stop').unlink(missing_ok=True)
    logging.basicConfig(level=logging.INFO,handlers=[RotatingFileHandler(LOGS/'monitor.log',maxBytes=1024*1024,backupCount=3,encoding='utf8')],format='%(asctime)s %(levelname)s %(message)s')
    settings=config();stack=Stack(settings);policy=RecoveryPolicy()
    try:
        while not (RUN/'stop').exists():
            (RUN/'check').unlink(missing_ok=True)
            result=policy.check(lambda:healthy(settings),stack.restart)
            logging.info('Health check status=%s recovery_attempts=%s',result['status'],result['attempts'])
            state(**result)
            deadline=time.monotonic()+CHECK_INTERVAL_SECONDS
            while time.monotonic()<deadline and not (RUN/'stop').exists() and not (RUN/'check').exists():time.sleep(1)
    finally:
        try:stack.stop()
        finally:
            state('stopped');lock.seek(0);msvcrt.locking(lock.fileno(),msvcrt.LK_UNLCK,1);lock.close()


def start(open_browser=False):
    setup();settings=config();RUN.mkdir(parents=True,exist_ok=True);(RUN/'stop').unlink(missing_ok=True)
    if not healthy(settings):
        if installed():
            result=subprocess.run(['sc.exe','start',SERVICE],capture_output=True,creationflags=HIDDEN)
            if result.returncode not in (0,1056):raise RuntimeError('Could not start the installed Windows service')
        elif not supervisor_running():
            LOGS.mkdir(parents=True,exist_ok=True)
            with (LOGS/'supervisor.log').open('ab') as log:
                subprocess.Popen([str(PYTHON),'-X','utf8',str(Path(__file__).resolve()),'supervise'],cwd=ROOT,
                    stdin=subprocess.DEVNULL,stdout=log,stderr=subprocess.STDOUT,creationflags=HIDDEN|subprocess.DETACHED_PROCESS)
        (RUN/'check').touch()
        if not wait_until(lambda:healthy(settings),45):raise RuntimeError('Service is not ready; see var/logs/monitor.log and var/run/state.json')
    print(f"Game ready: http://127.0.0.1:{settings['web_port']}/")
    if open_browser:webbrowser.open(f"http://127.0.0.1:{settings['web_port']}/")


def signal_stop():
    RUN.mkdir(parents=True,exist_ok=True);(RUN/'stop').write_text('stop',encoding='ascii')


def stop():
    signal_stop()
    if installed():subprocess.run(['sc.exe','stop',SERVICE],capture_output=True,creationflags=HIDDEN)
    deadline=time.monotonic()+45
    while time.monotonic()<deadline:
        if not supervisor_running(): return
        time.sleep(1)
    raise RuntimeError('Shutdown not confirmed; no unrelated process was terminated')


def install_service():
    if not ctypes.windll.shell32.IsUserAnAdmin():
        raise RuntimeError('Administrator rights required. Right-click Install-Game-Service.bat and choose Run as administrator.')
    setup()
    if supervisor_running():stop()
    for directory in [RUN,LOGS,DATA.parent]:directory.mkdir(parents=True,exist_ok=True)
    subprocess.run(['icacls',str(ROOT),'/grant','*S-1-5-19:(OI)(CI)RX'],check=True,capture_output=True)
    for directory in [RUN,LOGS,DATA.parent]:
        subprocess.run(['icacls',str(directory),'/grant','*S-1-5-19:(OI)(CI)M','/T','/C'],check=True,capture_output=True)
    sid=subprocess.check_output(['whoami','/user','/fo','csv','/nh'],text=True,encoding='utf8',errors='replace').strip().split(',')[-1].strip('"')
    for path,service_read in [(CONFIG,True),(CONFIG.parent/'admin-auth.json',False)]:
        if not path.exists():continue
        grants=['*'+sid+':F','*S-1-5-18:F','*S-1-5-32-544:F']+(['*S-1-5-19:R'] if service_read else [])
        subprocess.run(['icacls',str(path),'/inheritance:r','/grant:r',*grants],check=True,capture_output=True)
    if not installed():subprocess.run([str(WRAPPER),'install'],check=True,cwd=RUNTIME)
    descriptor=f'D:(A;;CCLCSWRPWPDTLOCRRC;;;SY)(A;;CCDCLCSWRPWPDTLOCRSDRCWDWO;;;BA)(A;;CCLCSWRPWPDTLOCRRC;;;{sid})'
    subprocess.run(['sc.exe','sdset',SERVICE,descriptor],check=True,capture_output=True)
    start()
    # Read back the existing proxy startup task without changing other projects.
    audit = subprocess.run(['powershell.exe','-NoProfile','-Command',
        "$ErrorActionPreference='Stop'; $t=Get-ScheduledTask -TaskName 'AI Taiwan Stock Predictor Services'; "
        "[ordered]@{name=$t.TaskName; state=[string]$t.State; user=$t.Principal.UserId; "
        "enabled=$t.Settings.Enabled; triggers=@($t.Triggers.CimClass.CimClassName)} | ConvertTo-Json -Depth 4"],
        capture_output=True,text=True,encoding='utf8',errors='replace',creationflags=HIDDEN)
    if audit.returncode==0:
        try:atomic_json(RUN/'caddy-startup.json',json.loads(audit.stdout.lstrip('\ufeff')))
        except ValueError:pass
    atomic_json(RUN/'installation.json',{'service':SERVICE,'start':'Automatic','account':'NT AUTHORITY\\LocalService',
        'installed_at':datetime.now(timezone.utc).isoformat(),'health_interval_seconds':600,'max_restart_attempts':3})
    print('Windows service installed and healthy. It starts before Windows sign-in.')


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['setup','setup-data','start','supervise','stop','signal-stop','status','check','install'])
    parser.add_argument('--open',action='store_true')
    args=parser.parse_args()
    if args.action=='setup':setup()
    elif args.action=='setup-data':prepare_data()
    elif args.action=='start':start(args.open)
    elif args.action=='supervise':supervise()
    elif args.action=='stop':stop()
    elif args.action=='signal-stop':signal_stop()
    elif args.action=='install':install_service()
    elif args.action=='check':
        if not supervisor_running(): raise RuntimeError('Service monitor is not running. Run Start-Coffee.cmd first.')
        previous=(RUN/'state.json').read_bytes() if (RUN/'state.json').exists() else b''
        (RUN/'check').touch()
        if not wait_until(lambda:(RUN/'state.json').exists() and (RUN/'state.json').read_bytes()!=previous,120):
            raise RuntimeError('Health check did not finish; inspect var/logs/monitor.log')
        print((RUN/'state.json').read_text())
    elif args.action=='status':
        print(json.dumps({'healthy':healthy(config()),'windows_service_installed':installed(),
            'monitor':json.loads((RUN/'state.json').read_text()) if (RUN/'state.json').exists() else None},indent=2))


if __name__=='__main__':
    try:main()
    except Exception as error:
        print(str(error),file=sys.stderr)
        if isinstance(error,subprocess.CalledProcessError):
            for output in [error.stdout,error.stderr]:
                if output:print(output.decode(errors='replace') if isinstance(output,bytes) else output,file=sys.stderr)
        sys.exit(1)
