'use strict';
function choiceGroup(input) {
  const box = document.createElement('div');
  box.className = 'options ' + (input.id === 'cat' ? 'categories' : '');
  box.setAttribute('role', 'group');
  input.hidden = true;
  input.parentElement.after(box);
  const choices = [...input.options];
  const draw = () =>
    [...box.children].forEach((b, i) =>
      b.setAttribute('aria-pressed', String(input.selectedIndex === i)),
    );
  choices.forEach((o, i) => {
    const btn = document.createElement('button');
    btn.textContent = o.text;
    btn.onclick = () => {
      input.selectedIndex = i;
      draw();
      input.dispatchEvent(new Event('change'));
    };
    box.append(btn);
  });
  draw();
}
function showCredential() {
  if (!$('credential')) return;
  $('credential').textContent = JL.connected() ? '已存令牌 · 更新或清除' : '＋ 添加 GitHub 令牌';
}
on('site', () => JL.browse(site));
on('settings', () => openSettings());
on('openSettings', () => openSettings());
function openSettings(reason = '') {
  const previous = page;
  function save() {
    const mode = $('connection').value;
    let { repo, branch } = config;
    const url = mode === 'public' ? normalizeSite($('blogUrl').value) : config.url || defaultSite;
    if (mode === 'source') {
      repo = $('repo')
        .value.trim()
        .replace(/^https:\/\/github\.com\//i, '')
        .replace(/\/$/, '')
        .replace(/\.git$/, '');
      branch = $('branch').value.trim();
      if (
        !/^[\w.-]+\/[\w.-]+$/.test(repo) ||
        !/^[-\w./]+$/.test(branch) ||
        repo.includes('..') ||
        branch.includes('..')
      )
        throw Error('请填写 owner/repo 和正确分支');
      if (!JL.connected()) throw Error('请先添加 GitHub 令牌');
    }
    config = { repo, branch, mode, url };
    localStorage.config = JSON.stringify(config);
    site = mode === 'public' ? url : defaultSite;
    hide();
    resetLibrary();
    navigate(previous);
  }
  popup(
    '博客设置',
    (reason ? '<p class="error">' + esc(reason) + '</p>' : '') +
      '<label>同步方式<select id="connection"><option value="public">公开文章</option><option value="source">Hexo 源码</option></select></label>' +
      '<div id="publicHint"><label>博客网址<input type="url" autocomplete="off" spellcheck="false" id="blogUrl" placeholder="https://example.com/blog/"></label><div class="hintCard"><strong>免令牌 · 只读</strong><p>支持提供 search.xml 的 Hexo 博客。填写首页地址，保留博客子目录。各站点的文章、草稿和搜索历史分开保存。</p></div><button id="restoreUrl">恢复默认网址</button></div>' +
      '<div id="sourceSettings"><label>GitHub 源码仓库<input id="repo" placeholder="owner/repo"></label><label>分支<input id="branch"></label>' +
      '<button id="credential"></button><div class="hintCard"><strong>编辑与发布</strong><p>需要包含 _config.yml 和 source/_posts 的源码仓库。同步需要 Contents 读取，发布需要写入，查看构建需要 Actions 读取。</p></div></div>',
    {
      保存设置: save,
      保存并同步: async () => {
        save();
        await synchronize();
      },
    },
  );
  $('blogUrl').value = config.url || defaultSite;
  on('restoreUrl', () => {
    $('blogUrl').value = defaultSite;
  });
  $('repo').value = config.repo === 'guailper/blog-source' && !JL.connected() ? '' : config.repo;
  $('branch').value = config.branch;
  $('connection').value = publicMode() ? 'public' : 'source';
  $('connection').onchange = () => {
    $('publicHint').hidden = $('connection').value !== 'public';
    $('sourceSettings').hidden = $('connection').value !== 'source';
  };
  choiceGroup($('connection'));
  $('connection').onchange();
  on('credential', () => JL.credential());
  showCredential();
}
