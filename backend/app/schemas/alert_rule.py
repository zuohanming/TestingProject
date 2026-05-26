from pydantic import BaseModel


class AlertRuleCreate(BaseModel):
    name: str
    threshold: float  # 0-100


class AlertRuleUpdate(BaseModel):
    name: str | None = None
    threshold: float | None = None
    enabled: bool | None = None


class AlertRuleResponse(BaseModel):
    id: int
    project_id: int
    name: str
    threshold: float
    enabled: bool
    created_by: int

    model_config = {"from_attributes": True}
