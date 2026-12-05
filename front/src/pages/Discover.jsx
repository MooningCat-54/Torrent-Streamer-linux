import { AlertCircle, Filter, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import MediaCard from '../components/MediaCard';
import { getStremioAddons, getStremioCatalog } from '../services/api';

export default function Discover({ onSelectMedia, bookmarks, onToggleBookmark }) {
  const [addons, setAddons] = useState([]);
  const [selectedAddonId, setSelectedAddonId] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [selectedCatalogId, setSelectedCatalogId] = useState('');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [skip, setSkip] = useState(0);
  const [addonError, setAddonError] = useState('');
  const [catalogError, setCatalogError] = useState('');

  const observerTarget = useRef(null);
  const catalogRequestId = useRef(0);
  const itemsRef = useRef(items);

  const fetchCatalogItems = useCallback(async (addonId, type, catalogId, skipVal, isInitial) => {
    const requestId = ++catalogRequestId.current;
    if (isInitial) setLoading(true);
    else setLoadingMore(true);
    setCatalogError('');

    try {
      const res = await getStremioCatalog(addonId, type, catalogId, skipVal);
      if (requestId !== catalogRequestId.current) return;
      if (res.data && res.data.success) {
        if (!Array.isArray(res.data.items)) {
          throw new Error('Katalog yanıtı geçersiz içerik listesi döndürdü.');
        }
        const incomingItems = res.data.items;
        if (incomingItems.length === 0) {
          setHasMore(false);
          return;
        }

        const existingIds = new Set(itemsRef.current.map((item) => item.id));
        const pageIds = new Set();
        const uniqueIncoming = incomingItems.filter((item) => {
          if (!item?.id || existingIds.has(item.id) || pageIds.has(item.id)) return false;
          pageIds.add(item.id);
          return true;
        });
        if (!isInitial && uniqueIncoming.length === 0) setHasMore(false);
        const nextItems = isInitial
          ? uniqueIncoming
          : [...itemsRef.current, ...uniqueIncoming];
        itemsRef.current = nextItems;
        setItems(nextItems);
      } else {
        throw new Error(res.data?.error || 'Katalog içerikleri alınamadı.');
      }
    } catch (error) {
      if (requestId === catalogRequestId.current) {
        setCatalogError(error.response?.data?.detail || error.message);
        setHasMore(false);
      }
    } finally {
      if (requestId === catalogRequestId.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  const loadAddons = useCallback(async () => {
    setLoading(true);
    setAddonError('');
    try {
      const res = await getStremioAddons();
      if (res.data && res.data.success) {
        if (!Array.isArray(res.data.addons)) {
          throw new Error('Eklenti listesi sunucudan beklenen biçimde alınamadı.');
        }
        const catalogAddons = res.data.addons.filter((addon) => (
          addon.catalogs && addon.catalogs.length > 0
        ));
        setAddons(catalogAddons);
        const firstAddon = catalogAddons[0];
        if (firstAddon) {
          setSelectedAddonId(firstAddon.id);
          setSelectedType(firstAddon.catalogs[0].type);
          setSelectedCatalogId(firstAddon.catalogs[0].id);
        }
      } else {
        throw new Error(res.data?.error || 'Katalog eklentileri alınamadı.');
      }
    } catch (error) {
      setAddonError(error.response?.data?.detail || error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    const timer = setTimeout(loadAddons, 0);
    return () => clearTimeout(timer);
  }, [loadAddons]);

  const activeAddon = addons.find(a => a.id === selectedAddonId) || addons[0];
  const availableTypes = activeAddon ? [...new Set(activeAddon.catalogs.map(c => c.type))] : [];
  const availableCatalogs = activeAddon ? activeAddon.catalogs.filter(c => c.type === selectedType) : [];

  useEffect(() => {
    if (selectedAddonId && selectedType && selectedCatalogId) {
      const timer = setTimeout(() => {
        fetchCatalogItems(selectedAddonId, selectedType, selectedCatalogId, 0, true);
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [selectedAddonId, selectedType, selectedCatalogId, fetchCatalogItems]);

  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !loadingMore) {
          setSkip((prev) => prev + 20); // Stremio sayfalaması genelde 20 veya 50'şer atlar
        }
      },
      { rootMargin: '250px', threshold: 0.1 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore]);

  useEffect(() => {
    if (skip > 0 && selectedAddonId && selectedType && selectedCatalogId) {
      const timer = setTimeout(() => {
        fetchCatalogItems(selectedAddonId, selectedType, selectedCatalogId, skip, false);
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [skip, selectedAddonId, selectedType, selectedCatalogId, fetchCatalogItems]);

  if (addons.length === 0 && !loading) {
    return (
      <div className="text-center py-32 space-y-4">
        <AlertCircle className="w-12 h-12 text-muted mx-auto" />
        <h2 className="text-xl font-bold text-white">
          {addonError ? 'Kataloglar yüklenemedi' : 'Katalog Eklentisi Yok'}
        </h2>
        <p className="text-muted text-sm">
          {addonError
            ? addonError
            : 'Keşfet sayfasını kullanmak için Eklentiler menüsünden bir katalog kurmalısınız.'}
        </p>
        {addonError ? (
          <button
            type="button"
            onClick={loadAddons}
            className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-xl text-sm font-bold"
          >
            <RefreshCw className="w-4 h-4" />
            Yeniden dene
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12 relative">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border border-border p-4 rounded-2xl shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-1.5 h-6 bg-accent rounded-full" />
          <h2 className="font-extrabold text-white text-lg tracking-tight">Keşfet</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-muted font-medium">
            <Filter className="w-4 h-4 text-accent" />
            <span>Filtrele:</span>
          </div>

          <select
            value={selectedAddonId}
            onChange={(e) => {
              const val = e.target.value;
              catalogRequestId.current += 1;
              setCatalogError('');
              setSelectedAddonId(val);
              itemsRef.current = [];
              setItems([]);
              setSkip(0);
              setHasMore(true);
              const addon = addons.find(a => a.id === val);
              if (addon && addon.catalogs && addon.catalogs.length > 0) {
                setSelectedType(addon.catalogs[0].type);
                setSelectedCatalogId(addon.catalogs[0].id);
              }
            }}
            className="bg-bg border border-border text-white text-xs font-semibold rounded-xl px-3.5 py-2.5 outline-none focus:border-accent"
          >
            {addons.map((a) => (
              <option key={a.id} value={a.id}>
                {a?.manifest?.name || a?.name || 'Eklenti'}
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => {
              catalogRequestId.current += 1;
              setCatalogError('');
              setSelectedType(e.target.value);
              itemsRef.current = [];
              setItems([]);
              setSkip(0);
              setHasMore(true);
              const c = activeAddon?.catalogs?.find(cat => cat.type === e.target.value)?.id || '';
              setSelectedCatalogId(c);
            }}
            className="bg-bg border border-border text-white text-xs font-semibold rounded-xl px-3.5 py-2.5 outline-none focus:border-accent capitalize"
          >
            {availableTypes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>

          <select
            value={selectedCatalogId}
            onChange={(e) => {
              catalogRequestId.current += 1;
              setCatalogError('');
              setSelectedCatalogId(e.target.value);
              itemsRef.current = [];
              setItems([]);
              setSkip(0);
              setHasMore(true);
            }}
            className="bg-bg border border-border text-white text-xs font-semibold rounded-xl px-3.5 py-2.5 outline-none focus:border-accent"
          >
            {availableCatalogs.map((c, i) => (
              <option key={`${c?.id || i}-${i}`} value={c?.id}>
                {c?.name || c?.id || 'Katalog'}
              </option>
            ))}
          </select>
        </div>
      </div>

      {catalogError ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-red-500/10 border border-red-500/30 p-4 rounded-xl text-sm text-red-300">
          <span>Katalog yüklenemedi: {catalogError}</span>
          <button
            type="button"
            onClick={() => {
              setHasMore(true);
              fetchCatalogItems(
                selectedAddonId,
                selectedType,
                selectedCatalogId,
                skip,
                skip === 0
              );
            }}
            className="inline-flex items-center gap-2 text-white hover:text-accent font-bold"
          >
            <RefreshCw className="w-4 h-4" />
            Yeniden dene
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5 animate-pulse">
          {[...Array(12)].map((_, i) => <div key={i} className="aspect-[2/3] bg-card border border-border rounded-2xl"></div>)}
        </div>
      ) : catalogError && items.length === 0 ? null : items.length === 0 ? (
        <div className="bg-card border border-border p-12 rounded-2xl text-center text-muted text-xs font-medium">Bu kategoride içerik bulunamadı.</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
          {items.map((item, idx) => (
            <MediaCard
              key={`${item.id}-${idx}`}
              item={item}
              onSelect={onSelectMedia}
              isBookmarked={bookmarks?.some((b) => b.id === item.id)}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      )}

      <div ref={observerTarget} className="h-16 w-full flex items-center justify-center">
        {loadingMore && (
          <div className="flex items-center gap-2 text-accent text-xs font-bold">
            <Loader2 className="w-5 h-5 animate-spin" /><span>Yükleniyor...</span>
          </div>
        )}
      </div>
    </div>
  );
}