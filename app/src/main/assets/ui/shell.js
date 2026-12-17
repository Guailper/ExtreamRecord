'use strict';
const $ = (id) => document.getElementById(id);
const on = (id, fn) => ($(id).onclick = () => run(fn));
let config = JSON.parse(localStorage.config || '{"repo":"guailper/blog-source","branch":"main"}');
site = config.mode === 'public' && config.url ? config.url : defaultSite;
let active = null,
  editor,
  ready = false,
  source = false,
  composing = false,
  busy = false;
let timer,
  saveTimer,
  serial = 0,
  baseline = '',
  initial = '',
  pending = new Map();
const scope = () =>
  site !== defaultSite
    ? 'feed:' + encodeURIComponent(site) + ':'
    : config.repo + '@' + config.branch + ':';
const key = (id) => scope() + 'doc:' + id;
function toast(s) {
  clearTimeout(timer);
  $('toast').textContent = s;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 3500);
}
async function run(fn) {
  try {
    await fn();
  } catch (e) {
    if ($('popup').open) {
      let p = $('content').querySelector('.error') || document.createElement('p');
      p.className = 'error';
      p.textContent = e.message;
      $('content').prepend(p);
      $('content').scrollTop = 0;
    } else toast(e.message);
  }
}
function popup(title, html, buttons = {}) {
  $('heading').textContent = title;
  $('content').innerHTML = html;
  $('actions').replaceChildren();
  for (const [label, fn] of Object.entries(buttons)) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => run(fn);
    $('actions').append(b);
  }
  if ($('actions').lastChild) $('actions').lastChild.className = 'primary';
  if (!$('popup').open) $('popup').showModal();
  $('content').scrollTop = 0;
}
function hide() {
  if (!busy) $('popup').close();
}
$('popup').oncancel = (e) => {
  if (busy) e.preventDefault();
};
on('close', hide);
async function blocking(message, fn) {
  if (busy) return;
  busy = true;
  $('close').disabled = true;
  popup(message, '请稍候…');
  try {
    await fn();
  } finally {
    busy = false;
    $('close').disabled = false;
    if ($('heading').textContent === message) hide();
  }
}
