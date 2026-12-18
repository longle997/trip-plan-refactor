#!/usr/bin/env python3
"""Hash an explicit Git review scope, including untracked file contents."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys


def git(root, *args):
    return subprocess.run(['git', '-C', str(root), *args], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout


def digest(data):
    return hashlib.sha256(data).hexdigest()


def snapshot(root, paths):
    root = Path(root).resolve(strict=True)
    git_root = Path(os.fsdecode(git(root, 'rev-parse', '--show-toplevel')).strip()).resolve()
    if root != git_root:
        raise ValueError('root must be the Git repository root')
    if not paths:
        raise ValueError('supply at least one explicit --path')
    for raw in paths:
        path = Path(raw)
        if path.is_absolute() or '..' in path.parts or not raw:
            raise ValueError(f'path must be repository-relative: {raw}')
    pathspecs = [f':(literal){p}' for p in paths] + [':(exclude).sdlc/changes', ':(exclude).sdlc/changes/**']
    diff_args = ['--binary', '--no-ext-diff', '--no-textconv']
    staged = git(root, 'diff', '--cached', *diff_args, '--', *pathspecs)
    unstaged = git(root, 'diff', *diff_args, '--', *pathspecs)
    untracked = []
    for name in git(root, 'ls-files', '--others', '--exclude-standard', '-z', '--', *pathspecs).split(b'\0'):
        if not name:
            continue
        relative = os.fsdecode(name)
        target = root / relative
        if target.is_symlink():
            content = os.fsencode(os.readlink(target))
            kind = 'symlink'
        elif target.is_file():
            content = target.read_bytes()
            kind = 'file'
        else:
            raise ValueError(f'untracked path changed during snapshot: {relative}')
        untracked.append({'path': relative, 'kind': kind, 'mode': target.lstat().st_mode & 0o777, 'sha256': digest(content)})
    head = os.fsdecode(git(root, 'rev-parse', 'HEAD')).strip()
    payload = {'schema_version': 1, 'root': str(root), 'head': head, 'paths': paths,
               'staged_sha256': digest(staged), 'unstaged_sha256': digest(unstaged),
               'untracked': sorted(untracked, key=lambda item: os.fsencode(item['path']))}
    serialized = json.dumps(payload, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()
    return {'payload': payload, 'sha256': digest(serialized)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', required=True)
    parser.add_argument('--path', action='append', required=True, help='Explicit repo-relative path; repeat as needed')
    args = parser.parse_args()
    try:
        print(json.dumps(snapshot(args.root, args.path), ensure_ascii=True, sort_keys=True))
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        print(f'snapshot failed: {error}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
