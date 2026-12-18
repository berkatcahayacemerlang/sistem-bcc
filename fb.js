// Sistem BCC on Firebase: login gate + the small data/user/assets/downloads layer the app expects.
// The app itself is unchanged in spirit: it asks window.claude.use(name) for its capabilities,
// and this module answers once the person is signed in and allowed.
const V = '10.12.2';
const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
const A = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
const F = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);

const CFG = {
  apiKey: 'AIzaSyDZcjZCyZ8X5wc3-CSlHQTs9CuKCOfMkCg',
  authDomain: 'sistem-bcc-9c0c2.firebaseapp.com',
  projectId: 'sistem-bcc-9c0c2',
  storageBucket: 'sistem-bcc-9c0c2.firebasestorage.app',
  messagingSenderId: '966201643701',
  appId: '1:966201643701:web:5262483f5040f11dbe64fc'
};
const OWNER = 'bcahayacemerlang@gmail.com';

const app = initializeApp(CFG);
const auth = A.getAuth(app);
let fs;
try { fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
catch (e) { console.warn('cache lokal tidak aktif', e); fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true }); }

// ---------- small helpers
const $g = () => document.getElementById('gate');
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const isPlain = v => v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
const errMap = e => ({ code: e?.code === 'not-found' ? 'invalid_argument' : e?.code === 'permission-denied' ? 'forbidden' : (e?.code || 'error'), message: e?.message || String(e), original: e });
const AUTH_MSG = {
  'auth/invalid-email': 'Format email salah.', 'auth/missing-password': 'Isi password.', 'auth/invalid-credential': 'Email atau password salah.',
  'auth/wrong-password': 'Email atau password salah.', 'auth/user-not-found': 'Email belum terdaftar.', 'auth/email-already-in-use': 'Email ini sudah terdaftar. Pilih Masuk.',
  'auth/weak-password': 'Password minimal 6 karakter.', 'auth/too-many-requests': 'Terlalu banyak percobaan. Tunggu beberapa menit.', 'auth/network-request-failed': 'Tidak ada koneksi internet.',
  'auth/unauthorized-domain': 'Alamat web ini belum diizinkan di Firebase (Authentication → Settings → Authorized domains).'
};
const authMsg = e => AUTH_MSG[e?.code] || ('Gagal: ' + (e?.message || e));

// ---------- images: kept in Firestore (imgs/{id}.d = data URL); shown through a placeholder that is swapped once loaded
const imgCache = new Map(), imgPending = new Map();
const phUrl = id => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30" data-bcc="${id}"><rect width="40" height="30" fill="#e9edf4"/></svg>`);
const PH_RE = /data-bcc%3D%22([0-9A-Za-z_-]+)%22/;
function swapImgs(id, d) { for (const im of document.querySelectorAll('img')) { const m = PH_RE.exec(im.getAttribute('src') || ''); if (m && m[1] === id) im.src = d; } }
function loadImg(id) {
  if (imgPending.has(id)) return imgPending.get(id);
  const p = F.getDoc(F.doc(fs, 'imgs', id)).then(s => { const d = s.exists() ? s.data().d : null; if (d) { imgCache.set(id, d); swapImgs(id, d); } return d || null; })
    .catch(e => { console.warn('gambar', id, e); imgPending.delete(id); return null; });
  imgPending.set(id, p); return p;
}
function imgUrl(id) { if (!id) return ''; const d = imgCache.get(id); if (d) return d; loadImg(id); return phUrl(id); }
async function imgBytes(id) { const d = imgCache.get(id) || await loadImg(id); if (!d) return null; const r = await fetch(d); return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get('content-type') || 'image/jpeg' }; }
new MutationObserver(ms => {
  for (const m of ms) for (const n of m.addedNodes) {
    if (n.nodeType !== 1) continue;
    for (const im of (n.tagName === 'IMG' ? [n] : n.querySelectorAll('img'))) { const mm = PH_RE.exec(im.getAttribute('src') || ''); if (mm && imgCache.has(mm[1])) im.src = imgCache.get(mm[1]); }
  }
}).observe(document.documentElement, { childList: true, subtree: true });
const blobToUrl = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
// keep each picture well under Firestore's 1 MiB document limit
async function shrink(blob, max = 700000) {
  let url = await blobToUrl(blob); if (url.length <= max) return url;
  const bmp = await createImageBitmap(blob); let side = 1400, q = 0.82;
  for (let i = 0; i < 8; i++) {
    const sc = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * sc)); c.height = Math.max(1, Math.round(bmp.height * sc));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    url = c.toDataURL('image/jpeg', q); if (url.length <= max) return url;
    side = Math.round(side * 0.8); q = Math.max(0.6, q - 0.05);
  }
  return url;
}

