#!/usr/bin/env python3
"""Mod 发版后自动同步 lore 站：发现任一 Mod 仓库出现新的发布标签，就重建数据、验收、部署、线上复验并提交。

由 ~/Library/LaunchAgents/com.h2o.paradox-mods.lore-sync.plist 每小时运行（只用标准库）。
没有新版本时只读几个 git 标签就退出；出错时发 macOS 通知（有 ~/.config/paradox-mods/notify.json 时也推 Bark）。
同一个错误只推一次 Bark（记在 lore_sync_alert.json，同步成功后清除）；同步成功只发静默 Bark。
部署凭据：读 ~/.config/paradox-mods/cloudflare_token（长期 API Token），不依赖会过期的 wrangler login。

用法：
  python3 scripts/sync_release.py            # 有新版本才同步
  python3 scripts/sync_release.py --force    # 不管版本，强制重建部署
  python3 scripts/sync_release.py --check    # 只打印各 Mod 已上线版本与最新标签
"""
from __future__ import annotations

import argparse
import datetime
import fcntl
import json
import os
import re
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MOD_ROOT = ROOT.parent
VERSIONS_JS = ROOT / 'web' / 'src' / 'mod-versions.js'
STATE_DIR = Path.home() / 'Library' / 'Application Support' / 'paradox-mods'
LOG = STATE_DIR / 'lore_sync.log'
LOCK = STATE_DIR / 'lore_sync.lock'
NOTIFY_CFG = Path.home() / '.config' / 'paradox-mods' / 'notify.json'
CF_TOKEN = Path.home() / '.config' / 'paradox-mods' / 'cloudflare_token'
ALERT_STATE = STATE_DIR / 'lore_sync_alert.json'
LIVE = 'https://lore.wangyufeng.org'
REPOS = {  # steam id -> 仓库（与 build/i18n.py 的 MODS 一致）
    '3830305546': 'eu5-location-descriptions', '3833397845': 'eu5-character-descriptions',
    '3838927963': 'eu5-descriptions-expanded', '3864936534': 'eu5-more-historical-events', '3868481988': 'eu5-historical-relationships-fix',
    '3833082096': 'eu4-province-descriptions',
    '3846107142': 'ck3-descriptions-expanded', '3865758641': 'ck3-historical-echoes', '3868481531': 'ck3-historical-relationships-fix',
    '3845677160': 'v3-descriptions-expanded',
}
os.environ['PATH'] = os.pathsep.join(['/opt/homebrew/bin', '/usr/local/bin', str(Path.home() / '.local/bin'), os.environ.get('PATH', '')])
if not os.environ.get('CLOUDFLARE_API_TOKEN') and CF_TOKEN.exists():
    os.environ['CLOUDFLARE_API_TOKEN'] = CF_TOKEN.read_text(encoding='utf-8').strip()


def log(msg: str) -> None:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    line = f'{datetime.datetime.now():%Y-%m-%d %H:%M} {msg}'
    print(line, flush=True)
    with LOG.open('a', encoding='utf-8') as f:
        f.write(line + '\n')


def notify(title: str, body: str, passive: bool = False) -> None:
    try:
        url = (json.loads(NOTIFY_CFG.read_text(encoding='utf-8')).get('bark_url') or '').rstrip('/') if NOTIFY_CFG.exists() else ''
        if url:
            payload = {'title': title, 'body': body, 'group': 'paradox-mods'}
            if passive:
                payload['level'] = 'passive'
            data = json.dumps(payload).encode()
            urllib.request.urlopen(urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'}), timeout=15)
    except Exception as e:  # noqa: BLE001
        log(f'Bark 推送失败：{type(e).__name__}')
    subprocess.run(['osascript', '-e', f'display notification {json.dumps(body)} with title {json.dumps(title)}'],
                   capture_output=True, timeout=10)


def failure_summary(e: Exception) -> str:
    """首行 + 第一条 ERROR 行（去掉终端颜色码），作为通知正文和去重键。"""
    lines = [re.sub(r'\[[0-9;]*m', '', l).strip() for l in str(e).splitlines()]
    detail = next((l for l in lines[1:] if 'ERROR' in l or 'Error' in l), '')
    return (lines[0] + (' ' + detail if detail else ''))[:200]


def notify_failure(e: Exception) -> None:
    """同一个错误只推一次；错误内容变化或同步成功后才会再推。"""
    summary = failure_summary(e)
    try:
        last = json.loads(ALERT_STATE.read_text(encoding='utf-8')).get('summary')
    except Exception:  # noqa: BLE001
        last = None
    if summary == last:
        log('同样的失败已通知过，本次不再推送')
        return
    notify('lore 站同步失败', summary)
    ALERT_STATE.write_text(json.dumps({'summary': summary, 'at': f'{datetime.datetime.now():%Y-%m-%d %H:%M}'},
                                      ensure_ascii=False), encoding='utf-8')


def run(*cmd: str, timeout: int = 3600) -> str:
    log('$ ' + ' '.join(cmd))
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=timeout)
    if r.returncode != 0:
        tail = (r.stdout + r.stderr).strip().splitlines()[-15:]
        raise RuntimeError(f'{" ".join(cmd[:3])} 失败：\n' + '\n'.join(tail))
    return r.stdout


