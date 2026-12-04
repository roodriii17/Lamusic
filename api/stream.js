import { Readable } from 'stream';

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://api.piped.projectsegfau.lt',
  'https://pipedapi.moomoo.me',
  'https://pipedapi.leptons.xyz'
];

const INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.jing.rocks',
  'https://yt.artemislena.eu',
  'https://invidious.privacyredirect.com'
];

async function fetchWithTimeout(url, options = {}, ms = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).send('Falta id');

  const rangeHeader = req.headers.range;
  const audioReqHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  };
  if (rangeHeader) audioReqHeaders.Range = rangeHeader;

  // 1. Intentar con instancias de Invidious (proxy local=true)
  for (const base of INVIDIOUS_INSTANCES) {
    try {
      const proxyUrl = `${base}/latest_version?id=${encodeURIComponent(id)}&itag=140&local=true`;
      const attempt = await fetchWithTimeout(proxyUrl, { headers: audioReqHeaders }, 5000);

      if ((attempt.ok || attempt.status === 206) && attempt.body) {
        const contentType = attempt.headers.get('content-type') || '';
        if (contentType.includes('audio') || contentType.includes('octet-stream')) {
          res.status(attempt.status);
          res.setHeader('Content-Type', contentType || 'audio/mp4');
          if (attempt.headers.get('content-length')) {
            res.setHeader('Content-Length', attempt.headers.get('content-length'));
          }
          if (attempt.headers.get('content-range')) {
            res.setHeader('Content-Range', attempt.headers.get('content-range'));
          }
          res.setHeader('Accept-Ranges', 'bytes');
          return Readable.fromWeb(attempt.body).pipe(res);
        }
      }
    } catch {
      // Siguiente instancia
    }
  }

  // 2. Intentar con instancias de Piped
  for (const base of PIPED_INSTANCES) {
    try {
      const metaRes = await fetchWithTimeout(`${base}/streams/${encodeURIComponent(id)}`, {}, 4500);
      if (!metaRes.ok) continue;

      const data = await metaRes.json();
      const streams = (data.audioStreams || [])
        .filter((s) => s.url && (s.mimeType?.includes('mp4') || s.mimeType?.includes('webm')))
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

      if (streams.length === 0) continue;

      const attempt = await fetchWithTimeout(streams[0].url, { headers: audioReqHeaders }, 5000);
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
      // Siguiente instancia
    }
  }

  return res.status(502).send('No se pudo obtener el flujo de audio en ninguna instancia');
}
