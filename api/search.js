import { Innertube, UniversalCache } from 'youtubei.js';

let yt = null;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = req.query.q;
  if (!q) return res.status(400).json({ error: 'Falta q' });

  try {
    if (!yt) {
      yt = await Innertube.create({
        cache: new UniversalCache(false),
        retrieve_player: false
      });
    }

    let songs = [];

    // 1. Buscar en YouTube Music extrayendo los resultados de sus estanterías
    try {
      const musicSearch = await yt.music.search(q, { type: 'song' });
      let rawItems = musicSearch.results || [];

      if (rawItems.length === 0 && Array.isArray(musicSearch.contents)) {
        for (const shelf of musicSearch.contents) {
          if (Array.isArray(shelf.contents)) {
            rawItems.push(...shelf.contents);
          }
        }
      }

      songs = rawItems
        .filter((item) => item && item.id)
        .slice(0, 25)
        .map((item) => {
          const thumbs = item.thumbnails || item.thumbnail?.contents || [];
          const cover = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
          return {
            id: item.id,
            title: item.title?.toString() || item.name || 'Sin título',
            artist: item.artists?.map((a) => a.name).join(', ') || item.author?.name || 'Artista',
            album: item.album?.name || '',
            cover,
            source: 'ytmusic'
          };
        });
    } catch (musicErr) {
      console.error('Fallo en yt.music.search:', musicErr.message);
    }

    // 2. Respaldo automático con búsqueda estándar si YT Music devuelve vacío
    if (songs.length === 0) {
      const vidSearch = await yt.search(`${q} audio`, { type: 'video' });
      const videos = vidSearch.videos || vidSearch.results || [];
      songs = videos
        .filter((v) => v && v.id)
        .slice(0, 20)
        .map((v) => ({
          id: v.id,
          title: v.title?.toString() || 'Sin título',
          artist: (v.author?.name || 'Artista').replace(' - Topic', ''),
          album: '',
          cover: v.best_thumbnail?.url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
          source: 'youtube'
        }));
    }

    return res.status(200).json(songs);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
