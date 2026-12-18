import unittest
from scripts.sdlc.validate_trace import validate


def event(stage, kind, **extra):
    values = dict(timestamp='2026-01-01T00:00:00Z', task_id='example', stage=stage, event_type=kind, strategy='inline', evidence_ref='event:1')
    return {**values, **extra}


class TraceTests(unittest.TestCase):
    def test_complete_feature_and_undocumented_skip(self):
        events = [event(s, 'stage_skip', reason='not applicable') for s in ('intent', 'spec', 'plan')]
        events += [event('implementation', 'stage_start'), event('implementation', 'stage_complete'), event('review', 'dispatch', strategy='subagent'), event('review', 'stage_start', strategy='subagent'), event('review', 'stage_complete', strategy='subagent'), event('implementation', 'verification'), event('review', 'independent_review', strategy='subagent')]
        self.assertEqual(validate(events, 'feature', True), [])
        del events[0]['reason']
        self.assertTrue(any('lacks reason' in e for e in validate(events, 'feature', True)))

    def test_missing_completion_wrong_order_and_evidence(self):
        events = [event('review', 'stage_start'), event('implementation', 'stage_start')]
        issues = validate(events, 'feature', True)
        for text in ('invalid stage transition', 'missing completion', 'verification evidence', 'independent review'):
            self.assertTrue(any(text in issue for issue in issues), issues)

    def test_failure_requires_successful_retry_or_skip(self):
        events = [event(s, 'stage_skip', reason='not applicable') for s in ('intent', 'spec', 'plan')]
        events += [event('implementation', 'stage_start'), event('implementation', 'stage_failure'), event('review', 'dispatch', strategy='subagent'), event('review', 'stage_start', strategy='subagent'), event('review', 'stage_complete', strategy='subagent'), event('implementation', 'verification'), event('review', 'independent_review', strategy='subagent')]
        self.assertTrue(any('implementation' in e for e in validate(events, 'feature', True)))
        events[5:5] = [event('implementation', 'stage_start'), event('implementation', 'stage_complete')]
        self.assertEqual(validate(events, 'feature', True), [])

    def test_review_cannot_be_skipped_in_complete_feature(self):
        events = [event(s, 'stage_skip', reason='not applicable') for s in ('intent', 'spec', 'plan')]
        events += [event('implementation', 'stage_start'), event('implementation', 'stage_complete'), event('review', 'stage_skip', reason='not dispatched'), event('implementation', 'verification'), event('review', 'independent_review')]
        self.assertTrue(any('successful independent review' in e for e in validate(events, 'feature', True)))

    def test_inline_review_is_not_independent(self):
        events = [event(s, 'stage_skip', reason='not applicable') for s in ('intent', 'spec', 'plan')]
        events += [event('implementation', 'stage_start'), event('implementation', 'stage_complete'), event('review', 'stage_start'), event('review', 'stage_complete'), event('implementation', 'verification'), event('review', 'independent_review')]
        self.assertTrue(any('subagent review' in e for e in validate(events, 'feature', True)))

if __name__ == '__main__': unittest.main()
