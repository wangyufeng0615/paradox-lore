"""按各 Mod 仓库的最新发布标签（vX.Y.Z）取数据，网站永远只展示已发布的版本。

- 版本号取自 `git describe --tags --match 'v*'`，不再在代码里手写。
- 仓库在标签之后有未发布改动（或工作区有别的会话在改）时，用 `git archive` 把标签时的
  受控文件导出到 build/cache/src/<repo>-<版本>/ 再读，不碰仓库工作区。
- dist/ 不进 Git：EU5 读 dist/release-<版本>/；CK3、V3 优先读 dist/descriptions_expanded/，
  若其版本与最新标签不一致（例如另一会话正在本地开发下一版），则在临时目录解出该标签源码并
  隔离构建到 build/cache/dist/<repo>-<版本>/，不触碰原仓库工作区或 dist/。
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import io

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def resolve_mod_root(root=ROOT):
    env_root = os.environ.get("PARADOX_MODS_ROOT")
    if env_root and os.path.isdir(env_root):
        return os.path.abspath(env_root)
    cand = os.path.dirname(root)
    for _ in range(3):
        if os.path.isdir(os.path.join(cand, "eu5-location-descriptions")) or os.path.isdir(os.path.join(cand, "ck3-descriptions-expanded")):
            return cand
        parent = os.path.dirname(cand)
        if parent == cand:
            break
        cand = parent
    return os.path.dirname(root)


MOD_ROOT = resolve_mod_root(ROOT)
SRC_CACHE = os.path.join(ROOT, "build", "cache", "src")
DIST_CACHE = os.path.join(ROOT, "build", "cache", "dist")

# 各仓库被网站读取的受控路径（决定是否需要从标签导出）
READ_PATHS = {
    "eu5-location-descriptions": ["content", "data", "context"],
    "eu5-character-descriptions": ["data", "out", "translations"],
    "eu5-descriptions-expanded": ["data", "translations"],
    "eu5-more-historical-events": ["data", "mod_template/main_menu/gfx/interface/illustrations/event/more_historical_events", "mod_template/in_game/common/scripted_triggers"],
    "eu4-province-descriptions": ["content", "data"],
    "ck3-descriptions-expanded": ["data", "translations"],
    "ck3-historical-echoes": ["data"],
    "ck3-historical-relationships-fix": ["data", "workshop"],
    "eu5-historical-relationships-fix": ["data", "workshop"],
    "v3-descriptions-expanded": ["data", "translations"],
}
FLAT_DIST = {"ck3-descriptions-expanded", "v3-descriptions-expanded"}
GAME_DIRS = {
    "ck3-descriptions-expanded": os.path.join(MOD_ROOT, "_gamefiles", "ck3", "game"),
    "v3-descriptions-expanded": os.path.join(MOD_ROOT, "_gamefiles", "v3", "game"),
}


def _git(repo_dir, *args, text=True):
    return subprocess.run(["git", "-C", repo_dir, *args], check=True, capture_output=True, text=text).stdout


def repo_dir(repo):
    return os.path.join(MOD_ROOT, repo)


def _latest_tag_or_none(repo):
    r = subprocess.run(
        ["git", "-C", repo_dir(repo), "describe", "--tags", "--abbrev=0", "--match", "v[0-9]*"],
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        return None
    tag = r.stdout.strip()
    if not re.fullmatch(r"v\d+\.\d+\.\d+", tag):
        raise SystemExit(f"{repo}: 最新标签不是 vX.Y.Z：{tag!r}")
    return tag


def latest_tag(repo):
    tag = _git(repo_dir(repo), "describe", "--tags", "--abbrev=0", "--match", "v[0-9]*").strip()
    if not re.fullmatch(r"v\d+\.\d+\.\d+", tag):
        raise SystemExit(f"{repo}: 最新标签不是 vX.Y.Z：{tag!r}")
    return tag


def version(repo):
    tag = _latest_tag_or_none(repo)
    if tag:
        return tag[1:]
    # 首次发版尚未打 v1.0.0 标签前的平滑兜底：读取仓库 tools/build.py 中的 MOD_VERSION 或 dist descriptor.mod
    d = repo_dir(repo)
    build_py = os.path.join(d, "tools", "build.py")
    if os.path.isfile(build_py):
        m = re.search(r'^MOD_VERSION\s*=\s*["\'](\d+\.\d+\.\d+)["\']', open(build_py, encoding="utf-8").read(), re.M)
        if m:
            return m.group(1)
    return "1.0.0"


def _read_flat_dist_version(out):
    meta = os.path.join(out, ".metadata", "metadata.json")
    if os.path.exists(meta):
        with open(meta, encoding="utf-8") as fh:
            return json.load(fh).get("version")
    desc = os.path.join(out, "descriptor.mod")
    if os.path.exists(desc):
        m = re.search(r'^version="([^"]+)"', open(desc, encoding="utf-8").read(), re.M)
        return m and m.group(1)
    return None


def _build_flat_dist_from_tag(repo, tag, ver):
    """当本地扁平 dist 版本与最新标签不一致时，从标签隔离构建到 DIST_CACHE。"""
    d = repo_dir(repo)
    commit = _git(d, "rev-list", "-n", "1", tag).strip()
    out = os.path.join(DIST_CACHE, f"{repo}-{ver}")
    stamp = os.path.join(out, ".tag")
    if os.path.exists(stamp):
        with open(stamp, encoding="utf-8") as fh:
            if fh.read().strip() == commit and _read_flat_dist_version(out) == ver:
                return out
    game_dir = GAME_DIRS.get(repo)
    if not game_dir or not os.path.isdir(game_dir):
        raise SystemExit(f"{repo}: 本地 dist 与 {tag} 不一致且缺少游戏快照 {game_dir}")
    print(f"[Dist] {repo}: 本地 dist 非 v{ver}，改为从 {tag} 隔离构建到缓存")
    os.makedirs(DIST_CACHE, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=f"lore-build-{repo}-") as tmp:
        src = os.path.join(tmp, "src")
        os.makedirs(src)
        blob = _git(d, "archive", "--format=tar", tag, text=False)
        with tarfile.open(fileobj=io.BytesIO(blob)) as tf:
            tf.extractall(src, filter="data")
        build_py = os.path.join(src, "tools", "build.py")
        staged = os.path.join(tmp, "out")
        if repo == "ck3-descriptions-expanded":
            cmd = [sys.executable, build_py, "--game", game_dir, "--output", staged]
        else:
            cmd = [sys.executable, build_py, "--game-root", game_dir]
        r = subprocess.run(cmd, cwd=src, capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit(f"{repo}: 从 {tag} 隔离构建失败：\n{r.stderr or r.stdout}")
        built_dir = staged if repo == "ck3-descriptions-expanded" else os.path.join(src, "dist", "descriptions_expanded")
        built = _read_flat_dist_version(built_dir)
        if built != ver:
            raise SystemExit(f"{repo}: 从 {tag} 隔离构建出的版本是 {built or '缺失'}，期望 {ver}")
        shutil.rmtree(out, ignore_errors=True)
        shutil.copytree(built_dir, out)
        with open(stamp, "w") as fh:
            fh.write(commit)
    return out


def source_dir(repo):
    """返回与最新标签内容一致的目录：仓库本身（干净且无未发布改动）或标签导出的缓存。"""
    d, tag, paths = repo_dir(repo), _latest_tag_or_none(repo), READ_PATHS[repo]
    if not tag:
        return d
    dirty = _git(d, "status", "--porcelain", "--", *paths).strip()
    ahead = subprocess.run(["git", "-C", d, "diff", "--quiet", tag, "--", *paths]).returncode != 0
    if not dirty and not ahead:
        return d
    out = os.path.join(SRC_CACHE, f"{repo}-{tag[1:]}")
    stamp = os.path.join(out, ".tag")
    commit = _git(d, "rev-list", "-n", "1", tag).strip()
    if os.path.exists(stamp) and open(stamp).read().strip() == commit:
        return out
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    blob = _git(d, "archive", "--format=tar", tag, "--", *paths, text=False)
    with tarfile.open(fileobj=io.BytesIO(blob)) as tf:
        tf.extractall(out, filter="data")
    with open(stamp, "w") as fh:
        fh.write(commit)
    why = "工作区有未提交改动" if dirty else "标签后有未发布改动"
    print(f"[Source] {repo}: {why}，改读 {tag} 导出副本")
    return out


def dist_dir(repo):
    """本地构建的 dist 目录，并核对版本号与最新标签一致。"""
    d, tag = repo_dir(repo), latest_tag(repo)
    ver = tag[1:]
    if repo in FLAT_DIST:
        out = os.path.join(d, "dist", "descriptions_expanded")
        built = _read_flat_dist_version(out)
        if built == ver:
            return out
        return _build_flat_dist_from_tag(repo, tag, ver)
    else:
        out = os.path.join(d, "dist", f"release-{ver}")
        built = ver if os.path.isdir(out) else None
    if built != ver:
        raise SystemExit(f"{repo}: 本地 dist 是 {built or '缺失'}，最新标签是 v{ver}；先在该仓库构建发布版")
    return out


def versions(mods):
    """{steam_id: 版本}，按 i18n.MODS 里的 repo 字段解析。"""
    return {mid: version(m["repo"]) for mid, m in mods.items()}
