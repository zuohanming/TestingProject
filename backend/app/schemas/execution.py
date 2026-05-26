from datetime import datetime

from pydantic import BaseModel


class ExecutionRunRequest(BaseModel):
    project_id: int
    case_type: str
    case_id: int | None = None
    suite_id: int | None = None
    env_id: int | None = None
    max_retries: int = 0


class ExecutionResponse(BaseModel):
    id: int
    project_id: int
    case_type: str
    case_id: int | None
    suite_id: int | None
    env_id: int | None = None
    status: str
    result: dict
    started_at: datetime | None
    finished_at: datetime | None
    triggered_by: int
    max_retries: int
    retry_count: int
    retry_of: int | None
    created_at: datetime

    model_config = {"from_attributes": True}
