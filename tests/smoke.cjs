const fs = require('fs'),
  http = require('http'),
  path = require('path'),
  assert = require('assert/strict');
const { chromium } = require('../.build/node_modules/playwright-core');
const root = path.resolve('app/src/main/assets');
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + req.url.split('?')[0]);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader(
    'Content-Type',
    file.endsWith('js')
      ? 'application/javascript'
      : file.endsWith('css')
        ? 'text/css'
        : 'text/html',
  );
  res.end(fs.readFileSync(file));
});
server.listen(0, '127.0.0.1', async () => {
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      headless: true,
    });
    const p = await browser.newPage({
      viewport: { width: 390, height: 810 },
      isMobile: true,
      hasTouch: true,
    });
    p.setDefaultTimeout(3500);
    const errors = new Set();
    p.on('pageerror', (e) => errors.add(e.message));
    p.on('response', (r) => {
      if (r.status() === 404 && r.url().includes('/v/')) errors.add(new URL(r.url()).pathname);
    });
    p.on('console', (m) => {
      if (m.type() === 'error' && !/Content Security Policy|404/.test(m.text()))
        console.log('browser error');
    });
    await p.addInitScript(
      () =>
        (window.JL = {
          connected: () => false,
          saveImage: () => true,
          image: () => '',
          browse: () => {},
        }),
    );
    await p.goto('http://127.0.0.1:' + server.address().port + '/index.html');
    await p.waitForFunction(() => ready);
    await p.click('#create');
    console.log(await p.locator('body').innerText());
    await p.fill('#title', '中文标题');
    await p.locator('.vditor-ir [contenteditable=true]').first().click();
    await p.keyboard.insertText('今天测试写文章');
    await p.waitForTimeout(650);
    for (const [id, value] of [
      ['chooseTags', 'Android，Kotlin，C#'],
      ['chooseCat', '技术 / Android'],
    ]) {
      await p.click('#' + id);
      await p.fill('#entry', value);
      await p.click('#actions .primary');
    }
    assert.deepEqual(await p.evaluate(() => splitFile(joinFile(active)).fields.categories), [
      ['技术', 'Android'],
    ]);
    assert.deepEqual(await p.evaluate(() => splitFile(joinFile(active)).fields.tags), [
      'Android',
      'Kotlin',
      'C#',
    ]);
    console.log(await p.evaluate(() => [active?.body, active?.yaml, document.body.scrollWidth]));
    await p.click('#preview');
    assert.deepEqual(await p.locator('#articleTags .tag').allTextContents(), [
      'Android',
      'Kotlin',
      'C#',
    ]);
    assert.equal(await p.innerText('#articleTags .category'), '技术 / Android');
    assert.match(await p.innerText('#prose'), /今天测试/);
    assert.equal(await p.isVisible('#popup'), false);
    await p.click('#exitRead');
    await p.click('#back');
    assert.deepEqual(await p.locator('#list .chip.tag').allTextContents(), [
      'Android',
      'Kotlin',
      'C#',
    ]);
    assert.notEqual(
      await p
        .locator('#list .category')
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      await p
        .locator('#list .tag')
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    );
    await p.reload();
    await p.waitForFunction(() => ready);
    await p.click('.item');
    await p.evaluate(() => {
      config.mode = 'source';
      JL.connected = () => true;
    });
    await p.click('#publish');
    assert.match(await p.innerText('#content'), /中文标题/);
    await p.click('#close');
    await p.setInputFiles('#file', {
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        await p.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1]),
        'base64',
      ),
    });
    await p.waitForTimeout(1100);
    console.log(await p.evaluate(() => [active.body, $('toast').textContent]));
    assert.match(await p.evaluate(() => active.body), /img\/jl/);
    assert.match(await p.evaluate(() => active.body), /今天测试/);
    const result = await p.evaluate(async () => {
      const d = active,
        calls = [];
      const api = async (path, body) => {
        calls.push([path, body]);
        if (path.startsWith('git/ref/')) return { object: { sha: 'abc' } };
        if (path.includes('?recursive'))
          return { sha: 'base', tree: [{ path: 'source' }, { path: '_config.yml' }] };
        return { sha: 'xyz' };
      };
      await commit(
        api,
        'main',
        d,
        joinFile(d) + '\n![](/img/jl/' + 'a'.repeat(64) + '.jpg)',
        () => 'AA==',
        () => {},
      );
      let conflict = false;
      try {
        await commit(api, 'main', { ...d, sha: 'old' }, joinFile(d), null, null);
      } catch (e) {
        conflict = !!e.conflict;
      }
      return [
        calls.find((c) => c[0] === 'git/trees')[1].tree.length,
        calls.find((c) => c[0] === 'git/refs/heads/main')[1].force,
        conflict,
      ];
    });
    assert.deepEqual(result, [3, false, true]);
    console.log('mock commit + conflict passed');
    await p.click('#back');
    assert.equal(await p.locator('#nav button').count(), 3);
    await p.fill('#query', '今天测试');
    assert.match(await p.innerText('#list'), /中文标题/);
    await p.click('.editArticle');
    assert.equal(await p.inputValue('#title'), '中文标题');
    await p.click('#back');
    await p.click('.discard');
    await p.getByRole('button', { name: '取消', exact: true }).click();
    assert.equal(await p.locator('.item').count(), 1);
    await p.click('.discard');
    assert.equal(await p.evaluate(() => docs().length), 1);
    await p.getByRole('button', { name: '确认删除', exact: true }).click();
    await p.reload();
    await p.waitForFunction(() => ready);
    assert.equal(await p.evaluate(() => docs().length), 0);
    await p.click('[data-page=me]');
    await p.locator('#profile .menu').first().click();
    await p.fill('#pf-author', '极录测试');
    await p.click('#actions .primary');
    assert.match(await p.innerText('#profile'), /极录测试/);
    const profileResult = await p.evaluate(async () => {
      config.mode = 'source';
      const calls = [],
        post = '---\ntitle: 远端文章\ntags: [博客]\n---\n未打开过的正文';
      const texts = {
        site: 'theme: guailper\nauthor: Original # keep\n',
        theme:
          'avatar: /a.png\nnav:\n  logo: /a.png\nsocial:\n  - name: GitHub\n    url: https://github.com/\n',
        post,
      };
      const saved = api;
      api = async (path, payload) => {
        calls.push([path, payload]);
        if (path.startsWith('git/ref/')) return { object: { sha: 'head' } };
        if (path.includes('?recursive'))
          return {
            sha: 'tree',
            tree: [
              { path: 'source' },
              { path: '_config.yml', sha: 'site' },
              { path: 'themes/guailper/_config.yml', sha: 'theme' },
              { path: root + 'test.md', sha: 'post' },
            ].map((r) => ({ type: 'blob', ...r })),
          };
        if (path.startsWith('git/blobs/'))
          return { content: base64(encode(texts[path.split('/').pop()])) };
        return { sha: 'new' };
      };
      try {
        const { snap } = await library.sync(() => {});
        await profiles.sync(snap);
        await profiles.publish();
        return [
          decode(calls.find((c) => c[0] === 'git/blobs')[1].content),
          calls.find((c) => c[0] === 'git/trees')[1].tree.map((r) => r.path),
          searchRows(makeIndex().rows, '未打开过', blankFilter()).length,
        ];
      } finally {
        api = saved;
      }
    });
    assert.match(profileResult[0], /极录测试.*# keep/);
    assert.deepEqual(profileResult.slice(1), [['_config.yml'], 1]);
    console.log('metadata + offline search + isolated profile commit passed');
    await p.click('[data-page=dashboard]');
    await p.fill('#query', '未打开过');
    assert.equal(await p.locator('.discard').count(), 0);
    await p.click('.editArticle');
    await p.fill('#title', '本地修改');
    await p.click('#back');
    await p.click('.discard');
    await p.getByRole('button', { name: '确认放弃', exact: true }).click();
    assert.match(await p.innerText('#list'), /远端文章/);
    assert.equal(await p.locator('.discard').count(), 0);
    console.log('unified home, edit, cancel/delete and restore passed');
    await p.route('**/feeds/site?*', (route) =>
      route.fulfill({
        contentType: 'application/xml',
        body: '<search><entry><title>排版测试</title><url>posts/one/</url><content><![CDATA[## 标题\n\n**粗体**\n\n> 引文\n\n~~~js\nlet a=1\n~~~]]></content></entry><entry><title>HTML</title><url>posts/two/</url><content><![CDATA[<h2>章节</h2><script>alert(1)</script><table><tr><td>单元</td></tr></table>]]></content></entry></search>',
      }),
    );
    await p.click('#openSettings');
    await p.getByRole('button', { name: '公开文章', exact: true }).click();
    await p.fill('#blogUrl', 'example.org/journal');
    await p.getByRole('button', { name: '保存并同步' }).click();
    await p.locator('.readArticle').first().click();
    assert.equal(await p.innerText('#prose strong'), '粗体');
    assert.equal(await p.innerText('#prose h2'), '标题');
    assert.equal(await p.locator('#prose pre').count(), 1);
    assert.equal(await p.evaluate(() => site), 'https://example.org/journal/');
    await p.click('#typeSize');
    await p.getByRole('button', { name: '暖纸' }).click();
    await p.click('#close');
    await p.evaluate(() => goBack());
    await p.locator('.readArticle').last().click();
    assert.equal(await p.locator('#prose script').count(), 0);
    assert.equal(await p.innerText('#prose td'), '单元');
    await p.click('#exitRead');
    await p.reload();
    assert.equal(await p.locator('.readArticle').count(), 2);
    await p.click('#openSettings');
    await p.fill('#blogUrl', 'https://other.example.org');
    await p.getByRole('button', { name: '保存设置' }).click();
    assert.equal(await p.locator('.readArticle').count(), 0);
    await p.click('#filter');
    assert.equal(await p.locator('select:visible').count(), 0);
    await p.click('#close');
    console.log('reader, markdown, HTML cleanup, site cache isolation and styled controls passed');
    const dir = process.argv[2];
    if (dir) {
      let count = 0,
        ir = 0,
        unsafe = 0;
      for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.md'))) {
        const text = fs.readFileSync(path.join(dir, name), 'utf8');
        const result = await p.evaluate((t) => {
          const d = documentFor(t, 'test.md', 'abc');
          edit(d);
          flushDraft();
          const out = joinFile(d);
          const original = d.body;
          if (source) $('raw').value += '\n\n追加一句测试。';
          else editor.setValue(original + '\n\n追加一句测试。');
          flushDraft();
          return [out === t, source, unsafeIR(original), d.body.includes('追加一句测试。')];
        }, text);
        assert.ok(result[0] && result[3], name + JSON.stringify(result));
        count++;
        if (!result[1]) ir++;
        if (result[2]) unsafe++;
      }
      console.log({ count, ir, protected: count - ir, unsafe }, errors);
    }
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
  }
});
