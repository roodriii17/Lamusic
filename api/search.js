import { Innertube, UniversalCache } from 'youtubei.js';

let yt = null;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = req.query.q;
  if (!q) return res.status(400).json({ error: 'Falta q' });

  try {
    if (!yt) {
      yt = await Innertube.create({ cache: new UniversalCache(false) });
    }
    const search = await yt.music.search(q, { type: 'song' });
    const songs = (search.results || []).slice(0, 25).map((item) => {
      const thumbs = item.thumbnails || [];
      return {
        id: item.id,
        title: item.title || 'Sin título',
        artist: item.artists?.map((a) => a.name).join(', ') || 'Artista',
        album: item.album?.name || '',
        cover: thumbs[thumbs.length - 1]?.url || '',
        source: 'ytmusic'
      };
    });
    return res.status(200).json(songs);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
