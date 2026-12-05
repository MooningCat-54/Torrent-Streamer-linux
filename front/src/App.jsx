import { ArrowUp, Film, Loader2, Search as SearchIcon, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { io } from 'socket.io-client';

import MediaCard from './components/MediaCard';
import MediaDetails from './components/MediaDetails';
import Sidebar from './components/Sidebar';
import Addons from './pages/Addons';
import Bookmarks from './pages/Bookmarks';
import Discover from './pages/Discover';
import Downloads from './pages/Downloads';
import Home from './pages/Home';
import Library from './pages/Library';
import RemoteScreen from './pages/RemoteScreen';
import { searchStremioMedia } from './services/api';
import {
  addTorrent,
  getDownloadsSnapshot,
  subscribeDownloads
} from './services/downloadService';

function loadBookmarks() {
  try {
    const saved = localStorage.getItem('streamhub_bookmarks');
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && (typeof item.id === 'string' || typeof item.id === 'number'))
      : [];
  } catch (error) {
    console.error('Kaydedilenler yüklenemedi:', error);
    return [];
  }
}

function MainLayout() {
  const [activeTab, setActiveTab] = useState('home');
  const [activeDownloadsCount, setActiveDownloadsCount] = useState(
    () => getDownloadsSnapshot().length
  );
  const [isCollapsed, setIsCollapsed] = useState(window.innerWidth < 768);
  const [selectedMedia, setSelectedMedia] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const isSearching = Boolean(searchQuery.trim());

  const [showScrollTop, setShowScrollTop] = useState(false);
  const mainContentRef = useRef(null);

  const [bookmarks, setBookmarks] = useState(loadBookmarks);
  const [bookmarkStorageError, setBookmarkStorageError] = useState('');
  const bookmarksRef = useRef(bookmarks);

  const handleScroll = (e) => {
    if (e.target.scrollTop > 300) {
      setShowScrollTop(true);
    } else {
      setShowScrollTop(false);
    }
  };

  const scrollToTop = () => {
    if (mainContentRef.current) {
      mainContentRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Arama Mantığı (Debounce ile)
  useEffect(() => {
    if (!searchQuery.trim()) return undefined;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await searchStremioMedia('movie', searchQuery);
        if (!cancelled && res.data?.success) {
          setSearchResults(res.data.results || []);
        }
      } catch (e) {
        if (!cancelled) console.error('Arama hatası:', e);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  useEffect(() => {
    const socketClient = io();
    const handleConnect = () => {
      socketClient.emit('join-room', 'tv-room');
    };
    const handlePlayMedia = async (mediaData) => {
      try {
        let media;
        if (mediaData.localPath) {
          media = {
            id: mediaData.localPath,
            name: mediaData.title || 'Yerel medya',
            localPath: mediaData.localPath,
            type: mediaData.type || 'movie',
            subtitleUrl: mediaData.subtitleUrl || ''
          };
        } else if (mediaData.url) {
          media = {
            id: mediaData.id || mediaData.url,
            name: mediaData.title || 'Medya',
            poster: mediaData.poster || '',
            type: mediaData.type || 'movie',
            directStreamUrl: mediaData.url,
            subtitleUrl: mediaData.subtitleUrl || ''
          };
        } else if (mediaData.magnet || mediaData.infoHash) {
          const result = await addTorrent(mediaData.magnet || mediaData.infoHash, {
            title: mediaData.title || 'Medya',
            poster: mediaData.poster || '',
            subtitleUrl: mediaData.subtitleUrl || '',
            mediaId: mediaData.mediaId || mediaData.id || '',
            fileIdx: Number.isInteger(mediaData.fileIdx) ? mediaData.fileIdx : undefined
          });
          media = {
            id: mediaData.mediaId || result.infoHash,
            name: mediaData.title || 'Medya',
            poster: mediaData.poster || '',
            type: mediaData.type || 'movie',
            directStreamHash: result.infoHash,
            directStreamFileIdx: mediaData.fileIdx,
            subtitleUrl: mediaData.subtitleUrl || ''
          };
        } else {
          throw new Error('TV yayını için medya adresi bulunamadı.');
        }

        setSelectedMedia(media);
      } catch (error) {
        console.error('TV yayını başlatılamadı:', error);
        alert(`TV yayını başlatılamadı: ${error.message}`);
      }
    };
    const handleTvCommand = (command) => {
      window.dispatchEvent(new CustomEvent('torrent-streamer-tv-command', {
        detail: command
      }));
    };

    socketClient.on('connect', handleConnect);
    socketClient.on('play-media', handlePlayMedia);
    socketClient.on('execute-command', handleTvCommand);

    return () => {
      socketClient.off('connect', handleConnect);
      socketClient.off('play-media', handlePlayMedia);
      socketClient.off('execute-command', handleTvCommand);
      socketClient.disconnect();
    };
  }, []);

  const handleToggleBookmark = (item) => {
    if (!item || (typeof item.id !== 'string' && typeof item.id !== 'number')) return;
    const itemId = item.id;
    const exists = bookmarksRef.current.some((bookmark) => bookmark.id === itemId);
    const updated = exists
      ? bookmarksRef.current.filter((bookmark) => bookmark.id !== itemId)
      : [
          ...bookmarksRef.current,
          {
            id: itemId,
            name: item.name || item.title,
            poster: item.poster,
            rating: item.rating || 'N/A',
            year: item.year || '',
            type: item.type || 'movie'
          }
        ];
    bookmarksRef.current = updated;
    setBookmarks(updated);
    try {
      localStorage.setItem('streamhub_bookmarks', JSON.stringify(updated));
      setBookmarkStorageError('');
    } catch (error) {
      console.error('Kaydedilenler saklanamadı:', error);
      setBookmarkStorageError('Kaydedilenler bu tarayıcıda saklanamadı.');
    }
  };
  useEffect(() => {
    return subscribeDownloads((downloads) => {
      setActiveDownloadsCount(downloads.length);
    });
  }, []);

  return (
    <div className="flex flex-col md:flex-row h-screen w-full bg-bg text-white overflow-hidden relative">
      
      {/* MOBİL ÜST BAR */}
      <header className="md:hidden flex items-center justify-between p-3.5 bg-card/90 backdrop-blur-md border-b border-border sticky top-0 z-40 shrink-0">
        <button 
          onClick={() => setIsCollapsed(false)}
          className="flex items-center gap-3 text-left active:scale-95 transition-transform cursor-pointer"
        >
          <div className="w-9 h-9 bg-accent/20 border border-accent/40 rounded-xl flex items-center justify-center text-accent shrink-0">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-extrabold text-sm tracking-wide text-white leading-none">STREAMER</h1>
            <p className="text-[10px] text-muted font-mono mt-0.5 uppercase tracking-wider">{activeTab}</p>
          </div>
        </button>

      </header>

      {/* SIDEBAR */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          setSelectedMedia(null);
        }}
        activeDownloadsCount={activeDownloadsCount}
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
      />

      {/* ANA İÇERİK ALANI VE CHROME TARZI ÜST ARAMA BARI */}
      <main 
        ref={mainContentRef}
        onScroll={handleScroll}
        className="flex-1 flex flex-col p-4 md:p-8 w-full max-w-none min-w-0 h-full overflow-y-auto relative"
      >
        
        {/* CHROME TARZI ÜST ARAMA BARI */}
        <div className="w-full mb-8 flex justify-center">
          <div className="relative w-full max-w-2xl">
            <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const query = e.target.value;
                setSearchQuery(query);
                if (!query.trim()) {
                  setSearchResults([]);
                  setSearchLoading(false);
                }
              }}
              placeholder="Film veya dizi arayın..."
              className="w-full bg-card/80 backdrop-blur-xl border border-border rounded-2xl py-3 pl-11 pr-10 text-xs text-white placeholder-muted outline-none focus:border-accent shadow-lg transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchLoading(false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* EĞER ARAMA YAPILIYORSA SONUÇLARI GÖSTER, YOKSA AKTİF SEKMEYİ GÖSTER */}
        {isSearching ? (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-extrabold text-sm text-white">Arama Sonuçları: "{searchQuery}"</h3>
              <span className="text-xs text-muted font-mono">({searchResults.length})</span>
            </div>

            {searchLoading ? (
              <div className="text-center py-20 flex flex-col items-center gap-3 text-muted">
                <Loader2 className="w-7 h-7 animate-spin text-accent" />
                <span className="text-xs">Sonuçlar getiriliyor...</span>
              </div>
            ) : searchResults.length === 0 ? (
              <div className="text-center py-16 text-muted text-xs">Hiçbir sonuç bulunamadı.</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
                {searchResults.map((item, idx) => (
                  <MediaCard
                    key={`${item.id}-${idx}`}
                    item={item}
                    onSelect={setSelectedMedia}
                    isBookmarked={bookmarks?.some((b) => b.id === item.id)}
                    onToggleBookmark={handleToggleBookmark}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className={activeTab === 'home' ? 'block' : 'hidden'}>
              <Home
                onSelectMedia={setSelectedMedia}
                bookmarks={bookmarks}
                onToggleBookmark={handleToggleBookmark}
              />
            </div>

            <div className={activeTab === 'discover' ? 'block' : 'hidden'}>
              <Discover
                onSelectMedia={setSelectedMedia}
                bookmarks={bookmarks}
                onToggleBookmark={handleToggleBookmark}
              />
            </div>

            <div className={activeTab === 'downloads' ? 'block' : 'hidden'}>
              <Downloads
                onPlayTorrent={(torrentItem) => {
                  setSelectedMedia({
                    id: torrentItem.infoHash,
                    name: torrentItem.title,
                    poster: torrentItem.poster,
                    type: 'movie',
                    directStreamHash: torrentItem.infoHash,
                    directStreamFileIdx: torrentItem.fileIdx,
                    subtitleUrl:
                      torrentItem.subtitleLocalUrl || torrentItem.subtitleUrl || ''
                  });
                }}
              />
            </div>

            <div className={activeTab === 'library' ? 'block' : 'hidden'}>
              <Library
                onSelectMedia={setSelectedMedia}
                bookmarks={bookmarks}
                onToggleBookmark={handleToggleBookmark}
              />
            </div>

            <div className={activeTab === 'bookmarks' ? 'block' : 'hidden'}>
              <Bookmarks
                bookmarks={bookmarks}
                onSelectMedia={setSelectedMedia}
                onToggleBookmark={handleToggleBookmark}
                onBrowse={() => setActiveTab('discover')}
                storageError={bookmarkStorageError}
              />
            </div>

            <div className={activeTab === 'history' ? 'block' : 'hidden'}>
              <div className="text-muted text-sm">İzleme geçmişi henüz boş.</div>
            </div>

            <div className={activeTab === 'addons' ? 'block' : 'hidden'}>
              <Addons />
            </div>
          </>
        )}

        {/* SAĞ ALT KÖŞEYE SABİTLENMİŞ "YUKARI ÇIK" BUTONU */}
        {showScrollTop && (
          <button
            onClick={scrollToTop}
            className="fixed bottom-6 right-6 z-50 p-3 bg-accent hover:bg-accent-hover text-white rounded-2xl shadow-xl shadow-accent/40 backdrop-blur-md transition-all duration-300 animate-fadeIn cursor-pointer hover:scale-110 active:scale-95 border border-white/20"
            title="En üste dön"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        )}
      </main>

      {/* MEDYA DETAY MODAL KATMANI */}
      {selectedMedia && (
        <div className="fixed inset-0 z-[100] bg-bg/95 backdrop-blur-md overflow-y-auto p-4 md:p-10 animate-fadeIn">
          <div className="max-w-7xl mx-auto min-h-full flex flex-col justify-start">
            <MediaDetails
              key={`${selectedMedia.id}-${selectedMedia.directStreamHash || selectedMedia.directStreamUrl || ''}`}
              mediaId={selectedMedia.id}
              mediaType={selectedMedia.type || 'movie'}
              directStreamHash={selectedMedia.directStreamHash}
              directStreamFileIdx={selectedMedia.directStreamFileIdx}
              directStreamUrl={selectedMedia.directStreamUrl}
              initialTitle={selectedMedia.name}
              initialPoster={selectedMedia.poster}
              initialSubtitleUrl={
                selectedMedia.subtitleUrl || ''
              }
              onBack={() => setSelectedMedia(null)}
              bookmarks={bookmarks}
              onToggleBookmark={handleToggleBookmark}
            />
          </div>
        </div>
      )}

    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainLayout />} />
        <Route path="/remote" element={<RemoteScreen />} />
        <Route path="/tv" element={<MainLayout />} />
        <Route path="*" element={<MainLayout />} />
      </Routes>
    </BrowserRouter>
  );
}