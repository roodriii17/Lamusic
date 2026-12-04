import { Innertube, UniversalCache } from 'youtubei.js';
import { Readable } from 'stream';

let yt = null;

const CLIENTS = ['TV', 'ANDROID', 'IOS', 'WEB'];

export default async function handler(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).send('Falta id');

  try {
    if (!yt) {
      yt = await Innertube.create({ cache: new UniversalCache(false) });
    }

    let upstream = null;

    for (const client of CLIENTS) {
      try {
        const info = await yt.getBasicInfo(id, client);
        const format =
          info.chooseFormat({ type: 'audio', quality: 'best', format: 'mp4' }) ||
          info.chooseFormat({ type: 'audio', quality: 'best' });

        const streamUrl = format?.decipher(yt.session.player);
        if (!streamUrl) continue;

        const headers = {
          'User-Agent':
            client === 'IOS'
              ? 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)'
              : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'
        };
        if (req.headers.range) {
          headers.Range = req.headers.range;
        }

        const attempt = await fetch(streamUrl, { headers });
        if (attempt.ok || attempt.status === 206) {
          upstream = attempt;
          break;
        }
      } catch {
        // Prueba el siguiente cliente si este falla
      }
    }

    if (!upstream || !upstream.body) {
      return res.status(502).send('YouTube bloqueó todos los clientes de audio');
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
    if (upstream.headers.get('content-length')) {
      res.setHeader('Content-Length', upstream.headers.get('content-length'));
    }
    if (upstream.headers.get('content-range')) {
      res.setHeader('Content-Range', upstream.headers.get('content-range'));
    }
    res.setHeader('Accept-Ranges', 'bytes');

    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    res.status(500).send(err.message);
  }
}
