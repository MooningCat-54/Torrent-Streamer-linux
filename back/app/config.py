from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DOWNLOADS_DIR = BASE_DIR / "downloads"
DATA_DIR = BASE_DIR / "data"
ADDONS_FILE = DATA_DIR / "addons.json"

DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)

VIDEO_EXTENSIONS = {".mp4", ".mkv", ".avi", ".webm", ".mov"}

# Başlangıçta otomatik kurulu gelecek varsayılan katalog eklentisi (Cinemeta)
DEFAULT_ADDONS = [
    "https://v3-cinemeta.strem.io/manifest.json"
]