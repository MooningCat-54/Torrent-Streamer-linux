import { AlertCircle, Film, Loader2, Search as SearchIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import MediaCard from '../components/MediaCard';
import { searchStremioMedia } from '../services/api';

export default function Search({ onSelectMedia, bookmarks, onToggleBookmark }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('movie');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!query.trim()) return undefined;

    let cancelled = false;
    const delayDebounceFn = setTimeout(async () => {
      setLoading(true);
      setHasSearched(true);
      try {
        const res = await searchStremioMedia(type, query);
        if (!cancelled && res.data?.success) {
          setResults(res.data.results || []);
        }
      } catch (e) {
        if (!cancelled) console.error('Arama hatası:', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 400); // 400ms debounce (her tuşa bastığında hemen istek atıp yormasın diye)

    return () => {
      cancelled = true;
      clearTimeout(delayDebounceFn);
    };
  }, [query, type]);

  return (
    <div className="space-y-6 pb-12">
      {/* Arama Input ve Filtre Barı */}
      <div className="bg-card/80 backdrop-blur-xl border border-border p-4 rounded-3xl shadow-xl flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative flex-1 w-full">
          <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              const nextQuery = e.target.value;
              setQuery(nextQuery);
              if (!nextQuery.trim()) {
                setResults([]);
                setHasSearched(false);
                setLoading(false);
              }
            }}
            placeholder="Film, dizi veya anime ara (Stremio eklentileri taranır)..."
            className="w-full bg-bg border border-border rounded-2xl py-3.5 pl-12 pr-4 text-sm text-white placeholder-muted outline-none focus:border-accent transition-colors"
            autoFocus
          />
        </div>

        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="bg-bg border border-border text-white text-xs font-semibold rounded-2xl px-4 py-3.5 outline-none focus:border-accent cursor-pointer w-full sm:w-auto"
        >
          <option value="movie">Filmler</option>
          <option value="series">Diziler</option>
          <option value="anime">Animeler</option>
        </select>
      </div>

      {/* Sonuçlar */}
      {loading ? (
        <div className="text-center py-20 flex flex-col items-center gap-3 text-muted">
          <Loader2 className="w-8 h-8 animate-spin text-accent" />
          <span className="text-sm">Eklentiler taranıyor...</span>
        </div>
      ) : results.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
          {results.map((item, idx) => (
            <MediaCard
              key={`${item.id}-${idx}`}
              item={item}
              onSelect={onSelectMedia}
              isBookmarked={bookmarks?.some((b) => b.id === item.id)}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      ) : hasSearched ? (
        <div className="bg-card border border-border p-12 rounded-3xl text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-muted mx-auto" />
          <p className="text-sm font-semibold text-white">Hiçbir sonuç bulunamadı.</p>
          <p className="text-xs text-muted">Farklı anahtar kelimeler deneyebilir veya arama türünü değiştirebilirsiniz.</p>
        </div>
      ) : (
        <div className="bg-card/40 border border-border/50 p-16 rounded-3xl text-center space-y-3">
          <Film className="w-12 h-12 text-muted/50 mx-auto" />
          <p className="text-sm font-semibold text-gray-300">Aramak istediğiniz içeriğin adını yazın.</p>
        </div>
      )}
    </div>
  );
}