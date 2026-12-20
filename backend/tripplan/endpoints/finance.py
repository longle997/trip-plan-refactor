from uuid import UUID

from fastapi import APIRouter

from ..models.finance import ContributionEdit, ExpenseEdit, FinanceDelete, FundEdit
from ..models.itinerary import AccessibleTrip
from .itinerary import Service, workspace_snapshot
from .session import SignedIn

router = APIRouter(prefix="/api/trips/{trip_id}")


@router.post("/expenses", status_code=201)
def add_expense(trip_id: UUID, draft: ExpenseEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_expense(trip_id, user.id, draft)
    return workspace_snapshot(trip_id, service, user)


@router.put("/expenses/{expense_id}")
def edit_expense(
    trip_id: UUID, expense_id: UUID, draft: ExpenseEdit, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.save_expense(trip_id, user.id, draft, expense_id)
    return workspace_snapshot(trip_id, service, user)


@router.delete("/expenses/{expense_id}")
def delete_expense(
    trip_id: UUID, expense_id: UUID, draft: FinanceDelete, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.delete_expense(trip_id, user.id, expense_id, draft.expected_revision)
    return workspace_snapshot(trip_id, service, user)


@router.put("/fund")
def save_fund(trip_id: UUID, draft: FundEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_fund(trip_id, user.id, draft)
    return workspace_snapshot(trip_id, service, user)


@router.post("/contributions", status_code=201)
def add_contribution(trip_id: UUID, draft: ContributionEdit, service: Service, user: SignedIn) -> AccessibleTrip:
    service.save_contribution(trip_id, user.id, draft)
    return workspace_snapshot(trip_id, service, user)


@router.put("/contributions/{contribution_id}")
def edit_contribution(
    trip_id: UUID, contribution_id: UUID, draft: ContributionEdit, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.save_contribution(trip_id, user.id, draft, contribution_id)
    return workspace_snapshot(trip_id, service, user)


@router.delete("/contributions/{contribution_id}")
def delete_contribution(
    trip_id: UUID, contribution_id: UUID, draft: FinanceDelete, service: Service, user: SignedIn,
) -> AccessibleTrip:
    service.delete_contribution(trip_id, user.id, contribution_id, draft.expected_revision)
    return workspace_snapshot(trip_id, service, user)
