"""JSON contracts for exact, whole-VND workspace finance."""
from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from ..utils.calendar import IsoDate
from .attachments import ManualPhotoInput
from .columns import ColumnValue
from .common import RevisionCheck

PositiveVnd = Annotated[str, StringConstraints(strict=True, strip_whitespace=False, pattern=r"^[1-9][0-9]{0,29}$")]
NonnegativeVnd = Annotated[str, StringConstraints(strict=True, strip_whitespace=False, pattern=r"^(?:0|[1-9][0-9]{0,29})$")]
ExpenseTime = Annotated[str, StringConstraints(pattern=r"^(?:|(?:[01][0-9]|2[0-3]):[0-5][0-9])$")]
SplitMode = Literal["all", "selected"]
ContributionKind = Literal["initial", "additional"]


class ExpenseEdit(RevisionCheck):
    title: Annotated[str, StringConstraints(min_length=1, max_length=120, pattern=r"^[^\x00]*$")]
    amount: PositiveVnd
    date: IsoDate | None = None
    time: ExpenseTime = ""
    payer_id: UUID = Field(alias="payerId")
    split_mode: SplitMode = Field(alias="splitMode")
    participant_ids: list[UUID] = Field(alias="participantIds")
    notes: Annotated[str, StringConstraints(max_length=500, pattern=r"^[^\x00]*$")] = ""
    activity_id: UUID | None = Field(default=None, alias="activityId")
    receipt: ManualPhotoInput | None = None
    values: dict[str, ColumnValue] = Field(default_factory=dict, max_length=12)

    @model_validator(mode="after")
    def validate_split(self) -> Self:
        if (self.split_mode == "selected") != bool(self.participant_ids):
            raise ValueError("Selected split requires participants; all-member split takes no explicit participants.")
        if len(set(self.participant_ids)) != len(self.participant_ids):
            raise ValueError("Expense participants must be distinct.")
        return self


class FundEdit(RevisionCheck):
    initial_amount: NonnegativeVnd = Field(alias="initialAmount")


class ContributionEdit(RevisionCheck):
    member_id: UUID = Field(alias="memberId")
    kind: ContributionKind
    amount: PositiveVnd
    date: IsoDate | None = None


class FinanceDelete(RevisionCheck):
    confirm: Literal[True]

    @field_validator("confirm", mode="before")
    @classmethod
    def explicit_confirmation(cls, value: object) -> object:
        if value is not True:
            raise ValueError("Confirm deletion explicitly.")
        return value


class Expense(BaseModel):
    id: UUID
    title: str
    amount: str
    date: date | None
    time: str
    payer_id: UUID = Field(serialization_alias="payerId")
    payer_name: str = Field(serialization_alias="payerName")
    split_mode: SplitMode = Field(serialization_alias="splitMode")
    participant_ids: list[UUID] = Field(serialization_alias="participantIds")
    notes: str
    activity_id: UUID | None = Field(serialization_alias="activityId")
    values: dict[str, str] = Field(default_factory=dict)


class Contribution(BaseModel):
    id: UUID
    member_id: UUID = Field(serialization_alias="memberId")
    member_name: str = Field(serialization_alias="memberName")
    kind: ContributionKind
    amount: str
    date: date | None


class Fund(BaseModel):
    initial_amount: str = Field(default="0", serialization_alias="initialAmount")
    contributions: list[Contribution] = Field(default_factory=list)


class SettlementRow(BaseModel):
    member_id: UUID = Field(serialization_alias="memberId")
    name: str
    spent: str
    contributed: str
    balance: str


class Settlement(BaseModel):
    expense_total: str = Field(default="0", serialization_alias="expenseTotal")
    fund_balance: str = Field(default="0", serialization_alias="fundBalance")
    unattributed_initial: str = Field(default="0", serialization_alias="unattributedInitial")
    unallocated_expense: str = Field(default="0", serialization_alias="unallocatedExpense")
    rows: list[SettlementRow] = Field(default_factory=list)


class FinanceLedger(BaseModel):
    expenses: list[Expense] = Field(default_factory=list)
    fund: Fund = Field(default_factory=Fund)


class Finance(FinanceLedger):
    settlement: Settlement = Field(default_factory=Settlement)
