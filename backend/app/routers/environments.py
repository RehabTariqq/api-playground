"""CRUD endpoints for variable Environments."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Environment
from app.schemas import EnvironmentCreate, EnvironmentOut, EnvironmentUpdate

router = APIRouter(prefix="/api/environments", tags=["environments"])


def _deactivate_others(db: Session, keep_id: str | None = None) -> None:
    query = db.query(Environment).filter(Environment.is_active.is_(True))
    if keep_id:
        query = query.filter(Environment.id != keep_id)
    for env in query.all():
        env.is_active = False


@router.get("", response_model=list[EnvironmentOut])
def list_environments(db: Session = Depends(get_db)):
    return db.query(Environment).order_by(Environment.created_at.asc()).all()


@router.post("", response_model=EnvironmentOut, status_code=status.HTTP_201_CREATED)
def create_environment(payload: EnvironmentCreate, db: Session = Depends(get_db)):
    name = payload.name.strip()
    if db.query(Environment).filter(Environment.name == name).first():
        raise HTTPException(status_code=409, detail="Environment name already exists")
    if payload.is_active:
        _deactivate_others(db)
    env = Environment(
        name=name,
        is_active=payload.is_active,
        variables=[v.model_dump() for v in payload.variables],
    )
    db.add(env)
    db.commit()
    db.refresh(env)
    return env


@router.patch("/{env_id}", response_model=EnvironmentOut)
def update_environment(
    env_id: str, payload: EnvironmentUpdate, db: Session = Depends(get_db)
):
    env = db.get(Environment, env_id)
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    if payload.name is not None:
        new_name = payload.name.strip()
        existing = (
            db.query(Environment)
            .filter(Environment.name == new_name, Environment.id != env_id)
            .first()
        )
        if existing:
            raise HTTPException(status_code=409, detail="Environment name already exists")
        env.name = new_name
    if payload.variables is not None:
        env.variables = [v.model_dump() for v in payload.variables]
    if payload.is_active is not None:
        if payload.is_active:
            _deactivate_others(db, keep_id=env_id)
        env.is_active = payload.is_active
    db.commit()
    db.refresh(env)
    return env


@router.post("/{env_id}/activate", response_model=EnvironmentOut)
def activate_environment(env_id: str, db: Session = Depends(get_db)):
    env = db.get(Environment, env_id)
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    _deactivate_others(db, keep_id=env_id)
    env.is_active = True
    db.commit()
    db.refresh(env)
    return env


@router.delete("/{env_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_environment(env_id: str, db: Session = Depends(get_db)):
    env = db.get(Environment, env_id)
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    db.delete(env)
    db.commit()
