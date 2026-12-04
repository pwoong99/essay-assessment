// 시험용 가짜 firebase-admin (Firestore·Auth 를 메모리에서 흉내)
const crypto = require('crypto');

const DATA = new Map();   // path -> object
const USERS = new Map();  // uid -> {uid,email,password}

const INC = Symbol('inc');
const FieldValue = { increment: n => ({ [INC]: n }) };

function apply(prev, data, merge) {
  const base = merge && prev ? Object.assign({}, prev) : {};
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && INC in v) base[k] = (Number(base[k]) || 0) + v[INC];
    else base[k] = JSON.parse(JSON.stringify(v));
  }
  return base;
}

function docRef(path) {
  return {
    id: path.split('/').pop(), path,
    async get() { return snap(path); },
    async set(d, opt) { DATA.set(path, apply(DATA.get(path), d, opt && opt.merge)); },
    async delete() { DATA.delete(path); },
    get ref() { return docRef(path); }
  };
}
function snap(path) {
  const d = DATA.get(path);
  return { id: path.split('/').pop(), exists: !!d, data: () => (d ? JSON.parse(JSON.stringify(d)) : undefined), ref: docRef(path) };
}
function coll(name, wheres = [], lim = 0) {
  return {
    doc: id => docRef(name + '/' + (id || crypto.randomUUID())),
    where: (f, op, v) => coll(name, wheres.concat([[f, v]]), lim),
    limit: n => coll(name, wheres, n),
    async get() {
      let docs = [];
      for (const [p] of DATA) {
        const parts = p.split('/');
        if (parts.length === 2 && parts[0] === name) {
          const d = DATA.get(p);
          if (wheres.every(([f, v]) => d[f] === v)) docs.push(snap(p));
        }
      }
      if (lim) docs = docs.slice(0, lim);
      return { docs, empty: docs.length === 0, size: docs.length };
    }
  };
}

const db = {
  doc: p => docRef(p),
  collection: n => coll(n),
  batch() {
    const ops = [];
    return {
      set: (ref, d, opt) => ops.push(() => ref.set(d, opt)),
      delete: ref => ops.push(() => ref.delete()),
      async commit() { for (const o of ops) await o(); }
    };
  }
};

const auth = {
  async createUser({ email, password }) {
    for (const u of USERS.values()) if (u.email === email) { const e = new Error('email exists'); e.code = 'auth/email-already-exists'; throw e; }
    if (String(password).length < 6) throw new Error('weak password');
    const uid = 'u' + crypto.randomUUID().slice(0, 8);
    USERS.set(uid, { uid, email, password });
    return { uid };
  },
  async updateUser(uid, p) {
    const u = USERS.get(uid); if (!u) throw new Error('no user');
    if (p.password !== undefined && String(p.password).length < 6) throw new Error('weak password');
    Object.assign(u, p);
  },
  async deleteUser(uid) { USERS.delete(uid); },
  async getUserByEmail(email) { for (const u of USERS.values()) if (u.email === email) return u; throw new Error('not found'); }
};

const fakeAdmin = { initializeApp() {}, firestore: Object.assign(() => db, { FieldValue }), auth: () => auth };
module.exports = { fakeAdmin, DATA, USERS, signIn(email, pw) { for (const u of USERS.values()) if (u.email === email && u.password === pw) return u.uid; return null; } };
