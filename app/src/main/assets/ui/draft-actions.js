'use strict';
function mountActions(block, d) {
  const row = document.createElement('div');
  row.className = 'rowActions';
  function action(label, css, fn) {
    const btn = document.createElement('button');
    btn.className = css;
    btn.textContent = label;
    btn.onclick = () => run(fn);
    row.append(btn);
  }
  if (d.publicUrl) {
    action('阅读', 'readArticle', () => publicFeed.view(d));
    action('查看博客 ↗', 'original', () => JL.browse(d.publicUrl));
    block.append(row);
    return;
  }
  action('编辑', 'editArticle', () => openRow(d));
  if (d.id && d.sha) {
    action('阅读原文', 'original', () =>
      reader.open(documentFor(d.remote?.text ?? d.base, d.path, d.sha)),
    );
  }
  if (d.id && !d.job && (!d.sha || d.changed)) {
    action(d.sha ? '放弃本机修改' : '删除草稿', 'discard', () => confirmDiscard(d));
  }
  block.append(row);
}
function confirmDiscard(d) {
  if (!d?.id || d.job || !library.find(d.id)) throw Error('请先核对文档状态');
  const restore = !!d.sha;
  const title = restore ? '放弃本机修改？' : '删除这份草稿？';
  const label = restore ? '确认放弃' : '确认删除';
  const message = restore
    ? '将恢复为已缓存的仓库版本，不会删除线上文章。'
    : '将从本机移除这份草稿。删除后无法恢复。';
  popup(title, '<h3>《' + esc(d.title || '未命名文章') + '》</h3><p>' + message + '</p>', {
    取消: hide,
    先导出: () => JL.exportMarkdown(joinFile(d)),
    [label]: () => {
      if (restore) {
        const original = documentFor(d.remote?.text ?? d.base, d.path, d.remote?.sha ?? d.sha);
        original.id = d.id;
        library.save(original);
      } else library.remove(d.id);
      if (active?.id === d.id) {
        clearTimeout(saveTimer);
        active = null;
        $('write').hidden = true;
        $('home').hidden = false;
      }
      hide();
      render();
      toast(restore ? '已放弃本机修改' : '已删除本机草稿');
    },
  });
  $('actions').lastChild.classList.add('danger');
  $('actions').firstChild.focus();
}
