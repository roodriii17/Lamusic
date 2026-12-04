import { Innertube, UniversalCache } from 'youtubei.js';
import { Readable } from 'stream';

let yt = null;

export default async function handler(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).send('Falta id');

  // 1. Intentar extracción directa con youtubei.js
  try {
    if (!yt) {
      yt = await Innertube.create({
        cache: new UniversalCache(false),
        generate_session_locally: true
      });
    }

    for (const client of ['IOS', 'TV_EMBEDDED', 'ANDROID']) {
      try {
        const info = await yt.getBasicInfo(id, client);
        const format =
          info.chooseFormat({ type: 'audio', quality: 'best', format: 'mp4' }) ||
          info.chooseFormat({ type: 'audio', quality: 'best' });

        if (!format) continue;
        const streamUrl = format.url || (await format.decipher(yt.session.player));
        if (!streamUrl || typeof streamUrl !== 'string') continue;

        const headers = {
          'User-Agent':
            client === 'IOS'
              ? 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)'
              : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        };
        if (req.headers.range) headers.Range = req.headers.range;

        const attempt = await fetch(streamUrl, { headers });
        if ((attempt.ok || attempt.status === 206) && attempt.body) {
          res.status(attempt.status);
          res.setHeader('Content-Type', attempt.headers.get('content-type') || 'audio/mp4');
          if (attempt.headers.get('content-length')) {
            res.setHeader('Content-Length', attempt.headers.get('content-length'));
          }
          if (attempt.headers.get('content-range')) {
            res.setHeader('Content-Range', attempt.headers.get('content-range'));
          }
          res.setHeader('Accept-Ranges', 'bytes');
          return Readable.fromWeb(attempt.body).pipe(res);
        }
      } catch {
        // Siguiente cliente
      }
    }
  } catch {
    // Pasa al respaldo
  }

  // 2. Respaldo si YouTube bloquea la IP de Vercel (túnel directo de audio)
  const cobaltInstances = [
    'https://api.cobalt.tools',
    'https://cobalt-api.kwiatekmiki.com',
    'https://cobalt.canine.tools'
  ];

  for (const base of cobaltInstances) {
    try {
      const cRes = await fetch(base, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          url: `https://www.youtube.com/watch?v=${id}`,
          downloadMode: 'audio',
          audioFormat: 'mp3'
        })
      });

      if (!cRes.ok) continue;
      const data = await cRes.json();
      if (data.url) {
        return res.redirect(302, data.url);
      }
    } catch {
      // Siguiente instancia
    }
  }

  return res.status(502).send('No se pudo obtener el flujo de audio');
}
