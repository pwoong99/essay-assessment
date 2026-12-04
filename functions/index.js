/************************************************************
 * 서·논술형 평가 보조 시스템 — Cloud Functions
 * 만든이: 푸르이든
 *
 * 화면은 모든 기능을 api({ fn, args }) 하나로 부른다.
 *   - 대부분의 기능은 앱스스크립트 시절 Server.gs·Gemini.gs 를 그대로 돌린다 (legacy/).
 *     요청마다 필요한 자료만 Firestore 에서 읽어 와 시트처럼 넘기고, 바뀐 것만 다시 쓴다.
 *   - 로그인 계정(Firebase Authentication)이 얽힌 기능은 이 파일에서 따로 처리한다.
 * Firestore 는 화면에서 직접 읽거나 쓰지 않는다 (보안 규칙: 전부 막음).
 ************************************************************/

process.env.TZ = 'Asia/Seoul';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const fbAuth = admin.auth();
const FieldValue = admin.firestore.FieldValue;
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || '';

setGlobalOptions({ region: 'asia-northeast3', maxInstances: 20 });

/* ============================================================
 * 시트 이름 ↔ Firestore 컬렉션
 * ========================================================== */

const COLS = {
  '교사': 'teachers', '학생': 'students', '교과': 'subjects', '평가': 'evals',
  '문항': 'items', '루브릭': 'rubrics', '답안': 'answers', '임시저장': 'drafts'
};
const CATALOG = ['교사', '교과', '평가', '문항', '루브릭'];   // 작고 자주 안 바뀌는 자료: 인스턴스에 보관
const TIME_LIMIT_MS = 7 * 60 * 1000;                            // 일괄 채점이 멈추는 시간 (함수 한도 9분)

/* ============================================================
 * 앱스스크립트 코드 불러오기
 * ========================================================== */

let REQ = null;   // 지금 처리 중인 요청 (함수 인스턴스는 한 번에 한 요청만 처리: concurrency 1)

const ctx = vm.createContext({
  console,
  __PROJECT_ID: PROJECT_ID,
  __TIME_LIMIT_MS: TIME_LIMIT_MS,
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: k => (REQ && REQ.props[k] !== undefined ? REQ.props[k] : null),
      setProperty: (k, v) => { REQ.props[k] = String(v); REQ.propsDirty = true; },
      deleteProperty: k => { delete REQ.props[k]; REQ.propsDirty = true; },
      getProperties: () => Object.assign({}, REQ ? REQ.props : {})
    })
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => ({ put() {}, get() { return null; }, remove() {} }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(),
    sleep: () => {},
    formatDate: d => fmtKst(d),
    computeDigest: (alg, raw) => Array.from(crypto.createHash('sha256').update(String(raw), 'utf8').digest()),
    base64Encode: b => Buffer.from(b.map(x => x & 255)).toString('base64'),
    DigestAlgorithm: { SHA_256: 'sha256' },
    Charset: { UTF_8: 'utf8' }
  },
  Session: { getScriptTimeZone: () => 'Asia/Seoul', getEffectiveUser: () => ({ getEmail: () => '' }) },
  SpreadsheetApp: {}, HtmlService: {}, ScriptApp: {}, UrlFetchApp: {},
  __fetch: async (url, opt) => {
    const r = await fetch(url, opt);
    return { status: r.status, text: await r.text() };
  },
  __sleep: ms => new Promise(res => setTimeout(res, ms)),
  __flush: () => flush()
});
Object.defineProperty(ctx, '__REQ', { get: () => REQ });
Object.defineProperty(ctx, '__op', { get: () => queueOp });

