import { Folder, HardDrive, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import MediaCard from '../components/MediaCard';
import { getLibraryFiles } from '../services/api';

export default function Library({ onSelectMedia, bookmarks, onToggleBookmark }) {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLibraryFiles();
  }, []);

  async function fetchLibraryFiles() {
    setLoading(true);
    try {
      const res = await getLibraryFiles();
      if (res.data.success) {
        setFiles(res.data.files);
      }
    } catch (e) {
      console.error('Kütüphane taranamadı:', e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center border-b border-white/10 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Folder className="w-5 h-5 text-accent" />
            <span>Kütüphane (Yerel Disk Medyaları)</span>
          </h2>
          <p className="text-xs text-muted mt-1">
            <code className="bg-card border border-border px-1.5 py-0.5 rounded text-accent">downloads/</code> klasöründeki yerel dosyalar.
          </p>
        </div>

        <button
          onClick={fetchLibraryFiles}
          className="bg-card border border-border hover:border-accent text-white px-3.5 py-2 rounded-xl text-xs flex items-center gap-2 transition-all cursor-pointer font-bold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-accent' : ''}`} />
          <span>Yenile</span>
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-muted animate-pulse">
          Diskteki medya dosyaları taranıyor...
        </div>
      ) : files.length === 0 ? (
        <div className="bg-card border border-border p-12 rounded-2xl text-center space-y-3">
          <HardDrive className="w-10 h-10 text-muted mx-auto" />
          <p className="text-sm font-semibold text-white">İndirilenler klasöründe oynatılabilir medya dosyası bulunamadı.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
          {files.map((file, idx) => {
            const mediaItem = {
              id: file.relativePath,
              name: file.fileName,
              poster: '', // Yerel dosya olduğu için afiş yok, varsayılan gösterilecek
              rating: `${file.sizeMB} MB`,
              year: 'Yerel',
              type: 'movie',
              localPath: `/media-stream/${file.relativePath}`,
              directStreamHash: null
            };

            return (
              <MediaCard
                key={idx}
                item={mediaItem}
                onSelect={(item) => {
                  if (onSelectMedia) {
                    onSelectMedia({
                      ...item,
                      localPath: item.localPath
                    });
                  }
                }}
                isBookmarked={bookmarks?.some((b) => b.id === mediaItem.id)}
                onToggleBookmark={onToggleBookmark}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}