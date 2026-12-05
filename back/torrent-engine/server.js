import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import WebTorrent from 'webtorrent';

const HOST = '127.0.0.1';
const API_PORT = Number(process.env.TORRENT_ENGINE_PORT || 8765);
const STREAM_PORT = Number(process.env.TORRENT_STREAM_PORT || 8766);
const API_TOKEN = process.env.TORRENT_ENGINE_TOKEN;
const DOWNLOADS_DIR = path.resolve(process.env.TORRENT_DOWNLOADS_DIR || '../downloads');
const STATE_FILE = path.resolve(process.env.TORRENT_STATE_FILE || '../data/torrents.json');
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mkv', '.avi', '.webm', '.mov', '.ogv']);
const TRACKERS = [
  'udp://tracker.opentrackr.org:1337/announce',
  'udp://open.stealth.si:80/announce',
  'udp://tracker.torrent.eu.org:451/announce',
  'wss://tracker.openwebtorrent.com',
  'wss://tracker.webtorrent.dev'
];

if (!API_TOKEN) throw new Error('TORRENT_ENGINE_TOKEN is required.');

await mkdir(path.dirname(STATE_FILE), { recursive: true });
await mkdir(DOWNLOADS_DIR, { recursive: true });

let savedTorrents = {};
try {
  savedTorrents = JSON.parse(await readFile(STATE_FILE, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const torrentMetadata = new Map(
  Object.entries(savedTorrents).map(([hash, item]) => [hash, item.metadata || {}])
);
const torrentErrors = new Map();
const pendingTorrents = new Map();
let persistenceQueue = Promise.resolve();
const client = new WebTorrent({ tracker: { announce: TRACKERS } });
client.on('error', (error) => console.error('[engine] client error:', error));

const mediaServer = client.createServer({ hostname: HOST });
await new Promise((resolve, reject) => {
  mediaServer.server.once('error', reject);
  mediaServer.listen(STREAM_PORT, HOST, resolve);
});

function getInfoHash(value) {
  if (/^[a-f\d]{40}$/i.test(value)) return value.toLowerCase();
  return value.match(/(?:xt=urn:btih:)([a-f\d]{40})/i)?.[1]?.toLowerCase() || '';
}

function selectVideoFile(torrent, metadata = {}) {
  if (Number.isInteger(metadata.fileIdx) && torrent.files[metadata.fileIdx]) {
    return { file: torrent.files[metadata.fileIdx], fileIdx: metadata.fileIdx };
  }

  const files = torrent.files
    .map((file, fileIdx) => ({ file, fileIdx }))
    .filter(({ file }) => VIDEO_EXTENSIONS.has(path.extname(file.name).toLowerCase()));
  const episode = metadata.mediaId?.match(/:(\d+):(\d+)$/);
  if (episode) {
    const pattern = new RegExp(
      `[sS]0?${Number(episode[1])}[eE]0?${Number(episode[2])}(?:\\D|$)|\\b${Number(episode[1])}x0?${Number(episode[2])}(?:\\D|$)`
    );
    const match = files.find(({ file }) => pattern.test(file.name));
    if (match) return match;
  }
  return files.sort((a, b) => b.file.length - a.file.length)[0] || null;
}

function snapshot(torrent) {
  const metadata = torrentMetadata.get(torrent.infoHash) || {};
  const selectedFile = torrent.ready ? selectVideoFile(torrent, metadata) : null;
  const error = torrentErrors.get(torrent.infoHash);
  return {
    infoHash: torrent.infoHash,
    title: metadata.title || torrent.name || 'Torrent',
    poster: metadata.poster || '',
    subtitleUrl: metadata.subtitleUrl || '',
    mediaId: metadata.mediaId || '',
    fileIdx: selectedFile?.fileIdx,
    fileName: selectedFile?.file.name || '',
    progress: Math.round((torrent.progress || 0) * 1000) / 10,
    downloadSpeed: formatSpeed(torrent.downloadSpeed),
    uploadSpeed: formatSpeed(torrent.uploadSpeed),
    numPeers: torrent.numPeers,
    isFinished: torrent.done,
    state: error
      ? 'Hata'
      : torrent.done
        ? 'Tamamlandı'
        : torrent.paused
          ? 'Duraklatıldı'
          : !torrent.ready
            ? 'Metadata bekleniyor'
            : 'İndiriliyor',
    isPaused: torrent.paused,
    error: error || ''
  };
}

function formatSpeed(bytesPerSecond = 0) {
  if (bytesPerSecond < 1024) return `${Math.round(bytesPerSecond)} B/s`;
  if (bytesPerSecond < 1024 * 1024) return `${(bytesPerSecond / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSecond / (1024 * 1024)).toFixed(2)} MB/s`;
}

function persistTorrents() {
  const writeState = async () => {
    const state = {};
    for (const torrent of client.torrents) {
      if (!torrent.infoHash) continue;
      state[torrent.infoHash] = {
        magnet: torrent.magnetURI,
        metadata: torrentMetadata.get(torrent.infoHash) || {},
        paused: torrent.paused
      };
    }
    const temporaryPath = `${STATE_FILE}.tmp`;
    await writeFile(temporaryPath, JSON.stringify(state, null, 2), 'utf8');
    await rename(temporaryPath, STATE_FILE);
  };
  const write = persistenceQueue.then(writeState);
  persistenceQueue = write.catch(() => {});
  return write;
}

function addListeners(torrent) {
  torrent.on('error', (error) => {
    torrentErrors.set(torrent.infoHash, error.message);
    console.error(`[engine] torrent ${torrent.infoHash}:`, error);
  });
  torrent.on('warning', (warning) => {
    console.warn(`[engine] torrent warning ${torrent.infoHash}:`, warning.message || warning);
  });
  torrent.on('done', () => {
    persistTorrents().catch((error) => console.error('[engine] state save failed:', error));
  });
}

async function addTorrent(source, metadata = {}, { restore = false, paused = false } = {}) {
  const infoHash = getInfoHash(source);
  const existing = infoHash && client.torrents.find((torrent) => torrent.infoHash === infoHash);
  if (existing) {
    torrentMetadata.set(infoHash, { ...(torrentMetadata.get(infoHash) || {}), ...metadata });
    if (paused) existing.pause();
    if (!restore) await persistTorrents();
    return existing;
  }
  const pendingKey = infoHash || source;
  const pending = pendingTorrents.get(pendingKey);
  if (pending) {
    const torrent = await pending;
    torrentMetadata.set(torrent.infoHash, {
      ...(torrentMetadata.get(torrent.infoHash) || {}),
      ...metadata
    });
    if (paused) torrent.pause();
    if (!restore) await persistTorrents();
    return torrent;
  }

  const addition = addTorrentOnce(source, metadata, { restore, paused });
  pendingTorrents.set(pendingKey, addition);
  try {
    return await addition;
  } finally {
    if (pendingTorrents.get(pendingKey) === addition) {
      pendingTorrents.delete(pendingKey);
    }
  }
}

function addTorrentOnce(source, metadata = {}, { restore = false, paused = false } = {}) {
  const infoHash = getInfoHash(source);
  const torrentSource = /^[a-f\d]{40}$/i.test(source)
    ? `magnet:?xt=urn:btih:${infoHash}`
    : source;
  const torrent = client.add(torrentSource, {
    path: DOWNLOADS_DIR,
    addUID: true,
    strategy: 'sequential',
    announce: TRACKERS,
    paused
  });
  addListeners(torrent);

  return new Promise((resolve, reject) => {
    let settled = false;
    const removeTorrent = async (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try {
        await client.remove(torrent);
      } catch (removeError) {
        console.error('[engine] failed to remove torrent after add error:', removeError);
      }
      reject(error);
    };
    const timeout = setTimeout(() => {
      void removeTorrent(new Error('Torrent hash çözümleme zaman aşımına uğradı.'));
    }, 30000);
    torrent.once('_infoHash', async () => {
      clearTimeout(timeout);
      if (settled) return;
      torrentMetadata.set(torrent.infoHash, {
        ...(torrentMetadata.get(torrent.infoHash) || {}),
        ...metadata
      });
      torrentErrors.delete(torrent.infoHash);
      if (!restore) {
        try {
          await persistTorrents();
        } catch (error) {
          await removeTorrent(error);
          return;
        }
      }
      settled = true;
      resolve(torrent);
    });
    torrent.once('error', (error) => {
      void removeTorrent(error);
    });
  });
}

for (const [hash, saved] of Object.entries(savedTorrents)) {
  try {
    await addTorrent(saved.magnet, saved.metadata || {}, {
      restore: true,
      paused: saved.paused === true
    });
  } catch (error) {
    console.error(`[engine] could not restore ${hash}:`, error.message);
  }
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 1024 * 1024) throw new Error('İstek gövdesi çok büyük.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const apiServer = createServer(async (request, response) => {
  if (request.url === '/health' && request.method === 'GET') {
    return sendJson(response, 200, { success: true });
  }
  if (request.headers.authorization !== `Bearer ${API_TOKEN}`) {
    return sendJson(response, 401, { success: false, error: 'Yetkisiz engine isteği.' });
  }

  const url = new URL(request.url, `http://${HOST}:${API_PORT}`);
  try {
    if (url.pathname === '/downloads' && request.method === 'GET') {
      return sendJson(response, 200, { success: true, downloads: client.torrents.map(snapshot) });
    }

    if (url.pathname === '/torrents' && request.method === 'POST') {
      const body = await readJson(request);
      const source = String(body.magnet || body.infoHash || '').trim();
      if (!source || (!source.startsWith('magnet:?') && !/^[a-f\d]{40}$/i.test(source))) {
        return sendJson(response, 400, { success: false, error: 'Geçerli magnet veya 40 karakterli infoHash gerekli.' });
      }
      const knownHash = getInfoHash(source);
      const existing = knownHash && client.torrents.find((torrent) => torrent.infoHash === knownHash);
      const torrent = existing
        ? existing
        : await addTorrent(source, body.metadata || {});
      if (existing) {
        torrentMetadata.set(existing.infoHash, {
          ...(torrentMetadata.get(existing.infoHash) || {}),
          ...(body.metadata || {})
        });
        await persistTorrents();
      }
      return sendJson(response, 200, { success: true, infoHash: torrent.infoHash });
    }

    const filesMatch = url.pathname.match(/^\/torrents\/([a-f\d]{40})\/files$/i);
    if (filesMatch && request.method === 'GET') {
      const torrent = client.torrents.find((item) => item.infoHash === filesMatch[1].toLowerCase());
      if (!torrent) return sendJson(response, 404, { success: false, error: 'Torrent bulunamadı.' });
      const files = torrent.files.map((file, fileIdx) => ({
        fileIdx,
        name: file.name,
        path: file.path,
        length: file.length,
        type: file.type
      }));
      return sendJson(response, 200, { success: true, ready: torrent.ready, files });
    }

    const torrentMatch = url.pathname.match(/^\/torrents\/([a-f\d]{40})$/i);
    const pauseMatch = url.pathname.match(/^\/torrents\/([a-f\d]{40})\/pause$/i);
    if (pauseMatch && request.method === 'POST') {
      const torrent = client.torrents.find((item) => item.infoHash === pauseMatch[1].toLowerCase());
      if (!torrent) return sendJson(response, 404, { success: false, error: 'Torrent bulunamadı.' });
      const body = await readJson(request);
      if (typeof body.paused !== 'boolean') {
        return sendJson(response, 400, { success: false, error: 'paused true veya false olmalıdır.' });
      }
      if (body.paused) {
        torrent.pause();
        torrent.wires.slice().forEach((wire) => wire.destroy());
      } else {
        torrent.resume();
      }
      await persistTorrents();
      return sendJson(response, 200, { success: true, isPaused: torrent.paused });
    }

    if (torrentMatch && request.method === 'DELETE') {
      const torrent = client.torrents.find((item) => item.infoHash === torrentMatch[1].toLowerCase());
      if (!torrent) return sendJson(response, 404, { success: false, error: 'Torrent bulunamadı.' });
      const deleteFiles = url.searchParams.get('deleteFiles') === 'true';
      await client.remove(torrent, { destroyStore: deleteFiles });
      torrentMetadata.delete(torrent.infoHash);
      torrentErrors.delete(torrent.infoHash);
      await persistTorrents();
      return sendJson(response, 200, { success: true });
    }

    return sendJson(response, 404, { success: false, error: 'Engine uç noktası bulunamadı.' });
  } catch (error) {
    console.error('[engine] request failed:', error);
    return sendJson(response, 500, { success: false, error: error.message || 'Engine isteği başarısız.' });
  }
});

apiServer.listen(API_PORT, HOST, () => {
  console.log(`[engine] API listening on http://${HOST}:${API_PORT}`);
  console.log(`[engine] streaming on http://${HOST}:${STREAM_PORT}`);
});

async function shutdown() {
  await persistTorrents();
  apiServer.close();
  await new Promise((resolve) => mediaServer.close(resolve));
  await new Promise((resolve) => client.destroy(resolve));
}

process.once('SIGINT', () => shutdown().finally(() => process.exit(0)));
process.once('SIGTERM', () => shutdown().finally(() => process.exit(0)));