for (const f of ['Server.gs', 'Gemini.gs', 'overrides.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'legacy', f), 'utf8'), ctx, { filename: f });
}
const SCHEMA = ctx.SCHEMA;

function fmtKst(d) {
  const p = n => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

/* ============================================================
 * 요청마다 자료 준비 · 쓰기 모으기
 * ========================================================== */

let CACHE = { v: null, data: null };

async function loadCatalog() {
  const meta = await db.doc('meta/catalog').get();
  const v = meta.exists ? meta.data().v || 0 : 0;
  if (CACHE.v !== v || !CACHE.data) {
    const snaps = await Promise.all(CATALOG.map(n => db.collection(COLS[n]).get()));
    const data = {};
    CATALOG.forEach((n, i) => { data[n] = snaps[i].docs.map(toRow); });
    CACHE = { v, data };
  }
  const out = {};
  CATALOG.forEach(n => { out[n] = CACHE.data[n].map(r => Object.assign({}, r)); });   // 요청이 고쳐도 보관본은 그대로
  return out;
}

function toRow(d) { return Object.assign({}, d.data(), { _row: d.id }); }

async function query(sheet, wheres) {
  let q = db.collection(COLS[sheet]);
  (wheres || []).forEach(w => { q = q.where(w[0], '==', w[1]); });
  return (await q.get()).docs.map(toRow);
}

function queueOp(kind, sheet, id, data) {
  const key = sheet + '\u0000' + id;
  const prev = REQ.ops.get(key);
  const clean = data ? stripRow(data) : null;
  if (kind === 'delete') { REQ.ops.set(key, { kind: 'delete', sheet, id }); return; }
  if (kind === 'set') { REQ.ops.set(key, { kind: 'set', sheet, id, data: clean }); return; }
  if (prev && prev.kind === 'set') { Object.assign(prev.data, clean); return; }
  if (prev && prev.kind === 'update') { Object.assign(prev.data, clean); return; }
  REQ.ops.set(key, { kind: 'update', sheet, id, data: clean });
}

function stripRow(o) {
  const out = {};
  Object.keys(o).forEach(k => { if (k !== '_row') out[k] = o[k] === undefined ? '' : o[k]; });
  return out;
}

async function flush() {
  if (!REQ) return;
  const ops = Array.from(REQ.ops.values());
  REQ.ops.clear();
  let touchedCatalog = false;
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    ops.slice(i, i + 400).forEach(o => {
      const ref = db.collection(COLS[o.sheet]).doc(o.id);
      if (CATALOG.includes(o.sheet)) touchedCatalog = true;
      if (o.kind === 'delete') batch.delete(ref);
      else if (o.kind === 'set') batch.set(ref, o.data);
      else batch.set(ref, o.data, { merge: true });
    });
    await batch.commit();
  }
  if (REQ.propsDirty) {
    await db.doc('private/props').set(REQ.props);
    REQ.propsDirty = false;
  }
  if (touchedCatalog) await bumpCatalog();
}

async function bumpCatalog() {
  await db.doc('meta/catalog').set({ v: FieldValue.increment(1) }, { merge: true });
  CACHE.v = null;
}

/** 어떤 자료가 필요한지: 학생은 자기 것만, 담임은 자기 반만, 관리자 화면은 전체 */
function scopeFor(fn, me) {
  const s = { answers: null, students: null, drafts: null };
  if (!me) return s;
  if (me.type === 'student') {
    s.answers = [['학급', me.classroom], ['번호', me.number]];
    s.drafts = [['학급', me.classroom], ['번호', me.number]];
    s.students = 'self';
    return s;
  }
  if (/^teacher/.test(fn)) {
    s.answers = [['학급', me.classroom]];
    s.students = [['학급', me.classroom]];
    s.drafts = 'none';
    return s;
  }
  // 관리자 화면
  s.answers = 'all';
  s.students = 'all';
  s.drafts = fn === 'adminDeleteEvaluation' ? 'all' : 'none';
  return s;
}

async function prepare(fn, me) {
  const store = await loadCatalog();
  const sc = scopeFor(fn, me);
  const load = async (sheet, spec) => {
    if (spec === 'none' || spec === null) return [];
    if (spec === 'all') return query(sheet);
    if (spec === 'self') {
      const d = await db.collection(COLS[sheet]).doc(me.studentId).get();
      return d.exists ? [toRow(d)] : [];
    }
    return query(sheet, spec);
  };
  const [ans, stu, dr, props] = await Promise.all([
    load('답안', sc.answers), load('학생', sc.students), load('임시저장', sc.drafts), db.doc('private/props').get()
  ]);
  store['답안'] = ans;
  store['학생'] = stu;
  store['임시저장'] = dr;
  return { me, store, props: props.exists ? props.data() : {}, propsDirty: false, ops: new Map() };
}

/* ============================================================
 * 로그인 사용자 → 앱스스크립트 세션 모양
 * ========================================================== */

async function whoAmI(uid) {
  if (!uid) return null;
  const t = await db.collection('teachers').doc(uid).get();
  if (t.exists) {
    const r = t.data();
    return {
      type: 'teacher', teacherId: uid, classroom: r['학급'], name: r['이름'], role: r['권한'],
      loginId: r['아이디'] || '', mustChange: r['비번변경필요'] === '예'
    };
  }
  const s = await db.collection('students').doc(uid).get();
  if (s.exists) {
    const r = s.data();
    return { type: 'student', studentId: uid, classroom: r['학급'], number: String(r['번호']), name: r['이름'] };
  }
  return null;
}

function sessionInfo(me) {
  if (!me) return null;
  if (me.type === 'student') {
    return { ok: true, role: 'student', classroom: me.classroom, number: me.number, name: me.name };
  }
  return {
    ok: true, role: me.role, classroom: me.classroom, name: me.name, loginId: me.loginId,
    mustChange: me.mustChange,
    isAdmin: me.role === ctx.ROLE_ADMIN || me.role === ctx.ROLE_SUPER,
    isSuper: me.role === ctx.ROLE_SUPER,
    isHomeroom: me.classroom !== ctx.NO_HOMEROOM
  };
}

function needTeacher(me) { if (!me || me.type !== 'teacher') throw new Error('권한이 없습니다.'); return me; }
function needAdmin(me) {
  needTeacher(me);
  if (me.role !== ctx.ROLE_ADMIN && me.role !== ctx.ROLE_SUPER) throw new Error('관리자 권한이 필요합니다.');
  return me;
}
function needSuper(me) { needTeacher(me); if (me.role !== ctx.ROLE_SUPER) throw new Error('최고관리자만 할 수 있습니다.'); return me; }
function needHomeroom(me) {
  needTeacher(me);
  if (me.classroom === ctx.NO_HOMEROOM) throw new Error('담임 학급이 없는 계정입니다. 관리자 화면을 이용하세요.');
  return me;
}

/* ============================================================
 * 계정 규칙 (화면 js/auth-rules.js 와 같아야 한다)
 * ========================================================== */

const T_DOMAIN = 't.essay.local';
const S_DOMAIN = 's.essay.local';

function normName(s) { return String(s == null ? '' : s).replace(/\s+/g, ''); }
function pad2(n) { const s = String(n).trim(); return /^\d+$/.test(s) ? String(Number(s)).padStart(2, '0') : s; }
function teacherEmail(loginId) { return String(loginId).trim().toLowerCase() + '@' + T_DOMAIN; }
function studentEmail(cls, num) { return 's-' + String(cls).trim() + '-' + pad2(num) + '@' + S_DOMAIN; }
/** 학생 비밀번호는 이름까지 묶어 저장한다. 그래서 이름이 틀리면 로그인되지 않는다 */
function studentAuthPw(name, pw) { return 'ESSAY|' + normName(name) + '|' + String(pw); }

function checkLoginId(id) {
  const v = String(id || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(v)) {
    throw new Error('아이디는 영문 소문자·숫자·.-_ 로 3~30자로 정해 주세요. (예: kim63, 6-3)');
  }
  return v;
}
function checkTeacherPw(pw) {
  if (!pw || String(pw).length < 6) throw new Error('선생님 비밀번호는 6자 이상이어야 합니다.');
  return String(pw);
}
function checkStudentPw(pw) {
  if (!pw || String(pw).length < 4) throw new Error('비밀번호는 4자 이상이어야 합니다.');
  return String(pw);
}
function checkClass(cls) {
  const c = String(cls || '').trim();
  if (ctx.CLASS_LIST.indexOf(c) < 0) throw new Error('학급을 올바르게 선택하세요.');
  return c;
}
function defaultStudentPw(cls, num) { return ctx.defaultStudentPassword_(cls, num); }

/* ============================================================
 * 계정이 얽힌 기능 (Authentication)
 * ========================================================== */

async function allTeachers() { return (await db.collection('teachers').get()).docs.map(toRow); }

async function createTeacherAccount({ loginId, name, classroom, password, role, mustChange }) {
  const id = checkLoginId(loginId);
  const nm = String(name || '').trim();
  if (!nm) throw new Error('이름을 입력하세요.');
  checkTeacherPw(password);
  const teachers = await allTeachers();
  if (teachers.some(t => String(t['아이디'] || '').toLowerCase() === id)) throw new Error('이미 쓰는 아이디입니다: ' + id);
  if (classroom !== ctx.NO_HOMEROOM && teachers.some(t => t['학급'] === classroom)) {
    throw new Error(classroom + ' 담임이 이미 등록되어 있습니다.');
  }
  const user = await fbAuth.createUser({ email: teacherEmail(id), password: String(password), displayName: nm });
  await db.collection('teachers').doc(user.uid).set({
    '교사ID': user.uid, '학급': classroom, '이름': nm, '비밀번호해시': '', '권한': role,
    '등록일': fmtKst(new Date()), '아이디': id, '비번변경필요': mustChange ? '예' : ''
  });
  await bumpCatalog();
  return user.uid;
}

async function studentsOfClass(cls) {
  return (await db.collection('students').where('학급', '==', cls).get()).docs.map(toRow);
}

async function createStudentAccount(cls, num, name, password, existing) {
  const n = String(num || '').trim();
  const nm = String(name || '').trim();
  if (!n || !nm) throw new Error('번호와 이름을 모두 입력하세요.');
  const typed = String(password || '').trim();
  const pw = typed ? checkStudentPw(typed) : defaultStudentPw(cls, n);
  const list = existing || await studentsOfClass(cls);
  if (list.some(r => ctx.numEq_(r['번호'], n))) throw new Error(cls + ' ' + n + '번은 이미 등록되어 있습니다.');
  const email = studentEmail(cls, n);
  // 예전에 지운 학생의 로그인 계정이 남아 있으면 정리하고 새로 만든다
  try { const old = await fbAuth.getUserByEmail(email); await fbAuth.deleteUser(old.uid); } catch (e) { /* 없음 */ }
  const user = await fbAuth.createUser({ email, password: studentAuthPw(nm, pw), displayName: nm });
  const row = { '학생ID': user.uid, '학급': cls, '번호': n, '이름': nm, '비밀번호해시': '', '등록일': fmtKst(new Date()) };
  await db.collection('students').doc(user.uid).set(row);
  return { row: Object.assign({ _row: user.uid }, row), pw, typed: !!typed };
}

async function studentInClass(cls, studentId) {
  const d = await db.collection('students').doc(String(studentId)).get();
  if (!d.exists || d.data()['학급'] !== cls) throw new Error('이 학급의 학생이 아닙니다.');
  return toRow(d);
}

const ACCOUNT = {
  async setupFirstAdmin(me, loginId, name, password) {
    const teachers = await allTeachers();
    if (teachers.length) throw new Error('이미 설치되어 있습니다. 관리자에게 계정을 받으세요.');
    await createTeacherAccount({ loginId, name, classroom: ctx.NO_HOMEROOM, password, role: ctx.ROLE_SUPER, mustChange: false });
    return { ok: true, email: teacherEmail(loginId) };
  },

  async clearMustChange(me) {
    needTeacher(me);
    await db.collection('teachers').doc(me.teacherId).set({ '비번변경필요': '' }, { merge: true });
    await bumpCatalog();
    return { ok: true };
  },

  /* ---------- 교사 ---------- */

  async adminGetTeachers(me) {
    needAdmin(me);
    const list = (await allTeachers()).map(r => ({
      교사ID: r['교사ID'] || r._row, 학급: r['학급'], 이름: r['이름'], 권한: r['권한'],
      아이디: r['아이디'] || '', 비번변경필요: r['비번변경필요'] === '예'
    }));
    list.sort((a, b) => {
      const ia = ctx.CLASS_LIST.indexOf(a.학급), ib = ctx.CLASS_LIST.indexOf(b.학급);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a.이름).localeCompare(String(b.이름));
    });
    return { isSuper: me.role === ctx.ROLE_SUPER, classes: ctx.CLASS_LIST, noHomeroom: ctx.NO_HOMEROOM, list };
  },

  async adminAddTeacher(me, classroom, name, loginId, password) {
    needAdmin(me);
    const cls = String(classroom || '').trim();
    if (ctx.CLASS_LIST.indexOf(cls) < 0 && cls !== ctx.NO_HOMEROOM) throw new Error('학급을 올바르게 선택하세요.');
    await createTeacherAccount({ loginId, name, classroom: cls, password, role: ctx.ROLE_TEACHER, mustChange: true });
    return { ok: true };
  },

  async adminResetTeacherPassword(me, teacherId, newPassword) {
    needAdmin(me);
    const d = await db.collection('teachers').doc(String(teacherId)).get();
    if (!d.exists) throw new Error('교사를 찾을 수 없습니다.');
    if (d.data()['권한'] === ctx.ROLE_SUPER && me.role !== ctx.ROLE_SUPER) throw new Error('최고관리자만 할 수 있습니다.');
    checkTeacherPw(newPassword);
    await fbAuth.updateUser(d.id, { password: String(newPassword) });
    await d.ref.set({ '비번변경필요': d.id === me.teacherId ? '' : '예' }, { merge: true });
    await bumpCatalog();
    return { ok: true };
  },

  async adminSetTeacherLoginId(me, teacherId, loginId) {
    needAdmin(me);
    const id = checkLoginId(loginId);
    const d = await db.collection('teachers').doc(String(teacherId)).get();
    if (!d.exists) throw new Error('교사를 찾을 수 없습니다.');
    if (d.data()['권한'] === ctx.ROLE_SUPER && me.role !== ctx.ROLE_SUPER) throw new Error('최고관리자만 할 수 있습니다.');
    const teachers = await allTeachers();
    if (teachers.some(t => t._row !== d.id && String(t['아이디'] || '').toLowerCase() === id)) throw new Error('이미 쓰는 아이디입니다: ' + id);
    await fbAuth.updateUser(d.id, { email: teacherEmail(id) });
    await d.ref.set({ '아이디': id }, { merge: true });
    await bumpCatalog();
    return { ok: true };
  },

  async adminDeleteTeacher(me, teacherId) {
    needAdmin(me);
    const d = await db.collection('teachers').doc(String(teacherId)).get();
    if (!d.exists) throw new Error('교사를 찾을 수 없습니다.');
    if (d.data()['권한'] === ctx.ROLE_SUPER) throw new Error('최고관리자 계정은 삭제할 수 없습니다.');
    if (d.id === me.teacherId) throw new Error('본인 계정은 삭제할 수 없습니다.');
    try { await fbAuth.deleteUser(d.id); } catch (e) { /* 이미 없음 */ }
    await d.ref.delete();
    await bumpCatalog();
    return { ok: true };
  },

  /* ---------- 학생 (교사: 우리 반 / 관리자: 반 선택) ---------- */

  async teacherAddStudent(me, number, name, password) {
    needHomeroom(me);
    const r = await createStudentAccount(me.classroom, number, name, password);
    return { ok: true, 초기비밀번호: r.typed ? '' : r.pw };
  },
  async adminAddStudent(me, classroom, number, name, password) {
    needAdmin(me);
    const r = await createStudentAccount(checkClass(classroom), number, name, password);
    return { ok: true, 초기비밀번호: r.typed ? '' : r.pw };
  },

  async teacherBulkAddStudents(me, text) { needHomeroom(me); return bulkAdd(me.classroom, text); },
  async adminBulkAddStudents(me, classroom, text) { needAdmin(me); return bulkAdd(checkClass(classroom), text); },

  async teacherUpdateStudent(me, studentId, number, name) { needHomeroom(me); return updateStudent(me.classroom, studentId, number, name); },
  async adminUpdateStudent(me, classroom, studentId, number, name) { needAdmin(me); return updateStudent(checkClass(classroom), studentId, number, name); },

  async teacherResetStudentPassword(me, studentId, pw) { needHomeroom(me); return setStudentPw(me.classroom, studentId, checkStudentPw(pw)); },
  async adminSetStudentPassword(me, classroom, studentId, pw) { needAdmin(me); return setStudentPw(checkClass(classroom), studentId, checkStudentPw(pw)); },

  async teacherResetStudentPasswordDefault(me, studentId) { needHomeroom(me); return setStudentPw(me.classroom, studentId, null); },
  async adminResetStudentPasswordDefault(me, classroom, studentId) { needAdmin(me); return setStudentPw(checkClass(classroom), studentId, null); },

  async teacherResetAllStudentPasswords(me) { needHomeroom(me); return resetClassPw(me.classroom); },
  async adminResetClassPasswords(me, classroom) { needAdmin(me); return resetClassPw(checkClass(classroom)); },

  async teacherDeleteStudent(me, studentId) { needHomeroom(me); return deleteStudent(me.classroom, studentId); },
  async adminDeleteStudent(me, classroom, studentId) { needAdmin(me); return deleteStudent(checkClass(classroom), studentId); },

  /* ---------- 기존 스프레드시트 자료 가져오기 ---------- */
  async importLegacy(me, data) { needSuper(me); return importLegacy(me, data); }
};

