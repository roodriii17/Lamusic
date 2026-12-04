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
  Mic2,
  X,
  Plus,
  Check,
  Trash2,
  ArrowLeft,
  ListMusic
} from 'lucide-react';

const DEFAULT_QUERIES = [
  'Anuel AA',
  'Bad Bunny',
  'Feid',
  'Quevedo',
  'Rauw Alejandro',
  'Myke Towers'
];

export default function App() {
  const [tab, setTab] = useState('home');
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

  const [playlists, setPlaylists] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('lamusic_playlists') || '[]');
    } catch {
      return [];
    }
  });
  const [activePlaylistId, setActivePlaylistId] = useState(null);
  const [trackToAdd, setTrackToAdd] = useState(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [creatingInLib, setCreatingInLib] = useState(false);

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

  const playerRef = useRef(null);
  const playerReadyRef = useRef(false);
  const pendingTrackRef = useRef(null);
  const queueRef = useRef([]);
  const currentTrackRef = useRef(null);
  const triedFallbackRef = useRef(false);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    localStorage.setItem('lamusic_favs', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem('lamusic_playlists', JSON.stringify(playlists));
  }, [playlists]);

  async function fetchTracks(q) {
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) return data;
      }
    } catch (e) {
      console.error('Error buscando canciones:', e);
    }
    return [];
  }

  // Inicializar motor oficial de YouTube cumpliendo tamaño mínimo en viewport
  useEffect(() => {
    function createPlayer() {
      if (playerRef.current) return;
      playerRef.current = new window.YT.Player('yt-hidden-player', {
        height: '240',
        width: '240',
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin
        },
        events: {
          onReady: (e) => {
            playerReadyRef.current = true;
            e.target.setVolume(100);
            if (pendingTrackRef.current) {
              e.target.loadVideoById(pendingTrackRef.current.id);
              e.target.playVideo();
              pendingTrackRef.current = null;
            }
          },
          onStateChange: (event) => {
            if (event.data === 1) {
              setIsPlaying(true);
              setStatusMsg('');
              const dur = playerRef.current?.getDuration?.() || 0;
              if (dur > 0) setDuration(dur);
            } else if (event.data === 2) {
              setIsPlaying(false);
            } else if (event.data === 3) {
              setStatusMsg('Cargando audio...');
            } else if (event.data === 0) {
              setIsPlaying(false);
              const q = queueRef.current;
              const cur = currentTrackRef.current;
              if (q.length && cur) {
                const idx = q.findIndex((t) => t.id === cur.id);
                const next = q[(idx + 1) % q.length];
                if (next) playTrack(next);
              }
            }
          },
          onError: async () => {
            const cur = currentTrackRef.current;
            // Si la pista oficial tiene bloqueo de inserción, buscar versión alternativa
            if (cur && !triedFallbackRef.current) {
              triedFallbackRef.current = true;
              setStatusMsg('Buscando versión sin bloqueo...');
              const altTracks = await fetchTracks(`${cur.title} ${cur.artist} letra`);
              const alt = altTracks.find((t) => t.id !== cur.id);
              if (alt && playerRef.current && playerReadyRef.current) {
                playerRef.current.loadVideoById(alt.id);
                playerRef.current.playVideo();
                return;
              }
            }

            setStatusMsg('No disponible, pasando...');
            const q = queueRef.current;
            if (q.length > 1 && cur) {
              const idx = q.findIndex((t) => t.id === cur.id);
              const next = q[(idx + 1) % q.length];
              if (next) setTimeout(() => playTrack(next), 800);
            }
          }
        }
      });
    }

    if (window.YT && window.YT.Player) {
      createPlayer();
    } else {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);
      window.onYouTubeIframeAPIReady = createPlayer;
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      if (playerRef.current && playerReadyRef.current && isPlaying) {
        const cur = playerRef.current.getCurrentTime?.() || 0;
        const dur = playerRef.current.getDuration?.() || 0;
        setProgress(cur);
        if (dur > 0) setDuration(dur);
      }
    }, 500);
    return () => clearInterval(interval);
  }, [isPlaying]);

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
  }, []);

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
  }, [searchQuery]);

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

  function playTrack(track, listContext = null) {
    if (listContext) setQueue(listContext);
    triedFallbackRef.current = false;
    setCurrentTrack(track);
    setProgress(0);
    setDuration(0);
    setStatusMsg('Cargando audio...');

    if (playerRef.current && playerReadyRef.current) {
      playerRef.current.loadVideoById(track.id);
      playerRef.current.playVideo();
    } else {
      pendingTrackRef.current = track;
    }

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'La Music',
        artwork: [{ src: track.cover, sizes: '512x512', type: 'image/jpeg' }]
      });
      navigator.mediaSession.setActionHandler('play', () => {
        playerRef.current?.playVideo();
        setIsPlaying(true);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        playerRef.current?.pauseVideo();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
    }
  }

  function togglePlay(e) {
    if (e) e.stopPropagation();
    if (!currentTrack) return;
    if (!playerRef.current || !playerReadyRef.current) {
      playTrack(currentTrack);
      return;
    }

    if (isPlaying) {
      playerRef.current.pauseVideo();
      setIsPlaying(false);
    } else {
      const state = playerRef.current.getPlayerState?.();
      if (state === 2 || state === 5) {
        playerRef.current.playVideo();
        setIsPlaying(true);
      } else {
        playTrack(currentTrack);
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

  function createPlaylist(name, initialTrack = null) {
    const clean = name.trim();
    if (!clean) return;
    const newPl = {
      id: Date.now().toString(),
      name: clean,
      tracks: initialTrack ? [initialTrack] : []
    };
    setPlaylists([newPl, ...playlists]);
    setNewPlaylistName('');
    setCreatingInLib(false);
    if (initialTrack) {
      setTrackToAdd(null);
    }
  }

  function toggleTrackInPlaylist(playlistId, track) {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.tracks.some((t) => t.id === track.id);
        return {
          ...pl,
          tracks: exists
            ? pl.tracks.filter((t) => t.id !== track.id)
            : [...pl.tracks, track]
        };
      })
    );
  }

  function deletePlaylist(playlistId) {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
    if (activePlaylistId === playlistId) setActivePlaylistId(null);
  }

  function formatTime(sec) {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  const isFav = currentTrack && favorites.some((f) => f.id === currentTrack.id);
  const activePlaylist = playlists.find((p) => p.id === activePlaylistId);

  return (
    <div className="relative min-h-screen bg-[#070709] text-white overflow-hidden select-none">
      {/* Reproductor dentro del viewport (>=240x240) tapado por la interfaz para evitar bloqueo de Chrome */}
      <div className="fixed inset-0 m-auto w-[240px] h-[240px] z-0 opacity-[0.01] pointer-events-none">
        <div id="yt-hidden-player" />
      </div>

      {/* Luces ambientales Liquid Glass */}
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
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full liquid-glass flex items-center justify-center text-xs font-bold">
                  LM
                </div>
                <h1 className="text-xl font-bold tracking-tight">La Music</h1>
              </div>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-full liquid-glass-card text-emerald-400">
                YT Music HD
              </span>
            </div>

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
                    <div className="flex items-center shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setTrackToAdd(track);
                        }}
                        className="p-2 text-white/60 hover:text-white"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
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
              <p className="text-xs text-white/60 text-center py-6">Buscando en YouTube Music...</p>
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
                  <div className="flex items-center shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setTrackToAdd(track);
                      }}
                      className="p-2 text-white/60 hover:text-white"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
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
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'library' && !activePlaylist && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-bold tracking-tight">Tu biblioteca</h1>
              <button
                onClick={() => setCreatingInLib(!creatingInLib)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass text-xs font-semibold active:scale-95 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva playlist</span>
              </button>
            </div>

            {creatingInLib && (
              <div className="p-3.5 rounded-2xl liquid-glass space-y-3">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Nombre de tu playlist..."
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 text-sm text-white placeholder-white/50 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => {
                      setCreatingInLib(false);
                      setNewPlaylistName('');
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs text-white/70"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={() => createPlaylist(newPlaylistName)}
                    className="px-4 py-1.5 rounded-xl bg-white text-black text-xs font-bold"
                  >
                    Crear
                  </button>
                </div>
              </div>
            )}

            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/50">
                Playlists ({playlists.length})
              </h2>
              {playlists.length === 0 ? (
                <div className="p-5 rounded-2xl liquid-glass-card text-center space-y-1">
                  <p className="text-xs font-semibold">No has creado ninguna playlist todavía</p>
                  <p className="text-[11px] text-white/55">
                    Pulsa "+ Nueva playlist" o el botón + en cualquier canción.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {playlists.map((pl) => (
                    <div
                      key={pl.id}
                      onClick={() => setActivePlaylistId(pl.id)}
                      className="flex items-center justify-between p-2.5 rounded-2xl liquid-glass-card active:scale-[0.99] transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {pl.tracks[0]?.cover ? (
                          <img
                            src={pl.tracks[0].cover}
                            alt={pl.name}
                            className="w-12 h-12 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                            <ListMusic className="w-5 h-5 text-white/60" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate">{pl.name}</p>
                          <p className="text-xs text-white/60">
                            {pl.tracks.length}{' '}
                            {pl.tracks.length === 1 ? 'canción' : 'canciones'}
                          </p>
                        </div>
                      </div>
                      {pl.tracks.length > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            playTrack(pl.tracks[0], pl.tracks);
                          }}
                          className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shrink-0"
                        >
                          <Play className="w-4 h-4 fill-black ml-0.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-white/50">
                  Tus Me gusta ({favorites.length})
                </h2>
              </div>

              {favorites.length === 0 ? (
                <div className="p-6 rounded-2xl liquid-glass-card text-center space-y-1">
                  <p className="text-xs font-semibold">Aún no tienes canciones guardadas</p>
                  <p className="text-[11px] text-white/55">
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
                      <div className="flex items-center shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setTrackToAdd(track);
                          }}
                          className="p-2 text-white/60 hover:text-white"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => toggleFavorite(track, e)}
                          className="p-2 text-emerald-400"
                        >
                          <Heart className="w-4 h-4 fill-emerald-400" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'library' && activePlaylist && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setActivePlaylistId(null)}
                className="p-2 rounded-full liquid-glass-card"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => deletePlaylist(activePlaylist.id)}
                className="p-2 rounded-full liquid-glass-card text-red-400"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-4">
              {activePlaylist.tracks[0]?.cover ? (
                <img
                  src={activePlaylist.tracks[0].cover}
                  alt={activePlaylist.name}
                  className="w-24 h-24 rounded-2xl object-cover shadow-xl shrink-0"
                />
              ) : (
                <div className="w-24 h-24 rounded-2xl liquid-glass flex items-center justify-center shrink-0">
                  <ListMusic className="w-9 h-9 text-white/60" />
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <h1 className="text-xl font-bold truncate">{activePlaylist.name}</h1>
                <p className="text-xs text-white/60">
                  {activePlaylist.tracks.length}{' '}
                  {activePlaylist.tracks.length === 1 ? 'canción' : 'canciones'}
                </p>
                {activePlaylist.tracks.length > 0 && (
                  <button
                    onClick={() => playTrack(activePlaylist.tracks[0], activePlaylist.tracks)}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-black text-xs font-bold active:scale-95 transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-black" />
                    <span>Reproducir</span>
                  </button>
                )}
              </div>
            </div>

            {activePlaylist.tracks.length === 0 ? (
              <div className="p-8 rounded-3xl liquid-glass-card text-center space-y-2">
                <p className="text-sm font-semibold">Esta playlist está vacía</p>
                <p className="text-xs text-white/60">
                  Busca canciones y pulsa el icono + para meterlas aquí.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {activePlaylist.tracks.map((track) => (
                  <div
                    key={track.id}
                    onClick={() => playTrack(track, activePlaylist.tracks)}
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
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTrackInPlaylist(activePlaylist.id, track);
                      }}
                      className="p-2 text-white/50 hover:text-red-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* MODAL AÑADIR A PLAYLIST */}
      {trackToAdd && (
        <div
          onClick={() => setTrackToAdd(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl liquid-glass p-5 space-y-4 border border-white/15"
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <p className="text-xs text-white/60">Añadir a playlist</p>
                <p className="text-sm font-bold truncate">{trackToAdd.title}</p>
              </div>
              <button
                onClick={() => setTrackToAdd(null)}
                className="p-1.5 rounded-full bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Crear nueva playlist..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-white/10 text-xs text-white placeholder-white/50 focus:outline-none"
              />
              <button
                onClick={() => createPlaylist(newPlaylistName, trackToAdd)}
                className="px-3.5 py-2 rounded-xl bg-white text-black text-xs font-bold shrink-0"
              >
                Crear
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-2 no-scrollbar">
              {playlists.map((pl) => {
                const included = pl.tracks.some((t) => t.id === trackToAdd.id);
                return (
                  <button
                    key={pl.id}
                    onClick={() => toggleTrackInPlaylist(pl.id, trackToAdd)}
                    className="w-full flex items-center justify-between p-2.5 rounded-2xl liquid-glass-card text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                        <ListMusic className="w-4 h-4 text-white/70" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{pl.name}</p>
                        <p className="text-[11px] text-white/55">
                          {pl.tracks.length} canciones
                        </p>
                      </div>
                    </div>
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center ${
                        included ? 'bg-emerald-400 text-black' : 'border border-white/30'
                      }`}
                    >
                      {included && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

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

            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/15">
              <div
                className="h-full bg-white transition-all duration-150"
                style={{ width: `${duration ? (progress / duration) * 100 : 0}%` }}
              />
            </div>
          </div>
        )}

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
            onClick={() => {
              setTab('library');
              setActivePlaylistId(null);
            }}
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
        <div className="fixed inset-0 z-40 bg-[#070709] flex flex-col justify-between px-6 pt-8 pb-8 max-w-md mx-auto overflow-y-auto">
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
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xl font-bold truncate">{currentTrack.title}</h2>
                <p className="text-sm text-white/65 truncate">
                  {statusMsg || currentTrack.artist}
                </p>
              </div>
              <div className="flex items-center shrink-0">
                <button
                  onClick={() => setTrackToAdd(currentTrack)}
                  className="p-2 text-white/75 hover:text-white"
                >
                  <Plus className="w-6 h-6" />
                </button>
                <button onClick={(e) => toggleFavorite(currentTrack, e)} className="p-2">
                  <Heart
                    className={`w-6 h-6 ${isFav ? 'fill-emerald-400 text-emerald-400' : 'text-white/70'}`}
                  />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={duration || 100}
                value={progress}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setProgress(val);
                  if (playerRef.current && playerReadyRef.current) {
                    playerRef.current.seekTo(val, true);
                  }
                }}
                className="w-full accent-white h-1 bg-white/20 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-white/60 font-medium">
                <span>{formatTime(progress)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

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
    </div>
  );
}
