import mimetypes
import re
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from app.config import DOWNLOADS_DIR, VIDEO_EXTENSIONS
from app.core.torrent_engine import TorrentEngineError, torrent_engine

router = APIRouter(tags=["Stream"])
RANGE_PATTERN = re.compile(r"bytes=(\d*)-(\d*)$")


@router.get("/media-stream/{file_path:path}")
async def stream_local_file(file_path: str, request: Request):
    base_dir = DOWNLOADS_DIR.resolve()
    target = (base_dir / file_path).resolve()
    try:
        target.relative_to(base_dir)
    except ValueError:
        raise HTTPException(status_code=404, detail="Dosya bulunamadı")

    if not target.is_file():
        raise HTTPException(status_code=404, detail="Dosya bulunamadı")

    file_size = target.stat().st_size
    start = 0
    end = file_size - 1
    status_code = 200
    range_header = request.headers.get("range")

    if range_header:
        match = RANGE_PATTERN.fullmatch(range_header.strip())
        if not match or file_size == 0:
            raise HTTPException(
                status_code=416,
                detail="Geçersiz byte aralığı",
                headers={"Content-Range": f"bytes */{file_size}"},
            )

        range_start, range_end = match.groups()
        if not range_start and not range_end:
            raise HTTPException(
                status_code=416,
                detail="Geçersiz byte aralığı",
                headers={"Content-Range": f"bytes */{file_size}"},
            )

        if range_start:
            start = int(range_start)
            end = min(int(range_end), file_size - 1) if range_end else file_size - 1
        else:
            suffix_length = int(range_end)
            if suffix_length == 0:
                raise HTTPException(
                    status_code=416,
                    detail="Geçersiz byte aralığı",
                    headers={"Content-Range": f"bytes */{file_size}"},
                )
            start = max(file_size - suffix_length, 0)

        if start >= file_size or start > end:
            raise HTTPException(
                status_code=416,
                detail="İstenen byte aralığı dosya dışında",
                headers={"Content-Range": f"bytes */{file_size}"},
            )
        status_code = 206

    content_length = end - start + 1
    headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(content_length),
    }
    if status_code == 206:
        headers["Content-Range"] = f"bytes {start}-{end}/{file_size}"

    def iter_file():
        with target.open("rb") as file:
            file.seek(start)
            remaining = content_length
            while remaining > 0:
                chunk = file.read(min(1024 * 1024, remaining))
                if not chunk:
                    break
                remaining -= len(chunk)
                yield chunk

    return StreamingResponse(
        iter_file(),
        status_code=status_code,
        media_type=mimetypes.guess_type(target.name)[0] or "application/octet-stream",
        headers=headers,
    )


@router.get("/api/torrents/{info_hash}/stream")
async def stream_torrent_file(info_hash: str, request: Request, fileIdx: int | None = None):
    if not re.fullmatch(r"[a-fA-F0-9]{40}", info_hash):
        raise HTTPException(status_code=422, detail="Geçersiz infoHash.")
    info_hash = info_hash.lower()

    try:
        downloads = await torrent_engine.get_downloads()
        download = next(
            (item for item in downloads if item["infoHash"].lower() == info_hash),
            None,
        )
        if not download:
            raise HTTPException(status_code=404, detail="Torrent bulunamadı.")

        torrent_files = await torrent_engine.get_torrent_files(info_hash)
        if not torrent_files["ready"]:
            raise HTTPException(status_code=409, detail="Torrent metadata bekleniyor.")

        files = torrent_files["files"]
        selected_file = None
        if fileIdx is not None:
            selected_file = next((item for item in files if item["fileIdx"] == fileIdx), None)
            if not selected_file:
                raise HTTPException(status_code=404, detail="Torrent dosyası bulunamadı.")
        elif download.get("fileIdx") is not None:
            selected_file = next(
                (item for item in files if item["fileIdx"] == download["fileIdx"]),
                None,
            )
        if selected_file is None:
            video_files = [
                item for item in files
                if Path(item["name"]).suffix.lower() in VIDEO_EXTENSIONS
            ]
            selected_file = max(video_files, key=lambda item: item["length"], default=None)
        if selected_file is None:
            raise HTTPException(status_code=404, detail="Oynatılabilir video dosyası bulunamadı.")
    except HTTPException:
        raise
    except TorrentEngineError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error

    client = httpx.AsyncClient(
        timeout=httpx.Timeout(connect=10.0, read=None, write=None, pool=None)
    )
    headers = {}
    if range_header := request.headers.get("range"):
        headers["Range"] = range_header
    if if_range := request.headers.get("if-range"):
        headers["If-Range"] = if_range

    try:
        upstream_request = client.build_request(
            "GET",
            torrent_engine.stream_url(info_hash, selected_file["path"]),
            headers=headers,
        )
        upstream_response = await client.send(upstream_request, stream=True)
    except httpx.HTTPError as error:
        await client.aclose()
        raise HTTPException(
            status_code=502,
            detail=f"Torrent akışına bağlanılamadı: {error}",
        ) from error

    if upstream_response.status_code not in (200, 206, 416):
        await upstream_response.aclose()
        await client.aclose()
        raise HTTPException(status_code=502, detail="Torrent motoru dosya akışını başlatamadı.")

    response_headers = {
        key: upstream_response.headers[key]
        for key in ("accept-ranges", "content-length", "content-range", "etag", "last-modified")
        if key in upstream_response.headers
    }

    async def stream_content():
        try:
            async for chunk in upstream_response.aiter_bytes():
                yield chunk
        finally:
            await upstream_response.aclose()
            await client.aclose()

    return StreamingResponse(
        stream_content(),
        status_code=upstream_response.status_code,
        media_type=upstream_response.headers.get("content-type", "application/octet-stream"),
        headers=response_headers,
    )
