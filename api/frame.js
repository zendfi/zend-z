// <slug>.z.usezend.app: a ZApp at its own address (Vercel Edge Function).
//
// This page holds nothing but Zend. It is a full-window frame around Zend's own app page for the
// ZApp (`app.usezend.app/apps/<slug>?embed=1`), plus the things that make the address feel like
// the app's own: its name as the tab title, its icon as the favicon, its colour as the browser
// bar, a link preview (so the link shows the app, not "Zend"), and a web app manifest so it can be
// installed with its own icon. There is no header, no border, nothing of Zend drawn on top.
//
// Why a frame and not a second copy of Zend: sign-in, the money screens and the bridge to the app
// all stay on app.usezend.app, which is the origin every ZApp's SDK trusts. This page is the same
// site as app.usezend.app (usezend.app), so the frame sees the same sign-in without a second login.
//
// Safe by construction: only apps that are listed AND set `"standalone": true` in their manifest
// get a frame; anything else is sent to app.usezend.app. Nothing a developer writes is ever served
// from this origin. Copy follows .kiro/steering/user-facing-language.md.
export const config = { runtime: 'edge' };

const API_BASE = 'https://api.usezend.app';
const APP_ORIGIN = 'https://app.usezend.app';
const DISCOVER = 'https://discover.usezend.app';
const PAPER = '#f2f1ed';
const API_TIMEOUT_MS = 2000;
const HOST = /^([a-z0-9][a-z0-9-]{0,29}[a-z0-9])\.z\.usezend\.app$/;

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The listing the public store shows for this app, or null when it isn't listed (or can't be read). */
async function listing(slug) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/api/zend/v2/store/apps/${encodeURIComponent(slug)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const httpsOnly = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);
const hexColour = (c) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : null);

/** The address of the same thing on app.usezend.app (private apps, apps that haven't opted in, odd paths). */
function appUrl(slug, url) {
  const path = url.pathname === '/' ? '' : url.pathname;
  const to = path.startsWith('/i/') ? `${APP_ORIGIN}${path}` : `${APP_ORIGIN}/apps/${slug}`;
  return `${to}${url.search}`;
}

function redirect(to) {
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'public, s-maxage=60' } });
}

const SECURITY = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

// The page's one script lifts the splash when Zend has loaded. It is constant, so the policy
// allows it by hash instead of allowing inline script.
const REVEAL = "document.getElementById('f').addEventListener('load',function(){document.body.className='on'})";

async function sha256Base64(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  let bin = '';
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return btoa(bin);
}

function manifest(app, colour) {
  const icon = httpsOnly(app.icon_url);
  return {
    name: app.name,
    short_name: app.name.length > 12 ? app.name.slice(0, 12) : app.name,
    description: app.tagline || undefined,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: colour,
    theme_color: colour,
    icons: icon ? [{ src: icon, sizes: '512x512', type: 'image/png', purpose: 'any' }] : [],
  };
}

export default async function handler(request) {
  const url = new URL(request.url);
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host)
    .split(':')[0]
    .toLowerCase();
  const m = HOST.exec(host);
  // z.usezend.app itself, or something that isn't a ZApp's address: nothing here, so send people to Discover.
  if (!m) return redirect(DISCOVER);
  const slug = m[1];

  const app = await listing(slug);
  // Not on Discover, or hasn't asked for its own address: open it on app.usezend.app as usual.
  if (!app || app.standalone !== true || typeof app.name !== 'string') return redirect(appUrl(slug, url));

  const colour = hexColour(app.brand_color) || PAPER;
  if (url.pathname === '/manifest.webmanifest') {
    return new Response(JSON.stringify(manifest(app, colour)), {
      headers: {
        'Content-Type': 'application/manifest+json',
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        ...SECURITY,
      },
    });
  }
  // The root is the app. Interaction links (/i/…) and anything else belong to app.usezend.app.
  if (url.pathname !== '/') return redirect(appUrl(slug, url));

  // Launch params (?room=…) pass through to the app; `embed` is Zend's own and is always set here.
  const params = new URLSearchParams(url.search);
  params.delete('embed');
  params.set('embed', '1');
  const src = `${APP_ORIGIN}/apps/${slug}?${params.toString()}`;

  const name = esc(app.name);
  const tagline = esc(app.tagline || `${app.name} on Zend`);
  const icon = httpsOnly(app.icon_url);
  const canonical = esc(`${DISCOVER}/apps/${slug}`);
  const hash = await sha256Base64(REVEAL);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${name}</title>
<meta name="description" content="${tagline}">
<meta name="theme-color" content="${colour}">
<meta name="color-scheme" content="light dark">
<link rel="canonical" href="${canonical}">
<link rel="manifest" href="/manifest.webmanifest">
${icon ? `<link rel="icon" href="${esc(icon)}">\n<link rel="apple-touch-icon" href="${esc(icon)}">` : ''}
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="${name}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${name}">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${tagline}">
${icon ? `<meta property="og:image" content="${esc(icon)}">` : ''}
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${name}">
<meta name="twitter:description" content="${tagline}">
${icon ? `<meta name="twitter:image" content="${esc(icon)}">` : ''}
<style>
html,body{margin:0;height:100%;background:${colour};overflow:hidden}
#s{position:fixed;inset:0;display:grid;place-items:center}
#s img{width:88px;height:88px;border-radius:23%;box-shadow:0 14px 34px -14px rgba(0,0,0,.45)}
iframe{position:fixed;inset:0;width:100%;height:100%;border:0;opacity:0;transition:opacity .25s ease}
body.on iframe{opacity:1}
body.on #s{display:none}
@media (prefers-reduced-motion:reduce){iframe{transition:none}}
</style>
</head>
<body>
<div id="s" aria-hidden="true">${icon ? `<img src="${esc(icon)}" alt="">` : ''}</div>
<iframe id="f" src="${esc(src)}" title="${name}" allow="clipboard-write; web-share; fullscreen; autoplay"></iframe>
<noscript><meta http-equiv="refresh" content="0;url=${esc(src)}"></noscript>
<script>${REVEAL}</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      'Content-Security-Policy':
        `default-src 'none'; frame-src ${APP_ORIGIN}; img-src https:; style-src 'unsafe-inline'; ` +
        `script-src 'sha256-${hash}'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      ...SECURITY,
    },
  });
}
