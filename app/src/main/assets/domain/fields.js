'use strict';
const arrayOf = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
function taxonomyOf(fields) {
  const tags = arrayOf(fields.tags).map(String);
  const cats = arrayOf(fields.categories);
  const paths = (cats.some(Array.isArray) ? cats.map(arrayOf) : cats.length ? [cats] : []).map(
    (a) => a.map(String),
  );
  return { tags, paths };
}
const sameValue = (x, y) => JSON.stringify(x) === JSON.stringify(y);
// Splice only the selected value ranges. Verify the semantic result before use.
function patchYaml(raw, changes) {
  const doc = YAML.parseDocument(raw, { uniqueKeys: true });
  if (doc.errors.length) throw Error(doc.errors[0].message);
  const expected = doc.toJS() || {};
  const edits = [];
  const nl = raw.includes('\r\n') ? '\r\n' : '\n';
  let extra = '';
  for (const [path, value] of Object.entries(changes)) {
    const parts = path.split('.'),
      key = parts.pop();
    let parent = expected;
    for (const p of parts) {
      if (!parent[p] || typeof parent[p] !== 'object') throw Error('缺少配置区 ' + p);
      parent = parent[p];
    }
    if (sameValue(parent[key], value)) continue;
    const node = doc.getIn([...parts, key], true);
    const out = JSON.stringify(value);
    if (node?.range) {
      const [start, end] = node.range;
      const before = raw.slice(0, start);
      const prefix = /:\s*$/.test(before) && before.endsWith(':') ? ' ' : '';
      const tail = raw.slice(start, end).endsWith('\n') ? nl : '';
      const original = raw.slice(start, end);
      if (node.items && /^\s*#|[ \t]#/m.test(original))
        throw Error('字段含内嵌注释，请通过源码编辑 ' + path);
      edits.push({ start, end, out: prefix + out + tail });
    } else if (parts.length === 0) extra += key + ': ' + out + nl;
    else throw Error('主题缺少 ' + path + '，无法安全写入');
    parent[key] = value;
  }
  let result = raw;
  for (const e of edits.sort((a, b) => b.start - a.start))
    result = result.slice(0, e.start) + e.out + result.slice(e.end);
  if (extra) result += (result && !result.endsWith('\n') ? nl : '') + extra;
  if (!sameValue(YAML.parse(result) || {}, expected)) throw Error('配置校验失败，原文件已保留');
  return result;
}
