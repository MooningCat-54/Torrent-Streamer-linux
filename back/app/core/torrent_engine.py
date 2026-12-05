import asyncio
import logging
import os
import secrets
from collections import deque
from pathlib import Path
from urllib.parse import quote

import httpx

from app.config import DATA_DIR, DOWNLOADS_DIR

logger = logging.getLogger(__name__)
ENGINE_DIR = Path(__file__).resolve().parents[2] / "torrent-engine"
ENGINE_ENTRY = ENGINE_DIR / "server.js"
ENGINE_API_HOST = "127.0.0.1"
ENGINE_API_PORT = int(os.getenv("TORRENT_ENGINE_PORT", "8765"))
ENGINE_STREAM_HOST = "127.0.0.1"
ENGINE_STREAM_PORT = int(os.getenv("TORRENT_STREAM_PORT", "8766"))
ENGINE_STATE_FILE = Path(os.getenv("TORRENT_STATE_FILE", str(DATA_DIR / "torrents.json")))


class TorrentEngineError(RuntimeError):
    def __init__(self, detail, status_code=503):
        super().__init__(detail)
        self.status_code = status_code


class LocalTorrentEngine:
    def __init__(self):
        self._process = None
        self._client = None
        self._output_tasks = []
        self._recent_output = deque(maxlen=30)
        self._token = secrets.token_urlsafe(32)
        self._base_url = f"http://{ENGINE_API_HOST}:{ENGINE_API_PORT}"

    async def start(self):
        if self._process and self._process.returncode is None:
            return
        if not ENGINE_ENTRY.is_file() or not (ENGINE_DIR / "node_modules" / "webtorrent").is_dir():
            raise RuntimeError(
                "Yerel torrent motoru kurulu değil. "
                "back/torrent-engine klasöründe `npm install` komutunu çalıştırın."
            )

        env = os.environ.copy()
        env.update({
            "TORRENT_ENGINE_TOKEN": self._token,
            "TORRENT_ENGINE_PORT": str(ENGINE_API_PORT),
            "TORRENT_STREAM_PORT": str(ENGINE_STREAM_PORT),
            "TORRENT_DOWNLOADS_DIR": str(DOWNLOADS_DIR),
            "TORRENT_STATE_FILE": str(ENGINE_STATE_FILE),
        })
        self._process = await asyncio.create_subprocess_exec(
            "node",
            str(ENGINE_ENTRY),
            cwd=ENGINE_DIR,
            env=env,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        self._output_tasks.append(
            asyncio.create_task(self._forward_output(self._process.stdout))
        )
        self._client = httpx.AsyncClient(
            base_url=self._base_url,
            timeout=httpx.Timeout(20.0, connect=2.0),
            headers={"Authorization": f"Bearer {self._token}"},
        )

        deadline = asyncio.get_running_loop().time() + 10
        while asyncio.get_running_loop().time() < deadline:
            remaining = deadline - asyncio.get_running_loop().time()
            if self._process.returncode is not None:
                await self.stop()
                output = "\n".join(self._recent_output)
                raise RuntimeError(
                    "Yerel torrent motoru başlatılamadı."
                    + (f" Motor çıktısı:\n{output}" if output else "")
                )
            try:
                response = await self._client.get(
                    "/health",
                    timeout=max(0.05, min(1.0, remaining)),
                )
                response.raise_for_status()
                remaining = deadline - asyncio.get_running_loop().time()
                if remaining <= 0:
                    break
                downloads_response = await self._client.get(
                    "/downloads",
                    timeout=max(0.05, min(2.0, remaining)),
                )
                downloads_response.raise_for_status()
                if not isinstance(downloads_response.json().get("downloads"), list):
                    raise ValueError("Torrent motoru geçersiz hazır yanıtı verdi.")
                logger.info("Yerel torrent motoru hazır: %s", self._base_url)
                return
            except (httpx.HTTPError, ValueError):
                await asyncio.sleep(min(0.1, remaining))

        await self.stop()
        raise RuntimeError("Yerel torrent motoru 10 saniye içinde hazır olmadı.")

    async def _forward_output(self, output):
        while line := await output.readline():
            text = line.decode(errors="replace").rstrip()
            self._recent_output.append(text)
            logger.info("[torrent-engine] %s", text)

    async def stop(self):
        if self._client:
            await self._client.aclose()
            self._client = None
        if self._process and self._process.returncode is None:
            self._process.terminate()
            try:
                await asyncio.wait_for(self._process.wait(), timeout=10)
            except asyncio.TimeoutError:
                self._process.kill()
                await self._process.wait()
        self._process = None
        if self._output_tasks:
            await asyncio.gather(*self._output_tasks, return_exceptions=True)
            self._output_tasks.clear()

    async def _request(self, method, path, **kwargs):
        if not self._client or not self._process or self._process.returncode is not None:
            raise TorrentEngineError("Yerel torrent motoru çalışmıyor.")
        try:
            response = await self._client.request(method, path, **kwargs)
        except httpx.HTTPError as error:
            raise TorrentEngineError(
                f"Yerel torrent motoruna bağlanılamadı: {error}"
            ) from error
        if response.is_error:
            try:
                detail = response.json().get("error", response.text)
            except ValueError:
                detail = response.text
            status_code = response.status_code if response.status_code < 500 else 502
            raise TorrentEngineError(detail, status_code=status_code)
        return response.json()

    async def get_downloads(self):
        return (await self._request("GET", "/downloads"))["downloads"]

    async def add_torrent(self, magnet_or_hash, metadata):
        result = await self._request(
            "POST",
            "/torrents",
            json={
                "magnet": magnet_or_hash,
                "metadata": metadata,
            },
        )
        return result["infoHash"]

    async def remove_torrent(self, info_hash, delete_files=True):
        await self._request(
            "DELETE",
            f"/torrents/{info_hash}",
            params={"deleteFiles": str(delete_files).lower()},
        )

    async def set_torrent_paused(self, info_hash, paused):
        result = await self._request(
            "POST",
            f"/torrents/{info_hash}/pause",
            json={"paused": paused},
        )
        return result["isPaused"]

    async def get_torrent_files(self, info_hash):
        return await self._request("GET", f"/torrents/{info_hash}/files")

    def stream_url(self, info_hash, file_path):
        encoded_path = "/".join(quote(part, safe="") for part in file_path.split("/"))
        return (
            f"http://{ENGINE_STREAM_HOST}:{ENGINE_STREAM_PORT}"
            f"/webtorrent/{info_hash}/{encoded_path}"
        )


torrent_engine = LocalTorrentEngine()
