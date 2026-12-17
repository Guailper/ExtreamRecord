function documentFor(text, path = null, sha = null) {
  const p = splitFile(text);
  return {
    id: crypto.randomUUID(),
    base: text,
    body: p.body,
    yaml: p.yaml,
    path,
    sha,
    time: Date.now(),
    title: String(p.fields.title || ''),
  };
}
async function openRow(row) {
  if (row.id) return edit(row);
  let d;
  await blocking('读取文章', async () => {
    d = documentFor(decode((await api('git/blobs/' + row.sha)).content), row.path, row.sha);
  });
  edit(d);
}
on('create', () => edit(documentFor(newFile(new Date()))));
function status(s) {
  $('state').textContent = s;
}
function storeDoc(d) {
  const previous = library.find(d.id);
  d.changed = joinFile(d) !== d.base;
  if (!previous || previous.body !== d.body || previous.yaml !== d.yaml) d.time = Date.now();
  try {
    library.save(d);
  } catch {
    status('保存失败');
    throw Error('本地空间不足，请勿退出，先复制原文备份');
  }
}
function unsafeIR(body) {
  return /{[%{]|<\s*\/?\s*[a-z!][^>]*>|javascript:|data:text\/html/i.test(body);
}
function setEditor() {
  const d = active;
  ready = false;
  source = unsafeIR(d.body);
  if (!source) {
    editor.setValue(d.body, true);
    baseline = editor.getValue();
    source = !!d.body.trim() && !baseline.trim();
  }
  initial = d.body;
  $('notice').hidden = !source;
  $('notice').textContent = '检测到特殊语法或格式变化，已保留源码。';
  $('raw').value = d.body;
  displayMode();
  ready = true;
}
function displayMode() {
  $('raw').hidden = !source;
  $('editor').hidden = source;
  $('mode').textContent = source ? '即时渲染' : '源码';
}
function edit(d) {
  if (!editor || !ready) throw Error('编辑器尚在加载');
  if (!active) scrollBefore = window.scrollY;
  active = d;
  $('home').hidden = true;
  $('write').hidden = false;
  $('title').value = d.title;
  setEditor();
  metadata.refresh();
  storeDoc(d);
  status(d.job ? '待核对' : '已存本机');
}
function flushDraft() {
  clearTimeout(saveTimer);
  if (!active || !ready || busy) return;
  if (composing) throw Error('请先确认输入法候选词');
  let body = source ? $('raw').value : editor.getValue();
  if (!source) {
    const result = preserve(initial, baseline, body);
    body = result.body;
    if (result.review) {
      $('notice').hidden = false;
      $('notice').textContent = '本次修改涉及排版变化，请在发布前核对差异。';
    }
  } else if (body === initial.replace(/\r\n?/g, '\n')) body = initial;
  else if (initial.includes('\r\n')) body = body.replace(/\r?\n/g, '\r\n');
  active.body = body;
  if (active.title !== $('title').value) {
    setTitle(active, $('title').value);
    active.title = $('title').value;
  }
  storeDoc(active);
  status(active.job ? '待核对' : '已存本机');
}
function changed() {
  if (!ready || !active || busy) return;
  status('保存中');
  clearTimeout(saveTimer);
  if (!composing) saveTimer = setTimeout(() => run(flushDraft), 500);
}
$('title').oninput = $('raw').oninput = changed;
$('write').addEventListener(
  'compositionstart',
  () => {
    composing = true;
    clearTimeout(saveTimer);
  },
  true,
);
$('write').addEventListener(
  'compositionend',
  () => {
    composing = false;
    changed();
  },
  true,
);
setInterval(() => {
  if (!composing && $('state').textContent === '保存中') run(flushDraft);
}, 3000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !composing) run(flushDraft);
});
function leave() {
  flushDraft();
  if (!active.sha && !active.changed && !active.job) library.remove(active.id);
  active = null;
  $('write').hidden = true;
  $('home').hidden = false;
  render();
  window.scrollTo(0, scrollBefore);
}
function goBack() {
  if ($('popup').open) {
    hide();
    return true;
  }
  if (!$('reader').hidden) {
    reader.close();
    return true;
  }
  if (active) {
    run(leave);
    return true;
  }
  if (page !== 'dashboard') {
    navigate('dashboard');
    return true;
  }
  return false;
}
on('back', leave);
on('mode', () => {
  flushDraft();
  if (source) {
    setEditor();
    if (source && !unsafeIR(active.body)) {
      popup('即时渲染会调整格式', fileDiff(active.body, baseline), {
        接受并继续: () => {
          source = false;
          initial = baseline;
          displayMode();
          $('notice').hidden = true;
          hide();
          changed();
        },
      });
    } else if (source) toast('特殊 HTML 或模板语法请使用源码模式');
  } else {
    $('raw').value = active.body;
    source = true;
    $('notice').hidden = true;
    displayMode();
  }
});
function advanced() {
  flushDraft();
  popup(
    '文章属性',
    '<small>YAML · 保留自定义字段。修改日期可能影响文章链接。</small><textarea id="yaml" rows="11"></textarea><small>' +
      esc(active.path || '新文章将按日期与标题命名') +
      '</small>',
    {
      导出已存原文: () => JL.exportMarkdown(joinFile(active)),
      应用: () => {
        const nl = splitFile(active.base).open.endsWith('\r\n') ? '\r\n' : '\n';
        const yaml = $('yaml').value.replace(/\n/g, nl);
        if (/^---\s*$/m.test(yaml)) throw Error('请勿添加 YAML 分隔线');
        const p = splitFile(joinFile({ ...active, yaml }));
        active.yaml = yaml;
        active.title = $('title').value = String(p.fields.title || '');
        flushDraft();
        metadata.refresh();
        hide();
      },
    },
  );
  $('yaml').value = active.yaml;
}
on('preview', () => {
  flushDraft();
  reader.open(active);
});
on('picture', () => $('file').click());
$('file').onchange = () =>
  run(async () => {
    const file = $('file').files[0];
    $('file').value = '';
    if (!file) return;
    if (file.size > 25000000) throw Error('请选择小于 25 MB 的图片');
    const d = active;
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1920 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = img.width * scale;
    c.height = img.height * scale;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    img.close();
    const data = c.toDataURL('image/jpeg', 0.86).split(',')[1];
    const name =
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encode(data))), (x) =>
        x.toString(16).padStart(2, '0'),
      ).join('') + '.jpg';
    if (!d || active !== d || busy) return;
    if (!JL.saveImage(name, data)) throw Error('图片保存失败，请缩小后重试');
    const markdown = '\n![图片](/img/jl/' + name + ')\n';
    if (source)
      $('raw').setRangeText(markdown, $('raw').selectionStart, $('raw').selectionEnd, 'end');
    else {
      editor.focus();
      editor.insertValue(markdown, true);
    }
    changed();
  });
