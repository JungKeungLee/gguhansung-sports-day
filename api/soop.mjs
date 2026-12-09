import {
  RestrictedRoomError,
  resolveNodeChannel,
  serializeChannelResolutionError,
} from 'soop-chat';

const validId = /^[a-z0-9_]{2,50}$/i;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ message: 'GET 요청만 지원합니다.' });
  }

  const query = new URL(req.url, 'https://pinball.invalid').searchParams;
  const streamerId = query.get('id');
  const signal = AbortSignal.timeout(8000);
  if (streamerId !== null) {
    if (!validId.test(streamerId)) return res.status(400).json({ message: 'SOOP ID를 확인해 주세요.' });
    try {
      const channel = await resolveNodeChannel(streamerId, { signal });
      return res.status(200).json(channel);
    } catch (error) {
      return res.status(error instanceof RestrictedRoomError ? 403 : 503).json(serializeChannelResolutionError(error));
    }
  }

  const keyword = query.get('search')?.trim();
  if (!keyword || keyword.length > 50) return res.status(400).json({ message: '검색어를 확인해 주세요.' });
  try {
    const url = new URL('https://sch.sooplive.com/api.php');
    url.search = new URLSearchParams({ m: 'bjSearch', szKeyword: keyword }).toString();
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Search failed');
    const data = await response.json();
    if (Number(data.RESULT) !== 1 || !Array.isArray(data.DATA)) throw new Error('Invalid search response');
    const channels = data.DATA
      .filter(row => typeof row?.user_id === 'string' && validId.test(row.user_id) && typeof row.user_nick === 'string')
      .slice(0, 12)
      .map(row => ({ id: row.user_id.toLowerCase(), name: row.user_nick }));
    return res.status(200).json(channels);
  } catch {
    return res.status(502).json({ message: 'SOOP 검색에 실패했어요. 잠시 후 다시 시도해 주세요.' });
  }
}
