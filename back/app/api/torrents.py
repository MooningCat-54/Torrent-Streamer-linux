import re
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.core.torrent_engine import TorrentEngineError, torrent_engine

router = APIRouter(prefix="/api", tags=["Torrents"])
INFO_HASH_PATTERN = re.compile(r"^[a-fA-F0-9]{40}$")


class AddTorrentRequest(BaseModel):
    magnet: Optional[str] = None
    infoHash: Optional[str] = None
    title: str = ""
    poster: str = ""
    subtitleUrl: str = ""
    mediaId: str = ""
    fileIdx: Optional[int] = None


class RemoveTorrentRequest(BaseModel):
    infoHash: str
    deleteFiles: bool = True


class PauseTorrentRequest(BaseModel):
    infoHash: str
    paused: bool


@router.get("/downloads")
async def get_downloads():
    try:
        downloads = await torrent_engine.get_downloads()
    except TorrentEngineError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    return {"success": True, "downloads": downloads}


@router.post("/torrents/add")
async def add_torrent(request: AddTorrentRequest):
    target = (request.magnet or request.infoHash or "").strip()
    if not target:
        raise HTTPException(status_code=422, detail="Magnet veya infoHash gerekli.")

    try:
        info_hash = await torrent_engine.add_torrent(
            target,
            {
                "title": request.title,
                "poster": request.poster,
                "subtitleUrl": request.subtitleUrl,
                "mediaId": request.mediaId,
                "fileIdx": request.fileIdx,
            },
        )
    except TorrentEngineError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    return {"success": True, "infoHash": info_hash}


@router.post("/torrents/remove")
async def remove_torrent(request: RemoveTorrentRequest):
    if not INFO_HASH_PATTERN.fullmatch(request.infoHash):
        raise HTTPException(status_code=422, detail="Geçersiz infoHash.")
    try:
        await torrent_engine.remove_torrent(request.infoHash, request.deleteFiles)
    except TorrentEngineError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    return {"success": True}


@router.post("/torrents/pause")
async def pause_torrent(request: PauseTorrentRequest):
    if not INFO_HASH_PATTERN.fullmatch(request.infoHash):
        raise HTTPException(status_code=422, detail="Geçersiz infoHash.")
    try:
        is_paused = await torrent_engine.set_torrent_paused(
            request.infoHash,
            request.paused,
        )
    except TorrentEngineError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    return {"success": True, "isPaused": is_paused}
