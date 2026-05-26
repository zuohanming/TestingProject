from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.permissions import Role, require_role
from app.models.alert_rule import AlertRule
from app.models.user import User
from app.schemas.alert_rule import AlertRuleCreate, AlertRuleResponse, AlertRuleUpdate

router = APIRouter()


@router.get("/{project_id}/alert-rules", response_model=list[AlertRuleResponse])
async def list_rules(
    project_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER, Role.VIEWER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AlertRule).where(AlertRule.project_id == project_id).order_by(AlertRule.created_at.desc())
    )
    return result.scalars().all()


@router.post("/{project_id}/alert-rules", response_model=AlertRuleResponse)
async def create_rule(
    project_id: int,
    req: AlertRuleCreate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    if req.threshold < 0 or req.threshold > 100:
        raise HTTPException(status_code=400, detail="阈值须在0-100之间")
    rule = AlertRule(project_id=project_id, created_by=user.id, **req.model_dump())
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return rule


@router.put("/{project_id}/alert-rules/{rule_id}", response_model=AlertRuleResponse)
async def update_rule(
    project_id: int,
    rule_id: int,
    req: AlertRuleUpdate,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AlertRule).where(AlertRule.id == rule_id, AlertRule.project_id == project_id)
    )
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="规则不存在")
    if req.threshold is not None and (req.threshold < 0 or req.threshold > 100):
        raise HTTPException(status_code=400, detail="阈值须在0-100之间")
    for field, value in req.model_dump(exclude_unset=True).items():
        setattr(rule, field, value)
    await db.commit()
    await db.refresh(rule)
    return rule


@router.delete("/{project_id}/alert-rules/{rule_id}")
async def delete_rule(
    project_id: int,
    rule_id: int,
    user: User = require_role(Role.ADMIN, Role.MEMBER),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(AlertRule).where(AlertRule.id == rule_id, AlertRule.project_id == project_id)
    )
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="规则不存在")
    await db.delete(rule)
    await db.commit()
    return {"detail": "操作成功"}