async function bulkAdd(cls, text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error('붙여넣은 내용이 없습니다.');
  const existing = await studentsOfClass(cls);
  let added = 0;
  const skipped = [];
  for (const line of lines) {
    const parts = line.split(/[\t,]/).map(p => p.trim());
    const [num, nm, pw] = parts;
    if (!num || !nm) { skipped.push(line + ' (형식 오류)'); continue; }
    if (existing.some(r => ctx.numEq_(r['번호'], num))) { skipped.push(line + ' (번호 중복)'); continue; }
    if (pw && pw.length < 4) { skipped.push(line + ' (비밀번호 4자 미만)'); continue; }
    try {
      const r = await createStudentAccount(cls, num, nm, pw, existing);
      existing.push(r.row);
      added++;
    } catch (e) { skipped.push(line + ' (' + e.message + ')'); }
  }
  return { ok: true, added, skipped };
}

async function updateStudent(cls, studentId, number, name) {
  const row = await studentInClass(cls, studentId);
  const num = String(number || '').trim();
  const nm = String(name || '').trim();
  if (!num || !nm) throw new Error('번호와 이름을 모두 입력하세요.');
  const others = await studentsOfClass(cls);
  if (others.some(r => r._row !== row._row && ctx.numEq_(r['번호'], num))) throw new Error(cls + ' ' + num + '번은 이미 등록되어 있습니다.');
  const changed = !ctx.numEq_(row['번호'], num) || normName(row['이름']) !== normName(nm);
  let pw = '';
  if (changed) {
    // 번호나 이름이 바뀌면 로그인 정보가 바뀌므로 비밀번호를 학년반번호로 다시 정한다
    pw = defaultStudentPw(cls, num);
    await fbAuth.updateUser(row._row, { email: studentEmail(cls, num), password: studentAuthPw(nm, pw), displayName: nm });
  }
  await db.collection('students').doc(row._row).set({ '번호': num, '이름': nm }, { merge: true });
  return { ok: true, 비밀번호초기화: changed, 비밀번호: pw };
}

