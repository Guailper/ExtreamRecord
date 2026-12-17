'use strict';
let page = 'dashboard',
  scrollBefore = 0,
  index,
  filter = blankFilter();
const dateLabel = (t) => new Date(t).toLocaleDateString();
function resetLibrary() {
  library.load();
  filter = blankFilter();
  $('query').value = '';
}
function navigate(to) {
  page = to;
  $('dashboard').hidden = page !== 'dashboard';
  $('library').hidden = page !== 'dashboard';
  $('me').hidden = page !== 'me';
  for (const b of document.querySelectorAll('[data-page]'))
    b.classList.toggle('current', b.dataset.page === to);
  window.scrollTo(0, 0);
  render();
}
function render() {
  index = makeIndex();
  if (page === 'dashboard') {
    dashboard();
    results();
  } else {
    profileView.renderMe();
    activity();
  }
}
function dashboard() {
  $('card').innerHTML = profileView.card();
  const drafts = index.rows
    .filter((r) => !r.d.publicUrl && r.state !== '已提交')
    .sort((a, b) => b.d.time - a.d.time);
  $('stats').innerHTML = [
    [
      publicMode() ? index.total || '—' : localStorage[scope() + 'index'] ? index.total : '—',
      publicMode() ? '公开文章' : '仓库文章',
    ],
    [drafts.length, '本机草稿'],
    [index.categories.length, '分类'],
    [index.tags.length, '标签'],
  ]
    .map(([n, l]) => '<button><b>' + n + '</b><small>' + l + '</small></button>')
    .join('');
  [...$('stats').children].forEach(
    (b, i) =>
      (b.onclick = () => {
        filter = blankFilter();
        if (i === 0) filter.state = publicMode() ? '已公开' : '已提交';
        if (i === 1) filter.state = '草稿';
        $('query').value = '';
        results();
        if (i > 1) filters();
      }),
  );
}
function activity() {
  $('activity').innerHTML = '<h3>最近提交</h3>';
  const logs = readRecord('activity', []);
  if (!logs.length)
    $('activity').insertAdjacentHTML(
      'beforeend',
      '<small>提交文章或资料后，可以在这里检查构建状态。</small>',
    );
  for (const item of logs.slice(0, 3)) {
    const b = document.createElement('button');
    b.className = 'menu';
    b.textContent = item.label + ' · ' + dateLabel(item.time);
    b.onclick = () =>
      run(async () => {
        const r = await api('actions/runs?head_sha=' + item.sha);
        popup(
          '构建记录',
          esc(
            r.workflow_runs.map((x) => x.name + ' · ' + (x.conclusion || x.status)).join(' / ') ||
              '尚未检测到工作流',
          ),
          { 查看博客: () => JL.browse(site) },
        );
      });
    $('activity').append(b);
  }
}
function appendRow(parent, r, q) {
  const b = document.createElement('button');
  b.className = 'item';
  const pos = q
    .trim()
    .split(/\s+/)
    .map((w) => lower(r.body).indexOf(lower(w)))
    .find((i) => i >= 0);
  const snippet = q && pos != null ? r.body.slice(Math.max(0, pos - 20), pos + 56) : '';
  b.innerHTML =
    '<b>' +
    highlight(r.title, q) +
    '</b>' +
    (snippet ? '<div>' + highlight(snippet, q) + '</div>' : '') +
    '<small><em>' +
    esc(r.old ? '仓库版本' : r.state) +
    '</em>' +
    esc(r.date) +
    '</small>';
  b.onclick = () =>
    run(() => {
      remember();
      if (r.d.publicUrl) return publicFeed.view(r.d);
      if (r.old) reader.open(documentFor(r.old, r.d.path, r.d.sha));
      else return openRow(r.d);
    });
  const block = document.createElement('div');
  block.className = 'entry';
  block.append(b);
  for (const [kind, values] of [
    ['category', r.categories],
    ['tag', r.tags],
  ]) {
    for (const t of values) {
      const tag = document.createElement('button');
      tag.className = 'chip ' + kind;
      tag.setAttribute('aria-label', (kind === 'category' ? '分类 ' : '标签 ') + t);
      tag.innerHTML = highlight(t, q);
      tag.onclick = () => {
        filter = { ...blankFilter(), ...(kind === 'category' ? { category: t } : { tag: [t] }) };
        $('query').value = '';
        results();
      };
      block.append(tag);
    }
  }
  mountActions(block, r.d);
  parent.append(block);
}
function remember() {
  const q = $('query').value.trim();
  if (q && readRecord('remember', true))
    writeRecord('history', unique([q, ...readRecord('history', [])]).slice(0, 10));
}
function results() {
  const q = $('query').value;

  $('tabs').replaceChildren();
  $('history').replaceChildren();
  for (const state of ['全部', '草稿', publicMode() ? '已公开' : '已提交', '异常']) {
    const b = document.createElement('button');
    b.className = filter.state === state ? 'selected' : '';
    b.textContent = state;
    b.onclick = () => {
      filter.state = state;
      results();
    };
    $('tabs').append(b);
  }
  if (document.activeElement === $('query') && !q && readRecord('remember', true)) {
    for (const x of readRecord('history', [])) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = x;
      b.onclick = () => {
        $('query').value = x;
        results();
      };
      $('history').append(b);
    }
  }
  const hits = searchRows(index.rows, q, filter);
  $('filter').textContent = sameValue(filter, blankFilter()) ? '筛选' : '筛选 •';
  $('coverage').textContent =
    hits.length +
    ' 条结果 · ' +
    (publicMode()
      ? index.total
        ? '公开只读 · ' + index.total + ' 篇已缓存'
        : '点击同步获取公开文章'
      : localStorage[scope() + 'index']
        ? '已索引 ' + index.count + '/' + index.total
        : '仅本机，尚未同步');
  $('list').replaceChildren();
  for (const r of hits.slice(0, 40)) appendRow($('list'), r, q);
  let offset = 40;
  if (hits.length > offset) {
    const b = document.createElement('button');
    b.textContent = '加载更多';
    b.onclick = () => {
      b.remove();
      for (const r of hits.slice(offset, offset + 40)) appendRow($('list'), r, q);
      offset += 40;
      if (offset < hits.length) $('list').append(b);
    };
    $('list').append(b);
  }
  if (!index.rows.length && !q) {
    $('list').innerHTML =
      '<div class="blank">还没有文章<br><button class="primary" id="begin">写第一篇</button> <button id="connect">连接仓库</button></div>';
    on('begin', () => $('create').click());
    on('connect', () => $('settings').click());
  } else if (!hits.length)
    $('list').innerHTML =
      '<div class="empty">' +
      (index.count < index.total ? '部分文章尚未索引，请重试同步' : '没有匹配的文章') +
      '</div>';
}
function filters() {
  const select = (id, label, values) =>
    '<label>' +
    label +
    '<select id="' +
    id +
    '">' +
    values.map((x) => '<option>' + esc(x) + '</option>').join('') +
    '</select></label>';
  popup(
    '筛选文章',
    select('range', '范围', ['全部', '标题', '正文']) +
      select('cat', '分类', ['全部分类', ...index.categories]) +
      select('order', '排序', ['相关度', '最近编辑', '发布时间']) +
      '<div class="row"><input type="date" id="from"> 至 <input type="date" id="to"></div><h4>标签</h4>' +
      '<label><input type="checkbox" id="every"> 必须包含全部所选标签</label><div id="checks">' +
      index.tags
        .map(
          (t) =>
            '<label><input type="checkbox" value="' +
            esc(t) +
            '" ' +
            (filter.tag.includes(t) ? 'checked' : '') +
            '>' +
            esc(t) +
            '</label>',
        )
        .join('') +
      '</div>',
    {
      重置: () => {
        filter = blankFilter();
        hide();
        results();
      },
      应用: () => {
        filter = {
          ...filter,
          mode: $('range').value,
          category: $('cat').selectedIndex ? $('cat').value : '',
          sort: $('order').value,
          from: $('from').value,
          to: $('to').value,
          every: $('every').checked,
          tag: [...$('checks').querySelectorAll(':checked')].map((x) => x.value),
        };
        hide();
        results();
      },
    },
  );
  $('cat').value = filter.category || '全部分类';
  $('range').value = filter.mode;
  $('order').value = filter.sort;
  $('from').value = filter.from;
  $('to').value = filter.to;
  $('every').checked = filter.every;
  for (const name of ['range', 'cat', 'order']) choiceGroup($(name));
}
for (const b of document.querySelectorAll('[data-page]'))
  b.onclick = () => navigate(b.dataset.page);
