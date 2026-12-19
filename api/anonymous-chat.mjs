// Fixed-origin proxy for the existing SodamTalk chat store.
// Only the anonymous chat cookie is forwarded, never game/site credentials.
const upstream = 'https://sodam-talk.floweryjam1.chatgpt.site';
const actions = new Set(['rooms', 'room', 'chat', 'admin']);
const sessionPattern = /(?:^|;\s*)(sodam_session=[a-f0-9]{64})(?:;|$)/;
const maxBody = 12000;
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (!['GET','POST'].includes(req.method)) {
    res.setHeader('Allow','GET, POST');
    return res.status(405).json({error:'허용되지 않는 요청입니다.'});
  }
  const headers = new Headers({accept:'application/json'});
  const session = typeof req.headers.cookie === 'string' ? req.headers.cookie.match(sessionPattern)?.[1] : undefined;
  if (session) headers.set('cookie',session);
  const url = new URL('/api/chat',upstream);
  let body;
  if (req.method === 'GET') {
    const q = new URL(req.url,'https://example.invalid').searchParams;
    const action = q.get('action') || 'rooms';
    if (!actions.has(action)) return res.status(400).json({error:'잘못된 요청입니다.'});
    url.searchParams.set('action',action);
    const room = q.get('room');
    if (room) { if (!/^[a-f0-9]{16}$/.test(room)) return res.status(400).json({error:'채팅방 주소가 올바르지 않습니다.'}); url.searchParams.set('room', room); }
  } else {
    // Check same-origin BEFORE rewriting Origin for the fixed upstream service.
    const host = req.headers.host;
    const protocol = req.headers['x-forwarded-proto'] === 'http' ? 'http' : 'https';
    if (typeof host !== 'string' || req.headers.origin !== protocol+'://'+host || req.headers['sec-fetch-site'] === 'cross-site') {
      return res.status(403).json({error:'다른 사이트에서는 요청할 수 없습니다.'});
    }
    if (!String(req.headers['content-type']||'').includes('application/json')) return res.status(415).json({error:'JSON 요청이 필요합니다.'});
    try {
      body=typeof req.body==='string'?req.body:JSON.stringify(req.body);
      if (!body || body.length>maxBody) return res.status(413).json({error:'요청이 너무 큽니다.'});
      const parsed=JSON.parse(body);
      if (!parsed || Array.isArray(parsed)||typeof parsed!=='object') throw Error();
    } catch { return res.status(400).json({error:'잘못된 요청입니다.'}); }
    headers.set('content-type','application/json');
    headers.set('origin',upstream);
  }
  try {
    const response = await fetch(url,{method:req.method,headers,body,redirect:'error',signal:AbortSignal.timeout(7000)});
    const cookies = response.headers.getSetCookie();
    const sessionCookie = cookies.map(c=>c.match(sessionPattern)?.[1]).find(Boolean);
    if (sessionCookie) res.setHeader('Set-Cookie',sessionCookie+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000');
    const json=await response.json();
    return res.status(response.status).json(json);
  } catch {
    return res.status(502).json({error:'채팅 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'});
  }
}
