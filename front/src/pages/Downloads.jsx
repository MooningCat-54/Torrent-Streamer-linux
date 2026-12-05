import { ArrowDown, ArrowUp, HardDrive, Pause, Play, Trash2, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getDownloadsSnapshot,
  removeTorrent,
  setTorrentPaused,
  subscribeDownloads
} from '../services/downloadService';

export default function Downloads({ onPlayTorrent }) {
  const [downloads, setDownloads] = useState(getDownloadsSnapshot);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState('');

  useEffect(() => subscribeDownloads((nextDownloads, pollError) => {
    setLoading(false);
    if (pollError) {
      setError(pollError.response?.data?.detail || pollError.message);
      return;
    }
    setError('');
    setDownloads(nextDownloads);
  }), []);

  const handleRemove = async (infoHash) => {
    if (!window.confirm('Torrent ve indirilen dosyaları kalıcı olarak silmek istiyor musunuz?')) {
      return;
    }
    setPendingAction(infoHash);
    try {
      await removeTorrent(infoHash, true);
    } catch (error) {
      setError(`Torrent ve dosyaları silinemedi: ${error.response?.data?.detail || error.message}`);
    } finally {
      setPendingAction('');
    }
  };

  const handlePauseToggle = async (download) => {
    setPendingAction(download.infoHash);
    try {
      await setTorrentPaused(download.infoHash, !download.isPaused);
    } catch (error) {
      setError(`İndirme durumu değiştirilemedi: ${error.response?.data?.detail || error.message}`);
    } finally {
      setPendingAction('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-accent" />
            <span>İndirmeler</span>
          </h2>
          <p className="text-xs text-muted mt-1">
            İndirmeler yerel torrent motoru tarafından yönetilir ve bu sayfadan bağımsız sürer.
          </p>
        </div>
        <span className="text-xs text-muted font-mono bg-card px-2.5 py-1 border border-border rounded-lg">
          Yerel P2P
        </span>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-xl text-sm text-red-300">
          İşlem başarısız: {error}
        </div>
      )}

      {loading && downloads.length === 0 ? (
        <div className="bg-card border border-border p-12 rounded-2xl text-center text-muted">
          İndirmeler yükleniyor...
        </div>
      ) : downloads.length === 0 ? (
        <div className="bg-card border border-border p-12 rounded-2xl text-center text-muted">
          Aktif torrent yok. Bir içerik seçip indirmeyi başlatın.
        </div>
      ) : (
        <div className="space-y-3">
          {downloads.map((download) => (
            <div
              key={download.infoHash}
              className="bg-card border border-border p-4 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <img
                  src={download.poster || 'https://placehold.co/100x150?text=Afiş'}
                  alt={download.title}
                  className="w-12 h-16 object-cover rounded-lg flex-shrink-0 bg-bg"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="font-bold text-sm text-white truncate" title={download.title}>
                    {download.title}
                  </h4>
                  <div className="flex items-center gap-2 text-xs text-muted mt-1">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        download.isFinished
                          ? 'bg-green-500/20 text-green-400'
                          : download.isPaused
                            ? 'bg-white/10 text-muted'
                          : 'bg-accent/20 text-accent'
                      }`}
                    >
                      {download.state}
                    </span>
                    <span className="font-mono text-white">%{download.progress}</span>
                  </div>
                  <div className="w-full max-w-xs h-1.5 bg-bg rounded-full mt-2 overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all"
                      style={{ width: `${download.progress}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-6 text-xs font-mono bg-bg px-4 py-2 rounded-xl border border-border/50">
                <div className="flex items-center gap-1.5 text-sky-400 font-bold">
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>{download.downloadSpeed}</span>
                </div>
                <div className="flex items-center gap-1.5 text-green-400 font-bold">
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>{download.uploadSpeed}</span>
                </div>
                <div className="flex items-center gap-1.5 text-muted">
                  <Users className="w-3.5 h-3.5" />
                  <span>{download.numPeers} eş</span>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end md:self-center">
                <button
                  onClick={() => handlePauseToggle(download)}
                  disabled={pendingAction === download.infoHash}
                  className="bg-white/5 border border-white/10 text-white hover:bg-white/10 p-2 rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
                  title={download.isPaused ? 'Aktarıma devam et' : 'Aktarımı duraklat'}
                  aria-label={download.isPaused ? 'Aktarıma devam et' : 'Aktarımı duraklat'}
                >
                  {download.isPaused
                    ? <Play className="w-4 h-4" />
                    : <Pause className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => onPlayTorrent(download)}
                  className="bg-accent hover:bg-accent-hover text-white px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Oynat"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Oynat</span>
                </button>
                <button
                  onClick={() => handleRemove(download.infoHash)}
                  disabled={pendingAction === download.infoHash}
                  className="bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500 hover:text-white p-2 rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
                  title="İndirmeyi durdur ve indirilen dosyaları sil"
                  aria-label="Torrent'i ve indirilen dosyaları sil"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