async function setStudentPw(cls, studentId, pw) {
  const row = await studentInClass(cls, studentId);
  const p = pw || defaultStudentPw(cls, row['번호']);
  await fbAuth.updateUser(row._row, { password: studentAuthPw(row['이름'], p) });
  return { ok: true, 비밀번호: p };
}

async function resetClassPw(cls) {
  const list = await studentsOfClass(cls);
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(r =>
      fbAuth.updateUser(r._row, { password: studentAuthPw(r['이름'], defaultStudentPw(cls, r['번호'])) })));
  }
  return { ok: true, count: list.length };
}

async function deleteStudent(cls, studentId) {
  const row = await studentInClass(cls, studentId);
  try { await fbAuth.deleteUser(row._row); } catch (e) { /* 이미 없음 */ }
  await db.collection('students').doc(row._row).delete();
  return { ok: true };
}

/* ============================================================
 * 기존 자료 가져오기
 *   스프레드시트의 시트별 행을 그대로 받는다: { 교사:[], 학생:[], 교과:[], 평가:[], 문항:[], 루브릭:[], 답안:[] }
 *   - 교과·평가·문항·루브릭·답안: 같은 ID 로 그대로 옮긴다 (여러 번 해도 같은 결과)
 *   - 학생: 로그인 계정을 새로 만든다. 비밀번호는 학년반번호로 시작한다
 *   - 교사: 아이디와 임시 비밀번호를 만들어 돌려준다. 첫 로그인 때 비밀번호를 바꾼다
 * ========================================================== */