// ---------- the data layer the app expects (doc/collection, get/set/update, onSnapshot, acquire)
function flatten(obj, pre = [], out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    const p = [...pre, k];
    if (isPlain(v) && Object.keys(v).length) flatten(v, p, out); else out.push([p, v]);
  }
  return out;
}
const wrapSnap = s => ({ id: s.id, exists: s.exists(), data: () => s.data() });
function docRef(path) {
  const ref = F.doc(fs, path);
  return {
    id: ref.id, path,
    async get() { try { return wrapSnap(await F.getDoc(ref)); } catch (e) { throw errMap(e); } },
    async set(data) { try { await F.setDoc(ref, data); } catch (e) { throw errMap(e); } },
    // deep merge like the old store: only the leaves given are written, siblings stay
    async update(data) {
      const pairs = flatten(data); if (!pairs.length) return;
      const args = []; for (const [p, v] of pairs) args.push(new F.FieldPath(...p), v);
      try { await F.updateDoc(ref, ...args); } catch (e) { throw errMap(e); }
    },
    async delete() { try { await F.deleteDoc(ref); } catch (e) { throw errMap(e); } },
    onSnapshot(cb, err) { return F.onSnapshot(ref, s => cb(wrapSnap(s)), e => err && err(errMap(e))); },
    // short lease so two people never take the same number / stock count at once
    async acquire({ holder, ttlMs = 5000 }) {
      const lref = F.doc(fs, 'locks', path.replace(/\//g, '__'));
      try {
        return await F.runTransaction(fs, async tx => {
          const s = await tx.get(lref), now = Date.now(), d = s.exists() ? s.data() : null;
          if (d && d.holder !== holder && d.until > now) return { acquired: false };
          tx.set(lref, { holder, until: now + ttlMs });
          return { acquired: true };
        });
      } catch (e) { console.warn('lease', path, e); return { acquired: false }; }
    }
  };
}
function colRef(path, st = { where: [], order: null, lim: null }) {
  const next = ch => colRef(path, { ...st, ...ch });
  // filters run on the server; sorting and limits run here, so no composite indexes are needed
  const build = () => F.query(F.collection(fs, path), ...st.where.map(([f, op, v]) => F.where(f, op, v)));
  const finish = docs => {
    let arr = docs.map(d => ({ id: d.id, exists: true, data: () => d.data() }));
    if (st.order) {
      const [f, dir] = st.order, sg = dir === 'desc' ? -1 : 1;
      arr = arr.map(d => ({ d, v: d.data()[f] })).sort((a, b) => (a.v == null) - (b.v == null) || (a.v < b.v ? -sg : a.v > b.v ? sg : 0)).map(x => x.d);
    }
    if (st.lim != null) arr = arr.slice(0, st.lim);
    return { docs: arr, size: arr.length, empty: !arr.length };
  };
  return {
    where: (f, op, v) => next({ where: [...st.where, [f, op, v]] }),
    orderBy: (f, dir = 'asc') => next({ order: [f, dir] }),
    limit: n => next({ lim: n }),
    doc: id => docRef(path + '/' + (id || rid())),
    async get() { try { return finish((await F.getDocs(build())).docs); } catch (e) { throw errMap(e); } },
    onSnapshot(cb, err) { return F.onSnapshot(build(), s => cb(finish(s.docs)), e => err && err(errMap(e))); }
  };
}
const db = { doc: p => docRef(String(p).replace(/^\/+|\/+$/g, '')), collection: p => colRef(String(p).replace(/^\/+|\/+$/g, '')) };

// ---------- export / import (same file format as the old system's export button)
async function exportAll(prog = () => {}) {
  const out = { format: 'sistem-bcc-export', version: 1, exportedAt: new Date().toISOString(), docs: {}, imgs: {}, warn: [] };
  const fixed = ['settings/public', 'settings/pricing', 'catalog/alias', 'stok/saldo', 'stok/pengaturan', 'meta/sphCounter', 'meta/invoiceCounter'];
  for (let y = 2026; y <= new Date().getFullYear(); y++) fixed.push('meta/chat-' + y);
  for (let i = 0; i < 4; i++) fixed.push('catalog/b' + i);
  for (let i = 0; i < 16; i++) fixed.push('customers/b' + i);
  let k = 0;
  for (const p of fixed) { prog(`Membaca data… ${++k}/${fixed.length}`); try { const s = await F.getDoc(F.doc(fs, p)); if (s.exists()) out.docs[p] = s.data(); } catch (e) { out.warn.push(p); } }
  const cols = ['costs', 'invoices', 'approvals', 'staff'];
  const d0 = new Date(); for (let y = 2026, m = 1; y < d0.getFullYear() || (y === d0.getFullYear() && m <= d0.getMonth() + 1); m = m === 12 ? 1 : m + 1, y = m === 1 ? y + 1 : y) cols.push('stokmut/' + String(y).slice(2) + String(m).padStart(2, '0') + '/mut');
  for (const c of cols) { prog(`Membaca ${c}…`); try { const q = await F.getDocs(F.collection(fs, c)); for (const d of q.docs) out.docs[c + '/' + d.id] = d.data(); } catch (e) { out.warn.push(c); } }
  const q = await F.getDocs(F.collection(fs, 'imgs')); let n = 0;
  for (const d of q.docs) { prog(`Foto… ${++n}/${q.size}`); out.imgs[d.id] = d.data().d; }
  return out;
}
function nestedArrayPaths(v, p = '', out = []) {
  if (Array.isArray(v)) v.forEach((x, i) => { if (Array.isArray(x)) out.push(p + '[' + i + ']'); else nestedArrayPaths(x, p + '[' + i + ']', out); });
  else if (isPlain(v)) for (const [k, x] of Object.entries(v)) nestedArrayPaths(x, p ? p + '.' + k : k, out);
  return out;
}
// ---------- start fresh (owner): remove every quote/invoice, approval and customer. Products, prices, stock, settings and staff stay.
async function wipeData(prog = () => {}) {
  if ((auth.currentUser?.email || '').toLowerCase() !== OWNER) throw new Error('Hanya pemilik yang bisa melakukan ini.');
  let inv = 0, cust = 0;
  for (const c of ['invoices', 'approvals']) {
    const q = await F.getDocs(F.collection(fs, c));
    for (let i = 0; i < q.docs.length; i += 400) {
      const batch = F.writeBatch(fs);
      for (const d of q.docs.slice(i, i + 400)) batch.delete(d.ref);
      await batch.commit();
      if (c === 'invoices') prog(`Menghapus penawaran & invoice… ${Math.min(q.docs.length, i + 400)}/${q.docs.length}`);
    }
    if (c === 'invoices') inv = q.docs.length;
  }
  prog('Menghapus jumlah chat masuk…');
  for (const d of (await F.getDocs(F.collection(fs, 'meta'))).docs) if (d.id.startsWith('chat-')) await F.deleteDoc(d.ref);
  prog('Menghapus pelanggan…');
  const batch = F.writeBatch(fs);
  for (let i = 0; i < 16; i++) {
    const ref = F.doc(fs, 'customers', 'b' + i), s = await F.getDoc(ref);
    if (s.exists()) { cust += Object.keys(s.data().items || {}).length; batch.set(ref, { items: {} }); }
  }
  await batch.commit();
  return { inv, cust };
}
async function importAll(data, prog = () => {}) {
  if (!data || data.format !== 'sistem-bcc-export' || !data.docs) throw new Error('File ini bukan file ekspor Sistem BCC.');
  const bad = Object.entries(data.docs).flatMap(([p, d]) => nestedArrayPaths(d).map(x => p + ' → ' + x));
  if (bad.length) throw new Error('Ada data yang tidak bisa disimpan di Firebase: ' + bad.slice(0, 3).join('; '));
  const ops = [];
  const ids = Object.keys(data.imgs || {}); let i = 0;
  for (const id of ids) {
    prog(`Memproses foto ${++i}/${ids.length}…`);
    try { const b = await (await fetch(data.imgs[id])).blob(); ops.push(['imgs/' + id, { d: await shrink(b), at: data.exportedAt || null, by: 'impor' }]); }
    catch (e) { console.warn('foto', id, e); }
  }
  for (const [p, d] of Object.entries(data.docs)) if (p.split('/').length % 2 === 0) ops.push([p, d]);
  let batch = F.writeBatch(fs), n = 0, bytes = 0, done = 0;
  for (const [p, d] of ops) {
    const size = JSON.stringify(d).length;
    if (n && (n >= 400 || bytes + size > 8e6)) { prog(`Menyimpan… ${done}/${ops.length}`); await batch.commit(); batch = F.writeBatch(fs); n = 0; bytes = 0; }
    batch.set(F.doc(fs, p), d); n++; bytes += size; done++;
  }
  if (n) await batch.commit();
  prog(`Selesai: ${ops.length} data tersimpan.`);
  return ops.length;
}

// ---------- files: share sheet on phones, download elsewhere
const canShareFile = f => { try { return matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob), a = h('a', { href: url, download: filename });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const declined = () => Object.assign(new Error('declined'), { code: 'declined' });
// The share sheet only opens right after a tap. Making a PDF with pictures can take longer than the phone allows,
// so then we show the file with a Bagikan button: one more tap and the share sheet opens.
function shareSheet(file, blob, filename) {
  return new Promise((resolve, reject) => {
    const dlg = document.getElementById('dlg') || document.body.appendChild(h('dialog', { id: 'dlg' }));
    const msg = h('p', { class: 'small', style: 'margin:0;word-break:break-all' }, filename);
    const onCancel = () => done(null, declined());
    const done = (v, err) => { dlg.removeEventListener('cancel', onCancel); if (dlg.open) dlg.close(); err ? reject(err) : resolve(v); };
    dlg.replaceChildren(h('div', { class: 'stack' }, h('h3', {}, 'PDF siap'), msg,
      h('div', { class: 'row', style: 'justify-content:flex-end;flex-wrap:wrap' },
        h('button', { class: 'b', type: 'button', onclick: () => done(null, declined()) }, 'Tutup'),
        h('button', { class: 'b', type: 'button', onclick: () => { saveFile(blob, filename); done({ status: 'saved' }); } }, 'Unduh'),
        h('button', { class: 'b primary', type: 'button', id: 'share-go', onclick: async () => {
          try { await navigator.share({ files: [file] }); done({ status: 'shared' }); }
          catch (e) { if (e?.name !== 'AbortError') { console.warn(e); msg.textContent = 'Tidak bisa membagikan dari sini. Pakai Unduh, lalu kirim dari aplikasi File.'; } }
        } }, 'Bagikan'))));
    dlg.addEventListener('cancel', onCancel);
    if (dlg.open) dlg.close();
    dlg.showModal();
  });
}

// ---------- data updates from a file (owner). Every update keeps what it replaced, so it can be undone.
// File: {format:'sistem-bcc-update', id, judul, ops:[{doc:'catalog/b0', items:{SKU:{field:value|null}|null}}, {doc:'settings/pricing', merge:{...}}]}
// items: change fields of products that exist (null field = remove it), null product = remove it, a product with a name (n) = add it.
// merge: deep merge into the document (null = remove). Records live in costs/updates (list) and costs/upd_<id> (what changed).
const SEP = '›', NONE = Symbol('none');
const cloneV = v => Array.isArray(v) ? v.map(cloneV) : isPlain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cloneV(x)])) : v;
function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isPlain(a) && isPlain(b)) { const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every(k => k in b && same(a[k], b[k])); }
  return false;
}
function getP(o, p) { let x = o; for (const k of p) { if (!isPlain(x) || !(k in x)) return NONE; x = x[k]; } return x; }
function putP(o, p, v) {
  let x = o; for (const k of p.slice(0, -1)) { if (!isPlain(x[k])) x[k] = {}; x = x[k]; }
  if (v === NONE) delete x[p[p.length - 1]]; else x[p[p.length - 1]] = cloneV(v);
}
function checkUpdate(u) {
  if (!u || u.format !== 'sistem-bcc-update' || !Array.isArray(u.ops)) throw new Error('File ini bukan file update Sistem BCC.');
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(String(u.id || ''))) throw new Error('Kode update di file tidak valid.');
  const seen = new Set();
  for (const op of u.ops) {
    if (!/^(catalog\/b\d+|catalog\/alias|costs\/all|settings\/(public|pricing)|stok\/(saldo|pengaturan)|customers\/b\d+)$/.test(String(op?.doc))) throw new Error('Update ini menyentuh data yang tidak dikenal: ' + op?.doc);
    if (seen.has(op.doc)) throw new Error('Data ' + op.doc + ' muncul dua kali di file update.'); seen.add(op.doc);
    if (op.items != null && !isPlain(op.items)) throw new Error('Format items salah di ' + op.doc);
    if (op.merge != null && !isPlain(op.merge)) throw new Error('Format merge salah di ' + op.doc);
    const keys = v => isPlain(v) ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : [];
    if (keys(op.items).concat(keys(op.merge)).some(k => k.includes(SEP) || /^__.*__$/.test(k))) throw new Error('Ada nama data yang tidak boleh dipakai di ' + op.doc);
    const bad = nestedArrayPaths(op.items || {}).concat(nestedArrayPaths(op.merge || {}));
    if (bad.length) throw new Error('Ada data yang tidak bisa disimpan di Firebase: ' + bad[0]);
  }
}
// what one op would change in a document: {ch: {'items›SKU›tp': {b: old, a: new}}, skip: [SKU...]}  (no b = did not exist, no a = removed)
function planOp(op, cur) {
  const ch = {}, skip = [];
  const add = (p, b, a) => { const e = {}; if (b !== NONE) e.b = cloneV(b); if (a !== NONE) e.a = cloneV(a); ch[p.join(SEP)] = e; };
  if (op.items) {
    const items = isPlain(cur.items) ? cur.items : {};
    for (const [sku, v] of Object.entries(op.items)) {
      const old = sku in items ? items[sku] : NONE;
      if (v === null) { if (old === NONE) skip.push(sku); else add(['items', sku], old, NONE); }
      else if (!isPlain(v)) { if (!same(old, v)) add(['items', sku], old, v); }
      else if (old === NONE) { if (v.n) add(['items', sku], NONE, Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null))); else skip.push(sku); }
      else if (!isPlain(old)) skip.push(sku);
      else for (const [f, x] of Object.entries(v)) {
        const o = f in old ? old[f] : NONE;
        if (x === null) { if (o !== NONE) add(['items', sku, f], o, NONE); }
        else if (!same(o, x)) add(['items', sku, f], o, x);
      }
    }
  }
  if (op.merge) {
    const walk = (pv, cv, p) => {
      for (const [k, x] of Object.entries(pv)) {
        const o = isPlain(cv) && k in cv ? cv[k] : NONE, q = [...p, k];
        if (x === null) { if (o !== NONE) add(q, o, NONE); }
        else if (isPlain(x) && isPlain(o)) walk(x, o, q);
        else if (!same(o, x)) add(q, o, x);
      }
    };
    walk(op.merge, cur, []);
  }
  return { ch, skip };
}
const plainTx = { get: r => F.getDoc(r) };
async function readUpdates(tx = plainTx) {
  const s = await tx.get(F.doc(fs, 'costs', 'updates'));
  return s.exists() ? (s.data().list || {}) : {};
}
async function planUpdate(u, tx = plainTx) {
  checkUpdate(u);
  const docs = {};
  for (const op of u.ops) {
    const s = await tx.get(F.doc(fs, op.doc)), cur = s.exists() ? s.data() : {};
    const { ch, skip } = planOp(op, cur), next = cloneV(cur);
    for (const [k, e] of Object.entries(ch)) putP(next, k.split(SEP), 'a' in e ? e.a : NONE);
    docs[op.doc] = { ch, skip, next, existed: s.exists() };
  }
  return docs;
}
const sizeOf = v => JSON.stringify(v).length;
const updates = {
  list: () => readUpdates(),
  preview: async u => { const list = await readUpdates(); const docs = await planUpdate(u); return { status: list[u.id]?.status || null, docs: Object.fromEntries(Object.entries(docs).map(([p, d]) => [p, { ch: d.ch, skip: d.skip }])) }; },
  async apply(u) {
    checkUpdate(u);
    const rid = 'upd_' + u.id, at = new Date().toISOString(), by = auth.currentUser?.email || '';
    return F.runTransaction(fs, async tx => {
      const list = await readUpdates(tx);
      if (list[u.id]?.status === 'aktif') throw new Error('Update ini sudah diterapkan. Batalkan dulu kalau mau menerapkan ulang.');
      const docs = await planUpdate(u, tx);
      const ch = {}; let n = 0;
      for (const [p, d] of Object.entries(docs)) {
        const k = Object.keys(d.ch).length; if (!k) continue;
        if (sizeOf(d.next) > 950000) throw new Error('Data ' + p + ' jadi terlalu besar untuk disimpan.');
        ch[p] = d.ch; n += k;
      }
      if (!n) throw new Error('Tidak ada yang berubah: data sudah sama dengan isi update ini.');
      // kept as one text field: a map with thousands of entries would hit Firestore's per-document index limit
      const rec = { id: u.id, judul: String(u.judul || u.id), at, by, ch: JSON.stringify(ch) };
      if (sizeOf(rec) > 950000) throw new Error('Catatan update terlalu besar. Minta Claude memecah update ini jadi beberapa file.');
      for (const [p, d] of Object.entries(docs)) if (ch[p]) tx.set(F.doc(fs, p), d.next);
      tx.set(F.doc(fs, 'costs', rid), rec);
      tx.set(F.doc(fs, 'costs', 'updates'), { list: { ...list, [u.id]: { judul: rec.judul, at, by, status: 'aktif', n } } });
      return { n, skip: Object.values(docs).reduce((a, d) => a + d.skip.length, 0) };
    });
  },
  // put back what the update replaced. Values changed again after the update are counted as "conflicts" and also go back.
  async undo(id, dryRun = false) {
    const run = async tx => {
      const list = await readUpdates(tx);
      if (list[id]?.status !== 'aktif') throw new Error('Update ini tidak aktif.');
      const s = await tx.get(F.doc(fs, 'costs', 'upd_' + id));
      if (!s.exists()) throw new Error('Catatan update ini tidak ditemukan, jadi tidak bisa dibatalkan otomatis.');
      const raw = s.data().ch, ch = typeof raw === 'string' ? JSON.parse(raw) : raw, cur = {}, out = {};
      for (const p of Object.keys(ch)) { const d = await tx.get(F.doc(fs, p)); cur[p] = d.exists() ? d.data() : {}; }
      let n = 0, conflicts = 0, skipped = 0;
      for (const [p, entries] of Object.entries(ch)) {
        const next = cloneV(cur[p]);
        for (const [k, e] of Object.entries(entries)) {
          const path = k.split(SEP);
          if (!same(getP(cur[p], path), 'a' in e ? e.a : NONE)) conflicts++;
          if (path[0] === 'items' && path.length > 2 && getP(next, path.slice(0, -1)) === NONE) { skipped++; continue; }
          putP(next, path, 'b' in e ? e.b : NONE); n++;
        }
        out[p] = next;
      }
      if (!dryRun) {
        for (const [p, d] of Object.entries(out)) tx.set(F.doc(fs, p), d);
        tx.set(F.doc(fs, 'costs', 'updates'), { list: { ...list, [id]: { ...list[id], status: 'dibatalkan', batalAt: new Date().toISOString(), batalBy: auth.currentUser?.email || '' } } });
      }
      return { n, conflicts, skipped };
    };
    return dryRun ? run(plainTx) : F.runTransaction(fs, run);
  }
};

