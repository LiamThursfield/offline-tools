#!/usr/bin/env node
/* Copies the shared snippets into every page, so each page stays a single self-contained file.
   A page opts in to a snippet with a marker pair; everything between the markers is replaced:
     CSS:  /* shared:chrome.css *\/ … /* /shared:chrome.css *\/
     HTML: <!-- shared:footer.html --> … <!-- /shared:footer.html -->
   Snippets are the files in shared/ (by file name) plus the ones generated below from shared/tools.json.
   Usage: node scripts/sync-shared.mjs [--check]   (--check: exit 1 if any page is out of date) */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const read = p => readFileSync(join(root, p), 'utf8');

// Listed alphabetically by name in the README table and metadata, whatever the order in the file.
const tools = JSON.parse(read('shared/tools.json')).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mark = t => `<b>${esc(t.mark[0])}</b>${esc(t.mark[1])}`;

// The tool switcher and index cards are grouped, in this order, and sorted by logo text within a group (it's what stands out there).
const GROUPS = ['Data and text', 'Encoding and auth', 'Time and colour', 'Music'];
for (const t of tools) if (!GROUPS.includes(t.group)) throw new Error(`shared/tools.json: ${t.slug} has an unknown group "${t.group}" (expected ${GROUPS.join(', ')})`);
const groups = GROUPS.map(name => ({ name, tools: tools.filter(t => t.group === name)
  .sort((a, b) => a.mark.join('').localeCompare(b.mark.join(''), 'en', { sensitivity: 'base' })) })).filter(g => g.tools.length);
const indent = (lines, by) => lines.map(l => ' '.repeat(by) + l);

