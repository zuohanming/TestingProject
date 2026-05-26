from datetime import datetime

from pydantic import BaseModel


class EnvironmentCreate(BaseModel):
    name: str
    project_id: int
    base_url: str = ""
    variables: dict = {}
    headers: dict = {}


class EnvironmentUpdate(BaseModel):
    name: str | None = None
    base_url: str | None = None
    variables: dict | None = None
    headers: dict | None = None


class EnvironmentResponse(BaseModel):
    id: int
    project_id: int
    name: str
    base_url: str
    variables: dict
    headers: dict
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
