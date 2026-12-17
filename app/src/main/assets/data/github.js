function receive(id, data) {
  const p = pending.get(id);
  pending.delete(id);
  if (!p) return;
  try {
    const r = JSON.parse(decode(data));
    if (r.error) throw Error(r.error);
    p.resolve(r);
  } catch (e) {
    p.reject(e);
  }
}
function api(path, body) {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    pending.set(id, { resolve, reject });
    JL.request(id, config.repo, path, JSON.stringify(body || {}));
  });
}
async function snapshot(api, branch) {
  const head = (await api('git/ref/heads/' + branch)).object.sha;
  const data = await api('git/trees/' + head + '?recursive=1');
  if (data.truncated) throw Error('仓库文件树不完整，已停止同步');
  if (
    !data.tree.some((x) => x.path === '_config.yml') ||
    !data.tree.some((x) => x.path === 'source')
  )
    throw Error('未检测到 Hexo 源码，请勿使用静态部署仓库');
  return {
    head,
    tree: data.sha,
    files: new Map(data.tree.filter((x) => x.type === 'blob').map((x) => [x.path, x.sha])),
  };
}
async function commit(api, branch, d, text, readImage, remember) {
  const path = target(d, text);
  const current = await snapshot(api, branch);
  if ((current.files.get(path) || null) !== (d.sha || null)) {
    const sha = current.files.get(path);
    const other = sha ? decode((await api('git/blobs/' + sha)).content) : '';
    const e = Error('远端文件发生变化，已停止提交');
    e.conflict = { sha, other, path };
    throw e;
  }
  const changes = [];
  async function add(path, content) {
    const { sha } = await api('git/blobs', { encoding: 'base64', content });
    changes.push({ path, mode: '100644', type: 'blob', sha });
  }
  for (const name of new Set(text.match(/\/img\/jl\/[a-f0-9]{64}\.jpg/g) || [])) {
    if (current.files.has('source' + name)) continue;
    const data = readImage(name.slice(8));
    if (!data) throw Error('找不到本地图片 ' + name);
    await add('source' + name, data);
  }
  await add(path, base64(encode(text)));
  await pushChanges(
    api,
    branch,
    current,
    changes,
    '极录 · ' + splitFile(text).fields.title,
    (sha) => remember({ commit: sha, path, sha: changes.at(-1).sha, text }),
  );
}
async function pushChanges(api, branch, current, changes, message, beforePush) {
  const tree = await api('git/trees', { base_tree: current.tree, tree: changes });
  const result = await api('git/commits', { message, tree: tree.sha, parents: [current.head] });
  beforePush?.(result.sha);
  await api('git/refs/heads/' + branch, { sha: result.sha, force: false });
  return result;
}
