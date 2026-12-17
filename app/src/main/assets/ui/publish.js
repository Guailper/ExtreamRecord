function finishJob(d) {
  const j = d.job;
  d.base = j.text;
  d.sha = j.sha;
  d.path = j.path;
  d.commit = j.commit;
  logCommit(j.commit, d.title);
  delete d.job;
  delete d.remote;
  storeDoc(d);
  const k = scope() + 'index';
  const index = JSON.parse(localStorage[k] || '[]').filter((r) => r.path !== d.path);
  index.unshift({ path: d.path, sha: d.sha });
  localStorage[k] = JSON.stringify(index);
  status('已提交');
}
function report() {
  const hash = active.commit;
  popup(
    '已提交到源码仓库',
    '<p>提交 ' +
      esc(hash.slice(0, 8)) +
      '。构建和站点生效可能需要几分钟。</p><div id="runs"></div>',
    {
      构建记录: () => JL.browse('https://github.com/' + config.repo + '/actions'),
      检查构建: async () => {
        const r = await api('actions/runs?head_sha=' + hash);
        if ($('runs'))
          $('runs').textContent =
            r.workflow_runs.map((x) => x.name + ' · ' + (x.conclusion || x.status)).join(' / ') ||
            '还未检测到工作流，请检查部署配置';
      },
      查看博客: () => JL.browse(site),
    },
  );
}
async function submit() {
  const d = active,
    text = joinFile(d);
  try {
    await blocking('正在提交', async () => {
      await commit(
        api,
        config.branch,
        d,
        text,
        (n) => JL.image(n),
        (job) => {
          d.job = job;
          storeDoc(d);
        },
      );
      finishJob(d);
    });
    report();
  } catch (e) {
    if (e.conflict) {
      const { sha, other, path } = e.conflict;
      popup(
        '远端已更改',
        '<p>红色为远端，绿色为手机。请先复制需要合并的内容。</p>' + fileDiff(other, text),
        {
          另存为新文: () => {
            const copy = documentFor(text);
            copy.title = $('title').value;
            hide();
            edit(copy);
            toast('请修改标题以避免同名');
          },
          手动合并: () => {
            if (!sha) throw Error('原文已删除，请另存为新文');
            popup(
              '合并到远端版本',
              '<details><summary>手机原文</summary><pre>' +
                esc(text) +
                '</pre></details><textarea rows="16" id="merge"></textarea>',
              {
                保存合并草稿: () => {
                  const next = documentFor(other, path, sha),
                    p = splitFile($('merge').value);
                  next.id = d.id;
                  next.body = p.body;
                  next.yaml = p.yaml;
                  next.title = String(p.fields.title || '');
                  hide();
                  edit(next);
                },
              },
            );
            $('merge').value = other;
          },
        },
      );
    } else throw e;
  }
}
on('publish', async () => {
  flushDraft();
  if (publicMode() || !JL.connected()) {
    popup(
      '需要连接源码仓库',
      '草稿已保存在本机。请返回首页，点击「设置」，选择 Hexo 源码模式。切换仓库之前可先导出 Markdown。',
      { 导出原文: () => JL.exportMarkdown(joinFile(active)) },
    );
    return;
  }
  const d = active;
  if (d.job) {
    let current;
    await blocking('核对上次提交', async () => (current = await snapshot(api, config.branch)));
    if (current.files.get(d.job.path) === d.job.sha) {
      finishJob(d);
      report();
      return;
    }
    delete d.job;
    storeDoc(d);
  }
  if (!d.changed && d.sha) {
    if (d.commit) report();
    else toast('文章没有变化');
    return;
  }
  const text = joinFile(d),
    path = target(d, text);
  if (/\]\(\s*(?:file:|content:|blob:|data:image)/i.test(text))
    throw Error('请移除未上传的本地链接');
  popup(
    '确认发布',
    '<small>' +
      esc(config.repo + ' / ' + config.branch) +
      '</small><p>' +
      esc(path) +
      '</p>提交后可能自动公开。请核对变更。' +
      fileDiff(d.sha ? d.base : '', text),
    { 确认提交: submit },
  );
});