async function importLegacy(me, data) {
  if (!data || typeof data !== 'object') throw new Error('가져올 자료가 비어 있습니다.');
  const report = { 교과: 0, 평가: 0, 문항: 0, 루브릭: 0, 답안: 0, 학생: 0, 학생건너뜀: 0, 교사: [] };

  const clean = (sheet, r) => {
    const out = {};
    SCHEMA[sheet].forEach(([h, type]) => {
      let v = r[h];
      if (v === undefined || v === null) v = '';
      if (type === 'number') v = (v === '' || isNaN(Number(v))) ? '' : Number(v);
      else v = String(v);
      out[h] = v;
    });
    if (out['비밀번호해시'] !== undefined) out['비밀번호해시'] = '';
    return out;
  };

  for (const sheet of ['교과', '평가', '문항', '루브릭', '답안']) {
    const rows = Array.isArray(data[sheet]) ? data[sheet] : [];
    const idKey = SCHEMA[sheet][0][0];
    for (let i = 0; i < rows.length; i += 400) {
      const batch = db.batch();
      rows.slice(i, i + 400).forEach(r => {
        const id = String(r[idKey] || '').trim();
        if (!id) return;
        batch.set(db.collection(COLS[sheet]).doc(id), clean(sheet, r));
        report[sheet]++;
      });
      await batch.commit();
    }
  }

  // 학생
  const stuRows = Array.isArray(data['학생']) ? data['학생'] : [];
  const byClass = {};
  for (const r of stuRows) {
    const cls = String(r['학급'] || '').trim();
    if (ctx.CLASS_LIST.indexOf(cls) < 0) { report.학생건너뜀++; continue; }
    if (!byClass[cls]) byClass[cls] = await studentsOfClass(cls);
    try {
      const made = await createStudentAccount(cls, r['번호'], r['이름'], '', byClass[cls]);
      byClass[cls].push(made.row);
      report.학생++;
    } catch (e) { report.학생건너뜀++; }
  }

  // 교사
  const teachers = await allTeachers();
  const used = new Set(teachers.map(t => String(t['아이디'] || '').toLowerCase()));
  let staffNo = 1;
  for (const r of (Array.isArray(data['교사']) ? data['교사'] : [])) {
    const nm = String(r['이름'] || '').trim();
    const cls = String(r['학급'] || '').trim();
    if (!nm) continue;
    if (teachers.some(t => normName(t['이름']) === normName(nm) && t['학급'] === cls)) continue;   // 이미 있음
    if (cls !== ctx.NO_HOMEROOM && teachers.some(t => t['학급'] === cls)) continue;
    let id = cls !== ctx.NO_HOMEROOM ? cls : '';
    while (!id || used.has(id)) id = 'staff' + (staffNo++);
    used.add(id);
    const temp = 'essay' + String(crypto.randomInt(1000, 9999));
    const role = r['권한'] === ctx.ROLE_SUPER ? ctx.ROLE_ADMIN : (r['권한'] || ctx.ROLE_TEACHER);
    try {
      await createTeacherAccount({ loginId: id, name: nm, classroom: cls || ctx.NO_HOMEROOM, password: temp, role, mustChange: true });
      teachers.push({ 이름: nm, 학급: cls, 아이디: id });
      report.교사.push({ 이름: nm, 학급: cls, 아이디: id, 임시비밀번호: temp, 권한: role });
    } catch (e) {
      report.교사.push({ 이름: nm, 학급: cls, 아이디: id, 오류: e.message });
    }
  }

  await bumpCatalog();
  return { ok: true, report };
}

