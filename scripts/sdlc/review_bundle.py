#!/usr/bin/env python3
"""Create or recheck the exact review payload and its Git source snapshot.

Bundle files may contain source and verification details. Use only an authorized,
private location, inspect contents before sharing, and remove when no longer needed.
"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import sys
import subprocess

from snapshot import git, snapshot


def encode(data):
    return base64.b64encode(data).decode('ascii')


def build(root, paths, expectations, evidence):
    root = Path(root).resolve(strict=True)
    state = snapshot(root, paths)
    specs = [f':(literal){p}' for p in paths] + [':(exclude).sdlc/changes', ':(exclude).sdlc/changes/**']
    diff_args = ['--binary', '--no-ext-diff', '--no-textconv']
    staged = git(root, 'diff', '--cached', *diff_args, '--', *specs)
    unstaged = git(root, 'diff', *diff_args, '--', *specs)
    source = state['payload']
    if hashlib.sha256(staged).hexdigest() != source['staged_sha256'] or hashlib.sha256(unstaged).hexdigest() != source['unstaged_sha256']:
        raise ValueError('source changed while assembling diff')
    files = []
    for item in source['untracked']:
        target = root / item['path']
        content = os.fsencode(os.readlink(target)) if item['kind'] == 'symlink' else target.read_bytes()
        if hashlib.sha256(content).hexdigest() != item['sha256']:
            raise ValueError(f"source changed while assembling {item['path']}")
        files.append({'path': item['path'], 'kind': item['kind'], 'content_base64': encode(content)})
    bundle = {'schema_version': 1, 'snapshot': state, 'staged_diff_base64': encode(staged),
              'unstaged_diff_base64': encode(unstaged), 'untracked_contents': files,
              'expectations_base64': encode(Path(expectations).read_bytes()),
              'verification_base64': encode(Path(evidence).read_bytes())}
    result = json.dumps(bundle, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()
    if snapshot(root, paths)['sha256'] != state['sha256']:
        raise ValueError('source changed while assembling review bundle')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', required=True)
    parser.add_argument('--path', action='append', required=True)
    parser.add_argument('--expectations', required=True, help='file containing accepted expectations, scope and exclusions')
    parser.add_argument('--evidence', required=True, help='file containing actual verification evidence')
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--output', help='new private bundle path (will not overwrite)')
    mode.add_argument('--check', help='existing bundle path to recheck against current inputs')
    args = parser.parse_args()
    try:
        data = build(args.root, args.path, args.expectations, args.evidence)
        if args.check:
            if Path(args.check).read_bytes() != data:
                raise ValueError('review bundle or source changed; re-verify and request a fresh review')
        else:
            fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, 'wb') as stream:
                stream.write(data)
        print(hashlib.sha256(data).hexdigest())
    except (ValueError, OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f'review bundle failed: {error}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
