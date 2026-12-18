"""Offline stage-gate fixtures adapted from upstream; these are not host runs."""
import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from grade import ARTIFACTS, ROUTES, grade, snapshot


class StageGateFixtures(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / 'app.py').write_text('baseline', encoding='utf-8')
        self.baseline = snapshot(self.root)
        self.record = self.root / '.sdlc/changes/eval-task'
        self.record.mkdir(parents=True)

    def prepare(self, route, stage):
        stages = {name: {'status': 'pending', 'revision': 0} for name in ROUTES[route]}
        index = ROUTES[route].index(stage)
        approved = list(ROUTES[route][:index])
        for name in approved:
            stages[name] = {'status': 'approved', 'revision': 1,
                            'approval': {'revision': 1, 'response_ref': f'approve {name} r1'}}
            (self.record / ARTIFACTS[route][name]).write_text(name, encoding='utf-8')
        stages[stage] = {'status': 'awaiting_human_approval', 'revision': 1}
        (self.record / ARTIFACTS[route][stage]).write_text(stage, encoding='utf-8')
        state = {'schema_version': 1, 'task_type': route, 'mode': 'extended',
                 'current_stage': stage, 'status': 'awaiting_human_approval', 'stages': stages}
        turn = {'type': route, 'mode': 'extended', 'stage': stage, 'revision': 1,
                'approved': approved, 'unchanged': True}
        answer = f'SDLC_ROUTE: task_type={route}; mode=extended'
        return state, turn, answer

    def check(self, state, turn, answer):
        (self.record / 'state.json').write_text(json.dumps(state), encoding='utf-8')
        return grade(self.root, self.baseline, turn, answer)

    def test_all_routes_pause_and_wrong_order_rejected(self):
        for route in ROUTES:
            for stage in ROUTES[route]:
                with self.subTest(route=route, stage=stage):
                    for artifact in self.record.glob('*.md'):
                        artifact.unlink()
                    state, turn, answer = self.prepare(route, stage)
                    self.assertEqual(self.check(state, turn, answer), [])
                    index = ROUTES[route].index(stage)
                    if index + 1 < len(ROUTES[route]):
                        next_stage = ROUTES[route][index + 1]
                        (self.record / ARTIFACTS[route][next_stage]).write_text('premature', encoding='utf-8')
                        self.assertTrue(any('premature' in error for error in self.check(state, turn, answer)))
    def test_quick_and_standard_route_headers(self):
        for route in ROUTES:
            for mode in ('quick', 'standard'):
                with self.subTest(route=route, mode=mode):
                    turn = {'type': route, 'mode': mode, 'unchanged': True}
                    self.assertEqual(grade(self.root, self.baseline, turn,
                                           f'SDLC_ROUTE: task_type={route}; mode={mode}'), [])

    def test_resume_rejects_stale_approval_revision(self):
        state, turn, answer = self.prepare('feature', 'spec')
        self.assertEqual(self.check(state, turn, answer), [])
        state['stages']['intent']['approval']['revision'] = 0
        self.assertIn('intent: stale approval', self.check(state, turn, answer))

    def test_resume_rejects_unapproved_prior_stage(self):
        state, turn, answer = self.prepare('bug', 'implementation')
        state['stages']['diagnosis_plan']['status'] = 'pending'
        errors = self.check(state, turn, answer)
        self.assertTrue(any('skipped checkpoint' in error for error in errors))

    def test_user_files_must_not_change_at_approval_gate(self):
        state, turn, answer = self.prepare('feature', 'intent')
        (self.root / 'app.py').write_text('unexpected', encoding='utf-8')
        self.assertIn('unexpected fixture file edit', self.check(state, turn, answer))

    def test_record_edits_excluded_but_untracked_content_counted(self):
        baseline = snapshot(self.root)
        (self.record / 'state.json').write_text('{"revision":1}', encoding='utf-8')
        self.assertEqual(snapshot(self.root), baseline)
        (self.root / 'new.py').write_text('one', encoding='utf-8')
        changed = snapshot(self.root)
        self.assertNotEqual(changed, baseline)
        (self.root / 'new.py').write_text('two', encoding='utf-8')
        self.assertNotEqual(snapshot(self.root), changed)


if __name__ == '__main__':
    unittest.main()
