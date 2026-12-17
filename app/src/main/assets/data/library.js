'use strict';
// SQLite on Android, Web Storage for browser regression tests.
const storage =
  typeof JL.fetch === 'function'
    ? JL
    : {
        keys: (p) => JSON.stringify(Object.keys(localStorage).filter((k) => k.startsWith(p))),
        fetch: (k) => localStorage.getItem(k),
        put(k, v) {
          localStorage.setItem(k, v);
          return true;
        },
        remove: (k) => localStorage.removeItem(k),
      };
const readRecord = (k, fallback) => JSON.parse(storage.fetch(scope() + k) ?? 'null') ?? fallback;
function writeRecord(k, v) {
  if (!storage.put(scope() + k, JSON.stringify(v))) throw Error('记录过大或空间不足，未写入');
}
class ArticleRepository {
  #items = new Map();
  load() {
    this.#items.clear();
    const prefix = key('');
    for (const k of JSON.parse(storage.keys(prefix))) {
      const d = JSON.parse(storage.fetch(k));
      this.#items.set(d.id, d);
    }
    for (const k of Object.keys(localStorage).filter((k) => k.startsWith(prefix))) {
      if (localStorage['migrated:' + k]) continue;
      const raw = localStorage[k],
        d = JSON.parse(raw);
      if (!this.#items.has(d.id)) {
        if (storage.put(k, raw) && storage.fetch(k) === raw) this.#items.set(d.id, d);
        else {
          this.#items.set(d.id, d);
          toast('旧草稿迁移未完成，请导出备份');
          continue;
        }
      }
      if (storage === JL) localStorage['migrated:' + k] = '1';
    }
  }
  save(d) {
    writeRecord('doc:' + d.id, d);
    this.#items.set(d.id, { ...d });
  }
  remove(id) {
    storage.remove(key(id));
    this.#items.delete(id);
  }
  all() {
    return [...this.#items.values()];
  }
  find(id) {
    return this.#items.get(id);
  }
  index() {
    return JSON.parse(localStorage[scope() + 'index'] || '[]');
  }
  async sync(progress) {
    const snap = await snapshot(api, config.branch);
    const index = [...snap.files]
      .filter(([p]) => p.startsWith(root) && /\.md$/i.test(p))
      .map(([path, sha]) => ({ path, sha }));
    localStorage[scope() + 'index'] = JSON.stringify(index);
    const existing = new Map();
    for (const d of this.all()) {
      if (!d.path) continue;
      if (!snap.files.has(d.path) && !d.changed && !d.job) this.remove(d.id);
      else existing.set(d.path, d);
    }
    let failed = 0,
      done = 0;
    for (const r of index) {
      const old = existing.get(r.path);
      if (old?.sha !== r.sha && old?.remote?.sha !== r.sha) {
        try {
          const text = decode((await api('git/blobs/' + r.sha)).content);
          if (old?.changed || old?.job) this.save({ ...old, remote: { text, sha: r.sha } });
          else {
            const next = documentFor(text, r.path, r.sha);
            if (old) next.id = old.id;
            this.save(next);
          }
        } catch {
          failed++;
        }
      } else if (old.remote && old.sha === r.sha) {
        delete old.remote;
        this.save(old);
      }
      progress(++done, index.length, failed);
    }
    localStorage[scope() + 'sync'] = new Date().toLocaleString();
    return { snap, failed };
  }
}
const library = new ArticleRepository();
const docs = () => library.all();
library.load();
function logCommit(sha, label) {
  writeRecord(
    'activity',
    [{ sha, label, time: Date.now() }, ...readRecord('activity', [])].slice(0, 30),
  );
}
