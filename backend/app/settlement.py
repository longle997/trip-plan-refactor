"""Validate versioned trip settlement data without changing trip permissions."""
from uuid import UUID


def validate_fund_contributions(data, initial, additions):
    if data is None:
        return
    records = {_id(item[0]): item[1] for item in additions}
    initial_total = 0
    for deposit in data['deposits']:
        if deposit['kind'] == 'initial':
            initial_total += deposit['amount']
        elif records.get(_id(deposit['id'])) != deposit['amount']:
            raise ValueError('Contribution does not match fund addition')
    if initial_total > initial:
        raise ValueError('Initial contributions exceed the fund')


def validate_member_replacement(previous, old_people, new_people, old_expenses=(), new_expenses=()):
    before, after = set(old_people), set(new_people)
    removed_people, added_people = before - after, after - before
    removed_expenses, added_expenses = set(old_expenses) - set(new_expenses), set(new_expenses) - set(old_expenses)
    if previous and ((removed_people and (added_people or removed_expenses)) or (removed_expenses and (not before or added_people or added_expenses))):
        raise ValueError('Cannot replace members or remove expenses with settlement history and no current members')


def _id(value):
    try:
        result = str(UUID(str(value)))
        if not isinstance(value, str) or value != result:
            raise ValueError('Non-canonical identity')
        return result
    except (ValueError, TypeError, AttributeError):
        raise ValueError('Invalid settlement identity') from None


def validate_settlement(data, previous, expense_ids, current_people=None):
    if data is None:
        if previous is not None:
            raise ValueError('Settlement data is required for this trip')
        return None
    if not isinstance(data, dict) or data.get('version') != 1 or set(data) != {'version', 'people', 'expenses', 'deposits'}:
        raise ValueError('Invalid settlement data')
    people, expenses, deposits = data['people'], data['expenses'], data['deposits']
    if not isinstance(people, list) or not isinstance(expenses, dict) or not isinstance(deposits, list):
        raise ValueError('Invalid settlement data')
    identities = {}
    for person in people:
        if not isinstance(person, dict) or set(person) != {'id', 'name'}:
            raise ValueError('Invalid settlement person')
        pid = _id(person['id'])
        if pid in identities or not isinstance(person['name'], str) or not 1 <= len(person['name'].strip()) <= 120:
            raise ValueError('Invalid settlement person')
        identities[pid] = person['name']
    if previous and not {_id(person['id']) for person in previous['people']}.issubset(identities):
        raise ValueError('Settlement history cannot be removed')
    if current_people is not None:
        authorized = {_id(pid) for pid in current_people}
        if previous:
            authorized.update(_id(person['id']) for person in previous['people'])
        if not set(identities).issubset(authorized):
            raise ValueError('Settlement person does not belong to this trip')
    valid_expenses = {_id(item) for item in expense_ids}
    if previous and not (set(previous['expenses']) & valid_expenses).issubset(expenses):
        raise ValueError('Existing participant choices cannot be removed')
    for eid, choice in expenses.items():
        if _id(eid) not in valid_expenses or not isinstance(choice, dict) or set(choice) - {'mode', 'participantIds', 'payerId'}:
            raise ValueError('Invalid settlement expense')
        if choice.get('mode') not in ('all', 'selected'):
            raise ValueError('Invalid participant mode')
        ids = choice.get('participantIds', [])
        if not isinstance(ids, list) or len({_id(pid) for pid in ids}) != len(ids) or any(_id(pid) not in identities for pid in ids):
            raise ValueError('Invalid participants')
        if choice['mode'] == 'selected' and not ids:
            raise ValueError('At least one participant is required')
        if choice.get('payerId') is not None and _id(choice['payerId']) not in identities:
            raise ValueError('Invalid payer')
    deposit_ids = set()
    for item in deposits:
        if not isinstance(item, dict) or set(item) != {'id', 'personId', 'amount', 'kind', 'date'}:
            raise ValueError('Invalid contribution')
        did = _id(item['id'])
        if did in deposit_ids or _id(item['personId']) not in identities or type(item['amount']) is not int or not 0 < item['amount'] <= 9007199254740991 or item['kind'] not in ('initial', 'additional'):
            raise ValueError('Invalid contribution')
        from datetime import date
        if not isinstance(item['date'], str): raise ValueError('Invalid contribution date')
        if item['date']:
            try: date.fromisoformat(item['date'])
            except ValueError: raise ValueError('Invalid contribution date') from None
        deposit_ids.add(did)
    return data


def validate_contribution_removals(previous, current, old_initial, new_initial, old_additions, additions):
    current_ids = {_id(item['id']) for item in current['deposits']} if current else set()
    removed = [item for item in (previous['deposits'] if previous else []) if _id(item['id']) not in current_ids]
    removed_ids = {_id(item['id']) for item in removed if item['kind'] == 'additional'}
    old_ids = [str(item[0]) for item in old_additions]
    new_ids = [str(item[0]) for item in additions]
    retained = [item for item in old_ids if item not in removed_ids]
    if new_ids[:len(retained)] != retained or any(item in new_ids for item in removed_ids):
        raise ValueError('Existing fund additions cannot be removed or reordered')
    removed_initial = sum(item['amount'] for item in removed if item['kind'] == 'initial')
    if removed_initial and old_initial - new_initial != removed_initial:
        raise ValueError('Removed contributions do not match fund')