$('card').onclick = () => navigate('me');
$('query').onfocus = results;
$('query').oninput = (e) => {
  if (!e.isComposing) results();
};
$('query').oncompositionend = results;
$('query').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.isComposing) {
    remember();
    $('query').blur();
  }
};
on('filter', filters);
on('storage', () =>
  popup(
    '本地数据',
    '已缓存 ' +
      docs().length +
      ' 份文档<br>上次同步 ' +
      esc(localStorage[scope() + 'sync'] || '尚未同步') +
      '<p>清除历史不会删除文章。</p>',
    {
      清空历史: () => {
        writeRecord('history', []);
        hide();
      },
      [readRecord('remember', true) ? '关闭搜索历史' : '启用搜索历史']: () => {
        writeRecord('remember', !readRecord('remember', true));
        hide();
      },
    },
  ),
);
async function syncSource() {
  let note = '';
  await blocking('同步博客', async () => {
    const { snap, failed } = await library.sync(
      (done, n, bad) =>
        ($('content').textContent = '正在索引 ' + done + '/' + n + ' · 失败 ' + bad),
    );
    note = failed ? failed + ' 篇索引失败，请重试同步' : '文章已同步';
    $('content').textContent = '正在读取站点资料…';
    try {
      await profiles.sync(snap);
    } catch (e) {
      note += ' · 资料未更新：' + e.message;
    }
  });
  render();
  if (note.includes('失败') || note.includes('未更新'))
    popup('部分同步完成', esc(note), { 打开设置: () => openSettings() });
  else toast(note);
}
async function synchronize() {
  try {
    if (!publicMode()) {
      if (!JL.connected()) return openSettings('请先添加源码仓库令牌，或切换到公开只读模式');
      return await syncSource();
    }
    let count;
    await blocking('同步公开文章', async () => {
      count = await publicFeed.sync();
    });
    render();
    toast('已同步 ' + count + ' 篇公开文章');
  } catch (e) {
    popup('同步未完成', '<p>' + esc(e.message) + '</p><small>本机草稿不会被删除。</small>', {
      打开设置: () => openSettings(),
      重试: synchronize,
    });
  }
}
on('sync', synchronize);
navigate('dashboard');
