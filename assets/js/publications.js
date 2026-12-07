/*
 * Renders the publications page from a BibTeX file.
 * Usage: <div id="publications" data-bib="/files/publications.bib"></div>
 * Field conventions are documented at the top of files/publications.bib.
 */
(function () {
  'use strict';

  // ---- settings ------------------------------------------------------
  var MY_NAME = { family: ['jiménez-sánchez', 'jiménez sánchez', 'jimenez-sanchez'], given: 'amelia' };
  var LONG_LIST = 15;   // shorten author lists longer than this
  var SHOW_FIRST = 3;   // ...keeping this many first authors
  var SECTIONS = [
    { title: 'Preprints',              types: ['online', 'misc', 'unpublished'] },
    { title: 'Conference Proceedings', types: ['inproceedings', 'conference'] },
    { title: 'Journal Articles',       types: ['article'] },
    { title: 'Edited Proceedings',     types: ['proceedings'] },
    { title: 'PhD Thesis',             types: ['phdthesis'] }
  ];
  var LINKS = [ // field, label, icon
    ['pdf', 'PDF', 'fas fa-file-pdf'],
    ['code', 'Code', 'fab fa-github'],
    ['dataset', 'Dataset', 'fas fa-database'],
    ['website', 'Website', 'fas fa-globe'],
    ['demo', 'Demo', 'fas fa-toolbox'],
    ['tool', 'Tool', 'fas fa-toolbox'],
    ['slides', 'Slides', 'fas fa-tv'],
    ['poster', 'Poster', 'fas fa-clipboard'],
    ['video', 'Video', 'fab fa-youtube'],
    ['twitter', 'Thread', 'fab fa-twitter']
  ];
  // fields that are only for the website: left out of the BibTeX export
  var WEB_ONLY = ['usera', 'keywords', 'pdf', 'code', 'dataset', 'website', 'demo', 'tool',
                  'slides', 'poster', 'video', 'twitter', 'userb', 'author+an'];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // ---- BibTeX parsing ------------------------------------------------
  function parseBib(src) {
    var entries = [], i = 0, n = src.length;
    while (i < n) {
      var at = src.indexOf('@', i);
      if (at < 0) break;
      // skip '@' inside comment lines
      var lineStart = src.lastIndexOf('\n', at) + 1;
      if (/^\s*%/.test(src.slice(lineStart, at + 1))) { i = src.indexOf('\n', at) + 1 || n; continue; }
      var m = /^@\s*(\w+)\s*([{(])/.exec(src.slice(at));
      if (!m) { i = at + 1; continue; }
      var type = m[1].toLowerCase();
      var body = readGroup(src, at + m[0].length - 1);
      i = body.end;
      if (type === 'comment' || type === 'string' || type === 'preamble') continue;
      var raw = src.slice(at, body.end);
      var e = parseBody(body.text);
      e.type = type;
      e.raw = raw;
      entries.push(e);
    }
    return entries;
  }

  // reads a {...} or (...) group starting at src[pos]; returns inner text and end index
  function readGroup(src, pos) {
    var open = src[pos], close = open === '{' ? '}' : ')', depth = 0;
    for (var j = pos; j < src.length; j++) {
      var c = src[j];
      if (c === '\\') { j++; continue; }
      if (c === '{' || (open === '(' && c === '(')) depth++;
      else if (c === '}' || (open === '(' && c === ')')) {
        depth--;
        if (depth === 0) return { text: src.slice(pos + 1, j), end: j + 1 };
      }
    }
    return { text: src.slice(pos + 1), end: src.length };
  }

  function parseBody(text) {
    var e = { fields: {} };
    var comma = text.indexOf(',');
    e.key = text.slice(0, comma).trim();
    var j = comma + 1, n = text.length;
    while (j < n) {
      var m = /^[\s,]*([\w+\-:]+)\s*=\s*/.exec(text.slice(j));
      if (!m) break;
      var name = m[1].toLowerCase();
      j += m[0].length;
      var value;
      if (text[j] === '{') {
        var g = readGroup(text, j); value = g.text; j = g.end;
      } else if (text[j] === '"') {
        var k = j + 1, depth = 0;
        for (; k < n; k++) {
          if (text[k] === '\\') { k++; continue; }
          if (text[k] === '{') depth++;
          else if (text[k] === '}') depth--;
          else if (text[k] === '"' && depth === 0) break;
        }
        value = text.slice(j + 1, k); j = k + 1;
      } else {
        var mm = /^[^,\s}]+/.exec(text.slice(j)); value = mm ? mm[0] : ''; j += value.length;
      }
      e.fields[name] = value.replace(/\s+/g, ' ').trim();
    }
    return e;
  }

  // ---- LaTeX -> text -------------------------------------------------
  var ACCENTS = { "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃',
                  '=': '̄', '.': '̇', 'c': '̧', 'v': '̌', 'u': '̆',
                  'H': '̋', 'k': '̨', 'r': '̊' };
  var SYMBOLS = { aa: 'å', AA: 'Å', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', ss: 'ß', l: 'ł', L: 'Ł',
                  i: 'ı', oe: 'œ', OE: 'Œ' };
  function delatex(s) {
    if (!s) return '';
    s = s.replace(/\\([cvuHkr])\s*\{\s*(\\?\w)\s*\}/g, function (_, a, ch) { return ch.replace('\\', '') + ACCENTS[a]; })
         .replace(/\\([cvuHkr])\s+(\w)/g, function (_, a, ch) { return ch + ACCENTS[a]; })
         .replace(/\\(['`^"~=.])\s*\{?\s*\\?(\w)\s*\}?/g, function (_, a, ch) { return ch + ACCENTS[a]; })
         .replace(/\\(aa|AA|o|O|ae|AE|ss|l|L|i|oe|OE)\b\s*/g, function (_, c) { return SYMBOLS[c]; })
         .replace(/\\&/g, '&').replace(/\\%/g, '%').replace(/\\_/g, '_').replace(/\\\$/g, '$')
         .replace(/---/g, '—').replace(/--/g, '–').replace(/~/g, ' ')
         .replace(/\\textbf\{([^}]*)\}|\\emph\{([^}]*)\}|\\textit\{([^}]*)\}/g, function (_, a, b, c) { return a || b || c; })
         .replace(/[{}]/g, '');
    return s.normalize ? s.normalize('NFC') : s;
  }

  // ---- names ---------------------------------------------------------
  function splitNames(s) {
    var out = [], depth = 0, last = 0;
    for (var j = 0; j < s.length; j++) {
      if (s[j] === '{') depth++;
      else if (s[j] === '}') depth--;
      else if (depth === 0 && /^\s+and\s+/i.test(s.slice(j)) && /\s/.test(s[j])) {
        var m = /^\s+and\s+/i.exec(s.slice(j));
        out.push(s.slice(last, j)); j += m[0].length - 1; last = j + 1;
      }
    }
    out.push(s.slice(last));
    return out.map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function parseName(raw) {
    var t = delatex(raw).trim(), given, family;
    if (t.indexOf(',') >= 0) {
      var p = t.split(',');
      family = p[0].trim(); given = p.slice(1).join(',').trim();
    } else {
      var w = t.split(/\s+/);
      family = w.pop(); given = w.join(' ');
    }
    if (raw.trim() === 'others') return { others: true, display: 'et al.' };
    var fam = family.toLowerCase();
    var me = MY_NAME.family.indexOf(fam) >= 0 && given.toLowerCase().indexOf(MY_NAME.given) === 0;
    return { display: (given ? given + ' ' : '') + family, me: me };
  }

  // ---- rendering -----------------------------------------------------
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function nameHtml(p) { return p.me ? '<strong class="pub-me">' + esc(p.display) + '</strong>' : esc(p.display); }

  function authorsHtml(list, suffix) {
    var full = list.map(nameHtml).join(', ') + (suffix || '');
    if (list.length <= LONG_LIST) return '<div class="pub-authors">' + full + '</div>';
    var meIdx = -1;
    list.forEach(function (p, k) { if (p.me) meIdx = k; });
    var parts = list.slice(0, SHOW_FIRST).map(nameHtml);
    var gap = '<span class="pub-gap">…</span>';
    if (meIdx >= SHOW_FIRST && meIdx < list.length - 1) {
      if (meIdx > SHOW_FIRST) parts.push(gap);
      parts.push(nameHtml(list[meIdx]));
    }
    if (list.length - 1 > Math.max(meIdx, SHOW_FIRST - 1) + 1) parts.push(gap);
    parts.push(nameHtml(list[list.length - 1]));
    return '<div class="pub-authors">' +
      '<span class="pub-authors-short">' + parts.join(', ') + (suffix || '') + '</span>' +
      '<span class="pub-authors-full" hidden>' + full + '</span>' +
      ' <button type="button" class="pub-more" data-n="' + list.length + '">show all ' + list.length + ' authors</button>' +
      '</div>';
  }

  function cleanBibtex(e) {
    var f = e.fields, keys = Object.keys(f).filter(function (k) { return WEB_ONLY.indexOf(k) < 0; });
    var w = Math.max.apply(null, keys.map(function (k) { return k.length; }));
    var lines = keys.map(function (k) {
      var v = f[k];
      if (k === 'doi') v = v.replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
      return '  ' + k + new Array(w - k.length + 2).join(' ') + '= {' + v + '}';
    });
    return '@' + e.type + '{' + e.key + ',\n' + lines.join(',\n') + '\n}';
  }

  function doiUrl(d) { return /^https?:/.test(d) ? d : 'https://doi.org/' + d; }

  function entryHtml(e) {
    var f = e.fields;
    var kw = (f.keywords || '').toLowerCase().split(/\s*,\s*/);
    var oral = kw.indexOf('oral') >= 0;
    var month = parseInt(f.month, 10);
    var isPreprint = SECTIONS[0].types.indexOf(e.type) >= 0;
    var date = (isPreprint && month >= 1 && month <= 12 ? MONTHS[month - 1] + ' ' : '') + (f.year || '');
    var title = delatex(f.title);
    var href = f.pdf || (f.doi ? doiUrl(f.doi) : f.url);
    var venue = delatex(f.booktitle && e.type !== 'proceedings' ? f.booktitle
                        : f.journal || f.booktitle || f.school || '');
    if (e.type === 'phdthesis') venue = venue + ' (PhD Thesis)';

    var names = e.type === 'proceedings' ? f.editor : f.author;
    var people = splitNames(names || '').map(parseName);

    var links = LINKS.filter(function (l) { return f[l[0]]; }).map(function (l) {
      var icon = l[0] === 'video' && /vimeo/.test(f.video) ? 'fab fa-vimeo-v' : l[2];
      return '<a class="pub-btn" href="' + esc(f[l[0]]) + '" target="_blank" rel="noopener"><i class="' + icon + '" aria-hidden="true"></i> ' + l[1] + '</a>';
    });
    if (f.doi) links.push('<a class="pub-btn" href="' + esc(doiUrl(f.doi)) + '" target="_blank" rel="noopener"><i class="fas fa-book" aria-hidden="true"></i> DOI</a>');
    else if (f.url) links.push('<a class="pub-btn" href="' + esc(f.url) + '" target="_blank" rel="noopener"><i class="fas fa-book" aria-hidden="true"></i> Repository</a>');
    links.push('<button type="button" class="pub-btn pub-bib-toggle"><i class="fas fa-quote-right" aria-hidden="true"></i> BibTeX</button>');

    return '<article class="pub" id="' + esc(e.key) + '">' +
      '<div class="pub-meta">' +
        '<span class="pub-year">' + esc(date) + '</span>' +
        (f.usera ? '<span class="pub-venue">' + esc(delatex(f.usera)) + '</span>' : '') +
        (oral ? '<span class="pub-oral">Oral</span>' : '') +
      '</div>' +
      '<div class="pub-body">' +
        '<div class="pub-title">' + (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(title) + '</a>' : esc(title)) + '</div>' +
        authorsHtml(people, e.type === 'proceedings' ? ' (Eds.)' : '') +
        (venue ? '<div class="pub-venue-full">' + esc(venue) + '</div>' : '') +
        '<div class="pub-links">' + links.join('') + '</div>' +
        '<pre class="pub-bibtex" hidden>' + esc(cleanBibtex(e)) + '</pre>' +
      '</div>' +
    '</article>';
  }

  function sortKey(e) {
    var y = parseInt(e.fields.year, 10) || 0, m = parseInt(e.fields.month, 10) || 0;
    return y * 100 + m;
  }

  function render(container, entries) {
    var html = '';
    SECTIONS.forEach(function (s) {
      var list = entries.filter(function (e) { return s.types.indexOf(e.type) >= 0; })
        .sort(function (a, b) { return sortKey(b) - sortKey(a); });
      if (!list.length) return;
      html += '<section class="pub-section"><h2>' + esc(s.title) + '</h2>' + list.map(entryHtml).join('') + '</section>';
    });
    container.innerHTML = html;

    container.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('button') : null;
      if (!t) return;
      if (t.classList.contains('pub-more')) {
        var box = t.parentNode, short = box.querySelector('.pub-authors-short'), full = box.querySelector('.pub-authors-full');
        var expand = full.hidden;
        full.hidden = !expand; short.hidden = expand;
        t.textContent = expand ? 'show fewer' : 'show all ' + t.getAttribute('data-n') + ' authors';
      } else if (t.classList.contains('pub-bib-toggle')) {
        var pre = t.closest('.pub-body').querySelector('.pub-bibtex');
        pre.hidden = !pre.hidden;
        t.classList.toggle('is-open', !pre.hidden);
      }
    });
  }

  function init() {
    var container = document.getElementById('publications');
    if (!container) return;
    fetch(container.getAttribute('data-bib'), { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (txt) { render(container, parseBib(txt)); })
      .catch(function () {
        container.innerHTML = '<p>The publication list could not be loaded. Please see my ' +
          '<a href="https://scholar.google.com/citations?user=2xeIA9sAAAAJ">Google Scholar profile</a>.</p>';
      });
  }

  // exposed for testing
  window.PubsBib = { parseBib: parseBib, delatex: delatex, parseName: parseName, splitNames: splitNames };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
