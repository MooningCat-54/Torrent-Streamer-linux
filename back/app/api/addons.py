import httpx
import re
from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel
from app.core.addon_manager import addon_manager
from urllib.parse import urlparse

router = APIRouter(prefix="/api/addons", tags=["Addons"])
stremio_router = APIRouter(prefix="/api/stremio", tags=["Stremio"])

class InstallAddonRequest(BaseModel):
    manifestUrl: str

@router.get("")
async def list_addons():
    return {"success": True, "addons": addon_manager.addons}

@router.post("/install")
async def install_addon(req: InstallAddonRequest):
    try:
        result = await addon_manager.install_addon(req.manifestUrl)
        return {"success": True, **result}
    except Exception as e:
        return {"success": False, "error": str(e)}

@router.delete("/{addon_id}")
async def remove_addon(addon_id: str):
    try:
        removed = addon_manager.remove_addon(addon_id)
    except OSError as error:
        raise HTTPException(
            status_code=500,
            detail=f"Eklenti kaydı diske yazılamadı: {error}",
        ) from error
    if not removed:
        raise HTTPException(status_code=404, detail="Eklenti bulunamadı.")
    return {"success": True, "addonId": addon_id}

@router.get("/{addon_id}/catalog/{media_type}/{catalog_id}")
async def get_catalog(addon_id: str, media_type: str, catalog_id: str, skip: int = Query(0)):
    if skip < 0:
        raise HTTPException(status_code=422, detail="skip negatif olamaz.")
    try:
        items = await addon_manager.get_catalog(addon_id, media_type, catalog_id, skip)
    except httpx.HTTPError as error:
        raise HTTPException(
            status_code=502,
            detail=f"Stremio kataloğuna ulaşılamadı: {error}",
        ) from error
    except ValueError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    return {"success": True, "items": items}

@router.get("/search")
async def search_media(type: str = Query("movie"), q: str = Query(...)):
    results = await addon_manager.search_all(type, q)
    return {"success": True, "results": results}

# --- MEDIADETAILS.JSX İÇİN YENİ STREMIO UÇ NOKTALARI ---
@stremio_router.get("/meta/{media_type}/{media_id:path}")
async def get_stremio_meta(media_type: str, media_id: str):
    meta = await addon_manager.get_meta(media_type, media_id)
    if not meta:
        return {"success": False, "error": "Meta bulunamadı"}
    return {"success": True, "meta": meta}


@stremio_router.get("/streams/{media_type}/{stream_id:path}")
async def get_stremio_streams(media_type: str, stream_id: str):
    streams = await addon_manager.get_streams(media_type, stream_id)
    return {"success": True, "streams": streams}


@stremio_router.get("/subtitles/{media_type}/{stream_id:path}")
async def get_stremio_subtitles(media_type: str, stream_id: str):
    subtitles = await addon_manager.get_subtitles(media_type, stream_id)
    return {"success": True, "subtitles": subtitles}


@stremio_router.get("/subtitle-proxy")
async def subtitle_proxy(url: str = Query(...)):
    parsed_url = urlparse(url)
    if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
        raise HTTPException(status_code=400, detail="Altyazı URL'si HTTP veya HTTPS olmalıdır.")

    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        text = resp.text

    if not text.strip().startswith("WEBVTT"):
        vtt_body = re.sub(r"(\d{2}:\d{2}:\d{2}),(\d{3})", r"\1.\2", text)
        text = "WEBVTT\n\n" + vtt_body

    return Response(content=text, media_type="text/vtt; charset=utf-8")