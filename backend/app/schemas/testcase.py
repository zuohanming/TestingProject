from datetime import datetime

from pydantic import BaseModel


class ApiTestCaseCreate(BaseModel):
    name: str
    description: str = ""
    method: str = "GET"
    url: str = ""
    headers: dict = {}
    params: dict = {}
    body: dict = {}
    assertions: list = []
    variables: dict = {}
    extract_rules: list = []


class ApiTestCaseUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    method: str | None = None
    url: str | None = None
    headers: dict | None = None
    params: dict | None = None
    body: dict | None = None
    assertions: list | None = None
    variables: dict | None = None
    extract_rules: list | None = None


class ApiTestCaseResponse(BaseModel):
    id: int
    project_id: int
    name: str
    description: str
    method: str
    url: str
    headers: dict
    params: dict
    body: dict
    assertions: list
    variables: dict
    extract_rules: list = []
    created_by: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class UiTestCaseCreate(BaseModel):
    name: str
    description: str = ""
    target_url: str = ""
    module: str | None = None
    steps: list = []
    variables: dict = {}
    extract_rules: list = []


class UiTestCaseUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    target_url: str | None = None
    module: str | None = None
    steps: list | None = None
    variables: dict | None = None
    extract_rules: list | None = None


class UiTestCaseResponse(BaseModel):
    id: int
    project_id: int
    name: str
    description: str
    module: str | None = None
    target_url: str
    steps: list
    variables: dict
    extract_rules: list = []
    created_by: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
