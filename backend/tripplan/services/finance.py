"""Exact deterministic settlement; never use floating-point currency."""
from dataclasses import dataclass
from uuid import UUID

from ..models.finance import Finance, FinanceLedger, Settlement, SettlementRow
from ..models.navigation import Member


@dataclass(slots=True)
class Totals:
    name: str
    spent: int = 0
    contributed: int = 0


def calculate_finance(ledger: FinanceLedger, roster: list[Member], known_names: dict[UUID, str]) -> Finance:
    totals = {member.id: Totals(member.name) for member in roster}
    current_ids = sorted(totals)
    expense_total = unallocated = initial_attributed = additional = 0
    initial = int(ledger.fund.initial_amount)
    for expense in ledger.expenses:
        amount = int(expense.amount)
        expense_total += amount
        ids = sorted(expense.participant_ids) if expense.split_mode == "selected" else current_ids
        if not ids:
            unallocated += amount
            continue
        share, remainder = divmod(amount, len(ids))
        for index, identity in enumerate(ids):
            if identity not in totals:
                totals[identity] = Totals(known_names[identity])
            totals[identity].spent += share + (index < remainder)
    for contribution in ledger.fund.contributions:
        amount = int(contribution.amount)
        if contribution.member_id not in totals:
            totals[contribution.member_id] = Totals(contribution.member_name)
        totals[contribution.member_id].contributed += amount
        if contribution.kind == "initial":
            initial_attributed += amount
        else:
            additional += amount
    return Finance(expenses=ledger.expenses, fund=ledger.fund, settlement=Settlement(
        expense_total=str(expense_total), fund_balance=str(initial + additional - expense_total),
        unattributed_initial=str(initial - initial_attributed), unallocated_expense=str(unallocated),
        rows=[SettlementRow(member_id=identity, name=total.name, spent=str(total.spent),
                            contributed=str(total.contributed), balance=str(total.contributed - total.spent))
              for identity, total in sorted(totals.items())],
    ))