// ---------- staff list (owner)
const staff = {
  async list() { const q = await F.getDocs(F.collection(fs, 'staff')); return q.docs.map(d => ({ email: d.id, ...d.data() })); },
  async add(email, nama) { email = String(email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Format email salah.'); await F.setDoc(F.doc(fs, 'staff', email), { nama: String(nama || '').trim(), at: new Date().toISOString() }); return email; },
  async remove(email) { await F.deleteDoc(F.doc(fs, 'staff', email)); }
};

// ---------- login gate
const css = `
#gate{position:fixed;inset:0;z-index:50;background:#0f1b4c;display:grid;place-items:center;padding:20px;font-family:'Public Sans',system-ui,sans-serif;overflow:auto}
#gate .card{background:#fff;color:#141c38;border-radius:12px;padding:24px;width:min(400px,100%);display:grid;gap:12px;box-shadow:0 10px 40px rgba(0,0,0,.25)}
#gate h1{font:700 20px/1.2 Montserrat,system-ui,sans-serif;margin:0;color:#0f1b4c}
#gate p{margin:0;font-size:14px;line-height:1.5;color:#59637f}
#gate label{display:grid;gap:4px;font-size:13px;font-weight:600}
#gate input{font:inherit;font-size:16px;padding:10px 12px;border:1px solid #d6dce8;border-radius:8px}
#gate input:focus{outline:2px solid #006a90;outline-offset:1px}
#gate button{font:600 15px Montserrat,system-ui,sans-serif;padding:11px 14px;border-radius:8px;border:1px solid #d6dce8;background:#fff;color:#141c38;cursor:pointer;min-height:44px}
#gate button.pri{background:#ffc543;border-color:#ffc543;color:#0f1b4c}
#gate button:disabled{opacity:.6;cursor:default}
#gate .row{display:flex;gap:8px;flex-wrap:wrap}#gate .row>*{flex:1}
#gate .link{background:none;border:0;color:#006a90;padding:4px 0;min-height:0;font:600 13px 'Public Sans',system-ui,sans-serif;text-align:left}
#gate .msg{font-size:13px;color:#b42318;min-height:1em}
#gate .ok{color:#067647}
#gate .brand{display:flex;align-items:center;gap:10px;color:#ffc543;font:700 13px Montserrat,system-ui,sans-serif;letter-spacing:.02em}
#gate .prog{font-size:13px;color:#59637f}
.bcc-out{margin-left:8px;font:600 12px Montserrat,system-ui,sans-serif;background:transparent;border:1px solid rgba(255,255,255,.35);color:inherit;border-radius:6px;padding:4px 8px;cursor:pointer}
`;
document.head.append(h('style', { text: css }));
function gate(...kids) {
  let g = $g(); if (!g) { g = h('div', { id: 'gate', role: 'dialog', 'aria-modal': 'true' }); document.body.append(g); }
  g.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'brand', text: 'BERKAT CAHAYA CEMERLANG' }), ...kids));
  const f = g.querySelector('input'); if (f) setTimeout(() => f.focus(), 30);
}
function busy(btn, on, txt) { btn.disabled = on; if (txt) btn.textContent = txt; }

