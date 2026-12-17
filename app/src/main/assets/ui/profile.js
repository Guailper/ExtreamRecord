'use strict';
const profileView = (() => {
  const { fields, images, state, current, save } = profiles;
  function picture(path, label) {
    const src = state().links[path] || path;
    return /^\/img\/jl\/[a-f0-9]{64}\.(png|jpg)$/.test(src || '')
      ? '<img class="portrait" alt="' + esc(label) + '" src="' + src + '">'
      : '<span class="portrait">' + esc((label || '极').slice(0, 1)) + '</span>';
  }
  function card() {
    const v = current();
    return (
      '<div class="row identity">' +
      picture(v.avatar, v.author) +
      '<div><strong>' +
      esc(v.author || '我的博客') +
      '</strong><small>' +
      esc(v.description || (publicMode() ? new URL(site).host : '完善个人资料')) +
      '</small></div></div>'
    );
  }
  function form(keys, title) {
    const v = current();
    popup(
      title,
      keys
        .map(
          (k) =>
            '<label>' +
            fields[k] +
            '<textarea rows="2" id="pf-' +
            k +
            '">' +
            esc(v[k] ?? '') +
            '</textarea></label>',
        )
        .join('') + '<small>仅保存到本机。首页介绍单独配置时会优先显示。</small>',
      {
        保存草稿: () => {
          save(Object.fromEntries(keys.map((k) => [k, $('pf-' + k).value.trim()])));
          done();
        },
      },
    );
  }
  function done() {
    hide();
    render();
    toast('资料已保存到本机');
  }
  function imagePicker(k) {
    const v = current(),
      shared = images.filter((i) => v[i] && v[i] === v[k]);
    popup(
      fields[k],
      '<div class="sample">' +
        picture(v[k], fields[k]) +
        '</div><p>' +
        esc(v[k] || '尚未设置') +
        '</p>' +
        (shared.length > 1
          ? '<p>共用图片 · ' + shared.map((i) => fields[i]).join('、') + '</p>'
          : '') +
        '<input type="file" accept="image/*" id="asset"><canvas hidden id="crop"></canvas>' +
        (k === 'avatar'
          ? '<label>裁剪缩放<input type="range" id="zoom" min="1" max="3" step=".05" value="1"></label>'
          : '') +
        '<label><input type="checkbox" id="share"> 同时用于头像、Logo 和浏览器图标</label>',
      {
        保存草稿: async () => {
          const canvas = $('crop');
          if (canvas.hidden) throw Error('请选择图片');
          const targets = $('share').checked ? images : [k];
          const data = canvas.toDataURL('image/png').split(',')[1];
          const hash = await crypto.subtle.digest('SHA-256', encode(data));
          const name =
            Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, '0')).join('') +
            '.png';
          if (!JL.saveImage(name, data)) throw Error('图片保存失败');
          save(Object.fromEntries(targets.map((i) => [i, '/img/jl/' + name])));
          done();
        },
      },
    );
    $('asset').onchange = () =>
      run(async () => {
        const input = $('asset'),
          file = input.files[0];
        if (!file) return;
        const img = await createImageBitmap(file);
        if (input !== $('asset')) return img.close();
        const c = $('crop'),
          max = k === 'favicon' ? 128 : 640;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        c.width = k === 'avatar' ? 512 : Math.max(1, img.width * scale);
        c.height = k === 'avatar' ? 512 : Math.max(1, img.height * scale);
        c.hidden = false;
        function draw() {
          const ratio =
            k === 'avatar'
              ? (512 / Math.min(img.width, img.height)) * Number($('zoom').value)
              : scale;
          const w = img.width * ratio,
            h = img.height * ratio;
          const ctx = c.getContext('2d');
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
        }
        draw();
        if ($('zoom')) {
          $('zoom').oninput = draw;
          c.style.borderRadius = '50%';
        }
      });
  }
  function contacts() {
    const links = structuredClone(current().social || []);
    popup(
      '联系方式',
      '<p>发布后所有读者可见，移除后历史版本仍可能保留。</p><div id="links"></div><button id="more">＋ 添加联系方式</button>',
      {
        保存草稿: () => {
          for (const l of links) {
            l.name = l.name.trim();
            l.url = l.url.trim();
            if (!l.name) throw Error('请填写名称');
            if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.url)) l.url = 'mailto:' + l.url;
            if (!valid(l.url)) throw Error('请输入 HTTPS 链接或邮箱');
          }
          save({ social: links });
          done();
        },
      },
    );
    function valid(u) {
      return /^(https:\/\/[^\s/]+([/?#][^\s]*)?|mailto:[^\s@]+@[^\s@]+\.[^\s@]+)$/i.test(u);
    }
    function draw() {
      $('links').replaceChildren();
      links.forEach((l, i) => {
        const box = document.createElement('section');
        for (const [k, placeholder] of [
          ['name', '名称，例如 GitHub'],
          ['url', '邮箱或 https://'],
          ['icon', '图标类名（选填）'],
        ]) {
          const x = document.createElement('input');
          x.placeholder = placeholder;
          x.value = l[k] || '';
          x.oninput = () => (l[k] = x.value);
          box.append(x);
        }
        for (const [label, fn] of Object.entries({
          试打开: () => {
            const u = l.url.includes('@') && !l.url.includes(':') ? 'mailto:' + l.url : l.url;
            if (!valid(u)) throw Error('链接格式错误');
            JL.browse(u);
          },
          上移: () => {
            if (i) [links[i - 1], links[i]] = [links[i], links[i - 1]];
            draw();
          },
          移除: () => {
            links.splice(i, 1);
            draw();
          },
        })) {
          const b = document.createElement('button');
          b.textContent = label;
          b.onclick = () => run(fn);
          box.append(b);
        }
        $('links').append(box);
      });
    }
    on('more', () => {
      links.push({ name: '', url: '', icon: '' });
      draw();
      $('links').lastChild.firstChild.focus();
    });
    draw();
  }
  function review() {
    const s = state(),
      v = current(),
      show = (k, x) =>
        images.includes(k)
          ? picture(x, fields[k])
          : esc(typeof x === 'string' ? x : JSON.stringify(x ?? ''));
    popup(
      '确认公开资料',
      card() +
        '<p>' +
        esc(config.repo + ' / ' + config.branch) +
        ' · 提交后可能自动公开</p>' +
        Object.entries(s.delta)
          .map(
            ([k, value]) =>
              '<h4>' +
              fields[k] +
              '</h4><div class="minus">' +
              show(k, s.base[k]) +
              '</div><div class="plus">' +
              show(k, value) +
              '</div>',
          )
          .join('') +
        '<p>联系方式</p>' +
        esc((v.social || []).map((l) => l.name + ' ' + l.url).join(' · ')),
      {
        确认提交: async () => {
          if (publicMode() || !JL.connected())
            return openSettings('发布资料需要连接 Hexo 源码仓库');
          await blocking('正在提交资料', profiles.publish);
          render();
          toast('已提交，请查看构建记录');
        },
      },
    );
  }
  function renderMe() {
    const s = state(),
      v = current(),
      changed = Object.keys(s.delta).length;
    $('profile').innerHTML =
      '<div class="namecard">' +
      card() +
      '<p>' +
      esc(v.title || (publicMode() ? site : config.repo)) +
      '</p><small>' +
      esc((v.social || []).map((x) => x.name).join(' · ')) +
      '</small></div>' +
      '<p class="hint">' +
      (s.locked
        ? '配置冲突或主题不兼容，暂不可发布'
        : s.sha['_config.yml']
          ? '已读取站点配置'
          : '尚未读取源码，可先编辑本机资料') +
      '</p>';
    const menu = (name, fn, tip = '') => {
      const b = document.createElement('button');
      b.className = 'menu';
      b.textContent = name;
      const small = document.createElement('small');
      small.textContent = tip;
      b.append(small);
      b.onclick = () => run(fn);
      $('profile').append(b);
    };
    menu('个人资料', () => form(['author', 'description'], '个人资料'), v.author);
    menu('站点信息', () => form(['title', 'subtitle', 'homepage.intro'], '站点信息'), v.title);
    for (const k of images) menu(fields[k], () => imagePicker(k), v[k] ? '已设置' : '选择图片');
    menu('联系方式', contacts, (v.social || []).length + ' 项');
    menu('关于页', () =>
      popup('关于页', '<pre>' + esc(s.about || '同步后可查看关于页原文') + '</pre>', {
        线上查看: () => JL.browse(site + 'about/'),
      }),
    );
    if (changed) {
      menu('预览并发布资料', review, changed + ' 项更改');
      menu('放弃资料草稿', () =>
        popup('放弃更改', '只移除本机未发布的资料修改，不影响文章。', {
          确认放弃: () => {
            profiles.discard();
            hide();
            render();
          },
        }),
      );
    }
  }
  return { card, renderMe };
})();
