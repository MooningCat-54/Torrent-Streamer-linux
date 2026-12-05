import { 
  Compass, 
  Home as HomeIcon, 
  Folder, 
  Download, 
  Package, 
  Film, 
  Bookmark, 
  History,
  ChevronLeft,
  X
} from 'lucide-react';

export default function Sidebar({ activeTab, setActiveTab, activeDownloadsCount, isCollapsed, setIsCollapsed }) {
  const menuItems = [
    { id: 'home', label: 'Ana Sayfa', icon: HomeIcon },
    { id: 'discover', label: 'Keşfet', icon: Compass },
    { 
      id: 'downloads', 
      label: 'İndirilenler', 
      icon: Download, 
      badge: activeDownloadsCount > 0 ? activeDownloadsCount : null 
    },
    { id: 'library', label: 'Kütüphane', icon: Folder },
    { id: 'bookmarks', label: 'Kaydedilenler', icon: Bookmark },
    { id: 'history', label: 'Geçmiş', icon: History },
  ];

  return (
    <>
      {/* MOBIL İÇİN ARKA PLAN KARARTMA (Sadece mobil menü açıkken) */}
      {!isCollapsed && (
        <div 
          onClick={() => setIsCollapsed(true)} 
          className="md:hidden fixed inset-0 bg-black/80 backdrop-blur-sm z-50 transition-opacity animate-fadeIn"
        />
      )}

      {/* SIDEBAR CONTAINER */}
      <aside 
        className={`
          /* MOBİL STİL: Ekranın üzerine açılan tam boy çekmece */
          fixed md:relative top-0 bottom-0 left-0 z-[60] md:z-50
          h-full bg-card border-r border-border flex flex-col justify-between p-4
          transition-all duration-300 ease-in-out select-none shadow-xl
          ${isCollapsed ? '-translate-x-full md:translate-x-0 md:w-20' : 'translate-x-0 w-64 md:w-64'}
        `}
      >
        <div className="space-y-8">
          {/* LOGO VE BAŞLIK */}
          <div className="flex items-center justify-between pt-1">
            <div 
              onClick={() => setIsCollapsed(!isCollapsed)}
              title={isCollapsed ? 'Genişlet' : 'Daralt'}
              className="flex items-center gap-3 cursor-pointer group select-none min-w-0"
            >
              <div className="w-9 h-9 bg-accent/20 border border-accent/40 rounded-xl flex items-center justify-center text-accent group-hover:scale-105 transition-transform shrink-0">
                <Film className="w-5 h-5" />
              </div>
              
              {/* PC Masaüstünde açıkken veya Mobilde açıkken başlık görünür */}
              {!isCollapsed && (
                <div className="flex-1 overflow-hidden transition-all min-w-0">
                  <h1 className="font-extrabold text-sm tracking-wide text-white truncate">STREAMER</h1>
                  <p className="text-[10px] text-muted -mt-1 font-mono truncate">TORRENT ENGINE</p>
                </div>
              )}
            </div>

            {/* PC Ok Butonu */}
            {!isCollapsed && (
              <button 
                onClick={() => setIsCollapsed(true)}
                className="hidden md:block text-muted hover:text-white transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            {/* Mobil KapatButonu */}
            <button 
              onClick={() => setIsCollapsed(true)}
              className="md:hidden p-1.5 text-muted hover:text-white bg-bg/60 rounded-lg border border-white/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* MENÜ LİSTESİ */}
          <nav className="space-y-1.5">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    if (window.innerWidth < 768) setIsCollapsed(true); // Mobilde tıklandığında menüyü kapat
                  }}
                  className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isCollapsed ? 'md:justify-center md:px-0' : ''
                  } ${
                    isActive
                      ? 'bg-accent text-white shadow-lg shadow-accent/25 font-bold'
                      : 'text-muted hover:text-white hover:bg-bg'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {!isCollapsed && (
                    <span className="truncate flex-1 text-left">{item.label}</span>
                  )}
                  {!isCollapsed && item.badge && (
                    <span className="bg-white/20 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* ALT EKLENTİLER (ADDONS) BUTONU */}
        <div className="pt-4 border-t border-border">
          <button
            onClick={() => {
              setActiveTab('addons');
              if (window.innerWidth < 768) setIsCollapsed(true);
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-xs font-semibold transition-all border cursor-pointer ${
              isCollapsed ? 'md:justify-center md:px-0' : ''
            } ${
              activeTab === 'addons'
                ? 'bg-accent text-white border-accent shadow-lg shadow-accent/20'
                : 'bg-bg text-muted hover:text-white border-border hover:border-accent/40'
            }`}
          >
            <div className={`p-1.5 rounded-lg shrink-0 ${activeTab === 'addons' ? 'bg-white/20' : 'bg-card'}`}>
              <Package className="w-4 h-4" />
            </div>
            
            {!isCollapsed && (
              <div className="flex flex-col items-start text-left overflow-hidden min-w-0">
                <span className="font-bold leading-none truncate">Eklentiler</span>
                <span className="text-[10px] opacity-75 font-normal mt-0.5 truncate">Stremio Addons</span>
              </div>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}