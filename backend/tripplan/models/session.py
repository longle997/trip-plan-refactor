from pydantic import BaseModel, Field


class SessionStatus(BaseModel):
    signed_in: bool = Field(serialization_alias="signedIn")


class ShareLink(BaseModel):
    key: str
