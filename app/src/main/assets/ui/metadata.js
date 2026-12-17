'use strict';
const metadata = (() => {
  const values = () => splitFile(joinFile(active)).fields;
  function apply(changes) {
    const yaml = patchYaml(active.yaml, changes);
    splitFile(joinFile({ ...active, yaml }));
    active.yaml = yaml;
    flushDraft();
    refresh();
    hide();
  }
  function refresh() {
    const { tags, paths } = taxonomyOf(values());
    $('taxonomy').innerHTML =
      '<button id="chooseCat">' +
      esc(paths.map((a) => a.join(' / ')).join(' · ') || '＋ 分类') +
      '</button>' +
      '<button id="chooseTags">' +
      esc(tags.join(' · ') || '＋ 标签') +
      '</button>';
    on('chooseCat', () => choose(false));
    on('chooseTags', () => choose(true));
  }
  function choose(tag) {
    flushDraft();
    const { tags, paths } = taxonomyOf(values());
    const original = tag ? tags : paths.map((p) => p.join(' / '));
    const selected = new Set(original),
      index = makeIndex();
    const candidates = tag ? index.tags : index.categories;
    const label = tag ? '标签' : '分类';
    popup(
      '选择' + label,
      '<div id="picks"></div><div class="row"><input id="entry" placeholder="' +
        (tag ? '输入标签，回车添加' : '例如 技术 / Android') +
        '"><button id="add">添加</button></div><small>已有' +
        label +
        ' · 点击选择</small><div id="choices"></div>',
      {
        清空: () => {
          selected.clear();
          draw();
        },
        应用: () => {
          if ($('entry').value.trim()) add();
          if (sameValue([...selected], original)) return hide();
          apply(
            tag
              ? { tags: [...selected] }
              : { categories: [...selected].map((s) => s.split(' / ')) },
          );
        },
      },
    );
    function chip(id, s, action) {
      const b = document.createElement('button');
      b.className = tag ? 'tag' : 'category';
      b.textContent = s;
      b.onclick = () => run(action);
      $(id).append(b);
    }
    function draw() {
      $('picks').replaceChildren();
      $('choices').replaceChildren();
      for (const t of selected)
        chip('picks', t + ' ×', () => {
          selected.delete(t);
          draw();
        });
      for (const t of candidates)
        if (!selected.has(t) && lower(t).includes(lower($('entry').value)))
          chip('choices', t, () => {
            selected.add(t);
            $('entry').value = '';
            draw();
          });
    }
    function add() {
      const x = $('entry').value.trim();
      const list = tag
        ? x.split(/[,，]/)
        : [
            x
              .split('/')
              .map((t) => t.trim())
              .join(' / '),
          ];
      for (let t of list) {
        t = t.trim();
        if (!t || (!tag && t.split('/').some((s) => !s.trim()))) throw Error('名称不能为空');
        selected.add([...selected, ...candidates].find((s) => lower(s) === lower(t)) || t);
      }
      $('entry').value = '';
      draw();
    }
    on('add', add);
    $('entry').oninput = draw;
    $('entry').onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        run(add);
      }
    };
    draw();
  }
  on('props', () => {
    flushDraft();
    const v = values();
    const fields = { date: '发布日期（设备时区）', cover: '封面地址', description: '摘要' };
    popup(
      '文章属性',
      Object.entries(fields)
        .map(
          ([k, label]) =>
            '<label>' +
            label +
            '<input id="field-' +
            k +
            '" value="' +
            esc(v[k] ?? '') +
            '"></label>',
        )
        .join('') + '<small>修改日期可能改变永久链接。标签和分类可在标题下方设置。</small>',
      {
        ...(!active.job && (!active.sha || active.changed)
          ? { [active.sha ? '放弃修改' : '删除草稿']: () => confirmDiscard(active) }
          : {}),
        '高级 YAML': advanced,
        应用: () => {
          const delta = {};
          for (const k of Object.keys(fields)) {
            const x = $('field-' + k).value;
            if (x !== String(v[k] ?? '')) delta[k] = x;
          }
          if (
            'date' in delta &&
            (!/^\d{4}-\d\d-\d\d/.test(delta.date) || isNaN(Date.parse(delta.date)))
          )
            throw Error('请输入有效日期');
          apply(delta);
        },
      },
    );
  });
  return { refresh };
})();