/* ============================================================
 * 진입점
 * ========================================================== */

const OPEN_FNS = new Set(['bootstrap', 'setupFirstAdmin', 'getLoginOptions']);

exports.api = onCall({ concurrency: 1, timeoutSeconds: 540, memory: '512MiB' }, async req => {
  const fn = String((req.data && req.data.fn) || '');
  const args = Array.isArray(req.data && req.data.args) ? req.data.args : [];
  if (!/^[a-zA-Z]+$/.test(fn)) throw new HttpsError('invalid-argument', '알 수 없는 요청입니다.');

  const uid = req.auth ? req.auth.uid : null;
  let me = null;
  try {
    me = uid ? await whoAmI(uid) : null;
    if (!me && !OPEN_FNS.has(fn)) throw new Error('로그인이 필요합니다.');

    if (fn === 'bootstrap') {
      const teachers = await db.collection('teachers').limit(1).get();
      return {
        options: { classes: ctx.CLASS_LIST, noHomeroom: ctx.NO_HOMEROOM, installed: !teachers.empty, app: ctx.APP_INFO },
        session: sessionInfo(me)
      };
    }

    // 비밀번호를 바꾸라는 표시가 있는 선생님은 다른 기능을 쓸 수 없다
    if (me && me.mustChange && fn !== 'clearMustChange') throw new Error('먼저 비밀번호를 바꿔 주세요.');

    if (ACCOUNT[fn]) return await ACCOUNT[fn](me, ...args);

    const target = ctx[fn];
    if (typeof target !== 'function' || /_$/.test(fn) || BLOCKED.has(fn)) throw new Error('알 수 없는 요청입니다: ' + fn);

    REQ = await prepare(fn, me);
    try {
      const out = await target('fb', ...args);
      await flush();
      return out === undefined ? null : JSON.parse(JSON.stringify(out));
    } finally {
      REQ = null;
    }
  } catch (err) {
    if (err instanceof HttpsError) throw err;
    if (/no configuration corresponding|CONFIGURATION_NOT_FOUND/i.test(String(err && err.message))) {
      throw new HttpsError('failed-precondition', 'Firebase 로그인 기능(Authentication)이 아직 켜져 있지 않습니다. 관리자에게 알려 주세요.');
    }
    if (!(err && /[가-힣]/.test(err.message || ''))) console.error(fn, err && err.stack || err);   // 예상 못 한 오류만 기록
    throw new HttpsError('failed-precondition', (err && err.message) || '처리하지 못했습니다.');
  }
});

/** 앱스스크립트 편집기용이거나 Firebase 에서 쓰면 안 되는 함수 */
const BLOCKED = new Set([
  'doGet', 'include', 'setup', 'resetEvaluationData', 'resetEverything', 'setGeminiApiKey', 'showDiagnostics',
  'listModelsFromEditor', 'testGeminiFromEditor', 'installRetryTrigger', 'retryPendingEvaluations',
  'loginStudent', 'loginTeacher', 'restoreSession', 'changeMyPassword',
  'adminAddTeacher', 'adminResetTeacherPassword', 'adminDeleteTeacher'
]);
