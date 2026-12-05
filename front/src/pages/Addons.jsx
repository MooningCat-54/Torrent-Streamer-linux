import {
  Blocks,
  Link,
  Plus,
  Trash2
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getStremioAddons,
  installStremioAddon,
  removeStremioAddon
} from '../services/api';

export default function Addons() {
  const [addons, setAddons] = useState([]);
  const [manifestUrl, setManifestUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const [installResult, setInstallResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAddons();
  }, []);

  async function fetchAddons() {
    setLoading(true);
    try {
      const res = await getStremioAddons();
      if (res.data && res.data.success) {
        setAddons(res.data.addons);
        setError('');
      } else {
        throw new Error(res.data?.error || 'Eklenti listesi alınamadı.');
      }
    } catch (error) {
      console.error('Eklentiler çekilemedi:', error);
      setError(error.response?.data?.detail || error.message);
    } finally {
      setLoading(false);
    }
  }

  const handleInstall = async () => {
    if (!manifestUrl.trim()) return;
    setInstalling(true);
    setError('');
    setInstallResult(null);
    try {
      const res = await installStremioAddon(manifestUrl);
      if (res.data && res.data.success) {
        setInstallResult({
          name: res.data.addon.name,
          ...res.data.verification
        });
        setManifestUrl('');
        await fetchAddons();
      } else {
        throw new Error(res.data?.error || 'Eklenti kurulamadı.');
      }
    } catch (error) {
      console.error('Eklenti kurulamadı:', error);
      setError(error.response?.data?.detail || error.message);
    } finally {
      setInstalling(false);
    }
  };

  const handleRemove = async (addon) => {
    if (!window.confirm(`"${addon.name}" eklentisini kaldırmak istiyor musunuz?`)) {
      return;
    }
    setRemovingId(addon.id);
    setError('');
    try {
      await removeStremioAddon(addon.id);
      setAddons((current) => current.filter((item) => item.id !== addon.id));
    } catch (removeError) {
      setError(
        removeError.response?.data?.detail
        || removeError.response?.data?.error
        || removeError.message
      );
    } finally {
      setRemovingId('');
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn pb-12 max-w-5xl">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-accent/20 border border-accent/40 rounded-xl flex items-center justify-center text-accent">
          <Blocks className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-xl font-black text-white tracking-tight">Stremio Eklentileri (Addons)</h2>
          <p className="text-xs text-muted font-medium mt-0.5">
            Eklenti eklenirken desteklediği içerik ve yayın işlevleri otomatik kontrol edilir.
          </p>
        </div>
      </div>

      {/* YENİ EKLENTİ EKLEME BÖLÜMÜ */}
      <div className="bg-card/60 backdrop-blur-xl border border-white/10 p-6 rounded-3xl shadow-xl">
        <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
          <Plus className="w-4 h-4 text-accent" />
          Manifest URL ile Eklenti Kur
        </h3>
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Link className="w-4 h-4 text-muted absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manifestUrl}
              onChange={(e) => setManifestUrl(e.target.value)}
              placeholder="stremio://.../manifest.json veya https://.../manifest.json"
              className="w-full bg-bg/80 border border-white/10 rounded-2xl py-3.5 pl-11 pr-4 text-sm text-white placeholder-muted focus:border-accent outline-none transition-colors"
            />
          </div>
          <button
            onClick={handleInstall}
            disabled={installing || !manifestUrl.trim()}
            className="bg-accent hover:bg-accent-hover text-white px-8 py-3.5 rounded-2xl text-sm font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {installing ? 'Kuruluyor...' : 'Eklentiyi Kur'}
          </button>
        </div>
        {error && (
          <div className="mt-4 bg-red-500/10 border border-red-500/30 p-3 rounded-xl text-sm text-red-300">
            {error}
          </div>
        )}
        {installResult && (
          <div
            className={`mt-4 rounded-xl border p-3 text-sm ${
              installResult.status === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : ['partial', 'no_results', 'unsupported'].includes(installResult.status)
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                  : 'border-red-500/30 bg-red-500/10 text-red-200'
            }`}
          >
            <p className="font-bold">
              {installResult.name} eklendi: {installResult.message}
            </p>
            {installResult.checks?.map((check) => (
              <p key={check.name} className="mt-1 opacity-80">
                {check.name}: {check.message}
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h3 className="text-sm font-bold text-white pl-1">Kurulu Eklentileriniz ({addons.length})</h3>
        
        {loading ? (
          <div className="text-muted text-sm animate-pulse pl-1">Eklentiler yükleniyor...</div>
        ) : addons.length === 0 ? (
          <div className="bg-card border border-white/10 p-8 rounded-2xl text-center text-muted text-sm">
            Henüz hiç eklenti kurulu değil.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {addons.map((addon) => (
              <div key={addon.id} className="bg-card/60 backdrop-blur-sm border border-white/10 p-5 rounded-2xl hover:border-accent/40 transition-colors flex flex-col justify-between space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="font-bold text-white text-sm line-clamp-1" title={addon.name}>{addon.name}</h4>
                    <p className="text-[10px] text-muted font-mono mt-1">{addon.version || '1.0.0'}</p>
                  </div>
                  <span className="rounded-full bg-white/5 px-2 py-1 text-[10px] text-muted">
                    Kurulu
                  </span>
                </div>

                <p className="text-[11px] text-gray-400 line-clamp-3">
                  {addon.description || 'Açıklama bulunmuyor.'}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/5">
                  {addon.resources?.map((res, i) => (
                    <span key={i} className="bg-white/5 text-gray-300 text-[9px] font-bold px-2 py-0.5 rounded-md uppercase">
                      {typeof res === 'string' ? res : res.name}
                    </span>
                  ))}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => handleRemove(addon)}
                    disabled={removingId === addon.id}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300 transition-colors hover:bg-red-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    title={`${addon.name} eklentisini kaldır`}
                  >
                    <Trash2 className="w-4 h-4" />
                    {removingId === addon.id ? 'Kaldırılıyor...' : 'Eklentiyi kaldır'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}