// Where the site is deployed; used for canonical URLs, social previews and the sitemap.
const SITE = 'https://tools.lxst.digital';
const SITE_NAME = 'LXST.tools';
const url = slug => slug ? `${SITE}/${slug}` : `${SITE}/`;
// Inlined so a page saved for offline use keeps its icon. /favicon.ico is the same icon for crawlers.
const favicon = `data:image/png;base64,${readFileSync(join(root, 'shared/favicon.png')).toString('base64')}`;
const listNames = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/* Generated snippets: (page) => text. page.slug is the tool's slug, or null for the root pages. */
const generated = {
  // Title, description, icon, social previews and structured data for a page's <head>.
  meta: page => {
    const self = tools.find(t => t.slug === page.slug);
    const title = self ? `${self.name} – ${self.summary} | ${SITE_NAME}` : `${SITE_NAME} – Private browser tools that work without internet`;
    const description = self
      ? `${self.description} Works offline; nothing is uploaded.`
      : `Free, private browser tools that work offline: ${listNames(tools.map(t => t.name))}. Everything runs in your browser; nothing is uploaded.`;
    const creator = { '@type': 'Organization', name: 'LXST.digital', url: 'https://lxst.digital/' };
    const ld = self
      ? { '@context': 'https://schema.org', '@type': 'WebApplication', name: self.name, url: url(self.slug), description: self.description,
          applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
          isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' }, creator }
      : { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: url(null), description, creator };
    return [
      `<title>${esc(title)}</title>`,
      `<meta name="description" content="${esc(description)}">`,
      `<link rel="canonical" href="${url(page.slug)}">`,
      `<link rel="icon" type="image/png" sizes="32x32" href="${favicon}">`,
      `<meta name="theme-color" content="#050505" media="(prefers-color-scheme: dark)">`,
      `<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:site_name" content="${SITE_NAME}">`,
      `<meta property="og:url" content="${url(page.slug)}">`,
      `<meta property="og:title" content="${esc(self ? self.name : SITE_NAME)}">`,
      `<meta property="og:description" content="${esc(description)}">`,
      `<meta property="og:image" content="${SITE}/og-image.png">`,
      `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`,
      `<meta property="og:image:alt" content="LXST.digital">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    ].join('\n');
  },
  // URLs for sitemap.xml.
  sitemap: () => [url(null), ...tools.map(t => url(t.slug))].map(u => `<url><loc>${u}</loc></url>`).join('\n'),
  // Logo and tool switcher for a page's header. On the index page (no slug) the logo is the site's and "All tools" is current.
  brand: page => {
    const self = tools.find(t => t.slug === page.slug);
    if (page.slug && !self) throw new Error(`${page.path}: not listed in shared/tools.json`);
    const up = self ? '../' : '';
    const current = on => on ? ' aria-current="page"' : '';
    const item = t =>
      `<a href="${up}${t.slug}/${t.slug}.html" data-path="/${t.slug}" data-keys="${esc(t.keywords)}"${current(t === self)}><span class="tm-mark">${mark(t)}</span><span class="tm-text"><span class="tm-name">${esc(t.name)}</span><span class="tm-sum">${esc(t.summary)}</span></span></a>`;
    return [
      `<span class="brand">`,
      `  <button type="button" class="logo logo-btn" id="toolMenuBtn" aria-expanded="false" aria-controls="toolMenu" title="Switch tool">${self ? mark(self) : '<b>LXST</b>.tools'}<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`,
      `  <nav class="tool-menu" id="toolMenu" aria-label="Tools" hidden>`,
      `    <div class="tm-top">`,
      `      <span class="ts-box"><input type="search" class="ts-in" id="toolMenuSearch" placeholder="Search tools" aria-label="Search tools" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><kbd class="ts-key" aria-hidden="true"></kbd></span>`,
      `      <a class="tm-all" href="${up}index.html" data-path="/"${current(!self)}>All tools</a>`,
      `    </div>`,
      `    <p class="ts-status" id="toolMenuStatus" role="status"></p>`,
      `    <div class="tm-list">`,
      ...groups.flatMap((g, i) => indent([
        `<div class="tm-group" role="group" aria-labelledby="tmGroup${i}">`,
        `  <span class="tm-head" id="tmGroup${i}">${esc(g.name)}</span>`,
        ...indent(g.tools.map(item), 2),
        `</div>`,
      ], 6)),
      `    </div>`,
      `  </nav>`,
      `</span>`,
    ].join('\n');
  },
  // Cards on the index page, in a section per group.
  'tool-cards': () => groups.flatMap((g, i) => [
    `<section class="tool-group" aria-labelledby="group${i}">`,
    `  <h2 id="group${i}">${esc(g.name)}</h2>`,
    `  <ul class="tools">`,
    ...g.tools.flatMap(t => indent([
      `<li class="tool" data-keys="${esc(t.keywords)}">`,
      `  <span class="mark" aria-hidden="true">${mark(t)}</span>`,
      `  <h3><a href="${t.slug}/${t.slug}.html" data-path="/${t.slug}">${esc(t.name)}</a></h3>`,
      `  <p>${esc(t.summary)}</p>`,
      `</li>`,
    ], 4)),
    `  </ul>`,
    `</section>`,
  ]).join('\n'),
  // Table in the root README.
  'tool-table': () => ['| Tool | What it does |', '| --- | --- |',
    ...tools.map(t => `| [${t.name}](${t.slug}/) | ${t.description} |`)].join('\n'),
};

const files = Object.fromEntries(readdirSync(join(root, 'shared'))
  .filter(f => /\.(css|js|html)$/.test(f))
  .map(f => [f, () => read(join('shared', f)).trim()]));
const snippets = { ...files, ...generated };

const pages = [
  { path: 'index.html', slug: null },
  { path: 'README.md', slug: null },
  { path: 'sitemap.xml', slug: null },
  ...tools.map(t => ({ path: join(t.slug, `${t.slug}.html`), slug: t.slug })),
];

const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const markers = [
  [n => `/* shared:${n} */`, n => `/* /shared:${n} */`],
  [n => `<!-- shared:${n} -->`, n => `<!-- /shared:${n} -->`],
];

let stale = 0;
for (const page of pages) {
  const file = join(root, page.path);
  if (!existsSync(file)) throw new Error(`${page.path} is listed in shared/tools.json but doesn't exist`);
  const before = readFileSync(file, 'utf8');
  let after = before;
  for (const [name, make] of Object.entries(snippets)) {
    for (const [open, close] of markers) {
      // Keep the opening marker's indentation for every line of the snippet.
      const re = new RegExp(`([ \\t]*)(${reEsc(open(name))})[\\s\\S]*?(${reEsc(close(name))})`, 'g');
      after = after.replace(re, (_, ind, o, c) => `${ind}${o}\n${make(page).replace(/^(?=.)/gm, ind)}\n${ind}${c}`);
    }
  }
  if (after !== before) {
    stale++;
    if (check) console.log(`out of date: ${page.path}`);
    else { writeFileSync(file, after); console.log(`updated: ${page.path}`); }
  }
}
if (check && stale) { console.log('Run: node scripts/sync-shared.mjs'); process.exit(1); }
if (!stale) console.log('All pages up to date.');
