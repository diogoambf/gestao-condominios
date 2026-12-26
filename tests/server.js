const fs = require('fs');

// A small stand-in for Supabase: one account, one table, and the requests the site makes.
const URL_ = 'https://teste.supabase.co';
const USER = { id: '11111111-1111-1111-1111-111111111111', email: 'ana@teste.pt', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

function createServer() {
  const rows = new Map(); // "collection/id" → { colecao, id, dados, atualizado }
  let clock = 0;
  const server = {
    rows,
    /** Called before each request is answered. Used to make things happen at the worst moment. */
    before: async () => {},
    data: (collection, id) => rows.get(collection + '/' + id)?.dados,
    all: collection => [...rows.values()].filter(r => r.colecao === collection),
    put(colecao, id, dados) {
      const stamp = `2026-12-23T12:00:00.${String(++clock).padStart(6, '0')}+00:00`;
      rows.set(colecao + '/' + id, { colecao, id, dados, atualizado: stamp });
    },
  };

  server.handle = async route => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const method = request.method();
    const reply = (status, body) =>
      route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) });
    if (method === 'OPTIONS') return reply(200);
    await server.before(method, pathname, searchParams, request);
    if (pathname.endsWith('/tenho_acesso')) return reply(200, true);
    if (pathname.endsWith('/user')) return reply(200, USER);
    if (!pathname.endsWith('/documentos')) return reply(404, {});

    const wanted = ['colecao', 'id', 'atualizado'].filter(k => searchParams.has(k)).map(k => [k, searchParams.get(k).replace(/^eq\./, '')]);
    const found = [...rows.values()].filter(r => wanted.every(([k, v]) => r[k] === v));
    const single = (request.headers().accept || '').includes('vnd.pgrst.object');
    const answer = list => (single ? reply(list.length ? 200 : 406, list[0] || { code: 'PGRST116' }) : reply(200, list));
    if (method === 'GET') return answer(found.slice(Number(searchParams.get('offset') || 0)));
    if (method === 'DELETE') {
      found.forEach(r => rows.delete(r.colecao + '/' + r.id));
      return answer(found);
    }
    const body = request.postDataJSON();
    if (method === 'PATCH') {
      found.forEach(r => server.put(r.colecao, r.id, body.dados));
      return answer(found.map(r => rows.get(r.colecao + '/' + r.id)));
    }
    const list = [].concat(body);
    const replaces = (request.headers().prefer || '').includes('merge-duplicates');
    if (!replaces && list.some(r => rows.has(r.colecao + '/' + r.id))) return reply(409, { code: '23505', message: 'duplicate key' });
    list.forEach(r => server.put(r.colecao, r.id, r.dados));
    return reply(201, list.map(r => rows.get(r.colecao + '/' + r.id)));
  };

  /** Opens the site on a new device, already signed in. */
  server.device = async browser => {
    const context = await browser.newContext({ acceptDownloads: true });
    const html = fs.readFileSync('index.html', 'utf8').replace(/CLOUD=\{[^}]*\}/, `CLOUD={url:'${URL_}',key:'public',google:true}`);
    await context.route(url => url.pathname === '/' && url.hostname === '127.0.0.1', r => r.fulfill({ body: html, contentType: 'text/html' }));
    await context.route(URL_ + '/**', server.handle);
    const now = new Date('2026-12-23T12:00:00Z');
    const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    const exp = Math.floor(now / 1000) + 86400;
    const token = [part({ alg: 'HS256', typ: 'JWT' }), part({ sub: USER.id, email: USER.email, exp, role: 'authenticated' }), 'c2ln'].join('.');
    await context.addInitScript(session => (localStorage['sb-teste-auth-token'] = session),
      JSON.stringify({ access_token: token, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: 'r', user: USER }));
    const page = await context.newPage();
    page.problems = [];
    page.on('pageerror', e => page.problems.push(e.message));
    await page.clock.setFixedTime(now);
    return page;
  };
  return server;
}

module.exports = { createServer };
