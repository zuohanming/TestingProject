from pydantic import BaseModel


class RoleCreate(BaseModel):
    name: str
    description: str = ""


class RoleUpdate(BaseModel):
    name: str | None = None
    description: str | None = None


class RoleResponse(BaseModel):
    id: int
    name: str
    description: str
    is_system: bool
    resource_ids: list[int] = []

    model_config = {"from_attributes": True}


class ResourceCreate(BaseModel):
    name: str
    code: str
    description: str = ""
    parent_id: int | None = None
    is_menu: bool = False
    menu_path: str | None = None
    menu_icon: str | None = None
    sort_order: int = 0


class ResourceUpdate(BaseModel):
    name: str | None = None
    code: str | None = None
    description: str | None = None
    parent_id: int | None = None
    is_menu: bool | None = None
    menu_path: str | None = None
    menu_icon: str | None = None
    sort_order: int | None = None


class ResourceResponse(BaseModel):
    id: int
    name: str
    code: str
    description: str
    parent_id: int | None
    is_menu: bool
    menu_path: str | None
    menu_icon: str | None
    sort_order: int
    children: list["ResourceResponse"] = []

    model_config = {"from_attributes": True}


class UserRolesAssign(BaseModel):
    role_ids: list[int]


class RoleResourcesAssign(BaseModel):
    resource_ids: list[int]
