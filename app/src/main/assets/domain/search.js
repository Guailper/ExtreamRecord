'use strict';
const blankFilter = () => ({
  tag: [],
  category: '',
  mode: '全部',
  every: false,
  from: '',
  to: '',
  sort: '相关度',
  state: '全部',
});
const unique = (a) => [...new Set(a.filter(Boolean))];
const lower = (s) => String(s || '').toLocaleLowerCase();
function record(d) {
  if (d.publicUrl)
    return {
      d,
      title: d.title,
      tags: d.tags,
      categories: d.categories,
      date: d.date,
      state: '已公开',
      body: d.body,
      hay: [d.title, [...d.tags, ...d.categories].join(' '), d.body].map(lower),
    };
  let fields = {};
  try {
    fields = splitFile(joinFile(d)).fields;
  } catch {}
  const { tags, paths } = taxonomyOf(fields);
  const categories = paths.map((p) => p.join(' / '));
  const date = String(fields.date || d.path?.slice(root.length) || '').slice(0, 10);
  const title = d.title || d.path?.slice(root.length, -3) || '未命名文章';
  const body = d.body || '';
  const state = d.job || d.remote ? '异常' : !d.sha || d.changed ? '草稿' : '已提交';
  return {
    d,
    title,
    tags,
    categories,
    date,
    state,
    body,
    hay: [title, [...tags, ...categories].join(' '), body, fields.description, d.path].map(lower),
  };
}
function makeIndex() {
  const rows = docs()
    .filter((d) => !publicMode() || !d.sha || d.changed || d.job)
    .map(record);
  if (publicMode()) {
    const feed = publicFeed.cached();
    rows.push(...feed.map(record));
    return {
      rows,
      count: feed.length,
      total: feed.length,
      tags: unique(rows.flatMap((r) => r.tags)),
      categories: unique(rows.flatMap((r) => r.categories)),
    };
  }
  const paths = new Map(rows.map((r) => [r.d.path, r.d]));
  const remote = library.index();
  let count = 0;
  for (const r of remote) {
    const d = paths.get(r.path);
    if (!d) rows.push(record(r));
    if (d && (d.sha === r.sha || d.remote?.sha === r.sha)) count++;
  }
  return {
    rows,
    count,
    total: remote.length,
    tags: unique(rows.flatMap((r) => r.tags)),
    categories: unique(rows.flatMap((r) => r.categories)),
  };
}
function searchRows(rows, q, f) {
  const words = unique(lower(q).trim().split(/\s+/));
  const hits = [];
  for (let r of rows) {
    if (f.state !== '全部' && f.state !== r.state && !(f.state === '草稿' && r.state === '异常'))
      continue;
    if (
      f.category &&
      !r.categories.some((c) => c === f.category || c.startsWith(f.category + ' / '))
    )
      continue;
    if (f.tag.length && !f.tag[f.every ? 'every' : 'some']((t) => r.tags.includes(t))) continue;
    if ((f.from && r.date < f.from) || (f.to && r.date > f.to)) continue;
    const score = (row) =>
      words.map((w) =>
        row.hay.findIndex(
          (s, i) => (f.mode === '全部' || i === (f.mode === '标题' ? 0 : 2)) && s.includes(w),
        ),
      );
    let rank = score(r);
    if (rank.includes(-1) && r.d.sha && (r.d.changed || r.d.remote)) {
      const text = r.d.remote?.text || r.d.base;
      try {
        const old = record({ ...documentFor(text, r.d.path, r.d.sha) });
        rank = score(old);
        r = { ...old, d: r.d, old: text };
      } catch {}
    }
    if (rank.includes(-1)) continue;
    hits.push({ ...r, score: rank.reduce((a, b) => a + b, 0) });
  }
  return hits.sort((a, b) =>
    f.sort === '发布时间'
      ? b.date.localeCompare(a.date)
      : (f.sort === '相关度' ? a.score - b.score : 0) || (b.d.time || 0) - (a.d.time || 0),
  );
}
function highlight(s, q) {
  const words = unique(q.trim().split(/\s+/)).map((w) => w.replace(/[.*+?^$()|[\]\\]/g, '\\$&'));
  if (!words.length) return esc(s);
  return s
    .split(new RegExp('(' + words.join('|') + ')', 'ig'))
    .map((p, i) => (i % 2 ? '<mark>' + esc(p) + '</mark>' : esc(p)))
    .join('');
}
