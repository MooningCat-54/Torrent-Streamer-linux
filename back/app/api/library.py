# app/api/library.py
import os
from fastapi import APIRouter
from app.config import DOWNLOADS_DIR, VIDEO_EXTENSIONS

router = APIRouter(prefix="/api/library", tags=["Library"])

@router.get("/files")
async def get_library_files():
    files_list = []
    for root, _, files in os.walk(DOWNLOADS_DIR):
        for f in files:
            full_path = os.path.join(root, f)
            ext = os.path.splitext(f)[1].lower()
            if ext in VIDEO_EXTENSIONS:
                rel_path = os.path.relpath(full_path, DOWNLOADS_DIR).replace("\\", "/")
                size_mb = round(os.path.getsize(full_path) / (1024 * 1024), 1)
                files_list.append({
                    "fileName": f,
                    "relativePath": rel_path,
                    "sizeMB": size_mb
                })
    return {"success": True, "files": files_list}