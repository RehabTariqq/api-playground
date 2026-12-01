"""Endpoints for reading and managing request execution history."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import HistoryEntry
from app.schemas import HistoryEntryOut

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("", response_model=list[HistoryEntryOut])
def list_history(
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return (
        db.query(HistoryEntry)
        .order_by(HistoryEntry.executed_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


@router.delete("/{history_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_history_entry(history_id: str, db: Session = Depends(get_db)):
    entry = db.get(HistoryEntry, history_id)
    if not entry:
        raise HTTPException(status_code=404, detail="History entry not found")
    db.delete(entry)
    db.commit()


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def clear_history(db: Session = Depends(get_db)):
    db.query(HistoryEntry).delete()
    db.commit()