def latest_tags() -> dict[str, str]:
    out = {}
    for mid, repo in REPOS.items():
        r = subprocess.run(['git', '-C', str(MOD_ROOT / repo), 'describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*'],
                           capture_output=True, text=True)
        if r.returncode == 0 and r.stdout.strip():
            out[mid] = r.stdout.strip()[1:]
        else:
            out[mid] = '1.0.0'
    return out


def live_versions() -> dict[str, str]:
    """已上线版本 = Git 里最后一次提交的 mod-versions.js（部署成功后才提交）。"""
    r = subprocess.run(['git', '-C', str(ROOT), 'show', 'HEAD:web/src/mod-versions.js'], capture_output=True, text=True)
    m = re.search(r'export default (\{.*\})', r.stdout, re.S)
    return json.loads(m.group(1)) if m else {}


def wait_live(expect: dict[str, str]) -> None:
    """部署后确认线上各游戏首页显示的就是新版本。"""
    pages = {'3846107142': 'ck3', '3845677160': 'v3', '3833082096': 'eu4'}
    for _ in range(20):
        ok = True
        for mid, game in pages.items():
            try:
                html = urllib.request.urlopen(urllib.request.Request(f'{LIVE}/en/{game}/?sync={int(time.time())}',
                                              headers={'User-Agent': 'lore-sync'}), timeout=30).read().decode()
                ok &= f'class="ver">v{expect[mid]}<' in html
            except Exception as e:  # noqa: BLE001
                log(f'wait_live({game}) 临时失败，稍后重试：{type(e).__name__}: {e}')
                ok = False
                break
        if ok:
            return
        time.sleep(15)
    raise RuntimeError('部署后线上版本号没有更新')


def sync(force: bool) -> int:
    tags, live = latest_tags(), live_versions()
    changed = {REPOS[m]: f'{live.get(m)} → {v}' for m, v in tags.items() if live.get(m) != v}
    if not changed and not force:
        log('没有新版本')
        return 0
    log('需要同步：' + ('；'.join(f'{k} {v}' for k, v in changed.items()) or '强制重建'))
    run('uv', 'run', 'python', 'build/changelog_sync.py')
    run('uv', 'run', 'python', 'build/community.py')
    run('uv', 'run', 'python', 'build/build_data.py')
    run('uv', 'run', 'python', 'build/build_fixes.py')
    run('uv', 'run', 'python', 'build/build_tables.py')
    run('uv', 'run', 'python', 'build/changelog.py')
    run('uv', 'run', 'python', 'build/build_pages.py')
    run('npm', 'run', 'build', timeout=3600)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    srv = subprocess.Popen(['node', 'scripts/local-serve.mjs', str(ROOT), str(port)], cwd=ROOT,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(f'http://127.0.0.1:{port}/en/', timeout=5)
                break
            except Exception:  # noqa: BLE001
                time.sleep(1)
        run('node', 'scripts/verify.mjs', f'http://127.0.0.1:{port}', timeout=120)
    finally:
        srv.terminate()
    run('npx', 'wrangler', 'deploy', timeout=3600)
    wait_live(tags)
    run('node', 'scripts/verify.mjs', LIVE, timeout=300)
    run('git', 'add', 'changelog/entries.json', 'web/src/mod-versions.js')
    if subprocess.run(['git', '-C', str(ROOT), 'diff', '--cached', '--quiet']).returncode != 0:
        msg = 'data: sync lore site to ' + ', '.join(f'{k} v{v.split(" → ")[1]}' for k, v in changed.items()) if changed else 'data: rebuild lore site'
        run('git', 'commit', '-m', msg)
        subprocess.run(['git', '-C', str(ROOT), 'push', '-q', 'origin', 'HEAD'], timeout=300)
    log('同步完成：' + ('；'.join(f'{k} {v}' for k, v in changed.items()) or '强制重建'))
    ALERT_STATE.unlink(missing_ok=True)
    notify('lore 站已同步', '；'.join(f'{k} {v}' for k, v in changed.items()) or '强制重建完成', passive=True)
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if a.check:
        tags, live = latest_tags(), live_versions()
        for mid, repo in REPOS.items():
            print(f'{repo:<28} 线上 {live.get(mid, "?"):<8} 最新标签 {tags[mid]:<8} {"" if live.get(mid) == tags[mid] else "← 待同步"}')
        return 0
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    with LOCK.open('w') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            log('上一次同步还在跑，跳过')
            return 0
        try:
            return sync(a.force)
        except Exception as e:  # noqa: BLE001
            log(f'同步失败：{e}')
            notify_failure(e)
            return 1


if __name__ == '__main__':
    sys.exit(main())
