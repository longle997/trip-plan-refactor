from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


Revision = Annotated[int, Field(strict=True, ge=0, le=9223372036854775807)]


class RevisionCheck(RequestModel):
    expected_revision: Revision = Field(alias="expectedRevision")
