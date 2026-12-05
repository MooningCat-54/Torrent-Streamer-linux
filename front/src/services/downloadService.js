import api, {
  addTorrent as addTorrentRequest,
  getDownloads,
  removeTorrent as removeTorrentRequest,
  setTorrentPaused as setTorrentPausedRequest
} from './api';

const listeners = new Map();
let downloadsSnapshot = [];
let pollTimer;
let pollInProgress = false;

async function pollDownloads() {
  if (pollInProgress || listeners.size === 0) return;
  pollInProgress = true;
  try {
    const response = await getDownloads();
    if (!response.data?.success || !Array.isArray(response.data.downloads)) {
      throw new Error('İndirme listesi sunucudan beklenen biçimde alınamadı.');
    }
    downloadsSnapshot = response.data.downloads;
    listeners.forEach((onChange) => onChange(downloadsSnapshot));
  } catch (error) {
    listeners.forEach((onChange) => onChange(downloadsSnapshot, error));
  } finally {
    pollInProgress = false;
  }
}

export function subscribeDownloads(onChange) {
  listeners.set(onChange, onChange);
  if (!pollTimer) pollTimer = setInterval(pollDownloads, 1500);
  pollDownloads();

  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0 && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = undefined;
    }
  };
}

export function getDownloadsSnapshot() {
  return downloadsSnapshot;
}

export async function addTorrent(magnet, metadata = {}) {
  const response = await addTorrentRequest(magnet, metadata);
  if (!response.data?.success || !response.data.infoHash) {
    throw new Error('Torrent indirici tarafından eklenemedi.');
  }
  await pollDownloads();
  return { infoHash: response.data.infoHash };
}

export async function removeTorrent(infoHash, deleteFiles = true) {
  const response = await removeTorrentRequest(infoHash, deleteFiles);
  if (!response.data?.success) {
    throw new Error('Torrent indiriciden kaldırılamadı.');
  }
  await pollDownloads();
  return true;
}

export async function setTorrentPaused(infoHash, paused) {
  const response = await setTorrentPausedRequest(infoHash, paused);
  if (!response.data?.success || response.data.isPaused !== paused) {
    throw new Error('Torrent durumu güncellenemedi.');
  }
  await pollDownloads();
  return response.data.isPaused;
}

export function getTorrentStreamUrl(infoHash, fileIdx) {
  return api.getUri({
    url: `/api/torrents/${encodeURIComponent(infoHash)}/stream`,
    params: Number.isInteger(fileIdx) ? { fileIdx } : undefined
  });
}
