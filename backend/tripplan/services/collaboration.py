from uuid import UUID

from ..models.collaboration import EditorGrant, Principal
from ..repositories.collaboration import CollaborationRepository, InvalidEditor


class CollaborationService:
    def __init__(self, repository: CollaborationRepository):
        self.repository = repository

    def activate(self, actor: Principal | None, trip: UUID | None = None) -> None:
        if actor is not None:
            self.repository.activate(actor, trip)

    def list_grants(self, trip: UUID, actor: Principal) -> list[EditorGrant]:
        return self.repository.list_grants(trip, actor.id)

    def change(self, trip: UUID, actor: Principal, email: str, *, revoke: bool, with_roster: bool = False,
               member_id: UUID | None = None) -> list[EditorGrant]:
        if not revoke and actor.email == email:
            raise InvalidEditor("The owner already has access.")
        return self.repository.change(trip, actor.id, email, revoke=revoke, with_roster=with_roster, member_id=member_id)
