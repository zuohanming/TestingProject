from io import BytesIO
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from openpyxl import Workbook, load_workbook
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.testcase import ApiTestCase, UiTestCase
from app.models.user import User

router = APIRouter()

API_HEADERS = ["名称", "描述", "方法", "URL", "Headers(JSON)", "Params(JSON)", "Body(JSON)", "断言(JSON)", "变量(JSON)", "提取规则(JSON)"]
UI_HEADERS = ["名称", "模块", "描述", "目标URL", "步骤(JSON)", "变量(JSON)", "提取规则(JSON)"]


def _make_response(wb: Workbook, filename: str) -> StreamingResponse:
    output = BytesIO()
    wb.save(output)
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


# ─── Export ───────────────────────────────────────────────

@router.get("/{project_id}/export/api-testcases")
async def export_api_testcases(
    project_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(ApiTestCase).where(ApiTestCase.project_id == project_id))
    rows = result.scalars().all()

    wb = Workbook()
    ws = wb.active
    ws.title = "API用例"
    ws.append(API_HEADERS)

    for tc in rows:
        ws.append([
            tc.name, tc.description, tc.method, tc.url,
            _json_str(tc.headers), _json_str(tc.params), _json_str(tc.body),
            _json_str(tc.assertions), _json_str(tc.variables), _json_str(tc.extract_rules),
        ])

    return _make_response(wb, f"api_testcases_{project_id}.xlsx")


@router.get("/{project_id}/export/ui-testcases")
async def export_ui_testcases(
    project_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(UiTestCase).where(UiTestCase.project_id == project_id))
    rows = result.scalars().all()

    wb = Workbook()
    ws = wb.active
    ws.title = "UI用例"
    ws.append(UI_HEADERS)

    for tc in rows:
        ws.append([
            tc.name, tc.module or "", tc.description, tc.target_url,
            _json_str(tc.steps), _json_str(tc.variables), _json_str(tc.extract_rules),
        ])

    return _make_response(wb, f"ui_testcases_{project_id}.xlsx")


# ─── Template Download ────────────────────────────────────

@router.get("/template/api-testcases")
async def template_api_testcases():
    wb = Workbook()
    ws = wb.active
    ws.title = "API用例模板"
    ws.append(API_HEADERS)
    ws.append(["示例: 获取用户列表", "GET /api/users", "GET", "https://api.example.com/users",
                '{"Authorization":"Bearer token"}', '{"page":1}', "",
                '[{"type":"status_code","value":200}]', '{"uid":"{{uuid}}"}', ""])
    ws.append(["示例: 新增房源", "POST 新增房间", "POST", "https://dragon-gateway-qa1.oojoyoo.com/dragon-basics/houseRoom/add",
                '{"satoken":"{{token}}","Content-Type":"application/json","appid":"1"}', "",
                '{"roomLabel":"","houseStatus":0,"operationsStatus":1,"firstPurpose":1,"unitsNo":"1","roomNo":"369","roomName":"369","roomType":1,"attributeStatus":0,"salesStatus":0,"fitmentStatus":2,"buildArea":"77.45","insideArea":"77.45","projectId":"1909777725460951042","projectName":"左右大厦","areaId":"1909778044538433538","areaName":"左右片区","buildingId":"1909778634895110146","buildingName":"左栋","floorId":"1909778634999967746","floorName":"1层","houseRoomAttrList":[]}',
                '[{"type":"status_code","value":200},{"type":"json_path","path":"$.code","operator":"equals","value":200}]',
                '{"token":"eab5f105-e3df-4db4-9fc6-27b862e452ce"}',
                '[{"name":"token","source":"response_body","path":"$.data.token"}]'])
    ws.column_dimensions['D'].width = 45
    ws.column_dimensions['E'].width = 45
    ws.column_dimensions['H'].width = 45
    ws.column_dimensions['I'].width = 45
    return _make_response(wb, "api_testcases_template.xlsx")


@router.get("/template/ui-testcases")
async def template_ui_testcases():
    wb = Workbook()
    ws = wb.active
    ws.title = "UI用例模板"
    ws.append(UI_HEADERS)
    ws.append(["示例: 登录页检查", "登录模块", "验证登录页元素", "https://example.com/login",
                '[{"action":"navigate","value":"https://example.com/login"},{"action":"assert_visible","selector":".login-form"}]',
                '{"env":"staging"}', ""])
    return _make_response(wb, "ui_testcases_template.xlsx")


# ─── Import ───────────────────────────────────────────────

@router.post("/{project_id}/import/api-testcases")
async def import_api_testcases(
    project_id: int,
    file: UploadFile,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="仅支持 .xlsx/.xls 文件")

    contents = await file.read()
    wb = load_workbook(BytesIO(contents), data_only=True)
    ws = wb.active

    count = 0
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row[0]:
            continue
        name, desc, method, url, headers, params, body, assertions, variables, extract_rules = (
            str(row[i] or "") for i in range(10)
        )
        tc = ApiTestCase(
            project_id=project_id,
            name=name,
            description=desc,
            method=method or "GET",
            url=url,
            headers=_parse_json(headers),
            params=_parse_json(params),
            body=_parse_json(body),
            assertions=_parse_json(assertions),
            variables=_parse_json(variables),
            extract_rules=_parse_json(extract_rules),
            created_by=user.id,
        )
        db.add(tc)
        count += 1

    await db.commit()
    return {"detail": f"已导入 {count} 条API用例"}


@router.post("/{project_id}/import/ui-testcases")
async def import_ui_testcases(
    project_id: int,
    file: UploadFile,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="仅支持 .xlsx/.xls 文件")

    contents = await file.read()
    wb = load_workbook(BytesIO(contents), data_only=True)
    ws = wb.active

    count = 0
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not row[0]:
            continue
        name, module, desc, target_url, steps, variables, extract_rules = (str(row[i] or "") for i in range(7))
        tc = UiTestCase(
            project_id=project_id,
            name=name,
            module=module if module else None,
            description=desc,
            target_url=target_url,
            steps=_parse_json(steps),
            variables=_parse_json(variables),
            extract_rules=_parse_json(extract_rules),
            created_by=user.id,
        )
        db.add(tc)
        count += 1

    await db.commit()
    return {"detail": f"已导入 {count} 条UI用例"}


def _json_str(obj: Any) -> str:
    import json
    return json.dumps(obj, ensure_ascii=False) if obj else ""


def _parse_json(s: str) -> Any:
    import json
    if not s or not s.strip():
        return {} if s == "" else []
    try:
        return json.loads(s)
    except (json.JSONDecodeError, TypeError):
        return {}
