/************************************************************
 * boot.js — Firebase 연결과 로그인 (window.FB)
 * app.js 는 이 파일이 만든 window.FB 만 쓴다.
 ************************************************************/
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, setPersistence, browserSessionPersistence, onAuthStateChanged,
  signInWithEmailAndPassword, signOut, EmailAuthProvider, reauthenticateWithCredential, updatePassword,
  GoogleAuthProvider, signInWithPopup
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const functions = getFunctions(app, 'asia-northeast3');
const apiFn = httpsCallable(functions, 'api', { timeout: 540000 });

/* ---------- 계정 규칙 (functions/index.js 와 같아야 한다) ---------- */
const S_DOMAIN = 's.essay.local';
const normName = s => String(s == null ? '' : s).replace(/\s+/g, '');
const pad2 = n => { const s = String(n).trim(); return /^\d+$/.test(s) ? String(Number(s)).padStart(2, '0') : s; };
const studentEmail = (cls, num) => 's-' + String(cls).trim() + '-' + pad2(num) + '@' + S_DOMAIN;
const studentAuthPw = (name, pw) => 'ESSAY|' + normName(name) + '|' + String(pw);

/** 탭을 닫으면 로그아웃 (예전 sessionStorage 방식과 같음) */
const persistReady = setPersistence(auth, browserSessionPersistence).catch(() => {});

/** 처음 로그인 상태를 확인할 때까지 기다린다 */
const ready = new Promise(resolve => {
  const off = onAuthStateChanged(auth, () => { off(); resolve(); });
});

function friendly(e) {
  const code = (e && e.code) || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(code)) {
    return new Error('입력한 정보가 일치하지 않습니다.');
  }
  if (/too-many-requests/.test(code)) {
    return new Error('여러 번 틀려서 잠시 막혔습니다. 몇 분 뒤에 다시 해 보세요.');
  }
  if (/network-request-failed/.test(code)) return new Error('인터넷 연결을 확인해 주세요.');
  if (/weak-password/.test(code)) return new Error('비밀번호가 너무 짧습니다.');
  if (/requires-recent-login/.test(code)) return new Error('다시 로그인한 뒤 바꿔 주세요.');
  if (/popup-closed-by-user|cancelled-popup-request/.test(code)) return new Error('Google 로그인 창을 닫았습니다.');
  if (/popup-blocked/.test(code)) return new Error('팝업이 막혀 있습니다. 이 사이트의 팝업을 허용해 주세요.');
  if (/operation-not-allowed/.test(code)) return new Error('Google 로그인이 아직 켜져 있지 않습니다. 관리자에게 알려 주세요.');
  if (/unauthorized-domain/.test(code)) return new Error('이 주소에서는 Google 로그인을 쓸 수 없습니다. 관리자에게 알려 주세요.');
  // Cloud Functions 오류는 서버가 쓴 문장을 그대로 보여 준다
  return new Error((e && e.message) || '처리하지 못했습니다.');
}

window.FB = {
  ready,

  async api(fn, args, asClass) {
    try {
      const r = await apiFn(asClass ? { fn, args: args || [], asClass } : { fn, args: args || [] });
      return r.data;
    } catch (e) {
      if (e && e.code === 'functions/deadline-exceeded') throw new Error('시간이 오래 걸려 멈췄습니다. 다시 눌러 주세요.');
      if (e && e.code === 'functions/unavailable') throw new Error('서버에 연결하지 못했습니다. 잠시 뒤 다시 해 보세요.');
      throw friendly(e);
    }
  },

  async studentLogin(cls, num, name, pw) {
    await persistReady;
    try { await signInWithEmailAndPassword(auth, studentEmail(cls, num), studentAuthPw(name, pw)); }
    catch (e) { throw friendly(e); }
  },

  /** 선생님·관리자: Google 계정 */
  async teacherLogin() {
    await persistReady;
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try { await signInWithPopup(auth, provider); }
    catch (e) { throw friendly(e); }
  },

  currentEmail() { return auth.currentUser ? auth.currentUser.email || '' : ''; },

  async logout() { await signOut(auth); },

  /** who: { student: bool, name } */
  async changePassword(who, oldPw, newPw) {
    const user = auth.currentUser;
    if (!user) throw new Error('다시 로그인해 주세요.');
    const wrap = p => (who.student ? studentAuthPw(who.name, p) : p);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, wrap(oldPw)));
    } catch (e) {
      const err = friendly(e);
      if (/일치하지/.test(err.message)) throw new Error('현재 비밀번호가 일치하지 않습니다.');
      throw err;
    }
    try { await updatePassword(user, wrap(newPw)); }
    catch (e) { throw friendly(e); }
  }
};

window.dispatchEvent(new Event('fb-ready'));
