import unittest

from backend.app.settlement import validate_settlement, validate_fund_contributions, validate_member_replacement, validate_contribution_removals


class SettlementValidationTests(unittest.TestCase):
    def setUp(self):
        self.person = '00000000-0000-4000-8000-000000000001'
        self.expense = '00000000-0000-4000-8000-000000000002'
        self.deposit = '00000000-0000-4000-8000-000000000003'
        self.data = {'version': 1, 'people': [{'id': self.person, 'name': 'An'}],
                     'expenses': {self.expense: {'mode': 'selected', 'participantIds': [self.person], 'payerId': self.person}},
                     'deposits': [{'id': self.deposit, 'personId': self.person, 'amount': 100, 'kind': 'initial', 'date': ''}]}

    def test_valid_settlement_and_legacy_write_protection(self):
        self.assertEqual(validate_settlement(self.data, None, [self.expense]), self.data)
        with self.assertRaises(ValueError):
            validate_settlement(None, self.data, [self.expense])

    def test_rejects_unknown_or_empty_participants_and_bad_amounts(self):
        from copy import deepcopy
        for mutate in (lambda d: d['expenses'][self.expense].update(participantIds=[]),
                       lambda d: d['expenses'][self.expense].update(participantIds=['00000000-0000-4000-8000-000000000099']),
                       lambda d: d['deposits'][0].update(amount=-1)):
            bad = deepcopy(self.data)
            mutate(bad)
            with self.assertRaises(ValueError):
                validate_settlement(bad, None, [self.expense])

    def test_new_settlement_identity_must_be_a_current_trip_person(self):
        with self.assertRaises(ValueError):
            validate_settlement(self.data, None, [self.expense], [])
        validate_settlement(self.data, None, [self.expense], [self.person])

    def test_rejects_noncanonical_expense_ids(self):
        from copy import deepcopy
        valid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
        data = deepcopy(self.data)
        data['expenses'] = {valid.upper(): self.data['expenses'][self.expense]}
        with self.assertRaises(ValueError): validate_settlement(data, None, [valid])

    def test_blocks_wholesale_member_replacement_but_allows_member_removal(self):
        replacement = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
        with self.assertRaises(ValueError): validate_member_replacement(self.data, [self.person], [replacement])
        with self.assertRaises(ValueError): validate_member_replacement(self.data, [self.person, replacement], [replacement, self.deposit])
        with self.assertRaises(ValueError): validate_member_replacement(self.data, [self.person], [], [self.expense], [])
        with self.assertRaises(ValueError): validate_member_replacement(self.data, [], [replacement], [self.expense], ['cccccccc-cccc-4ccc-8ccc-cccccccccccc'])
        with self.assertRaises(ValueError): validate_member_replacement(self.data, [], [], [self.expense], [])
        validate_member_replacement(self.data, [self.person], [])
        validate_member_replacement(None, [self.person], [replacement])

    def test_does_not_allow_removing_recorded_deposits_or_archived_identity(self):
        from copy import deepcopy
        bad = deepcopy(self.data)
        bad['deposits'] = []
        validate_settlement(bad, self.data, [self.expense])
        validate_contribution_removals(self.data, bad, 100, 0, [], [])
        with self.assertRaises(ValueError): validate_contribution_removals(self.data, bad, 100, 100, [], [])
        bad = deepcopy(self.data)
        bad['expenses'] = {}
        with self.assertRaises(ValueError): validate_settlement(bad, self.data, [self.expense])

    def test_contributions_cannot_exceed_fund_or_disagree_with_additions(self):
        validate_fund_contributions(self.data, 100, [])
        with self.assertRaises(ValueError): validate_fund_contributions(self.data, 99, [])
        from copy import deepcopy
        extra = deepcopy(self.data)
        extra['deposits'][0]['kind'] = 'additional'
        with self.assertRaises(ValueError): validate_fund_contributions(extra, 0, [])
        validate_fund_contributions(extra, 0, [(self.deposit, 100, None)])
        bad = deepcopy(self.data)
        bad['people'] = []
        with self.assertRaises(ValueError): validate_settlement(bad, self.data, [self.expense])

    def test_additional_removal_must_match_the_fund(self):
        from copy import deepcopy
        previous = deepcopy(self.data)
        previous['deposits'][0]['kind'] = 'additional'
        current = deepcopy(previous)
        current['deposits'] = []
        old = [(self.deposit, 100, None)]
        validate_contribution_removals(previous, current, 0, 0, old, [])
        with self.assertRaises(ValueError): validate_contribution_removals(previous, current, 0, 0, old, old)
        with self.assertRaises(ValueError): validate_contribution_removals(None, None, 0, 0, old, [])
