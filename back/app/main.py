from contextlib import asynccontextmanager
import socketio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.addon_manager import addon_manager
from app.core.socket_manager import sio
from app.api import addons, library, stream, torrents
from app.core.torrent_engine import torrent_engine

@asynccontextmanager
async def lifespan(app: FastAPI):
    await torrent_engine.start()
    try:
        await addon_manager.init_defaults()
        yield
    finally:
        await torrent_engine.stop()

fastapi_app = FastAPI(title="Torrent Streamer Backend", lifespan=lifespan)
fastapi_app.include_router(addons.stremio_router)

fastapi_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

fastapi_app.include_router(addons.router)
fastapi_app.include_router(torrents.router)
fastapi_app.include_router(library.router)
fastapi_app.include_router(stream.router)

# FastAPI uygulamasını Socket.IO ASGI uygulamasıyla sarmala
app = socketio.ASGIApp(sio, other_asgi_app=fastapi_app)