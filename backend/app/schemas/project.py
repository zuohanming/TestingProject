from datetime import datetime

from pydantic import BaseModel


class ProjectCreate(BaseModel):
    name: str
    description: str = ""
    modules: list = []
    global_variables: dict = {}


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    modules: list | None = None
    global_variables: dict | None = None


class ProjectResponse(BaseModel):
    id: int
    name: str
    description: str
    modules: list = []
    global_variables: dict = {}
    created_by: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
