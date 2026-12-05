import json
import logging
import httpx
from typing import List, Dict, Optional
from app.config import ADDONS_FILE, DEFAULT_ADDONS
import asyncio
import re
from urllib.parse import quote, urlsplit, urlunsplit

logger = logging.getLogger(__name__)

class AddonManager:

    def __init__(self):
        self.addons: List[Dict] = []
        self._load_addons()

    def _load_addons(self):
        if ADDONS_FILE.exists():
            try:
                self.addons = json.loads(ADDONS_FILE.read_text(encoding="utf-8"))
            except Exception:
                self.addons = []
        
        if not self.addons:
            # İlk açılışta varsayılan eklentileri senkron veya başlangıçta yüklemek üzere hazırla
            self.addons = []

    def _save_addons(self):
        ADDONS_FILE.write_text(json.dumps(self.addons, ensure_ascii=False, indent=2), encoding="utf-8")

    async def init_defaults(self):
        if not self.addons:
            for url in DEFAULT_ADDONS:
                try:
                    await self.install_addon(url)
                except Exception:
                    logger.exception("Varsayılan Stremio eklentisi kurulamadı: %s", url)
                    pass

    async def install_addon(self, manifest_url: str) -> Dict:
        manifest_url = manifest_url.strip()
        parsed_url = urlsplit(manifest_url)
        if parsed_url.scheme.lower() == "stremio":
            parsed_url = parsed_url._replace(scheme="https")
        elif parsed_url.scheme.lower() not in {"http", "https"}:
            raise ValueError("Eklenti adresi http://, https:// veya stremio:// ile başlamalı.")
        if not parsed_url.netloc:
            raise ValueError("Eklenti adresinde geçerli bir sunucu adı bulunamadı.")

        manifest_path = parsed_url.path.rstrip("/")
        if not manifest_path.endswith("manifest.json"):
            manifest_path += "/manifest.json"
        parsed_url = parsed_url._replace(path=manifest_path, fragment="")
        manifest_url = urlunsplit(parsed_url)

        headers = {
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "en-US,en;q=0.9",
            "Referer": "https://torrentio.strem.fun/",
        }

        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers=headers) as client:
            resp = await client.get(manifest_url)
            resp.raise_for_status()
            manifest = resp.json()

        if "id" not in manifest or "name" not in manifest:
            raise ValueError("Geçersiz Stremio manifest.json dosyası.")

        base_url = urlunsplit(parsed_url._replace(path=manifest_path.rsplit("/manifest.json", 1)[0], query=""))
        addon_entry = {
            "id": manifest["id"],
            "name": manifest["name"],
            "version": manifest.get("version", "1.0.0"),
            "description": manifest.get("description", ""),
            "resources": manifest.get("resources", []),
            "types": manifest.get("types", []),
            "catalogs": manifest.get("catalogs", []),
            "idPrefixes": manifest.get("idPrefixes", []),
            "baseUrl": base_url,
            "manifestUrl": manifest_url
        }
        verification = await self._check_addon_entry(addon_entry, manifest)

        # Aynı ID varsa güncelle, yoksa ekle
        self.addons = [a for a in self.addons if a["id"] != addon_entry["id"]]
        self.addons.append(addon_entry)
        self._save_addons()
        return {"addon": addon_entry, "verification": verification}

    def get_addon(self, addon_id: str) -> Optional[Dict]:
        return next((a for a in self.addons if a["id"] == addon_id), None)

    def remove_addon(self, addon_id: str) -> bool:
        remaining_addons = [addon for addon in self.addons if addon["id"] != addon_id]
        if len(remaining_addons) == len(self.addons):
            return False
        self.addons = remaining_addons
        self._save_addons()
        return True

    async def _check_addon_entry(self, addon: Dict, manifest: Dict) -> Dict:
        if not isinstance(manifest, dict) or manifest.get("id") != addon.get("id"):
            raise ValueError("Eklenti manifest bilgisi kayıtlı eklentiyle eşleşmiyor.")
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
            resources = manifest.get("resources", [])
            addon_types = manifest.get("types", [])
            catalogs = manifest.get("catalogs", [])
            if not all(isinstance(value, list) for value in (resources, addon_types, catalogs)):
                raise ValueError("Eklenti manifestindeki kaynak, tür veya katalog listesi geçersiz.")
            checks = []
            base_url = addon.get("baseUrl", "").rstrip("/")

            async def record_check(name: str, url: str, result_key: str, label: str):
                try:
                    response = await client.get(url)
                    response.raise_for_status()
                    data = response.json()
                    results = data.get(result_key) if isinstance(data, dict) else None
                    if result_key == "meta":
                        valid_results = isinstance(results, dict) and bool(results)
                        count = 1 if valid_results else 0
                    else:
                        valid_results = isinstance(results, list)
                        count = len(results) if valid_results else 0
                    if not valid_results:
                        raise ValueError(f"{label} uç noktası geçerli bir {result_key} sonucu döndürmedi.")
                    return {
                        "name": name,
                        "status": "ok" if count else "no_results",
                        "message": f"{count} sonuç bulundu." if count else "Uç nokta yanıt verdi ancak sonuç üretmedi.",
                        "count": count,
                    }
                except httpx.HTTPError as error:
                    return {"name": name, "status": "error", "message": f"Erişim başarısız: {error}"}
                except ValueError as error:
                    return {"name": name, "status": "error", "message": str(error)}

            if catalogs and (
                "catalog" in resources
                or any(isinstance(item, dict) and item.get("name") == "catalog" for item in resources)
            ):
                catalog = next(
                    (
                        item
                        for item in catalogs
                        if isinstance(item, dict) and item.get("type") and item.get("id")
                    ),
                    None,
                )
                if catalog:
                    catalog_url = (
                        f"{base_url}/catalog/{quote(catalog['type'], safe='')}/"
                        f"{quote(catalog['id'], safe='')}.json"
                    )
                    checks.append(await record_check("Katalog", catalog_url, "metas", "Katalog"))

            for resource_name, result_key, path, candidates in (
                ("meta", "meta", "meta", [("movie", "tt0133093"), ("series", "tt0903747")]),
                ("stream", "streams", "stream", [
                    ("movie", "tt0133093"),
                    ("movie", "tt0111161"),
                    ("series", "tt0903747:1:1"),
                ]),
            ):
                resource_types = set()
                resource_supported = False
                for resource in resources:
                    if resource == resource_name:
                        resource_supported = True
                        resource_types.update(addon_types)
                    elif isinstance(resource, dict) and resource.get("name") == resource_name:
                        resource_supported = True
                        resource_types.update(resource.get("types", addon_types))

                if not resource_supported:
                    continue

                supported_candidates = [
                    (media_type, media_id)
                    for media_type, media_id in candidates
                    if media_type in resource_types
                ]
                if not supported_candidates:
                    checks.append({
                        "name": "Metadata" if resource_name == "meta" else "Yayın",
                        "status": "unsupported",
                        "message": "Desteklenen türlerle eşleşen örnek test kimliği bulunamadı.",
                    })
                    continue

                check_name = "Metadata" if resource_name == "meta" else "Yayın"
                attempts = []
                for media_type, media_id in supported_candidates:
                    url = (
                        f"{base_url}/{path}/{quote(media_type, safe='')}/"
                        f"{quote(media_id, safe=':')}.json"
                    )
                    attempt = await record_check(f"{check_name} ({media_type})", url, result_key, check_name)
                    attempts.append(attempt)
                    if attempt["status"] == "ok":
                        break
                if attempts[-1]["status"] == "ok":
                    checks.append(attempts[-1])
                elif all(attempt["status"] == "error" for attempt in attempts):
                    checks.append({
                        "name": check_name,
                        "status": "error",
                        "message": " ".join(attempt["message"] for attempt in attempts),
                    })
                else:
                    checks.append({
                        "name": check_name,
                        "status": "no_results",
                        "message": "Deneme kimliklerinde içerik dönmedi; bu tek başına eklentinin bozuk olduğunu kanıtlamaz. "
                        + " ".join(attempt["message"] for attempt in attempts if attempt["status"] == "error"),
                    })

            if not checks:
                return {
                    "status": "unsupported",
                    "message": "Eklentinin manifestinde otomatik olarak sınanabilecek katalog, metadata veya yayın kaynağı bulunamadı.",
                    "checks": [],
                }

            successful = sum(item["status"] == "ok" for item in checks)
            if all(item["status"] == "unsupported" for item in checks):
                status = "unsupported"
                message = "Eklentinin desteklediği kaynaklar için otomatik test kimliği bulunamadı."
            elif successful == len(checks):
                status = "ok"
                message = "Eklentinin test edilen işlevleri gerçek sonuç döndürdü."
            elif successful:
                status = "partial"
                message = "Bazı işlevler sonuç döndürdü; diğer kontroller başarısız veya sonuçsuz."
            elif any(item["status"] == "error" for item in checks):
                status = "failed"
                message = "Eklentinin test edilen işlevleri hata verdi veya sonuç üretmedi."
            else:
                status = "no_results"
                message = "Uç noktalar yanıt verdi ancak deneme içerikleri için sonuç bulunamadı."

            return {
                "status": status,
                "message": message,
                "checks": checks,
            }

    async def get_catalog(self, addon_id: str, media_type: str, catalog_id: str, skip: int = 0) -> List[Dict]:
        addon = self.get_addon(addon_id)
        if not addon:
            return []

        url = f"{addon['baseUrl']}/catalog/{quote(media_type, safe='')}/{quote(catalog_id, safe='')}.json"
        if skip > 0:
            url = f"{addon['baseUrl']}/catalog/{quote(media_type, safe='')}/{quote(catalog_id, safe='')}/skip={skip}.json"

        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            data = resp.json()
            items = data.get("metas")
            if not isinstance(items, list):
                raise ValueError(f"Stremio kataloğu geçersiz yanıt verdi: {url}")
            return items

    async def search_all(self, media_type: str, query: str) -> List[Dict]:
        results = []
        seen_ids = set()

        async with httpx.AsyncClient(timeout=15.0) as client:
            for addon in self.addons:
                for catalog in addon.get("catalogs", []):
                    if catalog.get("type") != media_type:
                        continue
                    # Stremio eklentilerinde arama destekleyen katalogları bul
                    extra = catalog.get("extra", [])
                    supports_search = any(e.get("name") == "search" for e in extra) or catalog.get("id") == "search"
                    if not supports_search:
                        continue

                    url = (
                        f"{addon['baseUrl']}/catalog/{quote(media_type, safe='')}/"
                        f"{quote(catalog['id'], safe='')}/search={quote(query, safe='')}.json"
                    )
                    try:
                        resp = await client.get(url)
                        if resp.status_code == 200:
                            for item in resp.json().get("metas", []):
                                if item["id"] not in seen_ids:
                                    seen_ids.add(item["id"])
                                    results.append(item)
                    except Exception:
                        continue
        return results

    def _supports_resource(self, addon: Dict, resource_name: str, media_type: str, item_id: str) -> bool:
        for res in addon.get("resources", []):
            if isinstance(res, str) and res == resource_name:
                if media_type in addon.get("types", []):
                    prefixes = addon.get("idPrefixes")
                    if not prefixes or any(item_id.startswith(p) for p in prefixes):
                        return True
            elif isinstance(res, dict) and res.get("name") == resource_name:
                types = res.get("types", addon.get("types", []))
                prefixes = res.get("idPrefixes", addon.get("idPrefixes"))
                if media_type in types:
                    if not prefixes or any(item_id.startswith(p) for p in prefixes):
                        return True
        return False

    async def get_meta(self, media_type: str, media_id: str) -> Optional[Dict]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            for addon in self.addons:
                base_url = addon.get("baseUrl", "").rstrip("/")
                if not base_url:
                    continue

                # Sadece meta desteği olan veya cinemeta olan eklentileri dene
                resources = addon.get("resources", [])
                has_meta = (
                    "meta" in resources
                    or any(isinstance(r, dict) and r.get("name") == "meta" for r in resources)
                    or "cinemeta" in base_url
                )
                if not has_meta:
                    continue

                url = (
                    f"{base_url}/meta/{quote(media_type, safe='')}/"
                    f"{quote(media_id, safe=':')}.json"
                )
                try:
                    resp = await client.get(url)
                    if resp.status_code == 200:
                        data = resp.json()
                        if data.get("meta"):
                            return data["meta"]
                except Exception as e:
                    logger.warning("Stremio meta isteği başarısız (%s): %s", url, e)
                    continue
        return None

    async def get_streams(self, media_type: str, stream_id: str) -> List[Dict]:
        base_id = stream_id.split(":")[0]
        all_streams = []

        headers = {
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "en-US,en;q=0.9",
            "Referer": "https://torrentio.strem.fun/",
        }

        async def fetch_from_addon(client: httpx.AsyncClient, addon: Dict):
            base_url = addon.get("baseUrl", "").rstrip("/")
            if not base_url:
                return []

            # Kaynak (stream) desteği kontrolü (hem string hem dict formatını destekler)
            resources = addon.get("resources", [])
            has_stream = (
                "stream" in resources
                or any(isinstance(r, dict) and r.get("name") == "stream" for r in resources)
            )
            if not has_stream:
                return []

            url = (
                f"{base_url}/stream/{quote(media_type, safe='')}/"
                f"{quote(stream_id, safe=':')}.json"
            )
            try:
                resp = await client.get(url)
                if resp.status_code == 200:
                    streams = resp.json().get("streams", [])
                    for st in streams:
                        st["sourceAddon"] = addon.get("name", "Addon")
                        title_str = st.get("title", "") + " " + st.get("description", "")
                        seed_match = re.search(r'👤\s*(\d+)', title_str)
                        if seed_match and "seeds" not in st:
                            st["seeds"] = int(seed_match.group(1))
                    return streams
            except Exception as e:
                logger.warning("Stremio stream isteği başarısız (%s): %s", addon.get("name"), e)
            return []

        async with httpx.AsyncClient(timeout=20.0, follow_redirects=True, headers=headers) as client:
            tasks = [fetch_from_addon(client, addon) for addon in self.addons]
            results = await asyncio.gather(*tasks)
            for res_list in results:
                all_streams.extend(res_list)

        return all_streams

    async def get_subtitles(self, media_type: str, stream_id: str) -> List[Dict]:
        base_id = stream_id.split(":")[0]
        all_subs = []

        async with httpx.AsyncClient(timeout=15.0) as client:
            for addon in self.addons:
                if not self._supports_resource(addon, "subtitles", media_type, base_id):
                    continue
                url = (
                    f"{addon['baseUrl']}/subtitles/{quote(media_type, safe='')}/"
                    f"{quote(stream_id, safe=':')}.json"
                )
                try:
                    resp = await client.get(url)
                    if resp.status_code == 200:
                        subs = resp.json().get("subtitles", [])
                        all_subs.extend(subs)
                except Exception:
                    continue
        return all_subs

addon_manager = AddonManager()