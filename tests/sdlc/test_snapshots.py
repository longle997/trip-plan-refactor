"""Behavioral snapshot checks in an isolated disposable Git repository."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = ROOT / 'scripts/sdlc/snapshot.py'


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.repo = Path(self.temp.name)
        self.git('init', '-q')
        (self.repo / 'tracked.txt').write_text('base\n', encoding='utf-8')
        self.git('add', 'tracked.txt')
        self.git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'base')

    def git(self, *args):
        return subprocess.run(['git', '-C', str(self.repo), *args], check=True, capture_output=True, text=True)

    def snapshot(self, *paths):
        command = [sys.executable, str(SNAPSHOT), '--root', str(self.repo)]
        for path in paths or ('.',):
            command += ['--path', path]
        result = subprocess.run(command, check=True, capture_output=True, text=True)
        record = json.loads(result.stdout)
        self.assertIn('payload', record)
        self.assertRegex(record['sha256'], r'^[0-9a-f]{64}$')
        return record['sha256']

    def test_content_and_worktree_state_change_identity(self):
        clean = self.snapshot()
        (self.repo / 'tracked.txt').write_text('modified\n', encoding='utf-8')
        unstaged = self.snapshot()
        self.assertNotEqual(clean, unstaged, 'unstaged content must affect the payload')
        self.git('add', 'tracked.txt')
        staged = self.snapshot()
        self.assertNotEqual(unstaged, staged, 'staged and unstaged patches must be distinguishable')
        (self.repo / 'new.txt').write_text('untracked\n', encoding='utf-8')
        with_untracked = self.snapshot()
        self.assertNotEqual(staged, with_untracked, 'untracked paths must affect the payload')
        (self.repo / 'new.txt').write_text('changed\n', encoding='utf-8')
        with_changed_untracked = self.snapshot()
        self.assertNotEqual(with_untracked, with_changed_untracked, 'untracked content must affect the payload')
        (self.repo / 'tracked.txt').unlink()
        self.assertNotEqual(with_changed_untracked, self.snapshot(), 'deletion must affect the payload')

    def test_task_records_do_not_change_source_snapshot(self):
        baseline = self.snapshot()
        record = self.repo / '.sdlc/changes/task/state.json'
        record.parent.mkdir(parents=True)
        record.write_text('{"revision":1}', encoding='utf-8')
        self.assertEqual(baseline, self.snapshot(), 'canonical task artifacts are excluded from source identity')
        record.write_text('{"revision":2}', encoding='utf-8')
        self.assertEqual(baseline, self.snapshot())

    def test_explicit_path_cannot_escape_root(self):
        result = subprocess.run([sys.executable, str(SNAPSHOT), '--root', str(self.repo), '--path', '../outside'], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)

    def test_review_bundle_includes_payload_and_detects_changes(self):
        import base64
        bundle_script = ROOT / 'scripts/sdlc/review_bundle.py'
        (self.repo / 'tracked.txt').write_text('modified\n', encoding='utf-8')
        (self.repo / 'new.txt').write_text('new content', encoding='utf-8')
        expectations = self.repo.parent / (self.repo.name + '-expectations')
        evidence = self.repo.parent / (self.repo.name + '-evidence')
        output = self.repo.parent / (self.repo.name + '-bundle')
        self.addCleanup(lambda: [p.unlink(missing_ok=True) for p in (expectations, evidence, output)])
        expectations.write_text('accepted goal', encoding='utf-8')
        evidence.write_text('tests passed', encoding='utf-8')
        base = [sys.executable, str(bundle_script), '--root', str(self.repo), '--path', '.', '--expectations', str(expectations), '--evidence', str(evidence)]
        created = subprocess.run(base + ['--output', str(output)], check=True, capture_output=True, text=True)
        data = json.loads(output.read_bytes())
        self.assertIn(b'modified', base64.b64decode(data['unstaged_diff_base64']))
        self.assertEqual(base64.b64decode(data['untracked_contents'][0]['content_base64']), b'new content')
        checked = subprocess.run(base + ['--check', str(output)], check=True, capture_output=True, text=True)
        self.assertEqual(created.stdout, checked.stdout)
        (self.repo / 'new.txt').write_text('changed', encoding='utf-8')
        self.assertNotEqual(subprocess.run(base + ['--check', str(output)], capture_output=True).returncode, 0)
        (self.repo / 'new.txt').write_text('new content', encoding='utf-8')
        evidence.write_text('tests changed', encoding='utf-8')
        self.assertNotEqual(subprocess.run(base + ['--check', str(output)], capture_output=True).returncode, 0)


if __name__ == '__main__':
    unittest.main()
