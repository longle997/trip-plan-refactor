#!/usr/bin/env python3
"""Check diagnostic SDLC JSONL for omissions; never certify compliance."""
import argparse
import json
from pathlib import Path

ORDERS = {'feature': ['intent', 'spec', 'plan', 'implementation', 'review'], 'bug': ['diagnosis_plan', 'implementation', 'review'], 'spike': ['scope', 'research', 'experiment_plan', 'experiment', 'decision']}


def validate(events, task_type, complete=False):
    errors, active, done, succeeded, last = [], None, set(), set(), -1
    order = ORDERS[task_type]
    verified = reviewed = review_dispatch = review_subagent = False
    for n, event in enumerate(events, 1):
        for field in ('timestamp', 'task_id', 'stage', 'event_type', 'strategy', 'evidence_ref'):
            if field not in event: errors.append(f'line {n}: missing {field}')
        stage, kind = event.get('stage'), event.get('event_type')
        if kind in ('stage_start', 'stage_complete', 'stage_skip', 'stage_failure'):
            if stage not in order:
                errors.append(f'line {n}: invalid stage {stage}'); continue
            index = order.index(stage)
            if kind in ('stage_start', 'stage_skip'):
                if active is not None or index <= last: errors.append(f'line {n}: invalid stage transition')
                if kind == 'stage_start': active = stage
                else:
                    if not event.get('reason'): errors.append(f'line {n}: skipped stage lacks reason')
                    done.add(stage); last = index
            else:
                if active != stage: errors.append(f'line {n}: stage completion without matching start')
                active = None
                if kind == 'stage_complete':
                    done.add(stage); succeeded.add(stage); last = index
                    if stage == 'review' and event.get('strategy') == 'subagent': review_subagent = True
        if kind == 'verification' and event.get('evidence_ref') not in (None, '', 'NOT_VERIFIED'):
            verified = True
        if kind == 'dispatch' and stage == 'review' and event.get('strategy') == 'subagent' and event.get('evidence_ref') not in (None, '', 'NOT_VERIFIED'):
            review_dispatch = True
        if kind == 'independent_review' and stage == 'review' and event.get('strategy') == 'subagent' and event.get('evidence_ref') not in (None, '', 'NOT_VERIFIED'):
            reviewed = True
    if active: errors.append(f'missing completion for stage {active}')
    if complete:
        for stage in order:
            if stage not in done: errors.append(f'missing completion or documented skip for stage {stage}')
    if complete and task_type != 'spike':
        if not verified: errors.append('missing verification evidence reference')
        if not reviewed: errors.append('missing independent review evidence reference')
        if 'review' not in succeeded: errors.append('missing successful independent review stage')
        if not review_dispatch or not review_subagent: errors.append('missing subagent review dispatch or completion evidence')
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('trace', type=Path)
    parser.add_argument('--type', required=True, choices=ORDERS)
    parser.add_argument('--complete', action='store_true', help='require final Feature/Bug evidence')
    args = parser.parse_args()
    try:
        events = [json.loads(line) for line in args.trace.read_text().splitlines() if line.strip()]
        if not all(isinstance(item, dict) for item in events): raise ValueError('events must be objects')
        errors = validate(events, args.type, args.complete)
    except (OSError, ValueError) as error:
        parser.exit(2, f'Invalid trace: {error}\n')
    for error in errors: print(error)
    print('Trace is diagnostic only; runtime evidence and authoritative state must be checked separately.')
    return int(bool(errors))

if __name__ == '__main__':
    raise SystemExit(main())
