from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.testcase import UiTestCase
from app.models.testcase_version import TestCaseVersion
from app.models.user import User
from app.schemas.testcase import UiTestCaseCreate, UiTestCaseResponse, UiTestCaseUpdate

router = APIRouter()


@router.get("/{project_id}/ui-testcases")
async def list_testcases(
    project_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    name: str | None = Query(None),
    module: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    offset = (page - 1) * page_size
    conditions = []
    if project_id != 0:
        conditions.append(UiTestCase.project_id == project_id)
    if name:
        conditions.append(UiTestCase.name.ilike(f'%{name}%'))
    if module is not None:
        conditions.append(UiTestCase.module == module)
    if conditions:
        total = await db.scalar(select(func.count(UiTestCase.id)).where(*conditions)) or 0
        result = await db.execute(
            select(UiTestCase).where(*conditions).offset(offset).limit(page_size).order_by(UiTestCase.created_at.desc())
        )
    else:
        total = await db.scalar(select(func.count(UiTestCase.id))) or 0
        result = await db.execute(
            select(UiTestCase).offset(offset).limit(page_size).order_by(UiTestCase.created_at.desc())
        )
    items = result.scalars().all()
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("/{project_id}/ui-testcases", response_model=UiTestCaseResponse)
async def create_testcase(
    project_id: int,
    req: UiTestCaseCreate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    tc = UiTestCase(project_id=project_id, created_by=user.id, **req.model_dump())
    db.add(tc)
    await db.commit()
    await db.refresh(tc)
    return tc


@router.get("/{project_id}/ui-testcases/modules-tree")
async def get_modules_tree(
    project_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    db: AsyncSession = Depends(get_db),
):
    """返回 UI 用例的模块树（Ant Design Tree 格式）"""
    from app.models.project import Project

    conditions = []
    if project_id != 0:
        conditions.append(UiTestCase.project_id == project_id)

    rows_result = await db.execute(
        select(UiTestCase.project_id, UiTestCase.module, func.count(UiTestCase.id))
        .where(*conditions)
        .group_by(UiTestCase.project_id, UiTestCase.module)
    )
    rows = rows_result.all()

    proj_result = await db.execute(select(Project.id, Project.name, Project.modules))
    project_map = {}  # {pid: (name, predefined_modules_list)}
    for p in proj_result.all():
        project_map[p.id] = (p.name, p.modules or [])

    # Group actual test case module counts: {project_id: {module_path: count}}
    proj_modules: dict[int, dict[str, int]] = {}
    unassigned: dict[int, int] = {}
    for pid, mod, cnt in rows:
        proj_modules.setdefault(pid, {})
        if mod:
            m = mod.strip('/')
            if m:
                proj_modules[pid][m] = proj_modules[pid].get(m, 0) + cnt
            else:
                unassigned[pid] = unassigned.get(pid, 0) + cnt
        else:
            unassigned[pid] = unassigned.get(pid, 0) + cnt

    def build_module_children(pid: int, node: dict, parent_path: str) -> list:
        result = []
        for seg in sorted(node.keys()):
            data = node[seg]
            full = f"{parent_path}/{seg}" if parent_path else seg
            child_children = build_module_children(pid, data["_children"], full)
            result.append({
                "key": f"p_{pid}_m_{full}",
                "title": f"{seg} ({data['_count']})",
                "type": "module",
                "projectId": pid,
                "module": full,
                "isLeaf": len(child_children) == 0,
                "children": child_children if child_children else None,
                "count": data["_count"],
            })
        return result

    def build_project_node(pid: int, pname: str, predefined: list[str], modules: dict[str, int], ua_count: int) -> dict:
        tree = {}
        # Merge: start with actual module counts, then add predefined modules (count=0 if not already present)
        for mod_path, cnt in modules.items():
            segs = [s.strip() for s in mod_path.split('/') if s.strip()]
            cur = tree
            for i, seg in enumerate(segs):
                if seg not in cur:
                    cur[seg] = {"_count": 0, "_children": {}}
                if i == len(segs) - 1:
                    cur[seg]["_count"] += cnt
                cur = cur[seg]["_children"]
        # Add predefined module paths (only if not already covered by actual data)
        for mod_path in predefined:
            segs = [s.strip() for s in mod_path.split('/') if s.strip()]
            if not segs:
                continue
            cur = tree
            for i, seg in enumerate(segs):
                if seg not in cur:
                    cur[seg] = {"_count": 0, "_children": {}}
                if i == len(segs) - 1:
                    # Keep existing count if already set from actual data
                    pass
                cur = cur[seg]["_children"]

        children = []
        children.extend(build_module_children(pid, tree, ""))
        if ua_count > 0:
            children.append({
                "key": f"p_{pid}_m___unassigned__",
                "title": f"未分类 ({ua_count})",
                "type": "module",
                "projectId": pid,
                "module": None,
                "isLeaf": True,
                "count": ua_count,
            })
        total = ua_count + sum(modules.values())
        return {
            "key": f"p_{pid}",
            "title": f"{pname} ({total})",
            "type": "project",
            "projectId": pid,
            "children": children,
        }

    if project_id == 0:
        root_children = []
        all_pids = set(proj_modules.keys()) | set(unassigned.keys()) | set(project_map.keys())
        for pid in sorted(all_pids):
            if pid in project_map:
                pname, predefined = project_map[pid]
                root_children.append(build_project_node(
                    pid, pname, predefined,
                    proj_modules.get(pid, {}),
                    unassigned.get(pid, 0),
                ))
        total_all = sum(sum(m.values()) for m in proj_modules.values()) + sum(unassigned.values())
        return [{
            "key": "all", "title": f"所有用例 ({total_all})",
            "type": "all", "children": root_children,
        }]

    pid = project_id
    pname, predefined = project_map.get(pid, (f"项目{pid}", []))
    return [build_project_node(pid, pname, predefined, proj_modules.get(pid, {}), unassigned.get(pid, 0))]


@router.get("/{project_id}/ui-testcases/{tc_id}", response_model=UiTestCaseResponse)
async def get_testcase(
    project_id: int,
    tc_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(UiTestCase).where(UiTestCase.id == tc_id, UiTestCase.project_id == project_id))
    tc = result.scalar_one_or_none()
    if not tc:
        raise HTTPException(status_code=404, detail="用例不存在")
    return tc


@router.put("/{project_id}/ui-testcases/{tc_id}", response_model=UiTestCaseResponse)
async def update_testcase(
    project_id: int,
    tc_id: int,
    req: UiTestCaseUpdate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(UiTestCase).where(UiTestCase.id == tc_id, UiTestCase.project_id == project_id))
    tc = result.scalar_one_or_none()
    if not tc:
        raise HTTPException(status_code=404, detail="用例不存在")

    # Save version snapshot before update
    from sqlalchemy import func
    v_count = await db.scalar(
        select(func.count(TestCaseVersion.id)).where(
            TestCaseVersion.testcase_type == "ui", TestCaseVersion.testcase_id == tc_id
        )
    ) or 0

    snapshot_data = {
        "name": tc.name, "description": tc.description,
        "target_url": tc.target_url, "steps": tc.steps, "variables": tc.variables,
        "module": tc.module,
    }
    version = TestCaseVersion(
        testcase_type="ui", testcase_id=tc_id,
        version_number=v_count + 1, snapshot=snapshot_data, created_by=user.id,
    )
    db.add(version)

    for field, value in req.model_dump(exclude_unset=True).items():
        setattr(tc, field, value)
    await db.commit()
    await db.refresh(tc)
    return tc


@router.delete("/{project_id}/ui-testcases/{tc_id}")
async def delete_testcase(
    project_id: int,
    tc_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(UiTestCase).where(UiTestCase.id == tc_id, UiTestCase.project_id == project_id))
    tc = result.scalar_one_or_none()
    if not tc:
        raise HTTPException(status_code=404, detail="用例不存在")
    await db.delete(tc)
    await db.commit()
    return {"detail": "操作成功"}


@router.get("/{project_id}/ui-testcases/{tc_id}/versions")
async def list_versions(
    project_id: int,
    tc_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(TestCaseVersion)
        .where(TestCaseVersion.testcase_type == "ui", TestCaseVersion.testcase_id == tc_id)
        .order_by(TestCaseVersion.version_number.desc())
        .limit(20)
    )
    return [
        {
            "id": v.id,
            "version_number": v.version_number,
            "snapshot": v.snapshot,
            "created_by": v.created_by,
            "created_at": v.created_at.isoformat(),
        }
        for v in result.scalars().all()
    ]
