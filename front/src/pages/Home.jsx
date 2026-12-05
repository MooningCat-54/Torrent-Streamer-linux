import { Film, MonitorPlay } from 'lucide-react';
import { useEffect, useState } from 'react';
import MediaCard from '../components/MediaCard';
import { getStremioAddons, getStremioCatalog } from '../services/api';

// Alt bileşen: Her bir katalog satırını çizer
const CatalogRow = ({ addon, catalog, onSelectMedia, bookmarks, onToggleBookmark }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        const res = await getStremioCatalog(addon.id, catalog.type, catalog.id);
        if (res.data && res.data.success) {
          setItems(res.data.items || []);
        }
      } catch (e) {
        console.error(`${catalog.name} yüklenemedi:`, e);
      } finally {
        setLoading(false);
      }
    };
    fetchCatalog();
  }, [addon.id, addon.name, catalog.name, catalog.type, catalog.id]);

  if (loading) {
    return (
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-white pl-1">{catalog.name || `${catalog.type} (${addon.name})`}</h3>
        <div className="flex gap-4 overflow-hidden">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="w-36 md:w-44 h-52 md:h-64 bg-white/5 rounded-2xl animate-pulse flex-shrink-0" />
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 pl-1">
        {catalog.type === 'movie' ? <Film className="w-4 h-4 text-accent" /> : <MonitorPlay className="w-4 h-4 text-accent" />}
        <h3 className="text-sm font-bold text-white">
          {catalog.name || (catalog.type === 'movie' ? 'Filmler' : 'Diziler')}
          <span className="text-[10px] text-muted ml-2 font-normal bg-white/5 px-2 py-0.5 rounded-full">{addon.name}</span>
        </h3>
      </div>

      {/* Yatay Kaydırma Alanı - Hover taşmalarını engellemek için p-4 ve isolate eklendi */}
      <div className="flex gap-4 overflow-x-auto pb-6 pt-2 px-1 scrollbar-hide snap-x isolate">
        {items.map((item) => (
          <div key={item.id} className="w-36 md:w-44 flex-shrink-0 snap-start">
            <MediaCard
              item={item}
              onSelect={onSelectMedia}
              isBookmarked={bookmarks?.some((b) => b.id === item.id)}
              onToggleBookmark={onToggleBookmark}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

export default function Home({ onSelectMedia, bookmarks, onToggleBookmark }) {
  const [addons, setAddons] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAddons = async () => {
      try {
        const res = await getStremioAddons();
        if (res.data && res.data.success) {
          const catalogAddons = res.data.addons.filter(addon => 
            addon.catalogs && addon.catalogs.length > 0
          );
          setAddons(catalogAddons);
        }
      } catch (e) {
        console.error('Eklentiler çekilemedi:', e);
      } finally {
        setLoading(false);
      }
    };

    fetchAddons();
  }, []);

  if (loading) {
    return <div className="text-center py-20 text-muted animate-pulse">Eklenti katalogları yükleniyor...</div>;
  }

  if (addons.length === 0) {
    return (
      <div className="text-center py-20">
        <h2 className="text-xl font-bold text-white">Hiç Katalog Eklentisi Yok</h2>
        <p className="text-sm text-muted mt-2">İçerikleri görmek için Cinemeta veya benzeri bir katalog eklentisi kurmalısınız.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fadeIn pb-10">
      {addons.map(addon => (
        <div key={addon.id} className="space-y-8">
          {addon.catalogs.map((catalog, idx) => (
            <CatalogRow 
              key={`${addon.id}-${idx}`} 
              addon={addon} 
              catalog={catalog} 
              onSelectMedia={onSelectMedia}
              bookmarks={bookmarks}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      ))}
    </div>
  );
}