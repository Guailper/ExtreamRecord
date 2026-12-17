render();
editor = new Vditor('editor', {
  cdn: location.origin + '/v',
  lang: 'zh_CN',
  mode: 'ir',
  icon: 'ant',
  height: '100%',
  cache: { enable: false },
  counter: { enable: false },
  placeholder: '写下此刻的想法…',
  toolbar: [
    'bold',
    'italic',
    'quote',
    'list',
    'ordered-list',
    'code',
    'inline-code',
    'link',
    'undo',
    'redo',
  ],
  preview: { hljs: { enable: false }, markdown: { sanitize: true } },
  input: changed,
  after: () => {
    ready = true;
  },
});
