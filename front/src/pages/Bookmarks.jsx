import MediaCard from '../components/MediaCard';
import { Bookmark, Compass } from 'lucide-react';

export default function Bookmarks({
  bookmarks = [],
  onSelectMedia,
  onToggleBookmark,
  onBrowse,
  storageError = ''
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
          <div className="p-2 bg-accent/20 border border-accent/40 rounded-xl text-accent">
            <Bookmark className="w-5 h-5 fill-accent" />
          </div>
          <span>Kaydedilenler / İzleme Listesi</span>
        </h2>
        <span className="text-xs text-muted font-mono bg-card px-3 py-1 border border-border rounded-xl">
          {bookmarks.length} İçerik
        </span>
      </div>

      {storageError && (
        <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-xl text-sm text-red-300">
          {storageError}
        </div>
      )}

      {bookmarks.length === 0 ? (
        <div className="bg-card/40 border border-white/5 p-12 rounded-3xl text-center space-y-3">
          <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center mx-auto text-muted">
            <Bookmark className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-white">Henüz kaydedilmiş bir film veya dizi yok.</p>
          <p className="text-xs text-muted max-w-sm mx-auto">
            İçerik kartlarının üzerindeki yer işareti (kaydet) butonuna tıklayarak izleme listenize ekleyebilirsiniz.
          </p>
          <button
            type="button"
            onClick={onBrowse}
            className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-xl text-sm font-bold transition-colors"
          >
            <Compass className="w-4 h-4" />
            Keşfet'e git
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
          {bookmarks.map((item, idx) => (
            <MediaCard
              key={item.id || idx}
              item={item}
              onSelect={onSelectMedia}
              isBookmarked={true}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      )}
    </div>
  );
}