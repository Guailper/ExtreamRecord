'use strict';
const reader = (() => {
  let position = 0,
    current,
    origin,
    anchors = [];
  const prefs = JSON.parse(localStorage.readingStyle || '{"size":17,"spacing":1.9,"paper":"day"}');
  const screen = $('reader'),
    body = $('prose');
  function style() {
    screen.dataset.paper = prefs.paper;
    body.style.fontSize = prefs.size + 'px';
    body.style.lineHeight = prefs.spacing;
    localStorage.readingStyle = JSON.stringify(prefs);
  }
  function progress() {
    if (screen.hidden) return;
    const range = document.documentElement.scrollHeight - innerHeight;
    $('readingLine').style.width = (range > 0 ? Math.min(100, (100 * scrollY) / range) : 100) + '%';
  }
  window.addEventListener('scroll', progress, { passive: true });
  function safeUrl(raw) {
    try {
      const u = new URL(raw, current.publicUrl || site);
      if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
    } catch {}
    return null;
  }
  function render(d) {
    const raw = d.raw ?? d.body ?? '';
    const html =
      d.format === 'html'
        ? raw
        : d.publicUrl && !d.format
          ? '<p>' + esc(raw).replace(/\n/g, '<br>') + '</p>'
          : editor.vditor.lute.Md2HTML(raw);
    const fragment = DOMPurify.sanitize(html, {
      RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS: [
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'p',
        'div',
        'span',
        'a',
        'ul',
        'ol',
        'li',
        'b',
        'i',
        'strong',
        'em',
        's',
        'del',
        'u',
        'mark',
        'hr',
        'br',
        'img',
        'figure',
        'figcaption',
        'blockquote',
        'pre',
        'code',
        'table',
        'thead',
        'tbody',
        'tfoot',
        'th',
        'td',
        'tr',
        'kbd',
        'sup',
        'sub',
        'details',
        'summary',
        'dl',
        'dt',
        'dd',
      ],
      ALLOWED_ATTR: ['href', 'src', 'alt', 'class', 'start', 'colspan', 'rowspan', 'title'],
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
    });
    fragment.querySelectorAll('a.headerlink,.gutter').forEach((n) => n.remove());
    for (const fig of fragment.querySelectorAll('figure.highlight')) {
      const pre = fig.querySelector('td.code pre, pre');
      if (pre) fig.replaceWith(pre);
    }
    for (const br of fragment.querySelectorAll('pre br')) br.replaceWith('\n');
    for (const el of fragment.querySelectorAll('[class]')) el.removeAttribute('class');
    for (const table of fragment.querySelectorAll('table')) {
      const wrap = document.createElement('div');
      wrap.className = 'tableWrap';
      table.replaceWith(wrap);
      wrap.append(table);
    }
    for (const img of fragment.querySelectorAll('img')) {
      const src = img.getAttribute('src') || '',
        url = safeUrl(src);
      img.loading = 'lazy';
      img.onerror = () =>
        img.replaceWith(document.createTextNode('〔' + (img.alt || '图片暂不可用') + '〕'));
      if (!d.publicUrl && /^\/img\/jl\/[a-f0-9]{64}\.(jpg|png)$/.test(src)) continue;
      if (url && d.publicUrl) img.src = '/feeds/image?url=' + encodeURIComponent(url);
      else img.onerror();
    }
    for (const a of fragment.querySelectorAll('a')) {
      const href = a.getAttribute('href');
      a.removeAttribute('href');
      if (!href) continue;
      const url = safeUrl(href);
      if (url) {
        a.href = '#';
        a.onclick = (e) => {
          e.preventDefault();
          JL.browse(url);
        };
      }
    }
    body.replaceChildren(fragment);
    anchors = [...body.querySelectorAll('h1,h2,h3,h4')].filter((el) => el.textContent.trim());
    $('toc').hidden = !anchors.length;
  }
  function open(d) {
    if (!d.publicUrl && !ready) throw Error('排版引擎正在加载');
    current = d;
    position = scrollY;
    origin = active ? 'write' : 'home';
    const meta = d.publicUrl ? d : record(d);
    $('readSource').textContent = d.publicUrl
      ? new URL(d.publicUrl).host
      : active
        ? '文章预览'
        : '仓库原文';
    $('exitRead').textContent = active ? '‹ 编辑' : '‹ 首页';
    $('articleTitle').textContent = meta.title || '未命名文章';
    const minutes = Math.max(1, Math.ceil((meta.body || '').length / 450));
    $('byline').textContent = [meta.date, minutes + ' 分钟阅读'].filter(Boolean).join('   /   ');
    $('articleTags').replaceChildren();
    for (const [kind, values] of [
      ['category', meta.categories],
      ['tag', meta.tags],
    ]) {
      for (const tag of values || []) {
        const span = document.createElement('span');
        span.className = kind;
        span.textContent = tag;
        $('articleTags').append(span);
      }
    }
    $('openOriginal').hidden = !d.publicUrl;
    render(d);
    document.activeElement?.blur();
    $(origin).hidden = true;
    screen.hidden = false;
    style();
    window.scrollTo(0, 0);
    progress();
  }
  function close() {
    screen.hidden = true;
    body.replaceChildren();
    anchors = [];
    current = null;
    $(origin).hidden = false;
    window.scrollTo(0, position);
  }
  on('exitRead', close);
  on('startRead', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  on('openOriginal', () => JL.browse(current.publicUrl));
  on('toc', () => {
    popup('文章目录', '<div id="chapters"></div>');
    for (const el of anchors) {
      const btn = document.createElement('button');
      btn.textContent = el.textContent;
      btn.style.paddingLeft = (Number(el.tagName[1]) - 1) * 12 + 6 + 'px';
      btn.onclick = () => {
        hide();
        el.scrollIntoView({ block: 'start' });
      };
      $('chapters').append(btn);
    }
  });
  on('typeSize', () => {
    popup('阅读设置', '<div id="readingOptions"></div>', { 完成: hide });
    for (const [key, label, items] of [
      [
        'size',
        '字号',
        [
          ['小', 15],
          ['标准', 17],
          ['大', 20],
          ['特大', 23],
        ],
      ],
      [
        'spacing',
        '行距',
        [
          ['紧凑', 1.6],
          ['舒适', 1.9],
          ['宽松', 2.2],
        ],
      ],
      [
        'paper',
        '背景',
        [
          ['白昼', 'day'],
          ['暖纸', 'warm'],
          ['夜间', 'night'],
        ],
      ],
    ]) {
      const row = document.createElement('div');
      row.className = 'options';
      const title = document.createElement('label');
      title.textContent = label;
      $('readingOptions').append(title, row);
      for (const [name, value] of items) {
        const b = document.createElement('button');
        b.textContent = name;
        b.setAttribute('aria-pressed', String(prefs[key] === value));
        b.onclick = () => {
          prefs[key] = value;
          style();
          for (const peer of row.children) peer.setAttribute('aria-pressed', String(peer === b));
          progress();
        };
        row.append(b);
      }
    }
  });
  return { open, close };
})();
