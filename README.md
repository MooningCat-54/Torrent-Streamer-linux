# Yerel Ağ Üzerinden Çalışan Torrent Tabanlı Medya Yayınlama ve Mobil Kumanda Sistemi

Stremio uyumlu eklenti ekosistemindeki meta verileri, P2P torrent yayınlarını ve yerel medya dosyalarını tek bir merkezi masaüstü/web arayüzünde birleştiren; aynı zamanda yerel ağ (LAN) üzerinden mobil cihazlarla TV ekranını kontrol etmeye olanak tanıyan medya yayın platformu prototipi.

## İçindekiler

* [Proje Hakkında](#proje-hakkında)
* [Temel Özellikler](#temel-özellikler)
* [Sistem Mimarisi](#sistem-mimarisi)
* [Teknoloji Yığını](#teknoloji-yığını)
* [Kurulum ve Çalıştırma](#kurulum-ve-çalıştırma)
* [LAN Üzerinden Erişim ve Kullanım](#lan-üzerinden-erişim-ve-kullanım)
* [API Uç Noktaları](#api-uç-noktaları)
* [Proje Dizin Yapısı](#proje-dizin-yapısı)
* [Güvenlik Önlemleri](#güvenlik-önlemleri)
* [Mevcut Sınırlar ve Gelecek Yol Haritası](#mevcut-sınırlar-ve-gelecek-yol-haritası)

## Proje Hakkında

Geleneksel torrent istemcileri indirme ve oynatma işlevlerini sunarken, modern bir katalog deneyimi ve cihazlar arası kontrol mekanizmasından yoksundur. Bu proje; **torrent motorunu kullanıcı arayüzünden izole ederek** tarayıcı sekmesi kapansa dahi arka planda kesintisiz indirme ve yayın yapabilen, Stremio eklentilerini destekleyen ve yerel ağdaki cihazları (PC, TV, Telefon) birbirine bağlayan bir medya sunucusu çözümü sunar.

## Temel Özellikler

* **Keşfet ve Katalog Akışı:** Cinemeta ve kurulu Stremio eklentileri üzerinden film/dizi keşfi, arama ve detaylı meta veri görüntüleme.
* **Stremio Eklenti Yönetimi:** `manifest.json` üzerinden eklenti kurma, kaldırma ve otomatik fonksiyon (katalog, meta, stream) doğrulaması.
* **Bağımsız Torrent Motoru:** Node.js & WebTorrent tabanlı motor sayesinde magnet veya `infoHash` ile torrent ekleme, duraklatma, devam ettirme ve dosyalarla birlikte silme.
* **HTTP Range Destekli Akış:** İndirilmekte olan veya tamamlanmış videoları tarayıcıda ileri/geri sarma (seeking) desteğiyle anında oynatma.
* **Altyazı Proxy ve Dönüştürücü:** Dış kaynaklardan gelen altyazıları otomatik olarak tarayıcı uyumlu `text/vtt` formatına çevirme.
* **Yerel Kütüphane ve İzleme Listesi:** İndirilen dosyaları kütüphanede listeleme ve içerikleri tarayıcı tabanlı izleme listesine (`localStorage`) kaydetme.
* **LAN Mobil Kumanda & TV Modu:** Socket.IO odaları (`tv-room` ve `remote-room`) aracılığıyla telefondan TV ekranına medya gönderme ve oynatma kontrolü (Oynat, Duraklat, ±10sn sarma).

## Sistem Mimarisi

Sistem, gevşek bağlı (loosely coupled) 4 ana katmandan oluşmaktadır:

```text
+-------------------+       HTTP / REST       +------------------------+       Internal API       +-----------------------+
|   React / Vite    | <---------------------> |   FastAPI / Uvicorn    | <----------------------> | Node.js / WebTorrent  |
|   (Web & Mobil)   | <---------------------> |    (Python Backend)    |   (127.0.0.1 + Token)    |   (Torrent Motoru)    |
+-------------------+        Socket.IO        +------------------------+                          +-----------------------+
                                                |          |         |
                                                v          v         v
                                         [Stremio Addons] [JSON DB] [Yerel Dosyalar]
```

1. **Ön Yüz Katmanı (React + Vite):** Responsive kullanıcı arayüzü, keşfet ekranları, indirme takibi (1.5 sn poll/subscribe) ve mobil kumanda ekranı.
2. **REST & Gerçek Zamanlı API Katmanı (FastAPI + Socket.IO):** İstemci isteklerini yöneten, Stremio eklentileriyle haberleşen ve cihazlar arası oda iletişimini sağlayan merkezi sunucu.
3. **Torrent Motoru Katmanı (Node.js + WebTorrent):** FastAPI tarafından alt süreç (subprocess) olarak başlatılan, P2P bağlantıları ve HTTP stream sunucusunu (`127.0.0.1:8765` / `8766`) yöneten motor.
4. **Veri Saklama Katmanı:** Eklenti ve torrent durumlarının atomik yazma yöntemiyle korunduğu şeffaf JSON dosyaları (`addons.json`, `torrents.json`).

## Teknoloji Yığını

* **Frontend:** React, Vite, Tailwind CSS, Socket.IO Client
* **Backend:** Python 3, FastAPI, Uvicorn, Python-SocketIO
* **Torrent Engine:** Node.js, WebTorrent
* **Veri Depolama:** JSON (Atomik dosya sistemi kayıtları) & Browser `localStorage`

## Kurulum ve Çalıştırma

Projeyi yerel ortamınızda çalıştırmak için **Python 3.10+** ve **Node.js 18+** kurulu olmalıdır.

### 1. Backend Kurulumu

```bash
cd back
python -m venv venv
source venv/bin/activate  # Windows için: venv\Scripts\activate
pip install -r requirements.txt
```

### 2. Torrent Motoru Kurulumu

```bash
cd back/torrent-engine
npm install
```

*(Not: Native paketler için gerekirse `npm rebuild` çalıştırabilirsiniz. Motor, FastAPI başlatıldığında otomatik olarak tetiklenir; manuel test için `npm run start` kullanılabilir.)*

### 3. Backend Sunucusunu Başlatma

`back` dizini içerisindeyken Uvicorn sunucusunu başlatın (LAN erişimi için `--host 0.0.0.0` kullanabilirsiniz):

```bash
cd back
./venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 4. Ön Yüz (Frontend) Kurulumu ve Başlatma

Yeni bir terminal açarak `front` dizinine geçin:

```bash
cd front
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

## LAN Üzerinden Erişim ve Kullanım

Aynı Wi-Fi / yerel ağa bağlı diğer cihazlardan (telefon, tablet veya akıllı TV tarayıcısı) sisteme erişmek için öncelikle bilgisayarınızın yerel IP adresini öğrenin:

```bash
hostname -I   # Linux/macOS (Windows için: ipconfig)
```

Ardından cihaz tarayıcılarından aşağıdaki adresleri açabilirsiniz:

* **Ana Uygulama Arayüzü:** `http://<PC-IP-ADRESI>:5173`
* **TV Oynatıcı Ekranı:** `http://<PC-IP-ADRESI>:5173/tv`
* **Mobil Kumanda Ekranı:** `http://<PC-IP-ADRESI>:5173/remote`

## API Uç Noktaları

| Modül | Yöntem | Uç Nokta (Endpoint) | Açıklama |
| :--- | :--- | :--- | :--- |
| **Torrents** | `GET` | `/api/downloads` | Aktif indirme durumlarını ve hızlarını listeler |
| **Torrents** | `POST` | `/api/torrents/add` | Magnet linki veya infoHash ile yeni torrent ekler |
| **Torrents** | `POST` | `/api/torrents/pause` | Torrent indirmesini duraklatır veya devam ettirir |
| **Torrents** | `POST` | `/api/torrents/remove` | Torrent kaydını ve isteğe bağlı olarak dosyaları siler |
| **Stream** | `GET` | `/api/torrents/:hash/stream` | Torrent içeriğini Range destekli HTTP akışına verir |
| **Stream** | `GET` | `/media-stream/:path` | İndirilmiş yerel medya dosyasını oynatır |
| **Library** | `GET` | `/api/library/files` | İndirme klasöründeki video dosyalarını listeler |
| **Addons** | `GET` | `/api/addons` | Kurulu Stremio eklentilerini getirir |
| **Addons** | `POST` | `/api/addons/install` | Manifest URL üzerinden yeni eklenti kurar |
| **Addons** | `DELETE` | `/api/addons/:id` | Kurulu eklentiyi kaldırır |
| **Stremio** | `GET` | `/api/stremio/meta/:type/:id` | İçerik meta verilerini döndürür |
| **Stremio** | `GET` | `/api/stremio/streams/:type/:id` | İçeriğe ait yayın kaynaklarını listeler |
| **Stremio** | `GET` | `/api/stremio/subtitles/:type/:id` | Altyazı kaynaklarını döndürür |

## Proje Dizin Yapısı

```text
├── back/
│   ├── app/
│   │   ├── api/
│   │   │   ├── library.py          # Yerel dosya kütüphanesi uçları
│   │   │   ├── stream.py           # HTTP ve Range destekli video akışı
│   │   │   └── torrents.py         # Torrent ekleme, duraklatma ve silme uçları
│   │   ├── core/
│   │   │   ├── addon_manager.py    # Stremio eklenti yönetimi ve doğrulama
│   │   │   ├── socket_manager.py   # TV ve Kumanda Socket.IO oda yönetimi
│   │   │   └── torrent_engine.py   # Node.js motor yaşam döngüsü ve proxy
│   │   └── main.py                 # FastAPI giriş noktası ve lifespan yönetimi
│   ├── data/
│   │   ├── addons.json             # Kurulu eklenti kayıtları
│   │   └── torrents.json           # Kalıcı torrent durum kayıtları
│   ├── downloads/                  # İndirilen medya dosyaları
│   └── torrent-engine/
│       └── server.js               # Node.js WebTorrent indirme ve yayın motoru
└── front/
    └── src/
        ├── pages/
        │   ├── Downloads.jsx       # İndirme yöneticisi arayüzü
        │   └── RemoteScreen.jsx    # Mobil kumanda arayüzü
        ├── services/
        │   └── downloadService.js  # İndirme durumu poll/subscribe servisi
        └── App.jsx                 # Ana yönlendirme ve TV istemcisi
```

## Güvenlik Önlemleri

* **İç İletişim Koruması:** Node.js torrent motoru yalnızca `127.0.0.1` üzerinde dinleme yapar ve FastAPI tarafından başlatılırken üretilen rastgele bir işlem içi güvenlik token'ı ile korunur. Dış ağdan doğrudan erişilemez.
* **Dizin Atlama (Path Traversal) Koruması:** Kütüphane ve akış uç noktaları `relative_to(DOWNLOADS_DIR)` kontrolü yaparak yalnızca belirlenen indirme dizini içindeki dosyalara erişime izin verir.
* **Onaylı Silme:** Dosya silme işlemleri yalnızca motor tarafından kayıtlı torrentler üzerinde ve kullanıcı onayı sonrasında gerçekleştirilir.

## Mevcut Sınırlar ve Gelecek Yol Haritası

Bu proje şu an eğitim ve prototip amaçlı bir masaüstü/web istemcisi olarak çalışmaktadır. Gelecek sürümler için planlanan geliştirmeler:

* [ ] **Flutter Mobil Uygulaması:** Android ve iOS cihazlar için QR kod ile PC'ye bağlanabilen, torrent motorunu PC'de çalıştırıp telefondan izleme ve kumanda imkanı sunan native istemci.
* [ ] **Sadeleştirilmiş TV Oynatıcı Ekranı:** TV açıldığında otomatik olarak `tv-room` odasına katılan, yalnızca video oynatıcı ve bağlantı göstergesi barındıran özel arayüz.
* [ ] **SQLite Veritabanı Geçişi:** Çoklu cihaz senkronizasyonu (izleme listesi, cihaz eşleşmeleri, oturum olayları) için JSON dosyalarından SQLite yapısına geçiş.
* [ ] **Gelişmiş LAN Güvenliği:** Cihaz eşleştirme anahtarı (pairing code) zorunluluğu ve IP tabanlı CORS izin listesi.