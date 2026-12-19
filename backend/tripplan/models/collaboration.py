from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, field_validator


def normalize_email(value: str) -> str:
    email = value.strip().lower()
    if not 3 <= len(email) <= 254 or email.count("@") != 1 or any(c.isspace() or ord(c) < 32 for c in email):
        raise ValueError("Enter a valid email address.")
    local, domain = email.split("@")
    if not local or not domain:
        raise ValueError("Enter a valid email address.")
    return email


@dataclass(frozen=True)
class Principal:
    id: UUID
    email: str


class EditorChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str

    @field_validator("email")
    @classmethod
    def validated_email(cls, value: str) -> str:
        return normalize_email(value)


class EditorGrant(BaseModel):
    email: str
    status: Literal["pending", "active"]
