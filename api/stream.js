import { Innertube, UniversalCache } from 'youtubei.js';
import { Readable } from 'stream';

let yt = null;

export default async function handler(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).send('Falta id');

  try {
    if (!yt) {
      yt = await Innertube.create({ cache: new UniversalCache(false) });
    }

    const info = await yt.getBasicInfo(id, 'IOS');
    const format = info.chooseFormat({ type: 'audio', quality: 'best' });
    const streamUrl = format?.decipher(yt.session.player);

    if (!streamUrl) return res.status(404).send('Audio no encontrado');

    const headers = {
      'User-Agent': 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)'
    };
    if (req.headers.range) {
      headers.Range = req.headers.range;
    }

    const upstream = await fetch(streamUrl, { headers });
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
