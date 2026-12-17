'use strict';
const profiles = (() => {
  const rootConfig = '_config.yml',
    themeConfig = 'themes/guailper/_config.yml';
  const fields = {
    author: '显示名',
    description: '个人简介',
    title: '站点名称',
    subtitle: '副标题',
    avatar: '头像',
    'nav.logo': '导航 Logo',
    favicon: '浏览器图标',
    'homepage.intro': '首页介绍',
    social: '联系方式',
  };
  const images = ['avatar', 'nav.logo', 'favicon'];
  const fileFor = (k) =>
    ['author', 'description', 'title', 'subtitle'].includes(k) ? rootConfig : themeConfig;
  const state = () => readRecord('profile', { base: {}, delta: {}, sha: {}, links: {} });
  const current = () => {
    const s = state();
    return { ...s.base, ...s.delta };
  };
  const write = (s) => writeRecord('profile', s);
  function save(delta) {
    const s = state();
    for (const [k, v] of Object.entries(delta)) {
      if (!Object.hasOwn(fields, k)) throw Error('不支持的资料字段');
      if (sameValue(s.base[k], v)) delete s.delta[k];
      else s.delta[k] = v;
    }
    write(s);
  }
  async function blob(sha) {
    return (await api('git/blobs/' + sha)).content;
  }
  async function sync(snap) {
    const s = state();
    const load = async (p) => decode(await blob(snap.files.get(p)));
    const general = YAML.parse(await load(rootConfig));
    if (
      general.theme !== 'guailper' ||
      !snap.files.has(themeConfig) ||
      snap.files.has('_config.guailper.yml')
    ) {
      write({ ...s, locked: true });
      throw Error('主题或覆盖配置未适配，无法安全修改资料');
    }
    const theme = YAML.parse(await load(themeConfig));
    const base = {};
    for (const k of Object.keys(fields)) {
      const v = k
        .split('.')
        .reduce((v, name) => v?.[name], fileFor(k) === rootConfig ? general : theme);
      base[k] = v ?? (k === 'social' ? [] : '');
    }
    if (!Array.isArray(base.social)) throw Error('联系方式格式不兼容');
    const sha = {
      [rootConfig]: snap.files.get(rootConfig),
      [themeConfig]: snap.files.get(themeConfig),
    };
    const conflict = Object.keys(s.delta).filter(
      (k) => s.sha[fileFor(k)] && !sameValue(s.base[k], base[k]) && !sameValue(s.delta[k], base[k]),
    );
    if (conflict.length) {
      write({ ...s, locked: true });
      throw Error(
        '资料冲突：' +
          conflict.map((k) => fields[k]).join('、') +
          '。请先备份本地改动，再放弃草稿并同步',
      );
    }
    const links = {};
    for (const path of unique(images.map((k) => base[k]))) {
      const hash = snap.files.get('source' + path);
      if (!hash || !/\.(png|jpe?g)$/i.test(path)) continue;
      const name = hash.padEnd(64, '0') + (/png$/i.test(path) ? '.png' : '.jpg');
      if (JL.image(name) || JL.saveImage(name, await blob(hash))) links[path] = '/img/jl/' + name;
    }
    const about = snap.files.get('source/about/index.md');
    const delta = Object.fromEntries(
      Object.entries(s.delta).filter(([k, v]) => !sameValue(base[k], v)),
    );
    write({ base, delta, sha, links, about: about ? await load('source/about/index.md') : '' });
  }
  async function publish() {
    const s = state(),
      keys = Object.keys(s.delta);
    if (s.locked || !s.sha[rootConfig] || !keys.length) throw Error('请先同步并确认资料更改');
    const snap = await snapshot(api, config.branch);
    if (
      snap.files.has('_config.guailper.yml') ||
      Object.keys(s.sha).some((p) => snap.files.get(p) !== s.sha[p])
    )
      throw Error('远端配置有变化，请重新同步后核对');
    const tree = [];
    async function add(path, content) {
      const { sha } = await api('git/blobs', { encoding: 'base64', content });
      tree.push({ path, mode: '100644', type: 'blob', sha });
    }
    for (const file of unique(keys.map(fileFor))) {
      const changes = Object.fromEntries(
        keys.filter((k) => fileFor(k) === file).map((k) => [k, s.delta[k]]),
      );
      const text = patchYaml(decode(await blob(s.sha[file])), changes);
      await add(file, base64(encode(text)));
    }
    for (const p of unique(images.map((k) => s.delta[k]))) {
      if (!/^\/img\/jl\/[a-f0-9]{64}\.png$/.test(p) || snap.files.has('source' + p)) continue;
      const data = JL.image(p.slice(8));
      if (!data) throw Error('找不到本地图片');
      await add('source' + p, data);
    }
    const result = await pushChanges(api, config.branch, snap, tree, '极录 · 更新公开资料');
    for (const row of tree) if (row.path in s.sha) s.sha[row.path] = row.sha;
    write({ ...s, base: current(), delta: {} });
    logCommit(result.sha, '公开资料');
  }
  return {
    fields,
    images,
    state,
    current,
    save,
    sync,
    publish,
    discard() {
      write({ ...state(), delta: {} });
    },
  };
})();
