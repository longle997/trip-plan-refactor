from datetime import date
from uuid import UUID, uuid4

from ..models.finance import ContributionEdit, ExpenseEdit, FundEdit
from ..models.itinerary import Activity, ActivityDraft, ActivityEdit, DayEdit, DaysEdit, FirstActivity, ItineraryColumnsEdit, ItineraryImport, ItineraryPreferences, ListedTrip, Trip, TripAccess, TripDraft, TripSummary
from ..models.itinerary import MemberEdit, SectionsEdit
from ..models.navigation import Member
from ..models.workbook import WorkbookImport
from .attachments import prepare_manual_photo, prepare_workbook_attachments
from ..models.polls import BallotCast, PollEdit
from ..models.workspace import BuiltinColumnKind, CustomSection, CustomSectionEdit, EntryEdit, SectionEntry
from ..repositories.collaboration import AccessDenied, EditorRole
from ..repositories.itinerary import ItineraryRepository, MissingDay, Snapshot
from ..utils.tokens import new_token, token_digest
from .finance import calculate_finance


class NotFound(Exception):
    """A requested trip, day, or activity does not exist."""


class InvalidImport(Exception):
    """A batch cannot be applied to this trip."""


class ItineraryService:
    def __init__(self, repository: ItineraryRepository):
        self.repository = repository

    def list_trips(self, owner_id: UUID) -> list[ListedTrip]:
        return list(self.repository.list_trips(owner_id))

    def create_trip(self, draft: TripDraft, owner_id: UUID) -> Trip:
        summary = TripSummary(id=uuid4(), title=draft.title, start_date=draft.start_date,
                              end_date=draft.end_date or draft.start_date)
        self.repository.create_trip(summary, owner_id, draft.itinerary_mode)
        return self.get_trip(summary.id)

    def delete_trip(self, trip_id: UUID, owner_id: UUID, expected_revision: int) -> None:
        self.repository.delete_trip(trip_id, owner_id, expected_revision)

    def require_editor(self, trip_id: UUID, actor: UUID) -> EditorRole:
        role = self.repository.editor_role(trip_id, actor)
        if role is None:
            raise AccessDenied
        return role

    def accessible(self, trip_id: UUID, actor: UUID | None, view_key: str | None) -> tuple[TripAccess, Trip]:
        access, snapshot = self.repository.accessible(trip_id, actor, token_digest(view_key))
        return access, self._from_snapshot(snapshot)

    def get_trip(self, trip_id: UUID) -> Trip:
        snapshot = self.repository.read_itinerary(trip_id)
        if snapshot is None:
            raise NotFound("Trip not found.")
        return self._from_snapshot(snapshot)

    def _from_snapshot(self, snapshot: Snapshot) -> Trip:
        summary, revision, days, mode, columns, members, sections, section_data, finance, polls = snapshot
        ledger, known_names = finance
        return Trip(**summary.model_dump(), revision=revision, itinerary_mode=mode, days=days, columns=columns,
                    members=members, sections=sections, section_data=section_data,
                    finance=calculate_finance(ledger, members, known_names), polls=polls)

    def save_member(self, trip_id: UUID, actor: UUID, draft: MemberEdit, member_id: UUID | None = None) -> Member:
        member = Member(id=member_id or uuid4(), name=draft.name, phone=draft.phone)
        if not self.repository.save_member(trip_id, actor, draft.expected_revision, member, edit=member_id is not None):
            raise NotFound("Trip member not found.")
        return member

    def delete_member(self, trip_id: UUID, actor: UUID, member_id: UUID, revision: int) -> None:
        if not self.repository.delete_member(trip_id, actor, revision, member_id):
            raise NotFound("Trip member not found.")

    def update_sections(self, trip_id: UUID, actor: UUID, draft: SectionsEdit) -> None:
        self.repository.update_sections(trip_id, actor, draft.expected_revision, draft.sections)

    def save_section_entry(self, trip_id: UUID, actor: UUID, draft: EntryEdit, entry_id: UUID | None = None) -> None:
        entry = SectionEntry(id=entry_id or uuid4(), **draft.model_dump(exclude={"expected_revision", "photo", "photos"}))
        uploads = [*draft.photos]
        if draft.photo is not None:
            uploads.append(draft.photo)
        if not self.repository.save_section_entry(
            trip_id, actor, draft.expected_revision, entry, edit=entry_id is not None,
            prepare_photos=[(lambda item=item: prepare_manual_photo(item)) for item in uploads],
        ):
            raise NotFound("Workspace row or custom section not found.")

    def delete_section_entry(self, trip_id: UUID, actor: UUID, revision: int, entry_id: UUID) -> None:
        if not self.repository.delete_section_entry(trip_id, actor, revision, entry_id):
            raise NotFound("Workspace row not found.")

    def delete_attachment(self, trip_id: UUID, actor: UUID, revision: int, attachment_id: UUID) -> None:
        if not self.repository.delete_attachment(trip_id, actor, revision, attachment_id):
            raise NotFound("Attachment not found.")

    def save_custom_section(
        self, trip_id: UUID, actor: UUID, draft: CustomSectionEdit, section_id: UUID | None = None,
    ) -> None:
        section = CustomSection(id=section_id or uuid4(), title=draft.title, columns=draft.columns)
        if not self.repository.save_custom_section(
            trip_id, actor, draft.expected_revision, section, draft.confirm_removed_ids, edit=section_id is not None,
        ):
            raise NotFound("Custom section not found.")

    def update_section_columns(
        self, trip_id: UUID, actor: UUID, kind: BuiltinColumnKind, draft: ItineraryColumnsEdit,
    ) -> None:
        self.repository.update_section_columns(trip_id, actor, kind, draft)

    def save_expense(self, trip: UUID, actor: UUID, draft: ExpenseEdit, expense: UUID | None = None) -> None:
        if not self.repository.save_expense(
            trip, actor, expense or uuid4(), draft, edit=expense is not None, prepare_receipt=prepare_manual_photo,
        ):
            raise NotFound("Expense not found.")

    def delete_expense(self, trip: UUID, actor: UUID, expense: UUID, revision: int) -> None:
        if not self.repository.delete_expense(trip, actor, expense, revision):
            raise NotFound("Expense not found.")

    def save_fund(self, trip: UUID, actor: UUID, draft: FundEdit) -> None:
        self.repository.save_fund(trip, actor, draft)

    def save_contribution(
        self, trip: UUID, actor: UUID, draft: ContributionEdit, contribution: UUID | None = None,
    ) -> None:
        if not self.repository.save_contribution(
            trip, actor, contribution or uuid4(), draft, edit=contribution is not None,
        ):
            raise NotFound("Contribution not found.")

    def delete_contribution(self, trip: UUID, actor: UUID, contribution: UUID, revision: int) -> None:
        if not self.repository.delete_contribution(trip, actor, contribution, revision):
            raise NotFound("Contribution not found.")

    def save_poll(self, trip: UUID, actor: UUID, draft: PollEdit, poll: UUID | None = None) -> None:
        if not self.repository.save_poll(trip, actor, poll or uuid4(), draft, edit=poll is not None):
            raise NotFound("Poll not found.")

    def delete_poll(self, trip: UUID, actor: UUID, poll: UUID, revision: int) -> None:
        if not self.repository.delete_poll(trip, actor, poll, revision):
            raise NotFound("Poll not found.")

    def cast_poll_ballot(self, trip: UUID, actor: UUID, poll: UUID, draft: BallotCast) -> None:
        if not self.repository.cast_poll_ballot(trip, actor, poll, draft):
            raise NotFound("Poll not found.")

    def reset_poll_ballot(self, trip: UUID, actor: UUID, poll: UUID, member: UUID, revision: int) -> None:
        if not self.repository.reset_poll_ballot(trip, actor, poll, member, revision):
            raise NotFound("Poll not found.")

    def update_preferences(self, trip_id: UUID, actor: UUID, draft: ItineraryPreferences) -> None:
        self.repository.update_preferences(trip_id, actor, draft)

    def update_columns(self, trip_id: UUID, actor: UUID, draft: ItineraryColumnsEdit) -> None:
        self.repository.update_columns(trip_id, actor, draft)

    def add_day(self, trip_id: UUID, actor: UUID, draft: DayEdit) -> None:
        self.repository.add_day(trip_id, actor, draft.expected_revision, draft.date)

    def save_days(self, trip_id: UUID, actor: UUID, draft: DaysEdit) -> None:
        self.repository.save_days(trip_id, actor, draft)

    def create_first_activity(self, trip_id: UUID, draft: FirstActivity, actor: UUID) -> None:
        activity = Activity(id=uuid4(), **draft.model_dump(exclude={"expected_revision"}))
        self.repository.add_first_activity(trip_id, actor, draft.expected_revision, activity)

    def create_activity(self, trip_id: UUID, day: date | UUID, draft: ActivityDraft, actor: UUID) -> Activity:
        if self.repository.get_trip(trip_id) is None:
            raise NotFound("Trip not found.")
        activity = Activity(id=uuid4(), **draft.model_dump())
        self.repository.add_activity(trip_id, day, activity, actor)
        return activity

    def edit_activity(
        self, trip_id: UUID, day: date | UUID, activity_id: UUID, draft: ActivityEdit, actor: UUID
    ) -> Activity:
        activity = Activity(id=activity_id, **draft.model_dump(exclude={"expected_revision", "day_id"}))
        updated = self.repository.update_activity(
            trip_id, day, activity, draft.expected_revision, actor, set_day_part="day_part" in draft.model_fields_set,
            set_custom_values="custom_values" in draft.model_fields_set, move_to=draft.day_id,
        )
        if updated is None:
            raise NotFound("Activity not found.")
        return updated

    def delete_activity(self, trip_id: UUID, day: date | UUID, activity_id: UUID, revision: int, actor: UUID) -> None:
        if not self.repository.delete_activity(trip_id, day, activity_id, revision, actor):
            raise NotFound("Activity not found.")

    def rotate_share_key(self, trip_id: UUID, actor: UUID) -> str:
        key = new_token()
        digest = token_digest(key)
        assert digest is not None
        self.repository.replace_share_digest(trip_id, digest, actor)
        return key

    def import_workbook(self, trip_id: UUID, draft: WorkbookImport, actor: UUID) -> None:
        self.repository.import_workbook(trip_id, actor, draft, prepare_workbook_attachments)

    def import_activities(self, trip_id: UUID, draft: ItineraryImport, actor: UUID) -> Trip:
        activities = [
            (row.date, [Activity(id=uuid4(), **item.model_dump()) for item in row.activities])
            for row in draft.days
        ]
        expected_ids = {
            row.date: row.expected_activity_ids
            for row in draft.days
            if row.expected_activity_ids is not None
        }
        try:
            self.repository.import_activities(trip_id, draft.mode, activities, expected_ids, draft.expected_revision, actor)
        except MissingDay:
            raise InvalidImport("All import dates must match an existing trip day.") from None
        return self.get_trip(trip_id)
