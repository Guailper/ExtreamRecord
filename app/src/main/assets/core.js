'use strict';
const root = 'source/_posts/';
const defaultSite = 'https://blog.guailper.top/';
let site = defaultSite;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const encode = (s) => new TextEncoder().encode(s);
function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
function decode(s) {
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
    Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  );
}
function splitFile(text) {
  const m = /^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$))/m.exec(text);
  if (!m || m.index !== 0) throw Error('未找到文件开头的 YAML 属性，请检查源文件');
  const fields = jsyaml.load(m[2], { schema: jsyaml.JSON_SCHEMA }) || {};
  if (typeof fields !== 'object' || Array.isArray(fields))
    throw Error('文章属性需要使用 YAML 对象');
  return { open: m[1], yaml: m[2], close: m[3], body: text.slice(m[0].length), fields };
}
function titleOf(text, path) {
  try {
    return String(splitFile(text).fields.title || path);
  } catch {
    return path;
  }
}
function joinFile(d) {
  const p = splitFile(d.base);
  const nl = p.open.endsWith('\r\n') ? '\r\n' : '\n';
  let yaml = d.yaml;
  if (yaml && !yaml.endsWith('\n')) yaml += nl;
  const close = p.close.endsWith('\n') || !d.body ? p.close : p.close + nl;
  return p.open + yaml + close + d.body;
}
function setTitle(d, title) {
  const pattern =
    /^(title[ \t]*:[ \t]*)("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^#\r\n]*?)([ \t]*(?:#.*)?)$/m;
  const before = splitFile(joinFile(d)).fields;
  const updated = Object.hasOwn(before, 'title')
    ? d.yaml.replace(pattern, (_, start, old, end) => start + JSON.stringify(title) + end)
    : 'title: ' + JSON.stringify(title) + splitFile(d.base).open.slice(3) + d.yaml;
  const after = splitFile(joinFile({ ...d, yaml: updated })).fields;
  if (
    JSON.stringify({ ...before, title }) !== JSON.stringify({ ...after, title }) ||
    after.title !== title
  )
    throw Error('复杂标题请在文章属性中修改');
  d.yaml = updated;
}
function newFile(now) {
  const date = new Date(now - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
  return '---\ntitle: ""\ndate: ' + date + '\ntags: []\ncategories: []\n---\n';
}
function target(d, text) {
  const f = splitFile(text).fields;
  if (typeof f.title !== 'string' || !f.title.trim()) throw Error('请填写文章标题');
  if (d.path) return d.path;
  const name = f.title
    .trim()
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')
    .replace(/\.{2,}/g, '-');
  if (!/^\d{4}-\d\d-\d\d/.test(f.date) || encode(name).length > 200)
    throw Error('请检查发布日期或缩短文章标题');
  return root + f.date.slice(0, 10) + '-' + name + '.md';
}
function fileDiff(a, b) {
  const parts = Diff.diffLines(a, b, { timeout: 250 }) || [
    { removed: true, value: a },
    { added: true, value: b },
  ];
  return (
    '<pre>' +
    parts
      .filter((p) => p.added || p.removed)
      .map(
        (p) =>
          '<div class="' +
          (p.added ? 'plus' : 'minus') +
          '">' +
          (p.added ? '+ ' : '− ') +
          esc(p.value) +
          '</div>',
      )
      .join('') +
    '</pre>'
  );
}
// Both edit sets use the same IR snapshot as their coordinate system.
function edits(base, text) {
  const parts = Diff.diffArrays(base, text, { timeout: 100 });
  if (!parts) return null;
  let pos = 0,
    current = null;
  const groups = [];
  for (const part of parts) {
    if (!part.added && !part.removed) {
      pos += part.count;
      current = null;
      continue;
    }
    if (!current) {
      current = { start: pos, end: pos, lines: [] };
      groups.push(current);
    }
    if (part.removed) current.end = pos += part.count;
    else current.lines = part.value;
  }
  return groups;
}
function preserve(original, baseline, edited) {
  if (baseline === edited) return { body: original };
  if (!original && !baseline.trim()) return { body: edited };
  const lines = (s) => s.replace(/\r\n/g, '\n').split('\n');
  const base = lines(baseline);
  const format = edits(base, lines(original)),
    changes = edits(base, lines(edited));
  if (!format || !changes) return { body: edited, review: true };
  let review = false;
  const retained = format.filter((f) => {
    const overlap = changes.some(
      (c) =>
        (c.start < f.end && f.start < c.end) ||
        (f.start === c.start && f.start === f.end && c.start === c.end),
    );
    if (overlap) review = true;
    return !overlap;
  });
  const all = [...retained, ...changes].sort((a, b) => a.start - b.start || a.end - b.end);
  let pos = 0,
    out = [];
  for (const change of all) {
    out = out.concat(base.slice(pos, change.start), change.lines);
    pos = change.end;
  }
  return {
    body: out.concat(base.slice(pos)).join(original.includes('\r\n') ? '\r\n' : '\n'),
    review,
  };
}
