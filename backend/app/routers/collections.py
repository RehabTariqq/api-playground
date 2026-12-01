"""CRUD endpoints for Collections, Folders, SavedRequests, and Postman Import/Export."""

from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Collection, Folder, SavedRequest
from app.schemas import (
    CollectionCreate,
    CollectionOut,
    CollectionUpdate,
    FolderCreate,
    FolderOut,
    FolderUpdate,
    SavedRequestCreate,
    SavedRequestOut,
    SavedRequestUpdate,
)
from app.services.postman_io import export_collection_v21, import_collection_v21

router = APIRouter(prefix="/api", tags=["collections"])


@router.get("/collections", response_model=list[CollectionOut])
def list_collections(db: Session = Depends(get_db)):
    return (
        db.query(Collection)
        .options(selectinload(Collection.folders), selectinload(Collection.requests))
        .order_by(Collection.created_at.asc())
        .all()
    )


@router.post("/collections", response_model=CollectionOut, status_code=status.HTTP_201_CREATED)
def create_collection(payload: CollectionCreate, db: Session = Depends(get_db)):
    col = Collection(name=payload.name.strip(), description=payload.description)
    db.add(col)
    db.commit()
    db.refresh(col)
    return col


@router.patch("/collections/{collection_id}", response_model=CollectionOut)
def update_collection(
    collection_id: str, payload: CollectionUpdate, db: Session = Depends(get_db)
):
    col = db.get(Collection, collection_id)
    if not col:
        raise HTTPException(status_code=404, detail="Collection not found")
    if payload.name is not None:
        col.name = payload.name.strip()
    if payload.description is not None:
        col.description = payload.description
    db.commit()
    db.refresh(col)
    return col


@router.delete("/collections/{collection_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_collection(collection_id: str, db: Session = Depends(get_db)):
    col = db.get(Collection, collection_id)
    if not col:
        raise HTTPException(status_code=404, detail="Collection not found")
    db.delete(col)
    db.commit()


@router.get("/collections/{collection_id}/export")
def export_collection(collection_id: str, db: Session = Depends(get_db)):
    col = (
        db.query(Collection)
        .options(selectinload(Collection.folders), selectinload(Collection.requests))
        .filter(Collection.id == collection_id)
        .first()
    )
    if not col:
        raise HTTPException(status_code=404, detail="Collection not found")
    return export_collection_v21(col)


@router.post("/collections/import", response_model=CollectionOut, status_code=status.HTTP_201_CREATED)
def import_collection(
    payload: dict[str, Any] = Body(...), db: Session = Depends(get_db)
):
    if not isinstance(payload, dict) or "item" not in payload:
        raise HTTPException(
            status_code=400, detail="Invalid Postman Collection v2.1 JSON (missing 'item')."
        )
    col = import_collection_v21(db, payload)
    return (
        db.query(Collection)
        .options(selectinload(Collection.folders), selectinload(Collection.requests))
        .filter(Collection.id == col.id)
        .one()
    )


# --- Folders ---


@router.post("/folders", response_model=FolderOut, status_code=status.HTTP_201_CREATED)
def create_folder(payload: FolderCreate, db: Session = Depends(get_db)):
    if not db.get(Collection, payload.collection_id):
        raise HTTPException(status_code=404, detail="Collection not found")
    if payload.parent_id:
        parent = db.get(Folder, payload.parent_id)
        if not parent or parent.collection_id != payload.collection_id:
            raise HTTPException(status_code=404, detail="Parent folder not found in collection")
    folder = Folder(
        collection_id=payload.collection_id,
        parent_id=payload.parent_id,
        name=payload.name.strip(),
    )
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return folder


@router.patch("/folders/{folder_id}", response_model=FolderOut)
def update_folder(folder_id: str, payload: FolderUpdate, db: Session = Depends(get_db)):
    folder = db.get(Folder, folder_id)
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")
    if payload.name is not None:
        folder.name = payload.name.strip()
    if "parent_id" in payload.model_fields_set:
        if payload.parent_id == folder_id:
            raise HTTPException(status_code=400, detail="Folder cannot be its own parent")
        folder.parent_id = payload.parent_id
    db.commit()
    db.refresh(folder)
    return folder


@router.delete("/folders/{folder_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_folder(folder_id: str, db: Session = Depends(get_db)):
    folder = db.get(Folder, folder_id)
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")
    db.delete(folder)
    db.commit()


# --- Saved Requests ---


@router.post("/requests", response_model=SavedRequestOut, status_code=status.HTTP_201_CREATED)
def create_request(payload: SavedRequestCreate, db: Session = Depends(get_db)):
    if not db.get(Collection, payload.collection_id):
        raise HTTPException(status_code=404, detail="Collection not found")
    if payload.folder_id:
        folder = db.get(Folder, payload.folder_id)
        if not folder or folder.collection_id != payload.collection_id:
            raise HTTPException(status_code=404, detail="Folder not found in collection")

    req = SavedRequest(
        collection_id=payload.collection_id,
        folder_id=payload.folder_id,
        name=payload.name.strip(),
        method=payload.method,
        url=payload.url,
        params=[p.model_dump() for p in payload.params],
        headers=[h.model_dump() for h in payload.headers],
        auth=payload.auth.model_dump(),
        body=payload.body.model_dump(),
        settings=payload.settings.model_dump(),
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return req


@router.patch("/requests/{request_id}", response_model=SavedRequestOut)
def update_request(
    request_id: str, payload: SavedRequestUpdate, db: Session = Depends(get_db)
):
    req = db.get(SavedRequest, request_id)
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")

    if "folder_id" in payload.model_fields_set:
        if payload.folder_id is not None:
            folder = db.get(Folder, payload.folder_id)
            if not folder or folder.collection_id != req.collection_id:
                raise HTTPException(status_code=404, detail="Folder not found in collection")
        req.folder_id = payload.folder_id
    if payload.name is not None:
        req.name = payload.name.strip()
    if payload.method is not None:
        req.method = payload.method
    if payload.url is not None:
        req.url = payload.url
    if payload.params is not None:
        req.params = [p.model_dump() for p in payload.params]
    if payload.headers is not None:
        req.headers = [h.model_dump() for h in payload.headers]
    if payload.auth is not None:
        req.auth = payload.auth.model_dump()
    if payload.body is not None:
        req.body = payload.body.model_dump()
    if payload.settings is not None:
        req.settings = payload.settings.model_dump()

    db.commit()
    db.refresh(req)
    return req


@router.delete("/requests/{request_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_request(request_id: str, db: Session = Depends(get_db)):
    req = db.get(SavedRequest, request_id)
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    db.delete(req)
    db.commit()
