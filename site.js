// Shared by the site (index.html) and the editor (admin/index.html).
// Content lives in content.json, photos/ and files/ (PDFs). The site reads them straight from
// GitHub, so publishing words, photos or PDFs needs no Netlify deploy.
{
  const owner = 'Conpythonor';       // GitHub username. Empty: read the copies next to this file
  const repo = 'conorrobbins.org', branch = 'main';

  const root = new URL('.', document.currentScript.src).href;
  const base = owner ? `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/` : root;
  const SECTIONS = ['photos', 'book-reviews', 'projects', 'articles'];
  // Addresses. The live page has <base href="/"> and uses /photos and /articles/some-title.
  // Where there is no base (the editor, a preview) the same places are #photos and #read-some-title
  const PAGES = [...SECTIONS, 'about'], ENTRIES = ['book-reviews', 'articles'];
  const paths = !!document.querySelector('base');
  const href = (page, id) => paths ? '/' + [page, id].filter(Boolean).join('/') : '#' + (id ? 'read-' + id : page || 'home');
  // What an address points to: {page, id}, or null if it is not one of the site's own pages
  const route = (at = location) => {
    const hash = at.hash.slice(1), [page, id, ...rest] = at.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (!paths || (!page && /^(read-|home$)/.test(hash)) || (!page && PAGES.includes(hash))) // also understands old # links
      return hash.startsWith('read-') ? {page: '', id: hash.slice(5)} : {page: PAGES.includes(hash) ? hash : ''};
    if (!page) return {page: ''};
    return PAGES.includes(page) && !rest.length && (!id || ENTRIES.includes(page)) ? {page, id} : null;
  };
  const blank = () => ({notes: {}, looks: {}, about: {}, ...Object.fromEntries(SECTIONS.map(s => [s, []]))});
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  const load = async () => {
    for (const from of new Set([base, root])) {
      try {
        const r = await fetch(from + 'content.json', {cache: 'no-cache'});
        if (r.ok) return {...blank(), ...await r.json()};
      } catch {}
    }
    return blank();
  };

  const PHOTO = /^photos\/[\w.-]+$/;
  const FILE = /^files\/[\w.-]+\.pdf$/;
  const src = path => PHOTO.test(path) || FILE.test(path) ? base + path : '';
  const img = (path, alt, find) => PHOTO.test(path)
    ? `<img src="${esc(find(path))}" alt="${esc(alt)}" loading="lazy">` : '';
  const link = url => /^https?:\/\/[^\s]+$/i.test(url ?? '') ? url : '';
  const date = d => {
    const [y, m, n] = (d || '').split('-').map(Number);
    return y ? new Date(y, (m || 1) - 1, n || 1).toLocaleDateString('en-US', {year: 'numeric', month: 'long', day: 'numeric'}) : '';
  };

  // Blank line: new paragraph. # heading, - list, > quote, **bold**, *italic*, [text](link), ![caption](photos/x.jpg)
  const inline = (s, find) => esc(s)
    .replace(/!\[([^\]]*)\]\((photos\/[\w.-]+)\)/g, (_, a, p) => `<img src="${esc(find(p))}" alt="${a}" loading="lazy">`)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^\s*][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\n/g, '<br>');
  const text = (body, find = src) => (body || '').replace(/\r/g, '').split(/\n{2,}/).filter(b => b.trim()).map(b => {
    b = b.trim();
    const lines = b.split('\n');
    if (/^#+ /.test(b) && lines.length === 1) return `<h3>${inline(b.replace(/^#+ /, ''), find)}</h3>`;
    if (lines.every(l => /^[-*] /.test(l))) return `<ul>${lines.map(l => `<li>${inline(l.slice(2), find)}</li>`).join('')}</ul>`;
    if (lines.every(l => /^> ?/.test(l))) return `<blockquote>${inline(lines.map(l => l.replace(/^> ?/, '')).join('\n'), find)}</blockquote>`;
    return `<p>${inline(b, find)}</p>`;
  }).join('');

  const facts = (s, e) => [s === 'book-reviews' && e.author && 'by ' + e.author, +e.rating && `${+e.rating} out of 5`, date(e.date)]
    .filter(Boolean).map(esc).join(' &middot; ');

  // Download links for an article's PDFs
  const size = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
  const files = (e, find, short) => (e.files || []).filter(f => FILE.test(f.path)).map(f =>
    `<a class="pdf" href="${esc(find(f.path))}" download="${esc(f.name)}"${short ? ` aria-label="Download ${esc(f.name)}"` : ''}>${short ? 'PDF' : 'Download ' + esc(f.name)}</a>${short ? '' : ` <span class="facts">PDF, ${size(+f.size || 0)}</span>`}`);

  // One section's list
  const list = (s, items, find = src) => {
    if (!items.length) return `<p class="empty">No ${s.replace('-', ' ')} yet.</p>`;
    if (s === 'photos') return `<div class="photos">${items.map((e, i) =>
      `<button type="button" data-photo="${i}" aria-label="Open photo${e.caption ? ': ' + esc(e.caption) : ''}">${img(e.image, e.caption, find)}</button>`).join('')}</div>`;
    if (s === 'projects') return items.map(e => `<article class="project">
      ${e.image ? `<div class="pic">${img(e.image, '', find)}</div>` : ''}
      <div><h3>${link(e.link) ? `<a href="${esc(link(e.link))}">${esc(e.title)}</a>` : esc(e.title)}</h3>
      <p class="facts">${facts(s, e)}</p>${text(e.body, find)}</div></article>`).join('');
    return `<ul class="entries">${items.map(e => `<li><a href="${esc(href(s, e.id))}">${esc(e.title)}</a><span class="facts">${[facts(s, e), ...files(e, find, true)].filter(Boolean).join(' &middot; ')}</span></li>`).join('')}</ul>`;
  };
  // Sticky notes: [paper, deeper shade]. Muted so they sit well on the eggwhite page
  const COLORS = {
    butter: ['#faedb1', '#dcbc4c'], sky: ['#c3d9ea', '#6d9ac2'], clay: ['#f5cfb6', '#cf8259'], sage: ['#d3dfb3', '#93ad62'],
    rose: ['#f2cacb', '#cb7c83'], lilac: ['#dad0e9', '#9b85be'], mint: ['#bfe0d5', '#5fa592'], sand: ['#eadbb9', '#b89a63']
  };
  const STYLES = {lifted: 'Lifted corner', torn: 'Torn tape', grid: 'Graph paper', tilted: 'Tilted', curled: 'Curled top'};
  // What each page gets until you pick something else. New pages carry on down the list
  const LOOKS = [['torn', 'sky'], ['grid', 'clay'], ['tilted', 'sage'], ['lifted', 'butter'], ['curled', 'rose'], ['torn', 'lilac'], ['tilted', 'mint'], ['curled', 'sand']];
  const look = (content, s) => {
    const [style, color] = LOOKS[[...SECTIONS, 'next page', 'about'].indexOf(s) % LOOKS.length], mine = content.looks?.[s] || {};
    const chosen = STYLES[mine.style] ? mine.style : style;
    return {style: chosen, ink: /torn|tilted/.test(chosen) ? 'pencil' : 'pen', color: COLORS[mine.color] ? mine.color : color};
  };
  // "under" is the shaded gap below the lifted corner; the paper is cut away to show it
  const sticky = (s, words, {style, color, ink}) => {
    if (!words?.trim()) return '';
    const text = `<p class="hand ${ink}">${esc(words.trim()).replace(/\n/g, '<br>')}</p>`;
    return `<div class="sticky ${style}" style="--c:${COLORS[color][0]};--d:${COLORS[color][1]}">
    ${style !== 'lifted' ? '' : `<svg class="under" viewBox="0 0 62 90" aria-hidden="true"><defs><linearGradient id="under-${s}" x1="0" y1="0" x2="1" y2="1">
    <stop offset=".3" stop-color="color-mix(in srgb, var(--d), #1a1408 52%)"/><stop offset="1" stop-color="color-mix(in srgb, var(--d), #1a1408 18%)"/></linearGradient></defs>
    <path d="M58 2C61 20 62 60 61 84Q60 87 56 88C40 91 20 91 2 88L30 70Z" fill="url(#under-${s})"/></svg>`}
    <div class="sheet"><div class="paper">${text}</div></div><div class="tape"></div></div>`;
  };
  // The about page: an optional photo beside the words
  const about = (e, find = src) => !e?.image && !e?.body?.trim() ? '<p class="empty">Nothing here yet.</p>'
    : `<div class="aboutme">${img(e.image, 'Conor Robbins', find)}<div class="prose">${text(e.body, find)}</div></div>`;
  // One review or article in full
  const read = (s, e, find = src) => `<h2>${esc(e.title)}</h2><p class="facts">${facts(s, e)}</p>
    ${files(e, find).map(f => `<p class="get">${f}</p>`).join('')}
    ${e.image ? img(e.image, '', find) : ''}<div class="prose">${text(e.body, find)}</div>`;

  window.SITE = {owner, repo, branch, SECTIONS, paths, href, route, PHOTO, FILE, size, blank, load, src, list, read, about, sticky, look, STYLES, COLORS, text, date, esc};
}
