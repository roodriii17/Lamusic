import React, { useState, useEffect, useRef } from 'react';
import {
  Home,
  Search,
  Library,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  ChevronDown,
  Shuffle,
  Repeat,
  Settings,
  Mic2,
  X,
  Check
} from 'lucide-react';

const DEFAULT_QUERIES = [
  'Anuel AA',
  'Bad Bunny',
  'Feid',
  'Quevedo',
  'Rauw Alejandro',
  'Myke Towers'
];

// Lista de instancias públicas de Piped en rotación automática
const PUBLIC_PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://pipedapi.tokhmi.xyz',
  'https://api.piped.projectsegfau.lt',
  'https://pipedapi.moomoo.me'
];

export default function App() {
  const [tab, setTab] = useState('home');
  const [customApi, setCustomApi] = useState(() => localStorage.getItem('lamusic_backend') || '');
  const [showSettings, setShowSettings] = useState(false);
  const [tempUrl, setTempUrl] = useState(customApi);
  const [statusMsg, setStatusMsg] = useState('');

  const [quickGrid, setQuickGrid] = useState([]);
  const [trending, setTrending] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loadingSearch, setLoadingSearch] = useState(false);

  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('lamusic_favs') || '[]');
    } catch {
      return [];
    }
  });

  const [queue, setQueue] = useState([]);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [lyrics, setLyrics] = useState('');
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const [ambientColors, setAmbientColors] = useState(['#1e3a8a', '#311042']);

  const audioRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('lamusic_favs', JSON.stringify(favorites));
  }, [favorites]);

  function getInstancesList() {
    if (customApi.trim()) {
      return [customApi.trim().replace(/\/$/, ''), ...PUBLIC_PIPED_INSTANCES];
    }
    return PUBLIC_PIPED_INSTANCES;
  }

  // Buscar canciones completas en APIs públicas de Piped (con respaldo a iTunes)
  async function fetchTracks(q) {
    const instances = getInstancesList();

    for (const base of instances) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4500);

        const res = await fetch(
          `${base}/search?q=${encodeURIComponent(q)}&filter=music_songs`,
          { signal: controller.signal }
        );
        clearTimeout(timeout);

        if (!res.ok) continue;
        const data = await res.json();
        const items = data.items || [];

        if (items.length > 0) {
          return items
            .filter((item) => item.url && item.url.includes('v='))
            .slice(0, 20)
            .map((item) => {
              const videoId = item.url.split('v=')[1]?.split('&')[0];
              return {
                id: videoId,
                title: item.title || 'Sin título',
                artist: (item.uploaderName || 'Artista').replace(' - Topic', ''),
                album: '',
                cover: item.thumbnail || '',
                source: 'piped',
                instance: base
              };
            });
        }
      } catch {
        // Prueba la siguiente instancia pública
      }
    }

    // Respaldo si todas las instancias públicas están saturadas
    try {
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=18`
      );
      const data = await res.json();
      return (data.results || [])
        .filter((item) => item.previewUrl)
        .map((item) => ({
          id: String(item.trackId),
          title: item.trackName,
          artist: item.artistName,
          album: item.collectionName,
          cover: item.artworkUrl100.replace('100x100bb', '600x600bb'),
          streamUrl: item.previewUrl,
          source: 'itunes'
        }));
    } catch {
      return [];
    }
  }

  useEffect(() => {
    async function loadInitial() {
      const results = await fetchTracks('Anuel AA Bad Bunny Feid Quevedo');
      if (results.length > 0) {
        setQuickGrid(results.slice(0, 6));
        setTrending(results.slice(6, 16));
        setQueue(results);
        if (!currentTrack) setCurrentTrack(results[0]);
      }
    }
    loadInitial();
  }, [customApi]);

  useEffect(() => {
    const delay = setTimeout(async () => {
      if (!searchQuery.trim()) {
        setSearchResults([]);
        return;
      }
      setLoadingSearch(true);
      const tracks = await fetchTracks(searchQuery);
      setSearchResults(tracks);
      setLoadingSearch(false);
    }, 400);
    return () => clearTimeout(delay);
  }, [searchQuery, customApi]);

  // Extraer color ambiental de la carátula
  useEffect(() => {
    if (!currentTrack?.cover) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = currentTrack.cover;
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 16, 16);
        const p1 = ctx.getImageData(4, 4, 1, 1).data;
        const p2 = ctx.getImageData(12, 12, 1, 1).data;
        setAmbientColors([
          `rgb(${p1[0]}, ${p1[1]}, ${p1[2]})`,
          `rgb(${p2[0]}, ${p2[1]}, ${p2[2]})`
        ]);
      } catch {
        setAmbientColors(['#1d4ed8', '#581c87']);
      }
    };
  }, [currentTrack?.cover]);

  // Cargar letra real desde LRCLIB
  useEffect(() => {
    if (!currentTrack || !showLyrics) return;
    async function loadLyrics() {
      setLoadingLyrics(true);
      setLyrics('');
      try {
        const res = await fetch(
          `https://lrclib.net/api/get?track_name=${encodeURIComponent(
            currentTrack.title
          )}&artist_name=${encodeURIComponent(currentTrack.artist.split(',')[0])}`
        );
        if (res.ok) {
          const data = await res.json();
          setLyrics(data.plainLyrics || 'Letra no disponible para esta canción.');
        } else {
          setLyrics('Letra no encontrada en la base de datos.');
        }
      } catch {
        setLyrics('No se pudo cargar la letra.');
      } finally {
        setLoadingLyrics(false);
      }
    }
    loadLyrics();
  }, [currentTrack, showLyrics]);

  async function resolvePipedStream(videoId, preferredInstance) {
    const instances = preferredInstance
      ? [preferredInstance, ...getInstancesList().filter((i) => i !== preferredInstance)]
      : getInstancesList();

    for (const base of instances) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(`${base}/streams/${videoId}`, {
          signal: controller.signal
        });
        clearTimeout(timeout);

        if (!res.ok) continue;
        const data = await res.json();
        const audioStreams = (data.audioStreams || [])
          .filter((s) => s.url && (s.mimeType?.includes('mp4') || s.mimeType?.includes('webm')))
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

        if (audioStreams.length > 0) {
          return audioStreams[0].url;
        }
      } catch {
        // Siguiente instancia
      }
    }
    return null;
  }

  async function playTrack(track, listContext = null) {
    if (listContext) setQueue(listContext);
    setCurrentTrack(track);
    setStatusMsg('Cargando audio...');

    let audioSrc = track.streamUrl || null;
    if (track.source === 'piped') {
      audioSrc = await resolvePipedStream(track.id, track.instance);
    }

    setStatusMsg('');

    if (audioRef.current && audioSrc) {
      audioRef.current.src = audioSrc;
      try {
        await audioRef.current.play();
        setIsPlaying(true);
      } catch (e) {
        console.error('Error reproduciendo:', e);
        setStatusMsg('No se pudo reproducir este flujo');
      }

      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist,
          album: track.album || 'La Music',
          artwork: [{ src: track.cover, sizes: '512x512', type: 'image/jpeg' }]
        });
        navigator.mediaSession.setActionHandler('play', () => {
          audioRef.current?.play();
          setIsPlaying(true);
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          audioRef.current?.pause();
          setIsPlaying(false);
        });
        navigator.mediaSession.setActionHandler('nexttrack', handleNext);
        navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      }
    } else {
      setStatusMsg('Stream no disponible ahora, prueba otra');
    }
  }

  function togglePlay(e) {
    if (e) e.stopPropagation();
    if (!audioRef.current || !currentTrack) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      if (!audioRef.current.src) {
        playTrack(currentTrack);
      } else {
        audioRef.current.play();
        setIsPlaying(true);
      }
    }
  }

  function handleNext() {
    if (!queue.length || !currentTrack) return;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const next = queue[(idx + 1) % queue.length];
    playTrack(next);
  }

  function handlePrev() {
    if (!queue.length || !currentTrack) return;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prev = queue[(idx - 1 + queue.length) % queue.length];
    playTrack(prev);
  }

  function toggleFavorite(track, e) {
    if (e) e.stopPropagation();
    const exists = favorites.some((f) => f.id === track.id);
    if (exists) {
      setFavorites(favorites.filter((f) => f.id !== track.id));
    } else {
      setFavorites([track, ...favorites]);
    }
  }

  function formatTime(sec) {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  const isFav = currentTrack && favorites.some((f) => f.id === currentTrack.id);

  return (
    <div className="relative min-h-screen bg-[#070709] text-white overflow-hidden select-none">
      <audio
        ref={audioRef}
        onTimeUpdate={() => setProgress(audioRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
        onEnded={handleNext}
      />

      {/* Luces ambientales Liquid Glass reactivas a la carátula */}
      <div
        className="pointer-events-none fixed -top-24 -left-24 w-96 h-96 rounded-full opacity-35 blur-[110px] transition-colors duration-1000"
        style={{ backgroundColor: ambientColors[0] }}
      />
      <div
        className="pointer-events-none fixed top-1/3 -right-24 w-96 h-96 rounded-full opacity-25 blur-[120px] transition-colors duration-1000"
        style={{ backgroundColor: ambientColors[1] }}
      />

      {/* CONTENIDO PRINCIPAL */}
      <main className="relative z-10 pb-40 px-4 pt-5 max-w-md mx-auto">
        {tab === 'home' && (
          <div className="space-y-6">
            {/* Header estilo Spotify */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full liquid-glass flex items-center justify-center text-xs font-bold">
                  LM
                </div>
                <h1 className="text-xl font-bold tracking-tight">La Music</h1>
              </div>
              <button
                onClick={() => {
                  setTempUrl(customApi);
                  setShowSettings(true);
                }}
                className="p-2 rounded-full liquid-glass-card text-white/80 active:scale-95 transition"
                title="Instancia Piped personalizada"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            {/* Pills de filtro rápido */}
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {['Todo', 'Música', 'Éxitos', 'Para ti'].map((chip, i) => (
                <span
                  key={chip}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                    i === 0
                      ? 'bg-white text-black font-semibold'
                      : 'liquid-glass-card text-white/85'
                  }`}
                >
                  {chip}
                </span>
              ))}
            </div>

            {/* Rejilla 2 columnas estilo Spotify con Liquid Glass */}
            <div className="grid grid-cols-2 gap-2.5">
              {quickGrid.map((track) => (
                <button
                  key={track.id}
                  onClick={() => playTrack(track, quickGrid)}
                  className="flex items-center gap-2.5 rounded-xl overflow-hidden liquid-glass-card text-left active:scale-[0.98] transition"
                >
                  <img
                    src={track.cover}
                    alt={track.title}
                    className="w-14 h-14 object-cover shrink-0"
                  />
                  <span className="text-xs font-semibold line-clamp-2 pr-2 leading-tight">
                    {track.title}
                  </span>
                </button>
              ))}
            </div>

            {/* Carrusel horizontal */}
            <section className="space-y-3">
              <h2 className="text-lg font-bold tracking-tight">Tendencias para ti</h2>
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                {trending.map((track) => (
                  <button
                    key={track.id}
                    onClick={() => playTrack(track, trending)}
                    className="w-36 shrink-0 text-left space-y-2 group active:scale-[0.98] transition"
                  >
                    <div className="relative w-36 h-36 rounded-2xl overflow-hidden shadow-lg">
                      <img
                        src={track.cover}
                        alt={track.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-semibold truncate">{track.title}</p>
                      <p className="text-[11px] text-white/60 truncate">{track.artist}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Lista de recomendaciones */}
            <section className="space-y-2.5">
              <h2 className="text-lg font-bold tracking-tight">Escuchado recientemente</h2>
              <div className="space-y-2">
                {queue.slice(0, 6).map((track) => (
                  <div
                    key={track.id}
                    onClick={() => playTrack(track, queue)}
                    className="flex items-center justify-between p-2 rounded-2xl liquid-glass-card active:scale-[0.99] transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={track.cover}
                        alt={track.title}
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-semibold truncate ${
                            currentTrack?.id === track.id ? 'text-emerald-400' : 'text-white'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="text-xs text-white/60 truncate">{track.artist}</p>
                      </div>
                    </div>
                    <button
                      onClick={(e) => toggleFavorite(track, e)}
                      className="p-2 text-white/70 hover:text-white"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          favorites.some((f) => f.id === track.id)
                            ? 'fill-emerald-400 text-emerald-400'
                            : ''
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'search' && (
          <div className="space-y-5">
            <h1 className="text-2xl font-bold tracking-tight">Buscar</h1>

            <div className="relative">
              <Search className="w-4 h-4 text-white/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="¿Qué te apetece escuchar?"
                className="w-full pl-10 pr-9 py-3 rounded-2xl liquid-glass text-sm text-white placeholder-white/50 focus:outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {!searchQuery && (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-white/50">
                  Búsquedas rápidas
                </p>
                <div className="flex flex-wrap gap-2">
                  {DEFAULT_QUERIES.map((q) => (
                    <button
                      key={q}
                      onClick={() => setSearchQuery(q)}
                      className="px-3.5 py-2 rounded-full liquid-glass-card text-xs font-medium active:scale-95 transition"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loadingSearch && (
              <p className="text-xs text-white/60 text-center py-6">Buscando canciones...</p>
            )}

            <div className="space-y-2">
              {searchResults.map((track) => (
                <div
                  key={track.id}
                  onClick={() => playTrack(track, searchResults)}
                  className="flex items-center justify-between p-2 rounded-2xl liquid-glass-card active:scale-[0.99] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={track.cover}
                      alt={track.title}
                      className="w-12 h-12 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{track.title}</p>
                      <p className="text-xs text-white/60 truncate">{track.artist}</p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => toggleFavorite(track, e)}
                    className="p-2 text-white/70"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        favorites.some((f) => f.id === track.id)
                          ? 'fill-emerald-400 text-emerald-400'
                          : ''
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'library' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-bold tracking-tight">Tu biblioteca</h1>
              <span className="text-xs text-white/60">{favorites.length} guardadas</span>
            </div>

            {favorites.length === 0 ? (
              <div className="p-8 rounded-3xl liquid-glass-card text-center space-y-2">
                <p className="text-sm font-semibold">Aún no tienes canciones guardadas</p>
                <p className="text-xs text-white/60">
                  Pulsa el corazón en cualquier canción para añadirla aquí.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {favorites.map((track) => (
                  <div
                    key={track.id}
                    onClick={() => playTrack(track, favorites)}
                    className="flex items-center justify-between p-2 rounded-2xl liquid-glass-card cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={track.cover}
                        alt={track.title}
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{track.title}</p>
                        <p className="text-xs text-white/60 truncate">{track.artist}</p>
                      </div>
                    </div>
                    <button
                      onClick={(e) => toggleFavorite(track, e)}
                      className="p-2 text-emerald-400"
                    >
                      <Heart className="w-4 h-4 fill-emerald-400" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* MINI REPRODUCTOR FLOTANTE + BARRA INFERIOR LIQUID GLASS */}
      <div className="fixed bottom-0 inset-x-0 z-30 px-3 pb-3 pt-2 max-w-md mx-auto space-y-2 bg-gradient-to-t from-[#070709] via-[#070709]/90 to-transparent">
        {currentTrack && (
          <div
            onClick={() => setExpanded(true)}
            className="relative overflow-hidden rounded-2xl liquid-glass px-3 py-2 flex items-center justify-between cursor-pointer active:scale-[0.99] transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={currentTrack.cover}
                alt={currentTrack.title}
                className="w-10 h-10 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{currentTrack.title}</p>
                <p className="text-[11px] text-white/65 truncate">
                  {statusMsg || currentTrack.artist}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={(e) => toggleFavorite(currentTrack, e)}
                className="p-2 text-white/80"
              >
                <Heart
                  className={`w-4 h-4 ${isFav ? 'fill-emerald-400 text-emerald-400' : ''}`}
                />
              </button>
              <button
                onClick={togglePlay}
                className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center active:scale-90 transition"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-black" />
                ) : (
                  <Play className="w-4 h-4 fill-black ml-0.5" />
                )}
              </button>
            </div>

            {/* Barra de progreso ultrafina inferior */}
            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/15">
              <div
                className="h-full bg-white transition-all duration-150"
                style={{ width: `${duration ? (progress / duration) * 100 : 0}%` }}
              />
            </div>
          </div>
        )}

        {/* Navegación inferior 3 pestañas estilo Spotify */}
        <nav className="rounded-2xl liquid-glass py-2 px-6 flex items-center justify-around">
          <button
            onClick={() => setTab('home')}
            className={`flex flex-col items-center gap-1 text-[10px] font-medium transition ${
              tab === 'home' ? 'text-white' : 'text-white/50'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Inicio</span>
          </button>
          <button
            onClick={() => setTab('search')}
            className={`flex flex-col items-center gap-1 text-[10px] font-medium transition ${
              tab === 'search' ? 'text-white' : 'text-white/50'
            }`}
          >
            <Search className="w-5 h-5" />
            <span>Buscar</span>
          </button>
          <button
            onClick={() => setTab('library')}
            className={`flex flex-col items-center gap-1 text-[10px] font-medium transition ${
              tab === 'library' ? 'text-white' : 'text-white/50'
            }`}
          >
            <Library className="w-5 h-5" />
            <span>Tu biblioteca</span>
          </button>
        </nav>
      </div>

      {/* REPRODUCTOR EXPANDIDO PANTALLA COMPLETA */}
      {expanded && currentTrack && (
        <div className="fixed inset-0 z-50 bg-[#070709] flex flex-col justify-between px-6 pt-8 pb-8 max-w-md mx-auto overflow-y-auto">
          <div
            className="pointer-events-none fixed inset-0 opacity-45 blur-[100px]"
            style={{
              background: `radial-gradient(circle at 30% 20%, ${ambientColors[0]}, transparent 60%), radial-gradient(circle at 80% 70%, ${ambientColors[1]}, transparent 60%)`
            }}
          />

          <div className="relative z-10 flex items-center justify-between">
            <button
              onClick={() => setExpanded(false)}
              className="p-2 rounded-full liquid-glass-card"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
            <span className="text-xs font-semibold tracking-wider uppercase text-white/75">
              Sonando ahora
            </span>
            <button
              onClick={() => setShowLyrics(!showLyrics)}
              className={`p-2 rounded-full transition ${
                showLyrics ? 'bg-white text-black' : 'liquid-glass-card text-white'
              }`}
            >
              <Mic2 className="w-4 h-4" />
            </button>
          </div>

          {!showLyrics ? (
            <div className="relative z-10 my-auto py-6">
              <div className="w-full aspect-square rounded-3xl overflow-hidden shadow-2xl border border-white/10">
                <img
                  src={currentTrack.cover}
                  alt={currentTrack.title}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          ) : (
            <div className="relative z-10 my-4 flex-1 rounded-3xl liquid-glass p-5 overflow-y-auto no-scrollbar">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-3">
                Letra
              </p>
              {loadingLyrics ? (
                <p className="text-sm text-white/60">Cargando letra...</p>
              ) : (
                <p className="text-base font-semibold leading-relaxed whitespace-pre-line text-white/95">
                  {lyrics}
                </p>
              )}
            </div>
          )}

          <div className="relative z-10 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-bold truncate">{currentTrack.title}</h2>
                <p className="text-sm text-white/65 truncate">
                  {statusMsg || currentTrack.artist}
                </p>
              </div>
              <button onClick={(e) => toggleFavorite(currentTrack, e)} className="p-2">
                <Heart
                  className={`w-6 h-6 ${isFav ? 'fill-emerald-400 text-emerald-400' : 'text-white/70'}`}
                />
              </button>
            </div>

            {/* Línea de tiempo */}
            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={duration || 100}
                value={progress}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setProgress(val);
                  if (audioRef.current) audioRef.current.currentTime = val;
                }}
                className="w-full accent-white h-1 bg-white/20 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-white/60 font-medium">
                <span>{formatTime(progress)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Controles principales */}
            <div className="flex items-center justify-between pt-1">
              <button className="p-2 text-white/60 hover:text-white">
                <Shuffle className="w-5 h-5" />
              </button>
              <button onClick={handlePrev} className="p-2 text-white active:scale-90 transition">
                <SkipBack className="w-7 h-7 fill-white" />
              </button>
              <button
                onClick={togglePlay}
                className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-xl active:scale-95 transition"
              >
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-black" />
                ) : (
                  <Play className="w-7 h-7 fill-black ml-1" />
                )}
              </button>
              <button onClick={handleNext} className="p-2 text-white active:scale-90 transition">
                <SkipForward className="w-7 h-7 fill-white" />
              </button>
              <button className="p-2 text-white/60 hover:text-white">
                <Repeat className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIGURACIÓN INSTANCIA PIPED */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-5">
          <div className="w-full max-w-sm rounded-3xl liquid-glass p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Instancia API Pública</h3>
              <button onClick={() => setShowSettings(false)} className="text-white/60">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-white/70 leading-relaxed">
              La app ya rota automáticamente entre 5 APIs públicas de Piped para canciones enteras.
              Si quieres priorizar una instancia concreta, pégala aquí (opcional):
            </p>
            <input
              type="text"
              value={tempUrl}
              onChange={(e) => setTempUrl(e.target.value)}
              placeholder="https://pipedapi.kavin.rocks"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white focus:outline-none"
            />
            <button
              onClick={() => {
                localStorage.setItem('lamusic_backend', tempUrl.trim());
                setCustomApi(tempUrl.trim());
                setShowSettings(false);
              }}
              className="w-full py-2.5 rounded-xl bg-white text-black text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" /> Guardar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
