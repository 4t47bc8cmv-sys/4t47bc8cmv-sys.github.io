/**
 * Keyverse Automated AdSense & SEO Guardrail
 * Zero external dependencies — requires Node 20+.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SITE_ORIGIN = 'https://keyversegames.com';
const PUB_ID = 'ca-pub-2120991969522232';
const ADS_TXT_LINE = 'google.com, pub-2120991969522232, DIRECT, f08c47fec0942fa0';
const SKIP_DIRS = new Set(['.git', 'node_modules', '.agents']);
const IGNORE_HTTP_PREFIXES = [
  'http://www.w3.org',
  'http://schema.org',
  'http://sitemaps.org',
  'http://www.sitemaps.org'
];

const fixes = [];
const criticalErrors = [];

function walkHtml(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkHtml(full, out);
    } else if (entry.name.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}

function rel(p) {
  return path.relative(ROOT, p).split(path.sep).join('/');
}

// 1. Delete accidental "* copy.html" backup files
for (const full of walkHtml(ROOT)) {
  if (/ copy\.html$/i.test(full)) {
    fs.unlinkSync(full);
    fixes.push(`Deleted duplicate backup file: ${rel(full)}`);
  }
}

// 2. Verify /ads.txt
const adsTxtPath = path.join(ROOT, 'ads.txt');
if (!fs.existsSync(adsTxtPath)) {
  criticalErrors.push('Missing /ads.txt at repository root.');
} else {
  const adsTxt = fs.readFileSync(adsTxtPath, 'utf8');
  if (!adsTxt.includes(ADS_TXT_LINE)) {
    criticalErrors.push(`/ads.txt is missing expected line: ${ADS_TXT_LINE}`);
  }
}

// 3. Audit & auto-fix every HTML file
const htmlFiles = walkHtml(ROOT).sort();
const publicExpectedUrls = [];

for (const full of htmlFiles) {
  const r = rel(full);
  let html = fs.readFileSync(full, 'utf8');
  const orig = html;

  const isEditorial = r === 'index.html' || r === 'about.html' || r.startsWith('guides/');
  const isPublic =
    isEditorial ||
    r.startsWith('games/') ||
    r === 'contact.html' ||
    r === 'privacy.html' ||
    r === 'terms.html';

  // a) AdSense isolation
  if (isEditorial) {
    if (!html.includes(`name="google-adsense-account"`)) {
      html = html.replace(
        '</head>',
        `  <meta name="google-adsense-account" content="${PUB_ID}">\n</head>`
      );
      fixes.push(`Added google-adsense-account meta to ${r}`);
    }
    if (!html.includes('adsbygoogle.js')) {
      html = html.replace(
        '</head>',
        `  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${PUB_ID}" crossorigin="anonymous"></script>\n</head>`
      );
      fixes.push(`Added adsbygoogle.js script to ${r}`);
    }
  } else {
    const stripped = html
      .replace(/\s*<meta[^>]*name=["']google-adsense-account["'][^>]*>\s*\n?/gi, '\n')
      .replace(/\s*<script[^>]*pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^>]*><\/script>\s*\n?/gi, '\n');
    if (stripped !== html) {
      html = stripped;
      fixes.push(`Stripped AdSense tags from non-editorial page: ${r}`);
    }
  }

  // b) Canonical & Link Guard
  if (isPublic) {
    const expectedCanonical = r === 'index.html' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}/${r}`;
    publicExpectedUrls.push(expectedCanonical);

    const canonicalRe = /<link[^>]*rel=["']canonical["'][^>]*>/i;
    const expectedTag = `<link rel="canonical" href="${expectedCanonical}">`;
    if (canonicalRe.test(html)) {
      const m = html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/i);
      if (!m || m[1] !== expectedCanonical) {
        html = html.replace(canonicalRe, expectedTag);
        fixes.push(`Fixed canonical URL in ${r} -> ${expectedCanonical}`);
      }
    } else if (html.includes('</head>')) {
      html = html.replace('</head>', `  ${expectedTag}\n</head>`);
      fixes.push(`Added canonical URL to ${r} -> ${expectedCanonical}`);
    }
  }

  // Replace internal index.html links with /
  const fixedIndexLinks = html.replace(
    /href="(?:\.\.\/)?index\.html(#[^"]*)?"/g,
    (_m, hash) => `href="/${hash || ''}"`
  );
  if (fixedIndexLinks !== html) {
    html = fixedIndexLinks;
    fixes.push(`Replaced internal index.html link(s) with / in ${r}`);
  }

  // Upgrade http:// mixed-content URLs (excluding XML/SVG namespaces)
  const fixedHttp = html.replace(/http:\/\/[^\s"'<>)]+/g, (url) => {
    if (IGNORE_HTTP_PREFIXES.some((prefix) => url.startsWith(prefix))) {
      return url;
    }
    fixes.push(`Upgraded http:// to https:// in ${r}: ${url}`);
    return url.replace(/^http:\/\//i, 'https://');
  });
  html = fixedHttp;

  if (html !== orig) {
    fs.writeFileSync(full, html, 'utf8');
  }
}

// 4. Verify & auto-sync sitemap.xml
const sitemapPath = path.join(ROOT, 'sitemap.xml');
if (!fs.existsSync(sitemapPath)) {
  criticalErrors.push('Missing /sitemap.xml at repository root.');
} else {
  let sitemap = fs.readFileSync(sitemapPath, 'utf8');
  const origSitemap = sitemap;
  const today = new Date().toISOString().slice(0, 10);

  // Remove any index.html or login/multiplayer entries if present
  sitemap = sitemap.replace(
    /\s*<url>\s*<loc>https:\/\/keyversegames\.com\/(?:index\.html|login\.html|multiplayer\/[^<]*)<\/loc>[\s\S]*?<\/url>/gi,
    () => {
      fixes.push('Removed non-canonical/noindex URL from sitemap.xml');
      return '';
    }
  );

  const missingEntries = [];
  for (const url of publicExpectedUrls) {
    if (!sitemap.includes(`<loc>${url}</loc>`)) {
      missingEntries.push(
        `  <url>\n    <loc>${url}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>`
      );
      fixes.push(`Added missing canonical URL to sitemap.xml: ${url}`);
    }
  }
  if (missingEntries.length > 0 && sitemap.includes('</urlset>')) {
    sitemap = sitemap.replace('</urlset>', `${missingEntries.join('\n')}\n</urlset>`);
  }
  if (sitemap !== origSitemap) {
    fs.writeFileSync(sitemapPath, sitemap, 'utf8');
  }
}

console.log(`AdSense Guardrail checked ${htmlFiles.length} HTML files (${publicExpectedUrls.length} public canonical URLs).`);
if (fixes.length > 0) {
  console.log('Auto-fixes applied:');
  for (const f of fixes) console.log(`  - ${f}`);
}
if (criticalErrors.length > 0) {
  console.error('Critical errors:');
  for (const e of criticalErrors) console.error(`  - ${e}`);
  process.exit(1);
}

// 5. Discord Status & Dec 18 Cooldown Reminder
async function sendDiscordReminder() {
  const webhookUrl = (process.env.DISCORD_WEBHOOK_URL || '').trim();
  const isScheduled = process.env.GITHUB_EVENT_NAME === 'schedule' || process.env.FORCE_DISCORD_ALERT === 'true';
  const today = new Date().toISOString().slice(0, 10);

  if (!webhookUrl || !isScheduled) return;
  if (today < '2026-12-18' || today >= '2026-12-21') return;

  const payload = {
    username: 'Keyverse AdSense Guardrail',
    embeds: [
      {
        title: '✅ Keyverse AdSense Guardrails Passed — Ready for Review Window',
        color: 1299120,
        description: `All ${htmlFiles.length} HTML files passed AdSense isolation, canonical, HTTPS, and sitemap.xml checks (${fixes.length} auto-fixes applied).`,
        fields: [
          {
            name: 'Next Step (Dec 18+)',
            value: 'Check Google Search Console validation for keyversegames.com, then click **Request review** in Google AdSense.'
          }
        ],
        timestamp: new Date().toISOString()
      }
    ]
  };

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok || res.status === 204) {
      console.log('✅ Sent Discord AdSense review reminder.');
    } else {
      console.warn(`Discord webhook returned ${res.status}`);
    }
  } catch (err) {
    console.warn('Discord notification failed:', err.message);
  }
}

sendDiscordReminder().then(() => {
  console.log('AdSense Guardrail: 100% PASS.');
});
