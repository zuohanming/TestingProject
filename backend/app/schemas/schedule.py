from datetime import datetime

from pydantic import BaseModel


class ScheduleCreate(BaseModel):
    name: str
    case_type: str = "api"
    case_id: int | None = None
    suite_id: int | None = None
    env_id: int | None = None
    cron_expression: str
    enabled: bool = True


class ScheduleUpdate(BaseModel):
    name: str | None = None
    case_type: str | None = None
    case_id: int | None = None
    suite_id: int | None = None
    env_id: int | None = None
    cron_expression: str | None = None
    enabled: bool | None = None


class ScheduleResponse(BaseModel):
    id: int
    project_id: int
    name: str
    case_type: str
    case_id: int | None
    suite_id: int | None
    env_id: int | None
    cron_expression: str
    enabled: bool
    created_by: int
    last_run_at: datetime | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
