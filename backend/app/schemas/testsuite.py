from datetime import datetime

from pydantic import BaseModel


class TestSuiteCreate(BaseModel):
    name: str
    description: str = ""
    case_ids: list = []


class TestSuiteUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    case_ids: list | None = None


class TestSuiteResponse(BaseModel):
    id: int
    project_id: int
    name: str
    description: str
    case_ids: list
    created_by: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
