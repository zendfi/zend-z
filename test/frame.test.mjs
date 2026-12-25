import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../api/frame.js';

const listed = {
  slug: 'owambe',
  name: 'Owambe Rooms',
  tagline: 'Spend it all <before> the music stops.',
  icon_url: 'https://media.example/owambe.png',
  brand_color: '#052f26',
  standalone: true,
};

function withListing(body, status = 200) {
  globalThis.fetch = async () => new Response(JSON.stringify(body ?? {}), { status });
}

const get = (host, path = '/') =>
  handler(new Request(`https://${host}${path}`, { headers: { host } }));

test('an opted-in app gets a full-window frame of its own page, with its own look', async () => {
  withListing(listed);
  const r = await get('owambe.z.usezend.app', '/?room=KQ7M2D');
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /<title>Owambe Rooms<\/title>/);
  assert.match(html, /<meta name="theme-color" content="#052f26">/);
  assert.match(html, /<link rel="icon" href="https:\/\/media\.example\/owambe\.png">/);
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  assert.match(html, /<iframe id="f" src="https:\/\/app\.usezend\.app\/apps\/owambe\?room=KQ7M2D&amp;embed=1"/);
  // Words from the listing are escaped, never raw markup.
  assert.ok(!html.includes('<before>'));
  assert.match(html, /&lt;before&gt;/);
});

test('the page only allows its own script, only Zend in a frame, and cannot itself be framed', async () => {
  withListing(listed);
  const r = await get('owambe.z.usezend.app');
  const csp = r.headers.get('content-security-policy');
  assert.match(csp, /frame-src https:\/\/app\.usezend\.app;/);
  assert.match(csp, /script-src 'sha256-[A-Za-z0-9+/=]+'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.ok(!csp.includes('unsafe-inline') || csp.includes("style-src 'unsafe-inline'"));
  assert.ok(!/script-src[^;]*unsafe-inline/.test(csp));
});

test('the app can not smuggle its own embed flag or break out of the address', async () => {
  withListing(listed);
  const html = await (await get('owambe.z.usezend.app', '/?embed=0&x=%22%3E%3Cscript%3E')).text();
  assert.match(html, /embed=1/);
  assert.ok(!html.includes('embed=0'));
  assert.ok(!html.includes('"><script>'));
});

test('an app that has not asked for its own address opens on app.usezend.app', async () => {
  withListing({ ...listed, standalone: false });
  const r = await get('owambe.z.usezend.app', '/?room=A');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'https://app.usezend.app/apps/owambe?room=A');
});

test('an app that is not listed opens on app.usezend.app too', async () => {
  withListing({ error: 'NOT_FOUND' }, 404);
  const r = await get('secret.z.usezend.app');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'https://app.usezend.app/apps/secret');
});

test('Zend being unreachable sends people to app.usezend.app, never a blank page', async () => {
  globalThis.fetch = async () => {
    throw new Error('down');
  };
  const r = await get('owambe.z.usezend.app');
  assert.equal(r.status, 302);
});

test('only a real ZApp address is served; anything else goes to Discover', async () => {
  withListing(listed);
  for (const host of ['z.usezend.app', 'usezend.app', 'owambe.usezend.app', 'a.b.z.usezend.app', 'evil.example', '-x.z.usezend.app']) {
    const r = await get(host);
    assert.equal(r.status, 302, host);
    assert.equal(r.headers.get('location'), 'https://discover.usezend.app', host);
  }
});

test('other paths belong to app.usezend.app', async () => {
  withListing(listed);
  const r = await get('owambe.z.usezend.app', '/i/int_abc123');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'https://app.usezend.app/i/int_abc123');
  const other = await get('owambe.z.usezend.app', '/anything-else');
  assert.equal(other.headers.get('location'), 'https://app.usezend.app/apps/owambe');
});

test('the manifest lets the app be installed with its own name, colour and icon', async () => {
  withListing(listed);
  const r = await get('owambe.z.usezend.app', '/manifest.webmanifest');
  assert.equal(r.headers.get('content-type'), 'application/manifest+json');
  const m = await r.json();
  assert.equal(m.name, 'Owambe Rooms');
  assert.equal(m.display, 'standalone');
  assert.equal(m.theme_color, '#052f26');
  assert.equal(m.icons[0].src, 'https://media.example/owambe.png');
});

test('a made-up colour or icon address falls back to Zend paper and no icon', async () => {
  withListing({ ...listed, brand_color: 'red; background:url(x)', icon_url: 'javascript:alert(1)' });
  const html = await (await get('owambe.z.usezend.app')).text();
  assert.match(html, /theme-color" content="#f2f1ed"/);
  assert.ok(!html.includes('javascript:'));
});