function showLogin(note) {
  const em = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', required: true });
  const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const msg = h('div', { class: 'msg', role: 'alert', text: note || '' });
  const go = h('button', { class: 'pri', type: 'submit', text: 'Masuk' });
  const form = h('form', { style: 'display:grid;gap:12px', onsubmit: async e => {
    e.preventDefault(); msg.textContent = ''; busy(go, true, 'Masuk…');
    try { await A.signInWithEmailAndPassword(auth, em.value.trim(), pw.value); }
    catch (err) { msg.textContent = authMsg(err); busy(go, false, 'Masuk'); }
  } }, h('label', {}, 'Email', em), h('label', {}, 'Password', pw), msg, go);
  gate(h('h1', { text: 'Masuk ke Sistem BCC' }), form,
    h('div', { class: 'row' },
      h('button', { class: 'link', type: 'button', text: 'Daftar akun baru', onclick: showRegister }),
      h('button', { class: 'link', type: 'button', text: 'Lupa password', style: 'text-align:right', onclick: async () => {
        const e = em.value.trim(); if (!e) { msg.textContent = 'Isi email dulu, lalu klik Lupa password.'; return; }
        try { await A.sendPasswordResetEmail(auth, e); msg.className = 'msg ok'; msg.textContent = 'Link ganti password dikirim ke ' + e + '. Cek juga folder Spam.'; }
        catch (err) { msg.className = 'msg'; msg.textContent = authMsg(err); }
      } })));
}
function showRegister() {
  const em = h('input', { type: 'email', autocomplete: 'username', inputmode: 'email', required: true });
  const pw = h('input', { type: 'password', autocomplete: 'new-password', minlength: 6, required: true });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 6, required: true });
  const msg = h('div', { class: 'msg', role: 'alert' });
  const go = h('button', { class: 'pri', type: 'submit', text: 'Daftar' });
  gate(h('h1', { text: 'Daftar akun' }),
    h('p', { text: 'Setelah daftar, buka email untuk verifikasi. Admin toko juga perlu diizinkan pemilik dulu sebelum bisa memakai sistem.' }),
    h('form', { style: 'display:grid;gap:12px', onsubmit: async e => {
      e.preventDefault(); msg.textContent = '';
      if (pw.value !== pw2.value) { msg.textContent = 'Kedua password tidak sama.'; return; }
      busy(go, true, 'Mendaftar…');
      try { const c = await A.createUserWithEmailAndPassword(auth, em.value.trim(), pw.value); await A.sendEmailVerification(c.user); }
      catch (err) { msg.textContent = authMsg(err); busy(go, false, 'Daftar'); }
    } }, h('label', {}, 'Email', em), h('label', {}, 'Password (min. 6 karakter)', pw), h('label', {}, 'Ulangi password', pw2), msg, go),
    h('button', { class: 'link', type: 'button', text: 'Sudah punya akun? Masuk', onclick: () => showLogin() }));
}
function showVerify(u) {
  const msg = h('div', { class: 'msg', role: 'status' });
  const go = h('button', { class: 'pri', type: 'button', text: 'Sudah verifikasi, lanjut', onclick: async () => {
    busy(go, true, 'Memeriksa…'); msg.textContent = '';
    try { await A.reload(u); if (auth.currentUser?.emailVerified) { await auth.currentUser.getIdToken(true); decide(auth.currentUser); return; } msg.textContent = 'Email belum terverifikasi. Klik link di email dulu.'; }
    catch (err) { msg.textContent = authMsg(err); }
    busy(go, false, 'Sudah verifikasi, lanjut');
  } });
  gate(h('h1', { text: 'Verifikasi email' }),
    h('p', {}, 'Link verifikasi sudah dikirim ke ', h('b', { text: u.email }), '. Buka email itu, klik link-nya, lalu kembali ke sini. Kalau tidak ada, cek folder Spam.'),
    msg, go,
    h('div', { class: 'row' },
      h('button', { type: 'button', text: 'Kirim ulang', onclick: async e => { try { await A.sendEmailVerification(u); msg.className = 'msg ok'; msg.textContent = 'Email verifikasi dikirim ulang.'; } catch (err) { msg.className = 'msg'; msg.textContent = authMsg(err); } } }),
      h('button', { type: 'button', text: 'Keluar', onclick: () => A.signOut(auth) })));
}
function showNotAllowed(u) {
  const msg = h('div', { class: 'msg', role: 'status' });
  gate(h('h1', { text: 'Menunggu izin pemilik' }),
    h('p', {}, 'Akun ', h('b', { text: u.email }), ' belum diizinkan memakai Sistem BCC. Minta pemilik menambahkan email ini di menu Pengaturan → Staf, lalu klik Cek lagi.'),
    msg,
    h('div', { class: 'row' },
      h('button', { class: 'pri', type: 'button', text: 'Cek lagi', onclick: async () => { msg.textContent = 'Memeriksa…'; await decide(auth.currentUser); } }),
      h('button', { type: 'button', text: 'Keluar', onclick: () => A.signOut(auth) })));
}
function showImport(u, then) {
  const prog = h('div', { class: 'prog', role: 'status' });
  const file = h('input', { type: 'file', accept: '.json,application/json' });
  const go = h('button', { class: 'pri', type: 'button', text: 'Impor data', onclick: async () => {
    const f = file.files?.[0]; if (!f) { prog.textContent = 'Pilih file ekspor dulu.'; return; }
    busy(go, true, 'Mengimpor…'); skip.disabled = true;
    try { const data = JSON.parse(await f.text()); await importAll(data, t => prog.textContent = t); then(); }
    catch (err) { console.error(err); prog.textContent = 'Impor gagal: ' + (err?.message || err); busy(go, false, 'Impor data'); skip.disabled = false; }
  } });
  const skip = h('button', { type: 'button', text: 'Lewati', onclick: then });
  gate(h('h1', { text: 'Pindahkan data lama' }),
    h('p', { text: 'Database baru masih kosong. Di Sistem BCC yang lama (claude.ai), buka Pengaturan → Pindah ke sistem baru → Ekspor semua data, lalu pilih file .json itu di sini.' }),
    h('label', {}, 'File ekspor (.json)', file), prog, h('div', { class: 'row' }, go, skip));
}

