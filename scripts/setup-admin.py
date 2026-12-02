"""Interactive local credential initialization/reset; never accepts password arguments."""
import argparse
import getpass
import json
import os
from pathlib import Path
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from access_control import hash_password, validate_account, AccessError


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--reset', action='store_true', help='Replace existing administrator credentials')
    args = parser.parse_args()
    path = ROOT / 'var/private/admin-auth.json'
    if path.exists() and not args.reset:
        print('管理員已設定。要更換帳密，請執行 Setup-Admin.bat --reset，再重新開啟管理工具。')
        return
    name = input('管理員帳號：').strip()
    if path.exists() and name != json.loads(path.read_text('utf8'))['username']:
        raise AccessError('主要管理員帳號不可更名。請使用原帳號重設密碼；新增管理員請使用管理後台。')
    password = getpass.getpass('新密碼（8–128 字元）：')
    if password != getpass.getpass('再次輸入新密碼：'): raise AccessError('兩次密碼不一致，設定未變更。')
    validate_account(name, password)
    record = {'version': 1, 'username': name, **hash_password(password)}
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf8', dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        json.dump(record, stream)
        stream.flush(); os.fsync(stream.fileno())
    try:
        if args.reset: os.replace(temporary, path)
        else: os.link(temporary, path)
    finally: temporary.unlink(missing_ok=True)
    print('管理員設定已保存。請關閉既有管理工具，再執行 Manage-Access.bat。')


if __name__ == '__main__':
    try: main()
    except (AccessError, FileExistsError) as error:
        print(str(error)); sys.exit(1)
