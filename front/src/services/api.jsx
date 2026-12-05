import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  headers: {
    'Content-Type': 'application/json',
  },
});

// --- STREMIO EKLENTİ & KATALOG İŞLEMLERİ ---
export const getStremioAddons = () => api.get('/api/addons');

export const installStremioAddon = (manifestUrl) =>
  api.post('/api/addons/install', { manifestUrl });

export const removeStremioAddon = (addonId) =>
  api.delete(`/api/addons/${encodeURIComponent(addonId)}`);

export const getStremioCatalog = (addonId, type, catalogId, skip = 0) =>
  api.get(`/api/addons/${addonId}/catalog/${type}/${catalogId}`, {
    params: { skip },
  });

export const searchStremioMedia = (type, q) =>
  api.get('/api/addons/search', {
    params: { type, q },
  });

// --- KÜTÜPHANE (YEREL DOSYALAR) ---
export const getLibraryFiles = () => api.get('/api/library/files');

// --- YEREL TORRENT MOTORU ---
export const getDownloads = () => api.get('/api/downloads');

export const addTorrent = (magnet, metadata = {}) =>
  api.post('/api/torrents/add', { magnet, ...metadata });

export const removeTorrent = (infoHash, deleteFiles = true) =>
  api.post('/api/torrents/remove', { infoHash, deleteFiles });

export const setTorrentPaused = (infoHash, paused) =>
  api.post('/api/torrents/pause', { infoHash, paused });

export const getStremioMeta = (type, id) =>
  api.get(`/api/stremio/meta/${type}/${id}`);

export const getStremioStreams = (type, streamId) =>
  api.get(`/api/stremio/streams/${type}/${encodeURIComponent(streamId)}`);

export const getStremioSubtitles = (type, streamId) =>
  api.get(`/api/stremio/subtitles/${type}/${encodeURIComponent(streamId)}`); 

export default api;