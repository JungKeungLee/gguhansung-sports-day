import { resolveNodeChannel } from 'soop-chat';

// Only allow the roster's fixed channels and public SOOP thumbnails.
const channels = new Map(
  Object.entries({
    yappu: 'ekrekrnfl9',
    harunotsuki: 'tsukii0321',
    manjo: 'tadis6997',
    moya: 'neul0908',
    yuntami: 'dbsthdus111',
    yamuji: 'land4968',
    nanwony: 'whiteone325',
    kkutinho: 'aksen7833',
    kimokdok: 'niniru',
    damyu: 'not15987',
    bomsei: 'yjw5067',
  }),
);
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const member = new URL(req.url, 'https://kart.invalid').searchParams.get('member');
  const id = channels.get(member);
  if (!id) return res.status(400).end();
  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
  const signal = AbortSignal.timeout(6700);
  try {
    const { broadcastNo } = await resolveNodeChannel(id, { signal });
    if (!/^\d+$/.test(broadcastNo)) return res.status(204).end();
    const image = await fetch('https://liveimg.sooplive.com/m/' + broadcastNo, { signal, redirect: 'error' });
    if (!image.ok || !image.headers.get('content-type')?.startsWith('image/jpeg'))
      return res.status(204).end();
    const data = Buffer.from(await image.arrayBuffer());
    if (!data.length || data.length > 600000) return res.status(204).end();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).end(data);
  } catch {
    return res.status(204).end();
  }
}
