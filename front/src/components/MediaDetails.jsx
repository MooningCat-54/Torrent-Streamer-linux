import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Download,
  Film,
  Loader2,
  MessageSquare,
  Play,
  Star,
  Tv,
  Users
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import {
  getStremioMeta,
  getStremioStreams,
  getStremioSubtitles,
} from '../services/api';
import {
  addTorrent,
  getTorrentStreamUrl,
  subscribeDownloads
} from '../services/downloadService';

export default function MediaDetails({
  mediaId,
  mediaType,
  directStreamHash,
  directStreamFileIdx,
  directStreamUrl,
  initialTitle,
  initialPoster,
  initialSubtitleUrl = '',
  onBack,
  isRemote = false,
  onPlayOnTv,
  bookmarks = [],
  onToggleBookmark
}) {
  const isLocalLibraryFile =
    mediaId &&
    (mediaId.includes('/') ||
      mediaId.includes('\\'));

  const [remoteDetails, setRemoteDetails] = useState(null);
  const [streams, setStreams] = useState([]);

  const [subtitles, setSubtitles] = useState([]);
  const [selectedSubtitle, setSelectedSubtitle] = useState(
    initialSubtitleUrl || ''
  );

  const [loadingDetails, setLoadingDetails] =
    useState(!directStreamHash && !directStreamUrl && !isLocalLibraryFile);

  const [loadingStreams, setLoadingStreams] =
    useState(!directStreamHash && !directStreamUrl && !isLocalLibraryFile);

  const [streamStatusText, setStreamStatusText] = useState('');
  const [streamReadyTrigger, setStreamReadyTrigger] = useState(0);

  const videoRef = useRef(null);
  const retryTimerRef = useRef(null);

  const isBookmarked =
    bookmarks.some(
      (b) => b.id === mediaId
    );

  const [selectedStream, setSelectedStream] =
    useState(() => {
      if (directStreamHash) {
        return {
          infoHash: directStreamHash,
          title: initialTitle,
          fileIdx: directStreamFileIdx,
          subtitleUrl:
            initialSubtitleUrl || ''
        };
      }
      if (directStreamUrl) {
        return {
          title: initialTitle,
          url: directStreamUrl,
          isDirectUrl: true,
          subtitleUrl: initialSubtitleUrl || ''
        };
      }

      return null;
    });

  const [season, setSeason] =
    useState(1);

  const [episode, setEpisode] =
    useState(1);

  // ============================================================
  // SAYFA BAŞA DÖN & TEMİZLİK
  // ============================================================

  useEffect(() => {
    window.scrollTo(0, 0);
    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleTvCommand = (event) => {
      const video = videoRef.current;
      if (!video) return;

      const { type, value = 0 } = event.detail || {};
      if (type === 'PLAY') video.play().catch(() => {});
      if (type === 'PAUSE') video.pause();
      if (type === 'SEEK' && Number.isFinite(value)) {
        video.currentTime = Math.max(0, video.currentTime + value);
      }
    };

    window.addEventListener('torrent-streamer-tv-command', handleTvCommand);
    return () => window.removeEventListener('torrent-streamer-tv-command', handleTvCommand);
  }, []);

  // ============================================================
  // META
  // ============================================================

  useEffect(() => {
    if (directStreamHash || directStreamUrl || isLocalLibraryFile) return undefined;

    const loadMeta = async () => {
      setLoadingDetails(true);

      try {
        const res =
          await getStremioMeta(
            mediaType,
            mediaId
          );

        if (
          res.data &&
          res.data.success
        ) {
          const meta =
            res.data.meta;

          setRemoteDetails({
            ...meta,
            id: mediaId,
            type: mediaType
          });

          if (
            mediaType === 'series' &&
            meta.videos &&
            meta.videos.length > 0
          ) {
            const firstSeason = Math.min(...meta.videos.map((video) => video.season));
            setSeason(firstSeason);
          }
        }
      } catch (e) {
        console.error(
          'Meta çekilemedi:',
          e
        );
      } finally {
        setLoadingDetails(false);
      }
    };

    loadMeta();
  }, [
    mediaId,
    mediaType,
    directStreamHash,
    directStreamUrl,
    isLocalLibraryFile,
    initialPoster,
    initialTitle
  ]);

  const details = useMemo(() => (
    directStreamHash || directStreamUrl || isLocalLibraryFile
      ? {
          id: mediaId,
          name: initialTitle || 'Yerel Medya',
          poster: initialPoster || '',
          description: isLocalLibraryFile
            ? 'Diskteki yerel dosya.'
            : directStreamUrl
              ? 'Doğrudan medya akışı.'
              : 'Aktif WebTorrent akışı.',
          rating: 'Local',
          type: mediaType
        }
      : remoteDetails
  ), [
    directStreamHash,
    directStreamUrl,
    isLocalLibraryFile,
    initialPoster,
    initialTitle,
    mediaId,
    mediaType,
    remoteDetails
  ]);
  const availableSeasons = [...new Set(details?.videos?.map((video) => video.season) || [])]
    .sort((a, b) => a - b);
  const availableEpisodes = (details?.videos || [])
    .filter((video) => video.season === season)
    .sort((a, b) => a.episode - b.episode);
  const activeEpisode = availableEpisodes.some((item) => item.episode === episode)
    ? episode
    : availableEpisodes[0]?.episode || 1;

  // ============================================================
  // STREAM + SUBTITLE
  // ============================================================

  useEffect(() => {
    if (
      details &&
      !directStreamHash &&
      !directStreamUrl &&
      !isLocalLibraryFile
    ) {
      const loadStreamsAndSubs =
        async () => {
          setLoadingStreams(
            true
          );

          setStreams([]);
          setSubtitles([]);

          if (
            !initialSubtitleUrl
          ) {
            setSelectedSubtitle(
              ''
            );
          }

          try {
            let streamId =
              mediaId;

            if (
              mediaType ===
              'series'
            ) {
              streamId =
                `${mediaId}:${season}:${activeEpisode}`;
            }

            const streamRes =
              await getStremioStreams(
                mediaType,
                streamId
              );

            if (
              streamRes.data &&
              streamRes.data.success
            ) {
              setStreams(
                streamRes.data.streams ||
                  []
              );
            }

            const subRes =
              await getStremioSubtitles(
                mediaType,
                streamId
              );

            if (
              subRes.data &&
              subRes.data.success
            ) {
              setSubtitles(
                subRes.data.subtitles ||
                  []
              );
            }
          } catch (e) {
            console.error(
              'Akış/Altyazı çekilemedi:',
              e
            );
          } finally {
            setLoadingStreams(
              false
            );
          }
        };

      loadStreamsAndSubs();
    }
  }, [
    details,
    mediaId,
    mediaType,
    season,
    activeEpisode,
    directStreamHash,
    directStreamUrl,
    isLocalLibraryFile,
    initialSubtitleUrl
  ]);

  // ============================================================
  // TORRENT STREAM SEÇ
  // ============================================================

  const handleSelectStream =
    async (stream) => {
      try {
        if (retryTimerRef.current) {
          clearTimeout(retryTimerRef.current);
        }

        const hashOrMagnet =
          stream.magnetUrl ||
          stream.infoHash ||
          stream.url;

        if (
          !hashOrMagnet ||
          typeof hashOrMagnet !==
            'string'
        ) {
          alert(
            'Bu kaynağın geçerli bir magnet veya hash adresi bulunamadı.'
          );
          return;
        }

        const mediaContext = {
          id: mediaId,
          name:
            details?.name ||
            initialTitle,

          poster:
            details?.poster ||
            initialPoster,

          type: mediaType,
          fileIdx: Number.isInteger(stream.fileIdx) ? stream.fileIdx : undefined,
          mediaId: mediaType === 'series'
            ? `${mediaId}:${season}:${activeEpisode}`
            : mediaId,

          subtitleUrl:
            selectedSubtitle ||
            null
        };

        // DIRECT URL
        if (
          stream.url &&
          !stream.url.startsWith(
            'magnet:'
          ) &&
          !/^[a-fA-F0-9]{40}$/.test(
            stream.url
          )
        ) {
          if (
            isRemote &&
            onPlayOnTv
          ) {
            onPlayOnTv(
              { ...mediaContext, url: stream.url },
              null
            );
          } else {
            setStreamStatusText('');
            setSelectedStream({
              ...stream,
              isDirectUrl: true,
              subtitleUrl:
                selectedSubtitle
            });
          }

          return;
        }

        setStreamStatusText('Yerel torrent motoruna bağlanılıyor...');
        const episodeId = mediaType === 'series'
          ? `${mediaId}:${season}:${activeEpisode}`
          : mediaId;
        const result = await addTorrent(hashOrMagnet, {
          title: `${details?.name || 'Medya'} ${
            mediaType === 'series' ? `S${season}E${activeEpisode}` : ''
          }`,
          poster: details?.poster || initialPoster || '',
          subtitleUrl: selectedSubtitle || '',
          mediaId: episodeId,
          fileIdx: Number.isInteger(stream.fileIdx) ? stream.fileIdx : undefined
        });
        const activeHash = result.infoHash.toLowerCase();

        if (isRemote && onPlayOnTv) {
          onPlayOnTv(
            {
              ...mediaContext,
              infoHash: activeHash,
              magnet: hashOrMagnet,
              subtitleUrl: selectedSubtitle || ''
            },
            activeHash
          );
        } else {
          setStreamStatusText('Torrent metadata ve eşler bekleniyor...');
          setSelectedStream({
            ...stream,
            infoHash: activeHash,
            isDirectUrl: false,
            subtitleUrl: selectedSubtitle || ''
          });
          setStreamReadyTrigger((n) => n + 1);
        }
      } catch (e) {
        setStreamStatusText('');
        alert(
          'Yayın başlatılamadı: ' +
            (
              e.response?.data?.detail ||
              e.response?.data?.message ||
              e.message
            )
        );
      }
    };

  // ============================================================
  // İNDİRME DURUMUNU TAKİP ET (METADATA / PARÇA BEKLEME)
  // ============================================================

  useEffect(() => {
    if (
      isRemote ||
      isLocalLibraryFile ||
      !selectedStream?.infoHash ||
      selectedStream?.isDirectUrl
    ) {
      return;
    }

    let cancelled = false;
    const targetHash = selectedStream.infoHash.toLowerCase();
    const updateProgress = (downloads) => {
      if (cancelled) return;
      const current = downloads.find(
        (download) => (download.infoHash || '').toLowerCase() === targetHash
      );
      if (!current) return;

      setStreamStatusText(
        `${current.state} (%${current.progress}) • ${current.downloadSpeed} • ${current.numPeers} eş`
      );
      setStreamReadyTrigger((n) => n + 1);
    };
    const unsubscribe = subscribeDownloads(updateProgress);

    return () => {
      cancelled = true;
      unsubscribe();
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
    };
  }, [
    selectedStream?.infoHash,
    selectedStream?.isDirectUrl,
    isRemote,
    isLocalLibraryFile
  ]);

  // ============================================================
  // TORRENT DIRECT OYNATICI
  // ============================================================

  useEffect(() => {
    const video =
      videoRef.current;

    if (!video) return;

    // ----------------------------------------------------------
    // LOCAL DOSYA
    // ----------------------------------------------------------

    if (
      isLocalLibraryFile
    ) {
      const localUrl =
        mediaId.startsWith(
          '/media-stream'
        )
          ? mediaId
          : `/media-stream/${encodeURIComponent(
              mediaId
            ).replace(
              /%2F/g,
              '/'
            )}`;

      if (video.getAttribute('src') !== localUrl) {
        video.src = localUrl;
        video.load();
      }
      return;
    }

    // ----------------------------------------------------------
    // DIRECT URL
    // ----------------------------------------------------------

    if (
      !selectedStream?.infoHash ||
      selectedStream?.isDirectUrl
    ) {
      if (
        selectedStream?.isDirectUrl &&
        selectedStream.url &&
        video.getAttribute('src') !== selectedStream.url
      ) {
        video.src = selectedStream.url;
        video.load();
      }
      return;
    }

    // ----------------------------------------------------------
    // TORRENT -> DIRECT STREAM
    // ----------------------------------------------------------

    const cleanHash = selectedStream.infoHash
      .split('/')[0]
      .replace(/[^a-fA-F0-9]/g, '')
      .toLowerCase();

    if (cleanHash.length !== 40) {
      return;
    }

    const streamUrl = getTorrentStreamUrl(cleanHash, selectedStream.fileIdx);
    if (video.src !== streamUrl) {
      video.src = streamUrl;
      video.load();
    } else if (video.error) {
      video.load();
    }

    video.play().catch(() => {});
  }, [
    selectedStream?.infoHash,
    selectedStream?.fileIdx,
    selectedStream?.isDirectUrl,
    selectedStream?.url,
    isLocalLibraryFile,
    mediaId,
    streamReadyTrigger
  ]);

  // ============================================================
  // LOADING / EMPTY STATES
  // ============================================================

  if (
    loadingDetails
  ) {
    return (
      <div className="text-center py-32 text-muted animate-pulse font-bold text-lg flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-xl animate-spin" />

        İçerik Stremio Ağında
        Aranıyor...
      </div>
    );
  }

  if (!details) {
    return (
      <div className="text-center py-32 space-y-4">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />

        <h2 className="text-xl font-bold text-white">
          İçerik Detayları
          Bulunamadı
        </h2>

        <p className="text-muted text-sm">
          Hiçbir eklenti bu içeriğin
          detaylarını sağlayamadı.
        </p>

        <button
          onClick={onBack}
          className="mt-4 bg-white/10 hover:bg-white/20 px-6 py-2 rounded-xl text-white font-bold text-sm"
        >
          Geri Dön
        </button>
      </div>
    );
  }

  // ============================================================
  // RENDER UI
  // ============================================================

  return (
    <div className="space-y-6 pb-12">

      {/* HEADER */}

      <div className="flex items-center justify-between">

        <button
          onClick={onBack}
          className="flex items-center gap-2 text-xs font-bold text-gray-300 hover:text-white bg-card/60 backdrop-blur-md border border-white/10 px-4 py-2 rounded-xl transition-all w-fit cursor-pointer hover:border-accent"
        >
          <ArrowLeft className="w-4 h-4" />

          <span>
            Listeye Dön
          </span>
        </button>

        {onToggleBookmark && (
          <button
            onClick={() =>
              onToggleBookmark({
                id: mediaId,
                name:
                  details.name,
                poster:
                  details.poster,
                rating:
                  details.imdbRating ||
                  details.rating ||
                  'N/A',
                year:
                  details.year ||
                  '',
                type:
                  mediaType
              })
            }
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              isBookmarked
                ? 'bg-accent text-white border-accent shadow-lg shadow-accent/25'
                : 'bg-card/60 text-gray-300 border-white/10 hover:text-white hover:border-accent'
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${
                isBookmarked
                  ? 'fill-white'
                  : ''
              }`}
            />

            <span>
              {isBookmarked
                ? 'Kaydedildi'
                : 'Listeye Kaydet'}
            </span>
          </button>
        )}

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* SOL */}

        <div className="lg:col-span-8 space-y-6">

          <div className="relative bg-card/60 backdrop-blur-2xl border border-white/10 p-6 rounded-3xl flex flex-col sm:flex-row gap-6 overflow-hidden shadow-xl">

            <img
              src={
                details.poster ||
                'https://placehold.co/300x450/11141d/9ca3af?text=Afis+Yok'
              }
              alt={details.name}
              className="w-36 h-52 object-cover rounded-2xl flex-shrink-0 mx-auto sm:mx-0 shadow-2xl border border-white/10 bg-bg"
            />

            <div className="space-y-3 flex-1 min-w-0 z-10">

              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                {details.name}
              </h1>

              <div className="flex items-center gap-3 text-xs">

                <span className="flex items-center gap-1 bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 font-black px-2.5 py-1 rounded-xl shadow-md">
                  <Star className="w-3.5 h-3.5 fill-yellow-400" />

                  {details.imdbRating ||
                    details.rating ||
                    'N/A'}
                </span>

                <span className="text-muted font-bold">
                  {details.year}
                </span>

                <span className="bg-accent/20 border border-accent/30 text-accent px-2 py-0.5 rounded-lg font-black text-[10px]">
                  {details.runtime ||
                    ''}
                </span>

              </div>

              <p className="text-xs text-gray-300 leading-relaxed line-clamp-4 font-medium">
                {details.description ||
                  'Açıklama bulunmuyor.'}
              </p>

              {mediaType ===
                'series' &&
                !isLocalLibraryFile && (
                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center gap-4">

                    <div className="flex gap-2">

                      <select
                        value={
                          season
                        }
                        onChange={(e) => {
                          const nextSeason = Number(e.target.value);
                          setSeason(nextSeason);
                          const firstEpisode = details.videos
                            .filter((video) => video.season === nextSeason)
                            .sort((a, b) => a.episode - b.episode)[0]?.episode;
                          setEpisode(firstEpisode || 1);
                        }}
                        className="bg-bg border border-white/10 text-white text-xs font-semibold rounded-xl px-3 py-2 outline-none focus:border-accent cursor-pointer"
                      >
                        {availableSeasons.map(
                          (s) => (
                            <option
                              key={s}
                              value={s}
                            >
                              {s}. Sezon
                            </option>
                          )
                        )}
                      </select>

                      <select
                        value={
                          activeEpisode
                        }
                        onChange={(e) =>
                          setEpisode(
                            Number(
                              e.target.value
                            )
                          )
                        }
                        className="bg-bg border border-white/10 text-white text-xs font-semibold rounded-xl px-3 py-2 outline-none focus:border-accent cursor-pointer max-w-[200px]"
                      >
                        {availableEpisodes.map(
                          (ep) => (
                            <option
                              key={
                                ep.episode
                              }
                              value={
                                ep.episode
                              }
                            >
                              Bölüm{' '}
                              {
                                ep.episode
                              }{' '}
                              {ep.title
                                ? `- ${ep.title}`
                                : ''}
                            </option>
                          )
                        )}
                      </select>

                    </div>
                  </div>
                )}

            </div>
          </div>

          {/* VIDEO PLAYER */}

          {!isRemote &&
            (selectedStream ||
              isLocalLibraryFile) && (
              <div className="bg-card/80 backdrop-blur-2xl border border-accent/50 p-4 rounded-3xl space-y-3 animate-fadeIn shadow-glow">

                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-white flex items-center gap-2">
                    <Play className="w-4 h-4 text-accent fill-accent" />

                    <span>
                      Oynatılıyor...
                    </span>
                  </h3>

                  {streamStatusText && (
                    <span className="text-[11px] text-gray-300 font-mono flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
                      {streamStatusText}
                    </span>
                  )}
                </div>

                <div className="aspect-video bg-black rounded-2xl overflow-hidden flex items-center justify-center border border-white/10 relative">

                  <video
                    ref={videoRef}
                    controls
                    autoPlay
                    playsInline
                    preload="auto"
                    className="w-full h-full"
                    crossOrigin="anonymous"

                    onCanPlay={() => {
                      setStreamStatusText('');
                    }}

                    onLoadedMetadata={(e) => {
                      const video =
                        e.currentTarget;

                      setStreamStatusText('');
                      console.log(
                        '[VIDEO DEBUG]',
                        {
                          src:
                            video.currentSrc,

                          duration:
                            video.duration,

                          videoWidth:
                            video.videoWidth,

                          videoHeight:
                            video.videoHeight,

                          audioTracks:
                            video.audioTracks
                              ?.length,

                          textTracks:
                            video.textTracks
                              ?.length
                        }
                      );
                    }}

                    onError={() => {
                      if (
                        !selectedStream?.isDirectUrl &&
                        !isLocalLibraryFile
                      ) {
                        if (retryTimerRef.current) {
                          clearTimeout(retryTimerRef.current);
                        }
                        retryTimerRef.current = setTimeout(() => {
                          setStreamReadyTrigger((n) => n + 1);
                        }, 2000);
                      }
                    }}
                  >

                    {selectedStream?.subtitleUrl && (
                      <track
                        key={
                          selectedStream.subtitleUrl
                        }
                        kind="subtitles"
                        src={
                          selectedStream.subtitleUrl.startsWith(
                            '/api/'
                          )
                            ? selectedStream.subtitleUrl
                            : `/api/stremio/subtitle-proxy?url=${encodeURIComponent(
                                selectedStream.subtitleUrl
                              )}`
                        }
                        srcLang="tr"
                        label="Seçilen Altyazı"
                        default
                      />
                    )}

                    Tarayıcınız video
                    oynatmayı desteklemiyor.

                  </video>

                </div>
              </div>
            )}

        </div>

        {/* SAĞ */}

        {!isLocalLibraryFile && (
          <div className="lg:col-span-4 bg-card/60 backdrop-blur-2xl border border-white/10 p-5 rounded-3xl h-fit space-y-4 shadow-xl">

            {/* ALTYAZI */}

            <div className="border-b border-white/10 pb-4 mb-4">

              <h3 className="font-extrabold text-sm text-white flex items-center gap-2 mb-3">

                <MessageSquare className="w-4 h-4 text-accent" />

                <span>
                  Altyazı Seçimi
                </span>

              </h3>

              <select
                value={
                  selectedSubtitle
                }
                onChange={(e) =>
                  setSelectedSubtitle(
                    e.target.value
                  )
                }
                className="w-full bg-bg border border-white/10 text-white text-xs font-semibold rounded-xl px-3 py-2.5 outline-none focus:border-accent cursor-pointer"
                disabled={
                  !directStreamHash &&
                  (loadingStreams ||
                    subtitles.length ===
                      0)
                }
              >

                <option value="">
                  🚫 Altyazı Kapalı
                </option>

                {subtitles.map(
                  (sub, i) => (
                    <option
                      key={i}
                      value={sub.url}
                    >
                      {sub.lang}{' '}
                      {sub.id
                        ? `- ${sub.id.substring(
                            0,
                            8
                          )}`
                        : ''}
                    </option>
                  )
                )}

                {directStreamHash &&
                  initialSubtitleUrl && (
                    <option
                      value={
                        initialSubtitleUrl
                      }
                    >
                      🇹🇷 İndirirken Seçilen Altyazı
                    </option>
                  )}

              </select>

              {directStreamHash &&
                initialSubtitleUrl && (
                  <p className="text-[10px] text-emerald-400 mt-2 font-medium">
                    ✓ Bu indirme için
                    seçilmiş altyazı
                    mevcut.
                  </p>
                )}

              {!directStreamHash &&
                subtitles.length ===
                  0 &&
                !loadingStreams && (
                  <p className="text-[10px] text-muted mt-2">
                    Bu içerik için
                    altyazı bulunamadı.
                  </p>
                )}

            </div>

            {/* STREAM KAYNAKLARI */}

            <div className="flex justify-between items-center border-b border-white/10 pb-3">

              <h3 className="font-extrabold text-sm text-white flex items-center gap-2">

                <Download className="w-4 h-4 text-accent" />

                <span>
                  Eklenti Kaynakları
                </span>

              </h3>

              <span className="text-[11px] text-muted font-mono bg-white/5 px-2 py-0.5 rounded-md">
                ({streams.length})
              </span>

            </div>

            {directStreamHash ? (
              <div className="bg-bg/60 border border-accent/20 rounded-2xl p-4 text-xs text-muted text-center font-medium">
                Bu içerik İndirilenler
                bölümünden açıldı.
              </div>
            ) : loadingStreams ? (
              <div className="text-center py-10 text-xs text-muted animate-pulse flex flex-col items-center gap-2">

                <Film className="w-6 h-6 text-accent/50 animate-bounce" />

                <span>
                  Eklentiler taranıyor...
                </span>

              </div>
            ) : streams.length ===
              0 ? (
              <div className="text-center py-10 text-xs text-muted flex flex-col items-center gap-2">

                <AlertCircle className="w-6 h-6 text-muted" />

                <span>
                  Hiçbir eklentide kaynak
                  bulunamadı.
                </span>

              </div>
            ) : (
              <div className="space-y-2.5 max-h-[450px] overflow-y-auto pr-1">

                {streams.map(
                  (st, idx) => (
                    <div
                      key={idx}
                      onClick={() =>
                        handleSelectStream(
                          st
                        )
                      }
                      className="p-3 bg-bg/60 border border-white/5 hover:border-accent/60 rounded-2xl cursor-pointer transition-all space-y-2 group hover:shadow-card-glow"
                    >

                      <div className="flex justify-between items-start gap-2">

                        <span className="font-bold text-xs text-white group-hover:text-accent transition-colors break-all">
                          {st.sourceAddon ||
                            st.name ||
                            'Eklenti'}
                        </span>

                        {st.quality ||
                        st.name ? (
                          <span className="text-[9px] bg-accent/20 border border-accent/30 text-accent font-black px-1.5 py-0.5 rounded flex-shrink-0 uppercase">
                            {st.quality ||
                              st.name.split(
                                '\n'
                              )[0]}
                          </span>
                        ) : null}

                      </div>

                      <p className="text-[11px] text-gray-400 break-all line-clamp-2 font-medium">
                        {st.title ||
                          'İsimsiz Kaynak'}
                      </p>

                      <div className="flex justify-between items-center text-[10px] text-muted font-mono pt-1.5 border-t border-white/5">

                        <span className="flex items-center gap-1 text-emerald-400 font-bold">

                          <Users className="w-3 h-3" />

                          {st.seeds !==
                          undefined
                            ? st.seeds
                            : '?'}{' '}
                          Seeder

                        </span>

                        <span className="flex items-center gap-1 font-bold text-accent">

                          {isRemote ? (
                            <>
                              <Tv className="w-3 h-3" />

                              <span>
                                TV'ye Gönder
                              </span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" />

                              <span>
                                Oynat
                              </span>
                            </>
                          )}

                        </span>

                      </div>

                    </div>
                  )
                )}

              </div>
            )}

          </div>
        )}

      </div>
    </div>
  );
}