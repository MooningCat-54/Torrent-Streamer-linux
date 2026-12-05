import { Star, Bookmark } from 'lucide-react';

export default function MediaCard({ item, onSelect, isBookmarked, onToggleBookmark }) {
  return (
    <div 
      onClick={() => onSelect(item)}
      className="group relative bg-[#12151e] border border-white/5 hover:border-accent/80 rounded-2xl overflow-hidden cursor-pointer transition-all duration-300 hover:-translate-y-2 hover:shadow-glow hover:z-20 flex flex-col justify-between gpu-layer shadow-lg"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#181c2b]">
        <img 
          src={item.poster || 'https://placehold.co/300x450/11141d/9ca3af?text=Gorsel+Yok'} 
          alt={item.name} 
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-[#08090d] via-transparent to-transparent opacity-80" />

        {/* Puan Rozeti */}
        <div className="absolute top-2.5 left-2.5 bg-black/80 px-2 py-0.5 rounded-lg border border-yellow-500/20 flex items-center gap-1 text-xs font-bold text-yellow-400">
          <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
          <span>{item.rating || 'N/A'}</span>
        </div>

        {/* Kaydet Butonu */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (onToggleBookmark) {
              onToggleBookmark(item);
            }
          }}
          className={`absolute top-2.5 right-2.5 z-30 p-2 rounded-xl border transition-all cursor-pointer backdrop-blur-md ${
            isBookmarked 
              ? 'bg-accent text-white border-accent shadow-lg shadow-accent/40 scale-105' 
              : 'bg-black/70 text-gray-200 border-white/20 hover:text-white hover:bg-black'
          }`}
          title={isBookmarked ? 'Kaydedilenlerden Çıkar' : 'Listeye Kaydet'}
        >
          <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-white' : ''}`} />
        </button>

        {/* Tür Rozeti */}
        <div className="absolute bottom-2.5 left-2.5 bg-accent/20 px-2 py-0.5 rounded-md text-[9px] font-bold text-accent uppercase tracking-widest border border-accent/30">
          {item.type === 'series' ? 'Dizi' : item.type === 'anime' ? 'Anime' : 'Film'}
        </div>
      </div>

      <div className="p-3 bg-[#12151e]">
        <h4 className="font-bold text-xs text-white truncate group-hover:text-accent transition-colors" title={item.name}>
          {item.name}
        </h4>
        <div className="flex items-center justify-between text-[11px] text-gray-400 mt-1 font-medium">
          <span>{item.year || 'Mevcut'}</span>
          <span className="text-[10px] text-gray-400 bg-white/5 px-1.5 py-0.5 rounded border border-white/5">
            {item.addonName || 'IMDb'}
          </span>
        </div>
      </div>
    </div>
  );
}