let started = false;
async function decide(u) {
  if (started) return;
  if (!u) return showLogin();
  if (!u.emailVerified) return showVerify(u);
  const email = (u.email || '').toLowerCase();
  let role = email === OWNER ? 'owner' : null;
  if (!role) {
    try { const s = await F.getDoc(F.doc(fs, 'staff', email)); if (s.exists() && !s.data().nonaktif) role = 'staff'; }
    catch (e) { console.warn(e); }
  }
  if (!role) return showNotAllowed(u);
  if (role === 'owner') {
    let s = null;
    try { s = await F.getDoc(F.doc(fs, 'settings', 'public')); }
    catch (e) {
      console.warn(e);
      if (e?.code === 'permission-denied') return showRulesMissing(u);
    }
    if (!s || !s.exists()) return showImport(u, () => start(u, role));
  }
  start(u, role);
}
function showRulesMissing(u) {
  gate(h('h1', { text: 'Aturan keamanan belum dipasang' }),
    h('p', { text: 'Database menolak akses pemilik. Di Firebase console buka Firestore Database → Rules, tempel aturan dari Claude, lalu klik Publish. Setelah itu klik Coba lagi.' }),
    h('div', { class: 'row' },
      h('button', { class: 'pri', type: 'button', text: 'Coba lagi', onclick: () => decide(auth.currentUser) }),
      h('button', { type: 'button', text: 'Keluar', onclick: () => A.signOut(auth) })));
}
function start(u, role) {
  if (started) return; started = true;
  $g()?.remove();
  const email = (u.email || '').toLowerCase();
  window.BCC = { imgUrl, imgBytes, imgDataUrl: id => imgCache.get(id) || loadImg(id), email, role, staff, updates, exportAll, importAll, wipe: wipeData, signOut: () => A.signOut(auth) };
  const user = { me: async () => ({ id: u.uid, isOwner: role === 'owner', name: email }), can: async () => true, id: async () => u.uid };
  const assets = { async upload(blob) { const id = rid(); const d = await shrink(blob); await F.setDoc(F.doc(fs, 'imgs', id), { d, at: new Date().toISOString(), by: u.uid }); imgCache.set(id, d); return { id }; } };
  // On a phone, files go to the share sheet (WhatsApp etc.) like they did inside Claude; on a computer they download.
  const downloads = { async save({ filename, data, share = true }) {
    const blob = data instanceof Blob ? data : new Blob([data]);
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    if (share && canShareFile(file)) {
      try { await navigator.share({ files: [file] }); return { status: 'shared' }; }
      catch (e) { if (e?.name === 'AbortError') throw declined(); return shareSheet(file, blob, filename); }
    }
    saveFile(blob, filename); return { status: 'saved' };
  } };
  window.__bccSetReady({ db, user, assets, downloads });
  const who = document.getElementById('who');
  if (who) { who.title = email; who.after(h('button', { class: 'bcc-out', type: 'button', text: 'Keluar', title: 'Keluar dari ' + email, onclick: () => A.signOut(auth) })); }
}
A.onAuthStateChanged(auth, u => { if (started) { if (!u) location.reload(); return; } decide(u); });
