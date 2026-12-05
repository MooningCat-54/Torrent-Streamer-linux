import { ArrowLeft, Pause, Play, RotateCcw, RotateCw, Tv } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import Home from './Home';
import MediaDetails from '../components/MediaDetails';

export default function RemoteScreen() {
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [activeTvMedia, setActiveTvMedia] = useState('');
  const [tvConnected, setTvConnected] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [error, setError] = useState('');
  const socketRef = useRef(null);

  useEffect(() => {
    const socket = io();
    socketRef.current = socket;
    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('join-room', 'remote-room');
    });
    socket.on('disconnect', () => {
      setSocketConnected(false);
      setTvConnected(false);
    });
    socket.on('tv-status', ({ connected }) => setTvConnected(Boolean(connected)));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const handlePlayOnTv = (mediaItem, infoHash) => {
    const targetHash = infoHash || mediaItem.infoHash;
    if (!mediaItem.url && !mediaItem.localPath && !mediaItem.magnet && !targetHash) {
      setError('Bu medya için TV’de açılabilecek bir yayın adresi bulunamadı.');
      return;
    }
    const mediaData = {
      infoHash: targetHash,
      id: mediaItem.id || null,
      magnet: mediaItem.magnet || null,
      url: mediaItem.url || null,
      localPath: mediaItem.localPath || null,
      title: mediaItem.name || mediaItem.title || 'Medya',
      poster: mediaItem.poster || '',
      type: mediaItem.type || 'movie',
      fileIdx: mediaItem.fileIdx,
      mediaId: mediaItem.mediaId || mediaItem.id || '',
      subtitleUrl: mediaItem.subtitleUrl || null
    };

    if (!socketConnected || !tvConnected) {
      setError('TV bağlı değil. Önce TV ekranını açıp uygulamayı çalıştırın.');
      return;
    }
    socketRef.current?.emit('send-to-tv', mediaData);
    setActiveTvMedia(mediaData.title);
    setError('');
    setSelectedMedia(null);
  };

  const sendCommand = (type, value = 0) => {
    socketRef.current?.emit('tv-command', { type, value });
  };

  return (
    <div className="min-h-screen bg-bg text-white">
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-card/90 p-4 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/40 bg-accent/20 text-accent">
            <Tv className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold leading-none">TV Kumandası</h1>
            <p className="mt-1 text-[10px] text-muted">Telefonunuzdan içerik seçin ve TV’de oynatın</p>
          </div>
        </div>
        <div className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
          tvConnected
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
            : socketConnected
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              : 'border-red-500/30 bg-red-500/10 text-red-400'
        }`}>
          {tvConnected ? 'TV bağlı' : socketConnected ? 'TV bekleniyor' : 'Sunucuya bağlanıyor'}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-52 pt-5">
        {activeTvMedia && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/10 p-4">
            <Tv className="h-5 w-5 shrink-0 text-accent" />
            <p className="min-w-0 flex-1 truncate text-sm">
              TV’ye gönderildi: <span className="font-bold">{activeTvMedia}</span>
            </p>
          </div>
        )}
        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">
            {error}
          </div>
        )}
        <Home
          onSelectMedia={(item) => setSelectedMedia(item)}
          bookmarks={[]}
          onToggleBookmark={() => {}}
        />
      </main>

      {selectedMedia && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-bg/95 p-3 pb-8 backdrop-blur-md animate-fadeIn sm:p-6">
          <div className="mx-auto min-h-full max-w-3xl">
            <button
              type="button"
              onClick={() => setSelectedMedia(null)}
              className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-card px-4 text-sm font-bold"
            >
              <ArrowLeft className="h-4 w-4" />
              Geri
            </button>
            <MediaDetails
              mediaId={selectedMedia.id}
              mediaType={selectedMedia.type || 'movie'}
              directStreamHash={selectedMedia.directStreamHash}
              initialTitle={selectedMedia.name}
              initialPoster={selectedMedia.poster}
              onBack={() => setSelectedMedia(null)}
              isRemote
              onPlayOnTv={(mediaContext, infoHash) => handlePlayOnTv(mediaContext, infoHash)}
            />
          </div>
        </div>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-card/95 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl backdrop-blur-xl">
        <div className="mx-auto max-w-md space-y-3">
          <div className="flex items-center justify-between px-1 text-xs">
            <span className="truncate font-medium text-muted">
              {activeTvMedia ? `TV’de: ${activeTvMedia}` : 'Oynatılacak içeriği seçin'}
            </span>
            {tvConnected && <span className="text-[10px] font-bold text-emerald-400">HAZIR</span>}
          </div>
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => sendCommand('SEEK', -10)}
              disabled={!tvConnected}
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-bg text-white transition-all active:scale-95 disabled:opacity-40"
              aria-label="10 saniye geri sar"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
            <button
              onClick={() => sendCommand('PLAY')}
              disabled={!tvConnected}
              className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-white shadow-lg shadow-accent/30 transition-all active:scale-95 disabled:opacity-40"
              aria-label="Oynat"
            >
              <Play className="w-6 h-6 fill-white" />
            </button>
            <button
              onClick={() => sendCommand('PAUSE')}
              disabled={!tvConnected}
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-bg text-white transition-all active:scale-95 disabled:opacity-40"
              aria-label="Duraklat"
            >
              <Pause className="w-5 h-5" />
            </button>
            <button
              onClick={() => sendCommand('SEEK', 10)}
              disabled={!tvConnected}
              className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-bg text-white transition-all active:scale-95 disabled:opacity-40"
              aria-label="10 saniye ileri sar"
            >
              <RotateCw className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>
    </div>
  );
}