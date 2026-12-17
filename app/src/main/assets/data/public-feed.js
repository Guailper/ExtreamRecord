'use strict';
const publicMode = () =>
  config.mode === 'public' ||
  (!config.mode && !JL.connected() && config.repo.toLowerCase() === 'guailper/blog-source');
function normalizeSite(input) {
  const value = input.trim();
  if (!value) throw Error('请填写博客网址');
  let u;
  try {
    u = new URL(value.includes('://') ? value : 'https://' + value);
  } catch {
    throw Error('请检查博客网址');
  }
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    u.port ||
    !u.hostname.includes('.') ||
    u.search ||
    u.hash
  )
    throw Error('请输入公开的 HTTPS 博客首页地址，不含账号、参数或片段');
  u.pathname = u.pathname.replace(/(?:search\.xml|index\.html)?$/, '').replace(/\/+$/, '') + '/';
  return u.href;
}
const publicFeed = (() => {
  function parse(xml) {
    if (/<!DOCTYPE/i.test(xml)) throw Error('索引包含不支持的声明');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.documentElement.nodeName !== 'search' || doc.querySelector('parsererror'))
      throw Error('不是兼容的 Hexo 搜索索引');
    const rows = [];
    for (const item of doc.querySelectorAll('entry')) {
      const value = (k) => item.querySelector(k)?.textContent.trim() || '';
      let url;
      try {
        url = new URL(value('url'), site);
      } catch {
        continue;
      }
      if (
        url.origin !== new URL(site).origin ||
        url.username ||
        url.password ||
        !value('title') ||
        !value('url')
      )
        continue;
      const raw = value('content'),
        tpl = document.createElement('template');
      const format =
        /^\s*<(p|h[1-6]|div|article|pre|figure|ul|ol|blockquote|table|img|section|span|hr|br|a|!--)\b/i.test(
          raw,
        )
          ? 'html'
          : 'markdown';
      tpl.innerHTML = raw;
      tpl.content.querySelectorAll('script,style,iframe,object').forEach((n) => n.remove());
      const body = format === 'html' ? tpl.content.textContent.replace(/[ \t]+/g, ' ').trim() : raw;
      const date = url.pathname.match(/\/(\d{4}\/\d\d\/\d\d)\//)?.[1].replaceAll('/', '-') || '';
      const all = (k) => [...item.querySelectorAll(k)].map((n) => n.textContent.trim());
      rows.push({
        publicUrl: url.href,
        title: value('title'),
        body,
        raw,
        format,
        date,
        tags: all('tags tag'),
        categories: all('categories category'),
      });
    }
    if (!rows.length) throw Error('没有可读取的同域文章');
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }
  let loaded, owner;
  const cached = () => {
    if (owner === scope() && loaded) return loaded;
    const ids = readRecord('feedIndex', null);
    loaded = ids
      ? ids.map((id) => readRecord(id, null)).filter(Boolean)
      : readRecord('publicFeed', []);
    owner = scope();
    return loaded;
  };
  function storeRows(rows) {
    const old = readRecord('feedIndex', []),
      next = [];
    try {
      for (const row of rows) {
        const id = 'article:' + crypto.randomUUID();
        writeRecord(id, row);
        next.push(id);
      }
      writeRecord('feedIndex', next);
    } catch (e) {
      for (const key of next) storage.remove(scope() + key);
      throw e;
    }
    loaded = rows;
    owner = scope();
    for (const id of old) storage.remove(scope() + id);
    localStorage[scope() + 'sync'] = new Date().toLocaleString();
  }
  async function sync() {
    let error;
    const base = site;
    for (const name of base === defaultSite ? ['site', 'mirror'] : ['site']) {
      try {
        const res = await fetch('/feeds/' + name + '?url=' + encodeURIComponent(base), {
          cache: 'no-store',
        });
        if (!res.ok) throw Error((await res.text()).slice(0, 60));
        const text = await res.text();
        if (base !== site) throw Error('站点已切换');
        const rows = parse(text);
        storeRows(rows);
        return rows.length;
      } catch (e) {
        error = e;
      }
    }
    throw Error(
      '无法读取 ' + base + 'search.xml。请检查网址、网络及 Hexo 搜索索引。' + error.message,
    );
  }
  async function view(d) {
    if (d.raw === undefined) {
      try {
        await blocking('更新文章排版', sync);
        d = cached().find((row) => row.publicUrl === d.publicUrl) || d;
        render();
      } catch {
        toast('当前离线，暂时显示旧版纯文本缓存');
      }
    }
    reader.open(d);
  }
  return { sync, parse, view, cached };
})();
