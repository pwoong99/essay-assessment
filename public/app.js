/************************************************************
 * 화면 스크립트 전체 — app.js (Firebase 판)
 * 만든이: 푸르이든   버전: functions/legacy/Server.gs 의 APP_INFO 참고
 *
 * 서버 호출은 모두 call('함수이름', ...) → Cloud Functions 의 api 하나로 간다.
 * 로그인·비밀번호 변경은 Firebase Authentication 으로 화면에서 바로 한다 (js/boot.js 의 window.FB).
 ************************************************************/


/* ============================================================
 * 공통 — 상태, 서버 호출, 캐시, 로그인
 * ========================================================== */

/* ==========================================================
 * 공통 상태 · 유틸 · 로그인 화면
 * ======================================================== */

var S = {
  token: null,
  role: null,        // 'student' | '교사' | '관리자' | '최고관리자'
  name: '',
  classroom: '',
  number: '',
  isAdmin: false,
  isSuper: false,
  isHomeroom: false,
  mode: 'teacher',   // 관리자 겸 담임일 때 'teacher' / 'admin'
  viewClass: '',     // 관리자가 교사 화면에서 보는 학급
  opts: null
};

var APP = document.getElementById('app');

/* ---------- 서버 호출 ---------- */
function call(fn) {
  var args = Array.prototype.slice.call(arguments, 1);
  if (args.length && args[0] === S.token && S.token) args.shift(); // 예전 세션 토큰 자리는 쓰지 않는다
  if (!READ_ONLY_FNS[fn]) VIEW_CACHE = {}; // 값을 바꾸는 호출이면 캐시를 버린다
  return FB.api(fn, args, asClassFor(fn));
}

/** 관리자가 교사 화면에서 다른 반을 볼 때 서버에 알려 줄 학급 */
function asClassFor(fn) {
  if (!S.isAdmin || !S.viewClass || !/^teacher/.test(fn)) return '';
  return S.viewClass;
}
function tvClass() { return S.viewClass || S.classroom; }

/** 예전 진단 화면용. Firebase 판에서는 서버 함수가 한 곳에 모여 있어 늘 있다 */
function hasServerFn(fn) { return true; }

/* ----------------------------------------------------------
 * 화면 캐시
 * 탭을 다시 열면 지난 내용을 즉시 그리고, 새 값이 오면 달라졌을 때만 다시 그린다.
 * 값을 바꾸는 함수가 호출되면 캐시를 통째로 버린다.
 * -------------------------------------------------------- */
var VIEW_CACHE = {};

var READ_ONLY_FNS = {
  bootstrap: 1, getLoginOptions: 1, restoreSession: 1, healthCheck: 1,
  studentGetEvaluations: 1, studentGetEvaluation: 1,
  teacherGetStudents: 1, adminGetStudents: 1, teacherGetEvaluations: 1, teacherGetSubmissions: 1,
  teacherGetStudentAnswers: 1, teacherDashboard: 1, teacherGetProxyForm: 1, teacherReadAnswerFiles: 1, teacherGetProxyItems: 1,
  adminGetTeachers: 1, adminGetSubjects: 1, adminGetEvaluations: 1,
  adminGetEvaluation: 1, adminGetSettings: 1, adminDiagnostics: 1, adminListModels: 1,
  adminGetAnswerOverview: 1, adminGetAiReview: 1
};

function dropViewCache() { VIEW_CACHE = {}; }

/**
 * 캐시가 있으면 먼저 그려 주고, 서버 응답이 오면 내용이 바뀐 경우에만 다시 그린다.
 * 다시 그리지 않으므로 입력 중이던 칸이 지워지지 않는다.
 */
function loadView(key, fn, args, paint) {
  var hit = VIEW_CACHE[key];
  if (hit) paint(hit.data); else busy(true);

  call.apply(null, [fn].concat(args))
    .then(function (d) {
      busy(false);
      var raw = JSON.stringify(d);
      var changed = !hit || hit.raw !== raw;
      VIEW_CACHE[key] = { raw: raw, data: d };
      if (changed) paint(d);
    })
    .catch(function (e) { busy(false); toast(errMsg(e), true); });
}

/** 결과를 기다리지 않는 호출 (제출 직후 AI 평가처럼) */
function callAsync(fn) {
  var args = Array.prototype.slice.call(arguments, 1);
  if (args.length && args[0] === S.token && S.token) args.shift();
  FB.api(fn, args, asClassFor(fn)).catch(function () {});
}

function busy(on) { document.getElementById('loading').classList.toggle('on', !!on); }

function toast(msg, bad) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.className = bad ? 'show bad' : 'show';
  clearTimeout(t._h);
  t._h = setTimeout(function () { t.className = ''; }, bad ? 4200 : 2400);
}

function errMsg(e) {
  if (!e) return '알 수 없는 오류가 발생했습니다.';
  return e.message || String(e);
}

/* ---------- HTML ---------- */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function $(id) { return document.getElementById(id); }
function val(id) { var e = $(id); return e ? e.value : ''; }
function on(id, ev, fn) { var e = $(id); if (e) e.addEventListener(ev, fn); }
function render(html) { APP.innerHTML = html; window.scrollTo(0, 0); }

function fmtDate(v) {
  if (!v) return '';
  return String(v).replace(/^\d{4}-/, '');   // 2026-09-22 14:30 → 09-22 14:30
}

/* ---------- 모달 ---------- */
function modal(title, bodyHtml, buttons) {
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = bodyHtml;
  var foot = $('modalFoot');
  foot.innerHTML = '';
  (buttons || []).forEach(function (b, i) {
    var el = document.createElement('button');
    el.textContent = b.label;
    if (b.kind) el.className = b.kind;
    el.onclick = function () { b.onClick ? b.onClick() : closeModal(); };
    foot.appendChild(el);
  });
  $('modalBack').classList.add('on');
}
function closeModal() { $('modalBack').classList.remove('on'); delete $('modalBack').dataset.locked; }
$('modalBack').addEventListener('click', function (e) {
  if (e.target === $('modalBack') && !$('modalBack').dataset.locked) closeModal();
});

/* ---------- 세션 ----------
 * 로그인 상태는 Firebase 가 탭 단위(sessionStorage)로 지킨다. 탭을 닫으면 로그아웃된다.
 * S.token 은 "로그인했다"는 표시로만 쓴다. */
var LOGGED_IN = 'fb';

/* ==========================================================
 * 상단 바
 * ======================================================== */
function paintTopbar() {
  var bar = $('topbar');
  document.body.classList.toggle('compact', !!S.token && S.role !== 'student');   // 교사·관리자 화면은 촘촘하게
  if (!(S.token && S.role !== 'student' && S.isAdmin && S.mode === 'teacher')) $('topCls').innerHTML = '';
  if (!S.token) { bar.style.display = 'none'; return; }
  bar.style.display = '';

  $('pwBtn').style.display = (S.role === 'student') ? '' : 'none';   // 선생님 비밀번호는 Google 계정에서 관리
  if (S.role === 'student') {
    $('brandSub').textContent = '학생';
    $('who').textContent = S.classroom + ' ' + S.number + '번 ' + S.name;
    $('switchBtn').style.display = 'none';
  } else {
    $('brandSub').textContent = (S.mode === 'admin' ? '관리자' : '교사');
    $('who').textContent = (S.isHomeroom ? S.classroom + ' ' : '') + S.name + ' 선생님';
    var sw = $('switchBtn');
    if (S.isAdmin) {
      sw.style.display = '';
      sw.textContent = (S.mode === 'admin' ? '교사 화면' : '관리자 화면');
    } else {
      sw.style.display = 'none';
    }
  }
}

on('switchBtn', 'click', function () {
  S.mode = (S.mode === 'admin' ? 'teacher' : 'admin');
  paintTopbar();
  routeHome();
});

on('outBtn', 'click', function () {
  FB.logout().catch(function () {});
  dropViewCache();
  S = { token: null, opts: S.opts, mode: 'teacher' };
  paintCredit();
  paintTopbar();
  showLogin();
});

on('pwBtn', 'click', function () { askPasswordChange(false); });

/**
 * 비밀번호 변경. forced 가 참이면 닫을 수 없다 (관리자가 만든 임시 비밀번호로 처음 들어온 선생님)
 */
function askPasswordChange(forced) {
  var isStudent = S.role === 'student';
  var min = isStudent ? 4 : 6;
  modal(forced ? '새 비밀번호를 정해 주세요' : '비밀번호 변경',
    (forced ? '<p class="small mb">관리자가 정해 준 임시 비밀번호입니다. 앞으로 쓸 비밀번호로 바꿔야 계속할 수 있습니다.</p>' : '') +
    '<div class="field"><label>' + (forced ? '임시 비밀번호' : '현재 비밀번호') + '</label><input type="password" id="pwOld"></div>' +
    '<div class="field"><label>새 비밀번호 (' + min + '자 이상)</label><input type="password" id="pwNew"></div>' +
    '<div class="field"><label>새 비밀번호 확인</label><input type="password" id="pwNew2"></div>',
    [].concat(forced ? [{ label: '로그아웃', onClick: function () { closeModal(); $('outBtn').click(); } }]
                     : [{ label: '취소', onClick: closeModal }],
    [{ label: '변경', kind: 'primary', onClick: function () {
        if (val('pwNew').length < min) { toast('새 비밀번호는 ' + min + '자 이상이어야 합니다.', true); return; }
        if (val('pwNew') !== val('pwNew2')) { toast('새 비밀번호가 서로 다릅니다.', true); return; }
        if (val('pwNew') === val('pwOld')) { toast('지금과 다른 비밀번호로 정해 주세요.', true); return; }
        busy(true);
        FB.changePassword({ student: isStudent, name: S.name }, val('pwOld'), val('pwNew'))
                    .then(function () {
            busy(false); closeModal(); toast('비밀번호를 변경했습니다.');
            if (forced) { S.mustChange = false; routeHome(); }
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      } }]));
  if (forced) $('modalBack').dataset.locked = '1';
}

/* ==========================================================
 * 로그인 화면
 * ======================================================== */

function showLogin() {
  render(
    '<div class="login-wrap"><div class="login-card">' +
      '<div class="login-title">' +
        '<h1>서·논술형 평가 보조 시스템</h1>' +
        '<p>누구로 들어갈지 선택해 주세요</p>' +
      '</div>' +
      '<div class="role-pick">' +
        '<div class="role-btn" id="pickStudent"><div class="ic">✏️</div><div class="lb">학생</div><div class="ds">답안 작성·제출</div></div>' +
        '<div class="role-btn" id="pickTeacher"><div class="ic">📋</div><div class="lb">선생님</div><div class="ds">채점·관리</div></div>' +
      '</div>' +
    '</div></div>'
  );
  on('pickStudent', 'click', showStudentLogin);
  on('pickTeacher', 'click', showTeacherLogin);
}

/** 만든이 · 버전 — 모든 화면 오른쪽 아래에 고정 */
function paintCredit() {
  var a = S.opts && S.opts.app;
  if (!a) return;
  var el = $('credit');
  if (!el) {
    el = document.createElement('div');
    el.id = 'credit';
    document.body.appendChild(el);
  }
  el.textContent = '만든이 ' + a.만든이 + ' · v' + a.버전;
}

function classOptions(includeNoHomeroom) {
  var list = (S.opts && S.opts.classes) || [];
  var html = '<option value="">학급 선택</option>';
  list.forEach(function (c) { html += '<option value="' + esc(c) + '">' + esc(c) + '</option>'; });
  // 로그인 화면에서는 "관리자"로 보여 준다. 값(비담임)은 그대로라 기존 계정에 영향이 없다.
  if (includeNoHomeroom) html += '<option value="' + esc(S.opts.noHomeroom) + '">관리자</option>';
  return html;
}

function showStudentLogin() {
  render(
    '<div class="login-wrap"><div class="login-card">' +
      '<div class="login-title"><h1>학생 로그인</h1><p>학급, 번호, 이름, 비밀번호를 입력하세요</p></div>' +
      '<div class="card">' +
        '<div class="field"><label>학급</label><select id="sCls">' + classOptions(false) + '</select></div>' +
        '<div class="row">' +
          '<div class="field"><label>번호</label><input type="text" id="sNum" inputmode="numeric" autocomplete="off"></div>' +
          '<div class="field"><label>이름</label><input type="text" id="sName" autocomplete="off"></div>' +
        '</div>' +
        '<div class="field"><label>비밀번호</label><input type="password" id="sPw" autocomplete="off"></div>' +
        '<button class="primary block" id="sLogin">로그인</button>' +
        '<div class="center mt"><button class="ghost sm" id="sBack">← 처음으로</button></div>' +
      '</div>' +
    '</div></div>'
  );
  on('sBack', 'click', showLogin);
  on('sLogin', 'click', doStudentLogin);
  ['sNum', 'sName', 'sPw'].forEach(function (id) {
    on(id, 'keydown', function (e) { if (e.key === 'Enter') doStudentLogin(); });
  });
}

function doStudentLogin() {
  if (!val('sCls')) { toast('학급을 선택하세요.', true); return; }
  if (!val('sNum').trim() || !val('sName').trim() || !val('sPw')) { toast('번호, 이름, 비밀번호를 모두 입력하세요.', true); return; }
  busy(true);
  FB.studentLogin(val('sCls'), val('sNum'), val('sName'), val('sPw'))
    .then(function () { return call('bootstrap'); })
    .then(function (b) {
      busy(false);
      var r = b.session;
      if (!r || r.role !== 'student') throw new Error('입력한 정보가 일치하지 않습니다.');
      applyStudentSession(r);
      studentHome();
    })
    .catch(function (e) { busy(false); FB.logout().catch(function () {}); toast(errMsg(e), true); });
}

function applyStudentSession(r) {
  S.token = LOGGED_IN; S.role = 'student';
  S.classroom = r.classroom; S.number = r.number; S.name = r.name;
  paintTopbar();
}

function showTeacherLogin() {
  render(
    '<div class="login-wrap"><div class="login-card">' +
      '<div class="login-title"><h1>선생님 로그인</h1><p>관리자에게 등록한 Google 계정으로 로그인합니다</p></div>' +
      '<div class="card">' +
        '<button class="primary block" id="tLogin">' + GOOGLE_ICON + ' Google 계정으로 로그인</button>' +
        '<div class="hint center mt">처음이면 관리자에게 선생님의 Google 이메일을 알려 등록을 부탁하세요.</div>' +
        '<div class="center mt"><button class="ghost sm" id="tBack">← 처음으로</button></div>' +
      '</div>' +
    '</div></div>'
  );
  on('tBack', 'click', showLogin);
  on('tLogin', 'click', doTeacherLogin);
}

var GOOGLE_ICON = '<svg width="16" height="16" viewBox="0 0 48 48" style="vertical-align:-3px;margin-right:6px;background:#fff;border-radius:50%;padding:1px">' +
  '<path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z"/>' +
  '<path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17z"/>' +
  '<path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"/>' +
  '<path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>';

function doTeacherLogin() {
  busy(true);
  FB.teacherLogin()
    .then(function () { return call('bootstrap'); })
    .then(function (b) {
      busy(false);
      var r = b.session;
      if (r && r.role === 'unregistered') {
        FB.logout().catch(function () {});
        modal('등록되지 않은 계정입니다',
          '<p class="small"><b>' + esc(r.email) + '</b> 은(는) 아직 선생님으로 등록되지 않았습니다.</p>' +
          '<p class="small mt">관리자에게 이 이메일 주소로 등록해 달라고 하세요. 다른 Google 계정이라면 다시 로그인하세요.</p>',
          [{ label: '확인', kind: 'primary', onClick: closeModal }]);
        return;
      }
      if (!r || r.role === 'student') throw new Error('선생님 계정이 아닙니다.');
      applyTeacherSession(r);
      routeHome();
    })
    .catch(function (e) { busy(false); FB.logout().catch(function () {}); toast(errMsg(e), true); });
}

function afterTeacherLogin() { routeHome(); }

function applyTeacherSession(r) {
  S.token = LOGGED_IN;
  S.role = r.role;
  S.classroom = r.classroom;
  S.name = r.name;
  S.email = r.email || '';
  S.isAdmin = !!r.isAdmin;
  S.isSuper = !!r.isSuper;
  S.isHomeroom = !!r.isHomeroom;
  S.mode = (S.isAdmin && !S.isHomeroom) ? 'admin' : 'teacher';
  S.viewClass = '';
  paintTopbar();
}

/* ==========================================================
 * 라우팅
 * ======================================================== */
function routeHome() {
  if (!S.token) { showLogin(); return; }
  if (S.role === 'student') { studentHome(); return; }
  if (S.mode === 'admin') { adminHome(); return; }
  teacherHome();
}

/* ==========================================================
 * 시작
 * ======================================================== */
(function start() {
  busy(true);
  // Firebase 가 로그인 상태를 확인할 때까지 기다렸다가, 설정과 세션을 한 번에 받는다
  FB.ready
    .then(function () { return call('bootstrap'); })
    .then(function (b) {
      busy(false);
      S.opts = b.options;
      paintCredit();

      if (!b.options.installed) { showSetup(); return; }

      var r = b.session;
      if (!r || r.role === 'unregistered') { FB.logout().catch(function () {}); showLogin(); return; }
      if (r.role === 'student') { applyStudentSession(r); studentHome(); }
      else { applyTeacherSession(r); afterTeacherLogin(); }
    })
    .catch(function (e) { busy(false); toast(errMsg(e), true); showLogin(); });
})();

/** 처음 설치: Google 로 로그인한 선생님 본인이 최고관리자가 된다. 교사가 한 명도 없을 때만 된다 */
function showSetup() {
  render(
    '<div class="login-wrap"><div class="login-card">' +
      '<div class="login-title"><h1>처음 설정</h1><p>최고관리자(본인) 계정을 만듭니다. 한 번만 할 수 있습니다.</p></div>' +
      '<div class="card">' +
        '<div class="field"><label>이름</label><input type="text" id="suName"></div>' +
        '<button class="primary block" id="suGo">' + GOOGLE_ICON + ' Google 계정으로 로그인하고 만들기</button>' +
        '<div class="hint mt">앞으로 이 Google 계정으로 관리자 화면에 들어옵니다.</div>' +
      '</div>' +
    '</div></div>');
  on('suGo', 'click', function () {
    if (!val('suName').trim()) { toast('이름을 입력하세요.', true); return; }
    busy(true);
    FB.teacherLogin()
      .then(function () { return call('setupFirstAdmin', val('suName')); })
      .then(function () { return call('bootstrap'); })
      .then(function (b) {
        busy(false);
        S.opts = b.options;
        applyTeacherSession(b.session);
        toast('최고관리자 계정을 만들었습니다.');
        routeHome();
      })
      .catch(function (e) { busy(false); FB.logout().catch(function () {}); toast(errMsg(e), true); });
  });
}

/* ============================================================
 * 학생 화면
 * ========================================================== */

/* ==========================================================
 * 학생 화면 — 점수·AI 평가는 표시하지 않는다
 * ======================================================== */

var SV = { evalId: null, items: [], limit: 8000, timer: null, dirty: false };

function studentHome() {
  stopAutoSave();
  loadView('sv:list', 'studentGetEvaluations', [S.token], svPaintList);
}

function svPaintList(data) {
  var list = data.list || [];
  var todo = list.filter(function (e) { return !e.제출여부; });
  var done = list.filter(function (e) { return e.제출여부; });

  var html =
    '<div class="wrap mid" style="padding-top:22px">' +
      '<div class="card">' +
        '<div class="card-head"><h2>평가 목록</h2><div class="spacer"></div>' +
          '<span class="badge info">제출 ' + done.length + ' / 전체 ' + list.length + '</span>' +
        '</div>';

  if (!list.length) {
    html += '<div class="empty">아직 제시된 평가가 없습니다.</div>';
  } else {
    if (todo.length) {
      html += '<div class="small muted mb" style="font-weight:600">아직 제출하지 않은 평가</div>';
      todo.forEach(function (e) {
        html +=
          '<div class="list-item" data-open="' + esc(e.평가ID) + '">' +
            '<div class="main">' +
              '<div class="t">' + esc(e.평가명) + '</div>' +
              '<div class="s">' + esc(e.교과명) + ' · 문항 ' + e.문항수 + '개 · ' + esc(e.총배점) + '점' +
                (e.임시저장 ? ' · <span style="color:var(--warn)">쓰던 글 있음</span>' : '') + '</div>' +
            '</div>' +
            '<span class="badge ' + (e.임시저장 ? 'warn' : 'info') + '">' + (e.임시저장 ? '이어 쓰기' : '작성하기') + '</span>' +
          '</div>';
      });
    }
    if (done.length) {
      html += '<div class="divider"></div><div class="small muted mb" style="font-weight:600">제출을 마친 평가</div>';
      done.forEach(function (e) {
        html +=
          '<div class="list-item done">' +
            '<div class="main">' +
              '<div class="t">' + esc(e.평가명) + '</div>' +
              '<div class="s">' + esc(e.교과명) + ' · 제출 ' + esc(fmtDate(e.제출시각)) + '</div>' +
            '</div>' +
            '<span class="badge ok">제출 완료</span>' +
          '</div>';
      });
    }
  }

  html += '</div></div>';
  render(html);

  Array.prototype.forEach.call(document.querySelectorAll('[data-open]'), function (el) {
    el.addEventListener('click', function () { studentOpen(el.getAttribute('data-open')); });
  });
}

function studentOpen(evalId) {
  busy(true);
  call('studentGetEvaluation', S.token, evalId)
    .then(function (e) {
      busy(false);
      if (e.제출여부) { toast('이미 제출한 평가입니다.'); studentHome(); return; }
      svPaintForm(e);
    })
    .catch(function (err) { busy(false); toast(errMsg(err), true); });
}

function svPaintForm(e) {
  SV.evalId = e.평가ID;
  SV.items = e.문항 || [];
  SV.limit = e.글자수제한 || 8000;   // 문항에 상한이 없을 때 쓰는 값
  SV.dirty = false;

  var html =
    '<div class="wrap mid" style="padding-top:22px">' +
      '<div class="card">' +
        '<div class="card-head">' +
          '<button class="ghost sm" id="svBack">← 목록</button>' +
          '<div class="spacer"></div>' +
          '<span class="badge">문항 ' + SV.items.length + '개 · ' + esc(e.총배점) + '점</span>' +
        '</div>' +
        '<h2>' + esc(e.평가명) + '</h2>' +
        '<div class="small muted mt" id="svSaved">' +
          (e.임시저장시각 ? '마지막 임시저장 ' + esc(fmtDate(e.임시저장시각)) : '작성한 글은 30초마다 자동으로 저장됩니다.') +
        '</div>' +
      '</div>';

  if (String(e.지문 || '').trim()) {
    html +=
      '<div class="card">' +
        (e.지문제목 ? '<div class="card-head"><h2>' + esc(e.지문제목) + '</h2></div>' : '') +
        '<div class="passage">' + esc(e.지문) + '</div>' +
      '</div>';
  }

  SV.items.forEach(function (q) {
    html +=
      '<div class="card">' +
        '<div class="card-head">' +
          '<span class="badge info">' + esc(q.순서) + '번</span>' +
          '<span class="badge">' + esc(q.유형) + ' · ' + esc(q.배점) + '점</span>' +
        '</div>' +
        (String(q.문항지문 || '').trim()
          ? '<div class="passage small mb">' + esc(q.문항지문) + '</div>' : '') +
        '<div class="question">' + esc(q.문항) + '</div>' +
        '<div class="field">' +
          '<label>답안</label>' +
          '<textarea class="answer-box" id="sv-' + esc(q.문항ID) + '" data-q="' + esc(q.문항ID) + '" ' +
            'placeholder="여기에 답안을 작성하세요.">' + esc(q.작성중 || '') + '</textarea>' +
          '<div class="counter" id="svc-' + esc(q.문항ID) + '">0자</div>' +
        '</div>' +
      '</div>';
  });

  html +=
      '<div class="card">' +
        '<div class="notice warn">제출하면 답안을 고칠 수 없습니다. 모든 문항을 다시 읽어 보고 제출하세요.</div>' +
        '<div class="btn-row">' +
          '<button class="primary" id="svSubmit" style="flex:1">제출하기</button>' +
          '<button id="svSave">임시저장</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  render(html);

  SV.items.forEach(function (q) {
    var ta = $('sv-' + q.문항ID);
    if (!ta) return;
    var paint = function () {
      var n = ta.value.length;
      var c = $('svc-' + q.문항ID);
      if (!c) return;
      var lim = itemLimitOf(q);
      c.textContent = n + ' / ' + lim + '자' + (n > lim ? ' — ' + (n - lim) + '자 넘음' : '');
      c.className = 'counter' + (n > lim ? ' over' : '');
    };
    ta.addEventListener('input', function () { SV.dirty = true; paint(); });
    paint();
  });

  on('svBack', 'click', function () { stopAutoSave(); studentHome(); });
  on('svSave', 'click', function () { saveDraft(true); });
  on('svSubmit', 'click', svSubmit);

  startAutoSave();
}

function itemLimitOf(q) {
  var n = Number(q.글자수제한);
  return (n && !isNaN(n)) ? n : SV.limit;
}

function collectAnswers() {
  var map = {};
  SV.items.forEach(function (q) {
    var ta = $('sv-' + q.문항ID);
    map[q.문항ID] = ta ? ta.value : '';
  });
  return map;
}

function startAutoSave() {
  stopAutoSave();
  SV.timer = setInterval(function () { if (SV.dirty) saveDraft(false); }, 30000);
}

function stopAutoSave() {
  if (SV.timer) { clearInterval(SV.timer); SV.timer = null; }
}

function saveDraft(manual) {
  if (!SV.evalId) return;
  SV.dirty = false;
  call('studentSaveDraft', S.token, SV.evalId, collectAnswers())
    .then(function (r) {
      if (!r.ok) return;
      var el = $('svSaved');
      if (el) el.textContent = '임시저장됨 ' + r.저장시각;
      if (manual) toast('임시저장했습니다.');
    })
    .catch(function (e) {
      SV.dirty = true;
      if (manual) toast(errMsg(e), true);
    });
}

function svSubmit() {
  var map = collectAnswers();
  var empty = [];
  var tooLong = [];
  SV.items.forEach(function (q) {
    var t = String(map[q.문항ID] || '').trim();
    if (!t) empty.push(q.순서);
    if (t.length > itemLimitOf(q)) tooLong.push(q.순서);
  });
  if (empty.length) { toast(empty.join(', ') + '번 문항의 답안을 작성하세요.', true); return; }
  if (tooLong.length) { toast(tooLong.join(', ') + '번 답안이 너무 깁니다.', true); return; }

  modal('제출할까요?',
    '<p class="small">문항 ' + SV.items.length + '개를 모두 제출합니다. 제출한 뒤에는 수정할 수 없습니다.</p>',
    [
      { label: '더 쓸래요', onClick: closeModal },
      { label: '제출하기', kind: 'primary', onClick: function () {
        closeModal();
        busy(true);
        $('svSubmit').disabled = true;
        var evalId = SV.evalId;
        call('studentSubmitAnswer', S.token, evalId, map)
          .then(function () {
            busy(false);
            stopAutoSave();
            // AI 평가는 뒤에서 돌아간다. 학생은 기다리지 않는다.
            callAsync('studentTriggerEvaluation', S.token, evalId);
            studentDone();
          })
          .catch(function (err) {
            busy(false);
            var b = $('svSubmit'); if (b) b.disabled = false;
            toast(errMsg(err), true);
          });
      } }
    ]);
}

function studentDone() {
  render(
    '<div class="wrap narrow" style="padding-top:70px">' +
      '<div class="card center">' +
        '<div style="font-size:42px;line-height:1">✅</div>' +
        '<h2 class="mt">제출을 마쳤습니다</h2>' +
        '<p class="card-sub mt">수고했어요.</p>' +
        '<button class="primary block mt" id="svDoneBack">평가 목록으로</button>' +
      '</div>' +
    '</div>'
  );
  on('svDoneBack', 'click', studentHome);
}

/* ============================================================
 * 교사 화면
 * ========================================================== */

/* ==========================================================
 * 교사 화면 — 대시보드 / 답안 채점 / 학생 관리
 * 서버가 우리 반 데이터만 보내 준다
 * ======================================================== */

var TV = { tab: 'dash', evalId: null, number: null };

function teacherHome() {
  if (S.isAdmin && !S.isHomeroom && !S.viewClass) S.viewClass = ((S.opts && S.opts.classes) || ['6-1'])[0];
  if (!S.isHomeroom && !S.isAdmin) {
    render('<div class="wrap narrow" style="padding-top:60px"><div class="card">' +
      '<h2>담임 학급이 없습니다</h2><p class="card-sub mt">이 계정은 비담임입니다. 상단의 관리자 화면을 이용하세요.</p>' +
      '</div></div>');
    return;
  }
  teacherShell();
  teacherPaint();
}

function teacherShell() {
  render(
    '<div class="wrap" style="padding-top:6px">' +
      '<div class="tabs">' +
        '<button class="tab" data-tab="dash">대시보드</button>' +
        '<button class="tab" data-tab="grade">답안 채점</button>' +
        '<button class="tab" data-tab="students">학생 관리</button>' +
      '</div>' +
      '<div id="tvBody"></div>' +
    '</div>'
  );
  Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (el) {
    el.addEventListener('click', function () {
      TV.tab = el.getAttribute('data-tab');
      TV.evalId = null; TV.answerId = null;
      teacherPaint();
    });
  });
  $('topCls').innerHTML = S.isAdmin ? tvClassPicker() : '';
  var pick = $('tvClassSel');
  if (pick) pick.addEventListener('change', function () {
    S.viewClass = (pick.value === S.classroom && S.isHomeroom) ? '' : pick.value;
    dropViewCache();
    TV.evalId = null; TV.answerId = null; TV.number = null;
    teacherPaint();
  });
}

/** 관리자용 학급 고르기 — 고른 반을 담임처럼 보고 채점할 수 있다 */
function tvClassPicker() {
  var list = (S.opts && S.opts.classes) || [];
  var cur = tvClass();
  return '<label for="tvClassSel" title="관리자는 모든 반의 답안과 점수를 볼 수 있습니다. 점수를 확정하면 확정교사에 내 이름이 남습니다.">학급 보기</label>' +
    '<select id="tvClassSel" title="관리자는 모든 반의 답안과 점수를 볼 수 있습니다. 점수를 확정하면 확정교사에 내 이름이 남습니다.">' +
      list.map(function (c) {
        return '<option value="' + esc(c) + '"' + (c === cur ? ' selected' : '') + '>' + esc(c) +
          (S.isHomeroom && c === S.classroom ? ' (우리 반)' : '') + '</option>';
      }).join('') +
    '</select>';
}

function teacherPaint() {
  Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (el) {
    el.classList.toggle('on', el.getAttribute('data-tab') === TV.tab);
  });
  if (TV.tab === 'dash') return tvDashboard();
  if (TV.tab === 'grade') return tvEvalList();
  return tvStudents();
}

function tvBody(html) { $('tvBody').innerHTML = html; }
/* ----------------------------------------------------------
 * 대시보드
 * -------------------------------------------------------- */
function tvDashboard() {
  loadView('tv:dash', 'teacherDashboard', [S.token], tvPaintDashboard);
}

function tile(k, v, unit) {
  return '<div class="tile"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) +
         (unit ? '<small>' + esc(unit) + '</small>' : '') + '</div></div>';
}

function tvPaintDashboard(d) {
  var s = d.요약;
  var html =
    '<div class="card">' +
      '<div class="card-head"><h2>' + esc(d.학급) + ' 현황</h2></div>' +
      '<div class="tiles">' +
        tile('학생 수', s.학생수, '명') +
        tile('평가 수', s.평가수, '개') +
        tile('제출', s.제출수, '명분') +
        tile('제출률', s.제출률, '%') +
        tile('확정', s.확정수, '명분') +
        tile('확정률', s.확정률, '%') +
      '</div>';

  if (s.AI대기수 || s.AI실패수) {
    html += '<div class="notice warn mt">AI 채점 대기 ' + s.AI대기수 + '건, 실패 ' + s.AI실패수 +
            '건이 있습니다. [답안 채점]에서 평가를 고른 뒤 [우리 반 일괄 채점]을 누르세요.</div>';
  }
  html += '</div>';

  // 교과별
  html += '<div class="card"><div class="card-head"><h2>교과별 평균</h2></div>';
  if (!d.교과별.length) {
    html += '<div class="empty">아직 확정된 점수가 없습니다.</div>';
  } else {
    html += '<div class="table-scroll"><table><thead><tr>' +
            '<th>교과</th><th class="num">확정 인원</th><th class="num">평균</th><th style="width:34%"></th>' +
            '</tr></thead><tbody>';
    d.교과별.forEach(function (r) {
      html += '<tr><td><b>' + esc(r.교과명) + '</b></td>' +
              '<td class="num">' + r.건수 + '</td>' +
              '<td class="num">' + r.평균백분율 + '%</td>' +
              '<td><div class="bar"><i style="width:' + Math.min(100, r.평균백분율) + '%"></i></div></td></tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '</div>';

  // 평가별
  html += '<div class="card"><div class="card-head"><h2>평가별 평균</h2>' +
          '<div class="spacer"></div><span class="small muted">모든 문항을 확정한 학생만 집계합니다</span></div>';
  if (!d.평가별.length) {
    html += '<div class="empty">아직 확정된 점수가 없습니다.</div>';
  } else {
    html += '<div class="table-scroll"><table><thead><tr>' +
            '<th>평가</th><th>교과</th><th class="num">문항</th><th class="num">인원</th>' +
            '<th class="num">평균</th><th class="num">최고</th><th class="num">최저</th>' +
            '</tr></thead><tbody>';
    d.평가별.forEach(function (r) {
      html += '<tr><td><b>' + esc(r.평가명) + '</b></td><td class="muted">' + esc(r.교과명) + '</td>' +
              '<td class="num">' + r.문항수 + '</td><td class="num">' + r.인원 + '</td>' +
              '<td class="num">' + r.평균 + ' / ' + r.배점 + ' <span class="muted">(' + r.백분율 + '%)</span></td>' +
              '<td class="num">' + r.최고 + '</td><td class="num">' + r.최저 + '</td></tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '</div>';

  // 문항별 — 어느 문항이 약했는지
  html += '<div class="card"><div class="card-head"><h2>문항별 평균</h2>' +
          '<div class="spacer"></div><span class="small muted">낮은 문항이 우리 반이 어려워한 지점입니다</span></div>';
  if (!d.문항별 || !d.문항별.length) {
    html += '<div class="empty">아직 확정된 점수가 없습니다.</div>';
  } else {
    html += '<div class="table-scroll"><table><thead><tr>' +
            '<th>평가</th><th class="num">문항</th><th>유형</th><th class="num">인원</th>' +
            '<th class="num">평균</th><th style="width:26%"></th>' +
            '</tr></thead><tbody>';
    d.문항별.forEach(function (r) {
      html += '<tr><td class="muted">' + esc(r.평가명) + '</td>' +
              '<td class="num"><b>' + esc(r.문항번호) + '번</b></td>' +
              '<td class="muted small">' + esc(r.유형) + '</td>' +
              '<td class="num">' + r.인원 + '</td>' +
              '<td class="num">' + r.평균 + ' / ' + r.배점 + ' <span class="muted">(' + r.백분율 + '%)</span></td>' +
              '<td><div class="bar"><i style="width:' + Math.min(100, r.백분율) + '%"></i></div></td></tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '</div>';

  // 학생별
  html += '<div class="card"><div class="card-head"><h2>학생별 평균</h2>' +
          '<div class="spacer"></div><span class="small muted">배점이 다른 평가를 함께 보기 위해 백분율로 계산합니다</span></div>';
  if (!d.학생별.length) {
    html += '<div class="empty">등록된 학생이 없습니다.</div>';
  } else {
    html += '<div class="table-scroll"><table><thead><tr>' +
            '<th class="num">번호</th><th>이름</th><th class="num">확정 평가</th><th class="num">평균</th><th style="width:30%"></th>' +
            '</tr></thead><tbody>';
    d.학생별.forEach(function (r) {
      var p = (r.평균백분율 === '' ? 0 : r.평균백분율);
      html += '<tr><td class="num">' + esc(r.번호) + '</td><td><b>' + esc(r.이름) + '</b></td>' +
              '<td class="num">' + r.건수 + '</td>' +
              '<td class="num">' + (r.평균백분율 === '' ? '<span class="muted">-</span>' : r.평균백분율 + '%') + '</td>' +
              '<td><div class="bar"><i style="width:' + Math.min(100, p) + '%"></i></div></td></tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '</div>';

  tvBody(html);
}

/* ----------------------------------------------------------
 * 답안 채점 — 평가 목록
 * -------------------------------------------------------- */
function tvEvalList() {
  loadView('tv:evals', 'teacherGetEvaluations', [S.token], tvPaintEvalList);
}

function tvPaintEvalList(list) {
  var html = '<div class="card"><div class="card-head"><h2>평가 선택</h2></div>';
  if (!list.length) {
    html += '<div class="empty">우리 반이 대상인 평가가 없습니다.</div>';
  } else {
    list.forEach(function (e) {
      var pct = e.학생수 ? Math.round((e.제출인원 / e.학생수) * 100) : 0;
      html +=
        '<div class="list-item" data-ev="' + esc(e.평가ID) + '">' +
          '<div class="main">' +
            '<div class="t">' + esc(e.평가명) + '</div>' +
            '<div class="s">' + esc(e.교과명) + ' · 문항 ' + e.문항수 + '개 · ' + esc(e.총배점) + '점 · ' +
              '제출 ' + e.제출인원 + '/' + e.학생수 + ' · 확정 ' + e.확정인원 + '</div>' +
          '</div>' +
          '<div style="width:88px"><div class="bar"><i style="width:' + pct + '%"></i></div></div>' +
          '<span class="badge ' + (e.공개여부 === '공개' ? 'ok' : '') + '">' + esc(e.공개여부) + '</span>' +
        '</div>';
    });
  }
  html += '</div>';
  tvBody(html);

  Array.prototype.forEach.call(document.querySelectorAll('[data-ev]'), function (el) {
    el.addEventListener('click', function () { tvSubmissions(el.getAttribute('data-ev')); });
  });
}

/* ----------------------------------------------------------
 * 답안 채점 — 제출 현황
 * -------------------------------------------------------- */
function statusBadge(st) {
  var cls = '';
  if (st === '확정') cls = 'ok';
  else if (st === '일부확정') cls = 'warn';
  else if (st === 'AI평가완료') cls = 'info';
  else if (st === 'AI평가실패') cls = 'bad';
  else if (st === '교사채점대기') cls = 'warn';
  else if (st === '미제출') cls = '';
  else cls = 'warn';
  return '<span class="badge ' + cls + '">' + esc(st) + '</span>';
}

function tvSubmissions(evalId) {
  TV.evalId = evalId;
  loadView('tv:subs:' + evalId, 'teacherGetSubmissions', [S.token, evalId], tvPaintSubmissions);
}

function tvPaintSubmissions(d) {
  var e = d.평가;
  var evalId = e.평가ID;
  TV.evalId = evalId;
  TV.subList = { evalId: evalId, cls: tvClass(), rows: (d.rows || []).filter(function (r) { return r.제출; })
    .map(function (r) { return { 번호: String(r.번호), 이름: r.이름 }; }) };

  var html =
    '<div class="card">' +
      '<div class="card-head">' +
        '<button class="ghost sm" id="tvBackList">← 평가 목록</button>' +
        '<div class="spacer"></div>' +
        '<span class="badge">문항 ' + e.문항수 + '개 · ' + esc(e.총배점) + '점</span>' +
        '<button class="primary sm" id="tvRunBatch">우리 반 일괄 채점' +
          (d.대기인원 ? ' (' + d.대기인원 + '명)' : '') + '</button>' +
      '</div>' +
      '<h2>' + esc(e.평가명) + '</h2>' +
      (String(e.지문 || '').trim()
        ? '<div class="panel mt"><header>' + esc(e.지문제목 || '지문') + '</header>' +
          '<div class="body prose small">' + esc(e.지문) + '</div></div>'
        : '') +
    '</div>' +
    (TV.bulk && TV.bulk.evalId === evalId && bulkPending() ?
      '<div class="notice info" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">읽어 둔 답안지 ' + bulkPending() + '명분이 아직 제출되지 않았습니다.' +
      '<button class="primary sm" id="tvBulkResume">이어서 하기</button></div>' : '') +
    '<div class="card"><div class="card-head"><h2>제출 현황</h2><div class="spacer"></div>' +
      '<button class="primary sm" id="tvBulk">반 전체 답안지 올리기</button>' +
      '<button class="sm" id="tvRegrade" title="확정 점수와 선생님 의견은 그대로 두고, 고친 루브릭·채점 지침으로 AI 판정만 새로 받습니다.">새 기준으로 다시 채점</button>' +
      '<button class="sm" id="tvPdfAll">전체 결과 PDF 저장·인쇄</button>' +
      '<button class="danger sm" id="tvResetAll">우리 반 답안 초기화</button></div>' +
      '<div class="table-scroll"><table><thead><tr>' +
        '<th class="num">번호</th><th>이름</th><th>상태</th><th class="num">확정 문항</th>' +
        '<th class="num">AI 예상</th><th class="num">확정 점수</th><th>제출 시각</th><th></th>' +
      '</tr></thead><tbody>';

  d.rows.forEach(function (r) {
    html += '<tr>' +
      '<td class="num">' + esc(r.번호) + '</td>' +
      '<td><b>' + esc(r.이름) + '</b></td>' +
      '<td>' + statusBadge(r.상태) + '</td>' +
      '<td class="num">' + (r.제출 ? r.확정문항수 + ' / ' + e.문항수 : '<span class="muted">-</span>') + '</td>' +
      '<td class="num">' + (r.AI예상합 === '' ? '<span class="muted">-</span>' : esc(r.AI예상합)) + '</td>' +
      '<td class="num">' + (r.확정합 === '' ? '<span class="muted">-</span>' : '<b>' + esc(r.확정합) + '</b> / ' + esc(e.총배점)) + '</td>' +
      '<td class="muted small nowrap">' + esc(fmtDate(r.제출시각)) + '</td>' +
      '<td class="nowrap">' + (r.제출
        ? '<button class="sm" data-stu="' + esc(r.번호) + '">답안 보기</button>' +
          '<button class="ghost sm" data-proxy="' + esc(r.번호) + '" title="종이 답안지 사진·PDF로 다시 제출">다시 제출</button>' +
          '<button class="ghost sm" data-rsa="' + esc(r.번호) + '" data-m="' + esc(r.이름) + '" data-k="' + r.확정문항수 + '">초기화</button>'
        : '<button class="ghost sm" data-proxy="' + esc(r.번호) + '" title="종이 답안지 사진·PDF로 대신 제출">사진·PDF로 제출</button>') + '</td>' +
    '</tr>';
  });

  html += '</tbody></table></div></div>';
  tvBody(html);

  on('tvBackList', 'click', tvEvalList);
  on('tvPdfAll', 'click', function () { savePdf(evalId, ''); });

  var submitted = d.rows.filter(function (r) { return r.제출; });
  var doReset = function (number, label, confirmedCount, needTyping) {
    modal('답안을 초기화할까요?',
      '<p class="small">' + label + '의 답안을 지웁니다. 평가 결과와 확정 점수도 함께 지워지고 되돌릴 수 없습니다. ' +
      '학생은 이 평가를 처음부터 다시 쓸 수 있습니다.</p>' +
      (confirmedCount ? '<div class="notice bad mt">확정한 점수 ' + confirmedCount + '문항이 함께 지워집니다.</div>' : '') +
      (needTyping
        ? '<div class="field mt"><label>확인을 위해 <b>초기화</b>라고 입력하세요</label><input type="text" id="trConfirm" autocomplete="off"></div>'
        : ''),
      [
        { label: '취소', onClick: closeModal },
        { label: '초기화', kind: 'danger', onClick: function () {
          if (needTyping && val('trConfirm').trim() !== '초기화') { toast('"초기화"라고 입력해야 진행됩니다.', true); return; }
          busy(true);
          call('teacherResetAnswers', S.token, evalId, number)
            .then(function (r) {
              busy(false); closeModal();
              toast(r.students + '명의 답안을 초기화했습니다.');
              tvSubmissions(evalId);
            })
            .catch(function (err) { busy(false); toast(errMsg(err), true); });
        } }
      ]);
  };

  on('tvResetAll', 'click', function () {
    if (!submitted.length) { toast('제출한 학생이 없습니다.'); return; }
    var k = submitted.reduce(function (t, r) { return t + (r.확정문항수 || 0); }, 0);
    doReset('', '<b>' + esc(tvClass()) + ' 제출 학생 ' + submitted.length + '명</b>', k, true);
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-rsa]'), function (el) {
    el.addEventListener('click', function () {
      doReset(el.getAttribute('data-rsa'),
        '<b>' + esc(el.getAttribute('data-rsa')) + '번 ' + esc(el.getAttribute('data-m')) + '</b> 학생',
        Number(el.getAttribute('data-k')) || 0, false);
    });
  });
  on('tvRunBatch', 'click', function () {
    if (!d.대기인원) { toast('채점할 답안이 없습니다. 개별 재평가는 [답안 보기]에서 하세요.'); return; }
    modal('우리 반 일괄 채점',
      '<p class="small">아직 채점되지 않았거나 실패한 <b>' + d.대기인원 + '명</b>을 ' +
      '<b>' + d.묶음크기 + '명씩</b> 묶어 AI가 채점합니다. 확정한 문항은 건드리지 않습니다.</p>' +
      '<p class="small muted mt">인원이 많으면 몇 분 걸릴 수 있습니다. 끝날 때까지 이 화면을 닫지 마세요.</p>',
      [
        { label: '취소', onClick: closeModal },
        { label: '채점 시작', kind: 'primary', onClick: function () { closeModal(); tvRunBatch(evalId); } }
      ]);
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-stu]'), function (el) {
    el.addEventListener('click', function () { tvAnswer(evalId, el.getAttribute('data-stu')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-proxy]'), function (el) {
    el.addEventListener('click', function () { tvProxy(evalId, el.getAttribute('data-proxy')); });
  });
  on('tvRegrade', 'click', function () {
    modal('새 기준으로 다시 채점할까요?',
      '<p class="small">고친 루브릭·채점 유의사항·교과 채점 지침으로 <b>우리 반 답안 전체</b>를 AI가 다시 채점합니다.</p>' +
      '<ul class="small" style="margin:8px 0 0 18px">' +
        '<li><b>확정한 문항</b>: 확정 점수·감점 사유·"AI와 판정이 다름" 의견은 <b>그대로</b> 두고, AI 판정만 새로 바뀝니다.</li>' +
        '<li><b>확정하지 않은 문항</b>: 보통 재평가와 같습니다. 그 문항에 남긴 의견은 지워집니다.</li>' +
        '<li>교사 직접 채점 문항은 건너뜁니다.</li>' +
        '<li>끝나면 문항별로 <b>바꾸기 전 AI와 지금 AI가 선생님 확정 점수와 몇 건 맞는지</b> 보여 드립니다.</li>' +
      '</ul>' +
      '<p class="small muted mt">반 전체를 다시 채점하므로 일괄 채점과 같은 만큼 시간·비용이 듭니다.</p>',
      [{ label: '취소', onClick: closeModal },
       { label: '다시 채점', kind: 'primary', onClick: function () { closeModal(); tvRegrade(evalId); } }]);
  });
  on('tvBulk', 'click', function () {
    if (TV.bulk && TV.bulk.evalId === evalId && bulkPending()) { tvBulkPaint(); return; }
    tvBulkStart(evalId, d.rows);
  });
  on('tvBulkResume', 'click', function () { tvBulkPaint(); });
}

/** 새 기준으로 다시 채점 — 시간 한도에 걸리면 같은 회차로 이어서 부른다 */
function tvRegrade(evalId) {
  var runId = 'R' + Date.now();
  var total = 0, rounds = 0;
  busy(true);
  toast('새 기준으로 다시 채점하는 중입니다. 반 전체라 몇 분 걸릴 수 있습니다…');
  var step = function () {
    rounds++;
    return call('teacherRegradeKeepConfirmed', S.token, evalId, runId).then(function (r) {
      total += r.processed || 0;
      if (!r.done && rounds < 8) { toast('계속 채점하는 중… (남은 답안 ' + r.remaining + '개)'); return step(); }
      return r;
    });
  };
  step().then(function (r) {
    busy(false);
    dropViewCache();
    if (!r.done) { toast('시간이 오래 걸려 멈췄습니다. 다시 누르면 남은 답안부터 이어서 합니다.', true); tvSubmissions(evalId); return; }
    var sumB = 0, sumBn = 0, sumA = 0, sumN = 0;
    var labs = itemTabLabels(r.문항), labBy = {};
    r.문항.forEach(function (q, i) { labBy[q.순서] = labs[i]; });
    var rows = r.문항.filter(function (q) { return q.확정; }).map(function (q) {
      sumB += q.이전일치; sumBn += q.이전있음; sumA += q.지금일치; sumN += q.확정;
      var better = q.지금일치 - q.이전일치;
      return '<tr><td class="nowrap">' + esc(labBy[q.순서]) + '</td>' +
        '<td class="num">' + (q.이전있음 ? q.이전일치 + ' / ' + q.이전있음 : '-') + '</td>' +
        '<td class="num"><b>' + q.지금일치 + ' / ' + q.확정 + '</b></td>' +
        '<td class="num" style="color:' + (better > 0 ? '#1e7a46' : better < 0 ? '#9b2c2c' : 'inherit') + '">' + (q.이전있음 ? (better > 0 ? '+' : '') + better : '') + '</td></tr>';
    }).join('');
    var diffs = (r.다른답안 || []).map(function (x) {
      return '<tr><td class="nowrap">' + esc(x.번호) + '번 ' + esc(x.이름) + '</td><td>' + esc(labBy[x.문항순서] || x.문항순서 + '번') + '</td>' +
        '<td class="num">' + esc(x.확정) + '</td><td class="num">' + (x.이전AI === '' ? '-' : esc(x.이전AI)) + '</td><td class="num"><b>' + esc(x.AI) + '</b></td>' +
        '<td><button class="ghost sm" data-rgo="' + esc(x.번호) + '" data-rq="' + esc(x.문항순서) + '">보기</button></td></tr>';
    }).join('');
    modal('다시 채점 결과',
      '<p class="small">' + total + '개 문항을 다시 채점했습니다.' + (r.failed ? ' <b style="color:#9b2c2c">결과가 오지 않은 ' + r.failed + '개는 예전 AI 판정 그대로입니다.</b>' : '') + '</p>' +
      (rows ? '<div class="mt"><b>선생님 확정 점수와 맞은 수</b> — 바꾸기 전 ' + sumB + '/' + sumBn + ' → 지금 <b>' + sumA + '/' + sumN + '</b></div>' +
        '<div class="table-scroll mt"><table><thead><tr><th>문항</th><th class="num">바꾸기 전</th><th class="num">지금</th><th class="num">변화</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<p class="small muted mt">아직 확정한 문항이 없어 비교할 것이 없습니다.</p>') +
      (diffs ? '<div class="mt"><b>아직 확정 점수와 다른 답안 ' + r.다른답안.length + '개</b> <span class="small muted">— 확정 점수를 고칠지, 기준을 더 다듬을지 살펴보세요.</span></div>' +
        '<div class="table-scroll mt" style="max-height:280px"><table><thead><tr><th>학생</th><th>문항</th><th class="num">확정</th><th class="num">전 AI</th><th class="num">지금 AI</th><th></th></tr></thead><tbody>' + diffs + '</tbody></table></div>' : ''),
      [{ label: '닫기', kind: 'primary', onClick: function () { closeModal(); tvSubmissions(evalId); } }]);
    Array.prototype.forEach.call(document.querySelectorAll('[data-rgo]'), function (el) {
      el.addEventListener('click', function () {
        closeModal();
        var no = el.getAttribute('data-rgo'), qn = Number(el.getAttribute('data-rq'));
        TV.ansEval = evalId; TV.ansNum = no; TV.ansTab = Math.max(0, qn - 1);
        tvAnswer(evalId, no);
      });
    });
  }).catch(function (e) { busy(false); toast(errMsg(e), true); });
}

/* ----------------------------------------------------------
 * 대신 제출 — 종이 답안지 사진·PDF를 AI가 옮겨 적고, 교사가 확인해 제출
 * 평가가 비공개여도 제출할 수 있다
 * -------------------------------------------------------- */
function tvProxy(evalId, number) {
  busy(true);
  call('teacherGetProxyForm', S.token, evalId, number)
    .then(function (f) { busy(false); tvPaintProxy(f); })
    .catch(function (e) { busy(false); toast(errMsg(e), true); });
}

function tvPaintProxy(f) {
  var evalId = f.평가.평가ID;
  var html =
    '<div class="card">' +
      '<div class="card-head">' +
        '<button class="ghost sm" id="pxBack">← 제출 현황</button>' +
        '<div class="spacer"></div>' +
        '<span class="badge">' + esc(f.평가.공개여부 || '비공개') + '</span>' +
      '</div>' +
      '<h2>' + esc(f.학생.번호) + '번 ' + esc(f.학생.이름) + ' — 답안 ' + (f.제출됨 ? '다시 제출' : '대신 제출') + '</h2>' +
      '<p class="card-sub mt">' + esc(f.평가.평가명) + '</p>' +
      (f.제출됨
        ? '<div class="notice bad mt">이미 제출한 답안이 있습니다. 다시 제출하면 기존 답안과 채점 결과' +
          (f.확정문항수 ? '(확정 점수 ' + f.확정문항수 + '문항 포함)' : '') + '가 지워지고 새 답안으로 바뀝니다.</div>'
        : '') +
      '<div class="panel mt"><header>1. 답안지 사진·PDF 올리기</header><div class="body">' +
        '<input type="file" id="pxFiles" accept="image/*,application/pdf,.pdf" multiple>' +
        '<div class="hint">한 학생의 답안지만 올리세요. 여러 장이면 함께 고르면 됩니다(최대 8개). ' +
          '사진은 밝은 곳에서 답안지가 꽉 차게 찍으면 잘 읽힙니다.</div>' +
        '<div class="mt" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="primary sm" id="pxRead">AI로 옮겨 적기</button>' +
          '<span class="small muted">파일 없이 아래 칸에 직접 입력해도 됩니다.</span></div>' +
      '</div></div>' +
      '<div id="pxNotes"></div>' +
    '</div>' +
    '<div class="card"><h2>2. 옮겨 적은 답안 확인</h2>' +
      '<p class="card-sub mt">답안지와 비교해 틀린 글자를 고치세요. 맞춤법은 학생이 쓴 그대로 둡니다. 빈 문항은 "' + '(답안 없음)' + '"으로 제출됩니다.</p>';
  f.문항.forEach(function (q) {
    html += '<div class="field mt">' +
      '<label>' + esc(q.순서) + '번 <span class="muted small">(' + esc(q.배점) + '점)</span></label>' +
      '<div class="small muted" style="margin-bottom:6px;white-space:pre-wrap">' + esc(q.문항) + '</div>' +
      '<textarea class="answer-box" id="px-' + esc(q.문항ID) + '" data-q="' + esc(q.문항ID) + '" data-lim="' + esc(q.글자수제한) + '" style="min-height:120px">' +
        esc(q.답안) + '</textarea>' +
      '<div class="hint" id="pxc-' + esc(q.문항ID) + '"></div>' +
    '</div>';
  });
  html += '<div class="mt" style="display:flex;gap:10px;justify-content:flex-end">' +
      '<button class="ghost" id="pxCancel">취소</button>' +
      '<button class="primary" id="pxSubmit">' + (f.제출됨 ? '다시 제출' : '제출') + '</button>' +
    '</div></div>';
  tvBody(html);
  window.scrollTo(0, 0);

  var boxes = Array.prototype.slice.call(document.querySelectorAll('textarea[id^="px-"]'));
  var count = function (b) {
    var lim = Number(b.getAttribute('data-lim')) || 0;
    var n = b.value.trim().length;
    var c = $('pxc-' + b.getAttribute('data-q'));
    if (c) c.innerHTML = n + (lim ? ' / ' + lim + '자' : '자') + (lim && n > lim ? ' <span style="color:#9b2c2c">· 제한보다 깁니다(그대로 제출할 수 있음)</span>' : '');
  };
  boxes.forEach(function (b) { count(b); b.addEventListener('input', function () { count(b); }); });

  var back = function () { tvSubmissions(evalId); };
  var usedOcr = false;
  on('pxBack', 'click', back);
  on('pxCancel', 'click', back);

  on('pxRead', 'click', function () {
    var fs = Array.prototype.slice.call(($('pxFiles') && $('pxFiles').files) || []);
    if (!fs.length) { toast('답안지 사진이나 PDF를 골라 주세요.', true); return; }
    if (fs.length > 8) { toast('파일은 8개까지 넣을 수 있습니다.', true); return; }
    busy(true);
    toast('AI가 답안지를 읽는 중입니다…');
    Promise.all(fs.map(readAnswerFile))
      .then(function (files) {
        var size = files.reduce(function (t, x) { return t + x.data.length; }, 0);
        if (size > 8.7 * 1024 * 1024) throw new Error('파일이 너무 큽니다. 모두 합쳐 6MB 이하로 줄여 주세요.');
        return call('teacherReadAnswerFiles', S.token, evalId, f.학생.번호, files);
      })
      .then(function (r) {
        busy(false);
        usedOcr = true;
        boxes.forEach(function (b) {
          var qid = b.getAttribute('data-q');
          var t = r.답안[qid];
          if (t != null && t !== '') b.value = t;
          count(b);
          var c = $('pxc-' + qid);
          if (c) {
            var old = c.parentNode.querySelector('.outside');
            if (old) old.remove();
            c.insertAdjacentHTML('afterend', outsideHtml((r.칸밖 || {})[qid]));
          }
        });
        var notes = r.확인할점 || [];
        $('pxNotes').innerHTML = notes.length
          ? '<div class="notice warn mt"><b>확인할 점</b><ul style="margin:6px 0 0 18px">' +
              notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>'
          : '<div class="notice info mt">옮겨 적었습니다. 답안지와 한 번 비교해 보고 제출하세요.</div>';
        toast('옮겨 적었습니다. 확인 후 제출하세요.');
      })
      .catch(function (e) { busy(false); toast(errMsg(e), true); });
  });

  var submit = function () {
    var map = {}, filled = 0;
    boxes.forEach(function (b) { var t = b.value.trim(); map[b.getAttribute('data-q')] = t; if (t) filled++; });
    if (!filled) { toast('답안을 옮겨 적거나 입력해 주세요.', true); return; }
    busy(true);
    call('teacherSubmitForStudent', S.token, evalId, f.학생.번호, map, !!f.제출됨, usedOcr ? 'ocr' : 'typed')
      .then(function (r) {
        busy(false); closeModal();
        toast(f.학생.번호 + '번 ' + f.학생.이름 + ' 답안을 제출했습니다.' + (r.빈문항 ? ' (빈 문항 ' + r.빈문항 + '개)' : ''));
        back();
      })
      .catch(function (e) { busy(false); toast(errMsg(e), true); });
  };
  on('pxSubmit', 'click', function () {
    var empty = boxes.filter(function (b) { return !b.value.trim(); }).length;
    if (!f.제출됨 && !empty) { submit(); return; }
    modal(f.제출됨 ? '다시 제출할까요?' : '빈 문항이 있습니다',
      (f.제출됨 ? '<p class="small">기존 답안과 채점 결과' + (f.확정문항수 ? '(확정 점수 포함)' : '') + '가 지워지고 새 답안으로 바뀝니다. 되돌릴 수 없습니다.</p>' : '') +
      (empty ? '<p class="small mt">빈 문항 ' + empty + '개는 "(답안 없음)"으로 제출됩니다.</p>' : ''),
      [{ label: '취소', onClick: closeModal }, { label: '제출', kind: f.제출됨 ? 'danger' : 'primary', onClick: submit }]);
  });
}

/* ----------------------------------------------------------
 * 반 전체 답안지 한 번에 올리기
 *   스캔한 PDF(또는 사진 여러 장)를 통째로 올리고, 1명당 장 수로 나눈다.
 *   학생마다 AI가 답안지의 번호·이름을 읽어 학생을 찾고 답을 옮겨 적는다.
 *   선생님이 표에서 확인·수정한 뒤 한 번에 제출한다.
 * -------------------------------------------------------- */
var BULK_PARALLEL = 3;
var BULK_MAX_B64 = 17.5 * 1024 * 1024;

function bulkPending() {
  var b = TV.bulk;
  if (!b || !b.chunks) return 0;
  return b.chunks.filter(function (c) { return c.status === '완료' && !c.sent; }).length;
}

function loadScriptOnce(src) {
  window.__scripts = window.__scripts || {};
  if (window.__scripts[src]) return window.__scripts[src];
  window.__scripts[src] = new Promise(function (resolve, reject) {
    var el = document.createElement('script');
    el.src = src;
    el.onload = resolve;
    el.onerror = function () { delete window.__scripts[src]; reject(new Error('PDF 도구를 불러오지 못했습니다. 새로고침 후 다시 해 보세요.')); };
    document.head.appendChild(el);
  });
  return window.__scripts[src];
}

function u8ToB64(u8) {
  var out = '';
  for (var i = 0; i < u8.length; i += 0x8000) out += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(out);
}

function natCmp(a, b) { return String(a).localeCompare(String(b), 'ko', { numeric: true }); }

function tvBulkStart(evalId, roster) {
  busy(true);
  call('teacherGetProxyItems', S.token, evalId)
    .then(function (r) {
      busy(false);
      if (TV.bulk && TV.bulk.chunks) TV.bulk.chunks.forEach(function (c) { if (c.url) URL.revokeObjectURL(c.url); });
      TV.bulk = { evalId: evalId, 평가: r.평가, items: r.문항, roster: roster, chunks: null, per: '', open: -1 };
      tvBulkPaint();
    })
    .catch(function (e) { busy(false); toast(errMsg(e), true); });
}

function tvBulkPaint() {
  var b = TV.bulk;
  var html =
    '<div class="card">' +
      '<div class="card-head">' +
        '<button class="ghost sm" id="bkBack">← 제출 현황</button>' +
        '<div class="spacer"></div>' +
        '<span class="badge">' + esc(b.평가.공개여부 || '비공개') + '</span>' +
      '</div>' +
      '<h2>반 전체 답안지 올리기</h2>' +
      '<p class="card-sub mt">' + esc(b.평가.평가명) + ' · ' + esc(tvClass()) + '</p>';

  if (!b.chunks) {
    html +=
      '<div class="panel mt"><header>1. 스캔한 답안지 고르기</header><div class="body">' +
        '<input type="file" id="bkFiles" accept="application/pdf,.pdf,image/*" multiple>' +
        '<div class="hint">반 전체를 스캔한 PDF 하나(여러 개면 파일 이름 순서로 이어 붙임) 또는 사진 여러 장(파일 이름 순서). ' +
          'PDF와 사진을 섞지 마세요.</div>' +
        '<div class="field mt" style="max-width:260px"><label>1명당 장 수 <span class="req">필수</span></label>' +
          '<input type="number" id="bkPer" min="1" max="20" step="1" value="' + esc(b.per) + '" placeholder="예) 5"></div>' +
        '<div class="hint">스캔한 순서대로 이 장 수만큼 끊어서 한 학생으로 봅니다. 학생마다 같은 장 수로 스캔해 주세요. ' +
          '학생은 답안지 위쪽의 번호·이름으로 AI가 찾습니다.</div>' +
        '<div class="mt"><button class="primary" id="bkSplit">나누기</button></div>' +
      '</div></div>';
  } else {
    var done = b.chunks.filter(function (c) { return c.status === '완료'; }).length;
    var sent = b.chunks.filter(function (c) { return c.sent; }).length;
    html +=
      '<div class="notice info mt">' + b.pages + '장을 ' + b.per + '장씩 나눠 <b>' + b.chunks.length + '명분</b>이 되었습니다.' +
        (b.pages % b.per ? ' <b style="color:#9b2c2c">마지막 묶음은 ' + (b.pages % b.per) + '장뿐입니다. 장 수가 맞는지 확인하세요.</b>' : '') +
        ' 반 학생은 ' + b.roster.length + '명입니다.' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center" class="mt">' +
        '<button class="primary" id="bkRead">AI로 모두 읽기</button>' +
        '<button class="primary" id="bkSend">확인한 답안 모두 제출</button>' +
        '<button class="ghost sm" id="bkReset">처음부터 다시</button>' +
        '<span class="small muted" id="bkProg">읽음 ' + done + ' / ' + b.chunks.length + ' · 제출 ' + sent + '</span>' +
      '</div>' +
      '<div class="table-scroll mt"><table><thead><tr>' +
        '<th class="num">#</th><th>쪽</th><th>답안지에 적힌</th><th>학생</th><th>상태</th><th>확인할 점</th><th></th>' +
      '</tr></thead><tbody id="bkRows"></tbody></table></div>';
  }
  html += '</div><div id="bkEdit"></div>';
  tvBody(html);
  window.scrollTo(0, 0);

  on('bkBack', 'click', function () { dropViewCache(); tvSubmissions(b.evalId); });
  if (!b.chunks) {
    on('bkSplit', 'click', tvBulkSplit);
  } else {
    tvBulkRows();
    on('bkRead', 'click', function () { tvBulkRead(false); });
    on('bkSend', 'click', tvBulkSend);
    on('bkReset', 'click', function () {
      if (bulkPending() && !confirm('읽어 둔 답안이 제출되지 않고 지워집니다. 처음부터 다시 할까요?')) return;
      b.chunks.forEach(function (c) { if (c.url) URL.revokeObjectURL(c.url); });
      b.chunks = null; b.open = -1;
      tvBulkPaint();
    });
    if (b.open >= 0) tvBulkEdit(b.open);
  }
}

/** 파일을 1명당 장 수로 나눈다 */
function tvBulkSplit() {
  var b = TV.bulk;
  var fs = Array.prototype.slice.call(($('bkFiles') && $('bkFiles').files) || []).sort(function (x, y) { return natCmp(x.name, y.name); });
  var per = Math.round(Number(val('bkPer')));
  b.per = val('bkPer');
  if (!fs.length) { toast('스캔한 PDF나 사진을 골라 주세요.', true); return; }
  if (!per || per < 1 || per > 20) { toast('1명당 장 수를 1~20 사이로 넣어 주세요.', true); return; }
  var isPdf = function (f) { return f.type === 'application/pdf' || /\.pdf$/i.test(f.name); };
  var pdfs = fs.filter(isPdf);
  if (pdfs.length && pdfs.length !== fs.length) { toast('PDF와 사진을 섞지 말아 주세요.', true); return; }

  busy(true);
  toast('답안지를 나누는 중입니다…');
  var job = pdfs.length ? bulkSplitPdf(pdfs, per) : bulkSplitImages(fs, per);
  job.then(function (r) {
    busy(false);
    b.per = per; b.pages = r.pages;
    b.chunks = r.chunks.map(function (c, i) {
      var size = c.files.reduce(function (t, f) { return t + f.data.length; }, 0);
      return { idx: i, from: c.from, to: c.to, files: c.files, url: c.url, size: size,
               status: size > BULK_MAX_B64 ? '너무 큼' : '대기', 번호: '', answers: {}, notes: [], replace: false, sent: false };
    });
    if (r.chunks.length > b.roster.length) toast('나눈 묶음(' + r.chunks.length + ')이 반 학생 수(' + b.roster.length + ')보다 많습니다. 장 수를 확인하세요.', true);
    tvBulkPaint();
  }).catch(function (e) { busy(false); toast(errMsg(e), true); });
}

function bulkSplitPdf(files, per) {
  return loadScriptOnce('/vendor/pdf-lib.min.js').then(function () {
    var PDFLib = window.PDFLib;
    return Promise.all(files.map(function (f) {
      return f.arrayBuffer().then(function (buf) { return PDFLib.PDFDocument.load(buf, { ignoreEncryption: true }); })
        .catch(function () { throw new Error('PDF를 열지 못했습니다: ' + f.name); });
    })).then(function (docs) {
      var pages = [];
      docs.forEach(function (d) { d.getPageIndices().forEach(function (i) { pages.push({ doc: d, i: i }); }); });
      var groups = [];
      for (var k = 0; k < pages.length; k += per) groups.push(pages.slice(k, k + per));
      var chain = Promise.resolve(), out = [];
      groups.forEach(function (g, gi) {
        chain = chain.then(function () {
          return PDFLib.PDFDocument.create().then(function (nd) {
            var seq = Promise.resolve();
            g.forEach(function (pg) {
              seq = seq.then(function () { return nd.copyPages(pg.doc, [pg.i]); }).then(function (cp) { nd.addPage(cp[0]); });
            });
            return seq.then(function () { return nd.save(); }).then(function (u8) {
              out.push({
                from: gi * per + 1, to: gi * per + g.length,
                files: [{ name: (gi + 1) + '.pdf', mime: 'application/pdf', data: u8ToB64(u8) }],
                url: URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }))
              });
            });
          });
        });
      });
      return chain.then(function () { return { pages: pages.length, chunks: out }; });
    });
  });
}

function bulkSplitImages(files, per) {
  return Promise.all(files.map(readAnswerFile)).then(function (imgs) {
    var out = [];
    for (var k = 0; k < imgs.length; k += per) {
      var g = imgs.slice(k, k + per);
      out.push({ from: k + 1, to: k + g.length, files: g, url: URL.createObjectURL(files[k]) });
    }
    return { pages: imgs.length, chunks: out };
  });
}

/** 같은 학생으로 고른 묶음 */
function bulkDupes() {
  var cnt = {};
  TV.bulk.chunks.forEach(function (c) { if (c.번호 && !c.skip) cnt[c.번호] = (cnt[c.번호] || 0) + 1; });
  return cnt;
}

function bulkRosterRow(no) {
  return TV.bulk.roster.filter(function (r) { return String(r.번호) === String(no); })[0] || null;
}

function tvBulkRows() {
  var b = TV.bulk;
  var tb = $('bkRows');
  if (!tb) return;
  var dup = bulkDupes();
  tb.innerHTML = b.chunks.map(function (c, i) {
    var opts = '<option value="">학생 고르기</option>' + b.roster.map(function (r) {
      return '<option value="' + esc(r.번호) + '"' + (String(r.번호) === String(c.번호) ? ' selected' : '') + '>' +
             esc(r.번호) + '번 ' + esc(r.이름) + (r.제출 ? ' (제출함)' : '') + '</option>';
    }).join('') + '<option value="-"' + (c.skip ? ' selected' : '') + '>제출하지 않음</option>';
    var rr = c.번호 ? bulkRosterRow(c.번호) : null;
    var st;
    if (c.sent) st = '<span class="badge ok">제출함</span>';
    else if (c.status === '완료') st = '<span class="badge info">읽음</span>';
    else if (c.status === '읽는 중') st = '<span class="badge warn">읽는 중…</span>';
    else if (c.status === '실패' || c.status === '너무 큼') st = '<span class="badge bad">' + esc(c.status) + '</span>';
    else st = '<span class="badge">대기</span>';
    var warn = [];
    if (c.번호 && !c.skip && dup[c.번호] > 1) warn.push('<span style="color:#9b2c2c">같은 학생이 ' + dup[c.번호] + '번 골라짐</span>');
    if (rr && rr.제출 && !c.sent) warn.push('<label class="small" style="white-space:nowrap"><input type="checkbox" data-bkrep="' + i + '"' + (c.replace ? ' checked' : '') +
      ' style="width:auto;vertical-align:-2px"> 이미 낸 답안 바꾸기</label>');
    if (c.status === '실패') warn.push('<span class="small" style="color:#9b2c2c">' + esc(c.err || '') + '</span>');
    if (c.status === '너무 큼') warn.push('<span class="small" style="color:#9b2c2c">13MB가 넘습니다. 스캔 해상도를 낮춰 주세요.</span>');
    if (c.notes.length) warn.push('<span class="small">' + c.notes.length + '개</span>');
    return '<tr' + (b.open === i ? ' style="background:var(--accent-soft)"' : '') + '>' +
      '<td class="num">' + (i + 1) + '</td>' +
      '<td class="nowrap small">' + (c.from === c.to ? c.from : c.from + '~' + c.to) + '쪽</td>' +
      '<td class="small nowrap">' + (c.res ? esc((c.res.적힌번호 ? c.res.적힌번호 + '번 ' : '') + (c.res.적힌이름 || '')) || '<span class="muted">안 보임</span>' : '<span class="muted">-</span>') + '</td>' +
      '<td><select data-bkno="' + i + '" style="min-width:140px"' + (c.sent ? ' disabled' : '') + '>' + opts + '</select></td>' +
      '<td>' + st + '</td>' +
      '<td>' + warn.join('<br>') + '</td>' +
      '<td class="nowrap">' +
        '<button class="ghost sm" data-bkview="' + i + '">답안지</button>' +
        (c.status === '완료' && !c.sent ? '<button class="sm" data-bkedit="' + i + '">확인·고치기</button>' : '') +
        ((c.status === '실패' || c.status === '대기') ? '<button class="ghost sm" data-bkone="' + i + '">읽기</button>' : '') +
        (c.status === '완료' && !c.sent ? '<button class="ghost sm" data-bkone="' + i + '">다시 읽기</button>' : '') +
      '</td></tr>';
  }).join('');

  var prog = $('bkProg');
  if (prog) {
    var done = b.chunks.filter(function (c) { return c.status === '완료'; }).length;
    prog.textContent = '읽음 ' + done + ' / ' + b.chunks.length + ' · 제출 ' + b.chunks.filter(function (c) { return c.sent; }).length;
  }

  Array.prototype.forEach.call(tb.querySelectorAll('[data-bkno]'), function (el) {
    el.addEventListener('change', function () {
      var c = b.chunks[Number(el.getAttribute('data-bkno'))];
      c.skip = el.value === '-';
      c.번호 = c.skip ? '' : el.value;
      c.replace = false;
      tvBulkRows();
      if (b.open === c.idx) tvBulkEdit(c.idx);
    });
  });
  Array.prototype.forEach.call(tb.querySelectorAll('[data-bkrep]'), function (el) {
    el.addEventListener('change', function () { b.chunks[Number(el.getAttribute('data-bkrep'))].replace = el.checked; });
  });
  Array.prototype.forEach.call(tb.querySelectorAll('[data-bkview]'), function (el) {
    el.addEventListener('click', function () { window.open(b.chunks[Number(el.getAttribute('data-bkview'))].url, '_blank'); });
  });
  Array.prototype.forEach.call(tb.querySelectorAll('[data-bkedit]'), function (el) {
    el.addEventListener('click', function () { tvBulkEdit(Number(el.getAttribute('data-bkedit'))); });
  });
  Array.prototype.forEach.call(tb.querySelectorAll('[data-bkone]'), function (el) {
    el.addEventListener('click', function () { tvBulkRead(Number(el.getAttribute('data-bkone'))); });
  });
}

/** AI로 읽기. only 가 숫자면 그 묶음만, 아니면 아직 안 읽은 것 모두 */
function tvBulkRead(only) {
  var b = TV.bulk;
  var queue = b.chunks.filter(function (c) {
    if (typeof only === 'number') return c.idx === only;
    return (c.status === '대기' || c.status === '실패');
  });
  if (!queue.length) { toast(typeof only === 'number' ? '읽을 수 없는 묶음입니다.' : '새로 읽을 답안지가 없습니다.'); return; }
  if (b.reading && typeof only !== 'number') { toast('이미 읽는 중입니다.'); return; }
  b.reading = true;
  window.onbeforeunload = function () { return '읽은 답안이 아직 제출되지 않았습니다.'; };
  var next = function () {
    var c = queue.shift();
    if (!c) return Promise.resolve();
    c.status = '읽는 중'; c.err = '';
    tvBulkRows();
    return call('teacherReadAnswerFiles', S.token, b.evalId, '', c.files)
      .then(function (r) {
        c.res = r;
        c.answers = r.답안 || {};
        c.notes = r.확인할점 || [];
        if (!c.번호 && !c.skip && r.학생) c.번호 = String(r.학생.번호);
        c.status = '완료';
      })
      .catch(function (e) { c.status = '실패'; c.err = errMsg(e).split('\n')[0]; })
      .then(function () {
        if (TV.bulk === b) { tvBulkRows(); if (b.open === c.idx) tvBulkEdit(c.idx); }
        return next();
      });
  };
  var workers = [];
  for (var w = 0; w < Math.min(BULK_PARALLEL, queue.length); w++) workers.push(next());
  Promise.all(workers).then(function () {
    b.reading = false;
    var fail = b.chunks.filter(function (c) { return c.status === '실패'; }).length;
    toast(fail ? '다 읽었습니다. 실패한 ' + fail + '명분은 [읽기]를 다시 눌러 주세요.' : '다 읽었습니다. 학생과 확인할 점을 보고 제출하세요.', !!fail);
  });
}

/** 한 학생 분량 확인·고치기 */
function tvBulkEdit(i) {
  var b = TV.bulk;
  var c = b.chunks[i];
  b.open = i;
  var rr = c.번호 ? bulkRosterRow(c.번호) : null;
  var html = '<div class="card" id="bkEditCard">' +
    '<div class="card-head"><h2>#' + (i + 1) + ' — ' + (rr ? esc(rr.번호) + '번 ' + esc(rr.이름) : '학생을 고르세요') + '</h2>' +
      '<div class="spacer"></div>' +
      '<button class="ghost sm" id="bkView">답안지 열기</button>' +
      (i > 0 ? '<button class="ghost sm" id="bkPrev">← 이전</button>' : '') +
      (i < b.chunks.length - 1 ? '<button class="ghost sm" id="bkNext">다음 →</button>' : '') +
      '<button class="ghost sm" id="bkClose">닫기</button>' +
    '</div>' +
    (c.notes.length
      ? '<div class="notice warn"><b>확인할 점</b><ul style="margin:6px 0 0 18px">' +
        c.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>'
      : '<div class="notice info">AI가 따로 짚은 점은 없습니다. 답안지와 한 번 비교해 보세요.</div>') +
    '<p class="card-sub">고친 내용은 바로 반영됩니다. 맞춤법은 학생이 쓴 그대로 둡니다. 빈 문항은 "(답안 없음)"으로 제출됩니다.</p>';
  b.items.forEach(function (q) {
    var t = c.answers[q.문항ID] || '';
    html += '<div class="field mt"><label>' + esc(q.순서) + '번' + (q.문제 ? ' <span class="muted small">(문제 ' + esc(q.문제) + ')</span>' : '') +
      ' <span class="muted small">' + esc(q.배점) + '점' + (q.교사채점 === '예' ? ' · 교사 직접 채점' : '') + '</span></label>' +
      '<div class="small muted" style="margin-bottom:6px;white-space:pre-wrap">' + esc(String(q.문항 || '').slice(0, 200)) + '</div>' +
      '<textarea data-bkq="' + esc(q.문항ID) + '" style="min-height:90px">' + esc(t) + '</textarea>' +
      outsideHtml(c.res && c.res.칸밖 ? c.res.칸밖[q.문항ID] : null) + '</div>';
  });
  html += '</div>';
  $('bkEdit').innerHTML = html;
  Array.prototype.forEach.call(document.querySelectorAll('[data-bkq]'), function (el) {
    el.addEventListener('input', function () { c.answers[el.getAttribute('data-bkq')] = el.value; });
  });
  on('bkView', 'click', function () { window.open(c.url, '_blank'); });
  on('bkClose', 'click', function () { b.open = -1; $('bkEdit').innerHTML = ''; tvBulkRows(); });
  on('bkPrev', 'click', function () { tvBulkEdit(i - 1); tvBulkRows(); });
  on('bkNext', 'click', function () { tvBulkEdit(i + 1); tvBulkRows(); });
  tvBulkRows();
  var card = $('bkEditCard');
  if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** 확인한 답안 모두 제출 */
function tvBulkSend() {
  var b = TV.bulk;
  var dup = bulkDupes();
  var ready = [], skip = { 안읽음: 0, 학생없음: 0, 중복: 0, 이미제출: 0, 빈답안: 0 };
  b.chunks.forEach(function (c) {
    if (c.sent || c.skip) return;
    if (c.status !== '완료') { skip.안읽음++; return; }
    if (!c.번호) { skip.학생없음++; return; }
    if (dup[c.번호] > 1) { skip.중복++; return; }
    var rr = bulkRosterRow(c.번호);
    if (rr && rr.제출 && !c.replace) { skip.이미제출++; return; }
    var any = b.items.some(function (q) { return String(c.answers[q.문항ID] || '').trim(); });
    if (!any) { skip.빈답안++; return; }
    ready.push(c);
  });
  var why = [];
  if (skip.안읽음) why.push('아직 안 읽음 ' + skip.안읽음 + '명');
  if (skip.학생없음) why.push('학생을 안 고름 ' + skip.학생없음 + '명');
  if (skip.중복) why.push('같은 학생이 겹침 ' + skip.중복 + '명');
  if (skip.이미제출) why.push('이미 제출함(바꾸기 체크 안 함) ' + skip.이미제출 + '명');
  if (skip.빈답안) why.push('옮긴 답이 없음 ' + skip.빈답안 + '명');
  if (!ready.length) {
    modal('제출할 답안이 없습니다', '<p class="small">' + (why.length ? esc(why.join(' · ')) : '모두 제출했습니다.') + '</p>',
      [{ label: '확인', kind: 'primary', onClick: closeModal }]);
    return;
  }
  var replacing = ready.filter(function (c) { return c.replace; }).length;
  modal(ready.length + '명의 답안을 제출할까요?',
    '<p class="small">학생 이름으로 제출되고, 학생이 직접 낸 답안과 똑같이 채점됩니다.</p>' +
    (replacing ? '<div class="notice bad mt">이미 낸 답안을 바꾸는 학생 ' + replacing + '명은 기존 답안과 채점 결과(확정 점수 포함)가 지워집니다.</div>' : '') +
    (why.length ? '<p class="small mt muted">제출하지 않는 묶음: ' + esc(why.join(' · ')) + '</p>' : ''),
    [{ label: '취소', onClick: closeModal },
     { label: '제출', kind: 'primary', onClick: function () {
       closeModal();
       busy(true);
       var ok = 0, fail = [];
       var chain = Promise.resolve();
       ready.forEach(function (c) {
         chain = chain.then(function () {
           var map = {};
           b.items.forEach(function (q) { map[q.문항ID] = String(c.answers[q.문항ID] || '').trim(); });
           return call('teacherSubmitForStudent', S.token, b.evalId, c.번호, map, !!c.replace, 'ocr')
             .then(function () {
               c.sent = true; ok++;
               var rr = bulkRosterRow(c.번호); if (rr) rr.제출 = true;
             })
             .catch(function (e) { fail.push(c.번호 + '번: ' + errMsg(e).split('\n')[0]); });
         });
       });
       chain.then(function () {
         busy(false);
         if (!bulkPending()) window.onbeforeunload = null;
         tvBulkRows();
         if (fail.length) {
           modal(ok + '명 제출, ' + fail.length + '명 실패', '<div class="notice bad" style="white-space:pre-wrap">' + esc(fail.join('\n')) + '</div>',
             [{ label: '확인', kind: 'primary', onClick: closeModal }]);
         } else {
           toast(ok + '명의 답안을 제출했습니다. 제출 현황에서 [우리 반 일괄 채점]을 누르세요.');
         }
       });
     } }]);
}

/** 칸 밖 글씨 안내 (넣은 글 / 뺀 글) */
function outsideHtml(o) {
  if (!o || (!o.포함 && !o.제외)) return '';
  return '<div class="outside">' +
    (o.포함 ? '<div><b>칸 밖에서 답에 넣은 글</b> ' + esc(o.포함) + '</div>' : '') +
    (o.제외 ? '<div class="ex"><b>낙서로 보고 뺀 글</b> ' + esc(o.제외) + ' <span class="muted">— 답이면 위 칸에 직접 넣어 주세요.</span></div>' : '') +
  '</div>';
}

/** 답안지 파일 → base64. 사진은 긴 변 2000px JPEG로 줄여 보낸다 */
function readAnswerFile(file) {
  var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (isPdf) return readPdfBase64(file);
  return new Promise(function (resolve, reject) {
    var raw = function () {
      var r = new FileReader();
      r.onload = function () {
        var s = String(r.result || '');
        resolve({ name: file.name, mime: file.type || 'image/jpeg', data: s.slice(s.indexOf(',') + 1) });
      };
      r.onerror = function () { reject(new Error('파일을 읽지 못했습니다: ' + file.name)); };
      r.readAsDataURL(file);
    };
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      try {
        var k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        var g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        var s = c.toDataURL('image/jpeg', 0.85);
        URL.revokeObjectURL(url);
        resolve({ name: file.name, mime: 'image/jpeg', data: s.slice(s.indexOf(',') + 1) });
      } catch (e) { URL.revokeObjectURL(url); raw(); }
    };
    img.onerror = function () { URL.revokeObjectURL(url); raw(); };
    img.src = url;
  });
}

/**
 * 일괄 채점. 서버는 실행 시간 한도(약 4분) 안에서 할 수 있는 만큼 하고 남은 인원을 알려 준다.
 * 남은 인원이 있으면 이어서 다시 부른다. 진척이 없으면 멈춘다.
 */
function tvRunBatch(evalId) {
  var doneTotal = 0, failTotal = 0;
  var btn = $('tvRunBatch');
  if (btn) btn.disabled = true;
  busy(true);
  toast('채점을 시작했습니다…');

  var step = function () {
    call('teacherRunClassBatch', S.token, evalId)
      .then(function (r) {
        doneTotal += r.processed;
        failTotal += r.failed;
        if (r.remaining > 0 && r.processed > 0) {
          toast(doneTotal + '명 채점 · ' + r.remaining + '명 남음');
          step();
          return;
        }
        busy(false);
        var msg = doneTotal + '명 채점을 마쳤습니다.';
        if (failTotal) msg += ' 실패한 문항 ' + failTotal + '개는 [답안 보기]에서 재평가하세요.';
        if (r.remaining > 0) msg += ' (' + r.remaining + '명 남음 — 다시 눌러 주세요)';
        toast(msg, failTotal > 0 || r.remaining > 0);
        tvSubmissions(evalId);
      })
      .catch(function (err) {
        busy(false);
        toast(errMsg(err), true);
        tvSubmissions(evalId);
      });
  };
  step();
}

/* ----------------------------------------------------------
 * 학생 한 명의 전 문항 채점
 * -------------------------------------------------------- */
function tvAnswer(evalId, number) {
  // 다른 평가나 다른 학생으로 가면 첫 문항부터 (같은 학생을 다시 그릴 때는 보던 문항 유지)
  if (TV.ansEval !== evalId || String(TV.ansNum) !== String(number)) { TV.ansEval = evalId; TV.ansNum = number; TV.ansTab = 0; TV.scrollItem = false; }
  TV.evalId = evalId;
  TV.number = number;
  loadView('tv:ans:' + evalId + ':' + number, 'teacherGetStudentAnswers',
           [S.token, evalId, number], tvPaintAnswer);
}

/** 답안 보기 맨 아래: 이전 학생 / 다음 학생 (제출한 학생만, 번호 순) */
function tvPaintStudentNav(evalId, number) {
  var box = $('tvStuNav');
  if (!box) return;
  var L = TV.subList;
  if (!L || L.evalId !== evalId || L.cls !== tvClass()) {
    box.innerHTML = '<div class="small muted center">학생 목록을 불러오는 중…</div>';
    call('teacherGetSubmissions', S.token, evalId).then(function (d) {
      TV.subList = { evalId: evalId, cls: tvClass(), rows: (d.rows || []).filter(function (r) { return r.제출; })
        .map(function (r) { return { 번호: String(r.번호), 이름: r.이름 }; }) };
      if (TV.evalId === evalId && String(TV.number) === String(number)) tvPaintStudentNav(evalId, number);
    }).catch(function () { box.innerHTML = ''; box.style.display = 'none'; });
    return;
  }
  var rows = L.rows;
  var i = -1;
  rows.forEach(function (r, k) { if (Number(r.번호) === Number(number)) i = k; });
  var prev = i > 0 ? rows[i - 1] : null;
  var next = i >= 0 && i < rows.length - 1 ? rows[i + 1] : null;
  box.innerHTML =
    '<div style="display:flex;align-items:center;gap:10px">' +
      (prev ? '<button id="tvPrevStu">← 이전 학생 · ' + esc(prev.번호) + '번 ' + esc(prev.이름) + '</button>'
            : '<button disabled>← 이전 학생 없음</button>') +
      '<div style="flex:1;text-align:center">' +
        (i >= 0 ? '<span class="small muted">' + (i + 1) + ' / ' + rows.length + '명</span>' : '') + '</div>' +
      (next ? '<button class="primary" id="tvNextStu">다음 학생 · ' + esc(next.번호) + '번 ' + esc(next.이름) + ' →</button>'
            : '<button disabled>마지막 학생입니다</button>') +
    '</div>';
  var go = function (r) { tvAnswer(evalId, r.번호); window.scrollTo(0, 0); };
  on('tvPrevStu', 'click', function () { go(prev); });
  on('tvNextStu', 'click', function () { go(next); });
}

/* ----------------------------------------------------------
 * 학생 한 명 채점 상세 — 문항 탭, 요소별 점수 조정, 감점 사유, AI와 판정 다름
 * -------------------------------------------------------- */

/** 문항 탭 이름: 문제 묶음이 있으면 3-(1), 없으면 3번 */
function itemTabLabels(items) {
  var cnt = {}, seen = {};
  items.forEach(function (q) { if (q.문제) cnt[q.문제] = (cnt[q.문제] || 0) + 1; });
  return items.map(function (q) {
    if (!q.문제) return q.순서 + '번';
    if (cnt[q.문제] === 1) return q.문제 + '번';
    seen[q.문제] = (seen[q.문제] || 0) + 1;
    return q.문제 + '-(' + seen[q.문제] + ')';
  });
}

function fmtPt(v) { return String(Math.round(Number(v) * 100) / 100); }

/** 문항 하나의 채점 요소: 루브릭 순서대로 [{el, max, levels, ai:{수준,점수,근거}, value}] */
function answerElements(q) {
  var order = [], byEl = {};
  (q.루브릭 || []).forEach(function (r) {
    var el = String(r.평가요소 || '').trim();
    if (!el) return;
    if (!byEl[el]) { byEl[el] = { el: el, max: 0, levels: [] }; order.push(el); }
    byEl[el].levels.push({ 수준: r.수준, 점수: Number(r.점수) || 0, 기준: r.기준내용 });
    byEl[el].max = Math.max(byEl[el].max, Number(r.점수) || 0);
  });

  // AI 판정: 새 형식(AI요소상세) → 없으면 평가 내용 글에서 읽는다
  var ai = {}, summary = '';
  var det = q.AI요소상세;
  if (det && det.요소) {
    det.요소.forEach(function (e) { ai[e.평가요소] = { 수준: e.판정수준, 점수: Number(e.점수) || 0, 근거: e.근거, 뜻: e.답의뜻 || '', 확인: !!e.확인필요 }; });
    summary = det.총평 || '';
  } else if (q.AI평가내용 && q.상태 !== 'AI평가실패') {
    var txt = String(q.AI평가내용);
    var re = /^\s*\d+\.\s*(.+?)\s+—\s+(.+?)\s+\(([\d.]+)점\)\s*\n\s*([\s\S]*?)(?=\n\s*\d+\.\s|\n\n\[총평\]|$)/gm, m;
    while ((m = re.exec(txt))) ai[m[1].trim()] = { 수준: m[2].trim(), 점수: Number(m[3]) || 0, 근거: m[4].trim() };
    var ts = txt.match(/\[총평\]\s*([\s\S]*)$/);
    if (ts) summary = ts[1].trim();
  }

  var saved = q.확정요소점수 || null;
  var list = order.map(function (el) {
    var e = byEl[el];
    e.ai = ai[el] && ai[el].수준 !== '(판정 없음)' ? ai[el] : null;
    if (saved && saved[el] !== undefined) e.value = saved[el];
    else if (q.확정점수 !== '' && order.length === 1) e.value = Number(q.확정점수);
    else e.value = e.ai ? e.ai.점수 : '';
    return e;
  });
  if (!list.length) {
    list = [{ el: '점수', max: Number(q.배점) || 0, levels: [], ai: q.AI예상점수 !== '' ? { 수준: '', 점수: Number(q.AI예상점수), 근거: '' } : null,
              value: q.확정점수 !== '' ? Number(q.확정점수) : (q.AI예상점수 !== '' ? Number(q.AI예상점수) : ''), single: true }];
  }
  return { list: list, summary: summary };
}

/** 요소 점수로 감점 사유 요약 만들기 */
function makeDeduction(q, els) {
  var out = [];
  els.forEach(function (e) {
    var v = Number(e.value);
    if (e.value === '' || isNaN(v) || v >= e.max) return;
    var lost = fmtPt(e.max - v);
    var why = '';
    if (e.ai && Number(e.ai.점수) === v && e.ai.근거) why = e.ai.근거;
    else {
      var lv = e.levels.filter(function (l) { return Number(l.점수) === v; })[0];
      if (lv) why = '[' + lv.수준 + '] ' + lv.기준;
    }
    out.push((e.single ? '' : e.el + ' ') + '−' + lost + '점' + (why ? ': ' + why : ''));
  });
  return out.length ? out.join('\n') : '감점 없음';
}

function sourceBadge(src) {
  if (src === '손글씨인식') return '<span class="badge warn" title="종이 답안지를 AI가 옮겨 적은 글입니다. 답안지와 다를 수 있습니다.">✍ 손글씨 인식 결과</span>';
  if (src === '교사입력') return '<span class="badge" title="선생님이 대신 입력한 답안입니다.">교사가 입력한 답안</span>';
  return '<span class="badge ok">⌨ 학생이 직접 작성</span>';
}

function tvPaintAnswer(d) {
  var evalId = d.평가.평가ID;
  var number = d.학생.번호;
  var items = d.문항;
  var labels = itemTabLabels(items);
  if (TV.ansTab == null || TV.ansTab >= items.length) TV.ansTab = 0;
  var cur = TV.ansTab;
  var q = items[cur];

  var chip = function (x) {
    if (x.확정점수 !== '') return '<span class="ichip conf">' + fmtPt(x.확정점수) + '/' + x.배점 + '점</span>' +
      (x.AI예상점수 !== '' && Math.abs(Number(x.AI예상점수) - Number(x.확정점수)) > 0.001 ? '<span class="ichip pred" title="AI 점수가 확정 점수와 다릅니다">AI ' + fmtPt(x.AI예상점수) + '</span>' : '');
    if (x.AI예상점수 !== '' && x.상태 !== 'AI평가실패') return '<span class="ichip pred">예상 ' + fmtPt(x.AI예상점수) + '/' + x.배점 + '</span>';
    return '<span class="ichip none">-/' + x.배점 + '</span>';
  };
  var predSum = 0;
  items.forEach(function (x) {
    if (x.확정점수 !== '') predSum += Number(x.확정점수);
    else if (x.AI예상점수 !== '') predSum += Number(x.AI예상점수);
  });

  var html =
    '<div class="card">' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<button class="ghost sm" id="tvBackSub" title="제출 현황으로">←</button>' +
        '<h2 style="margin:0;font-size:17px">' + esc(number) + '번 ' + esc(d.학생.이름) + ' 채점 상세</h2>' +
        '<span class="badge info" style="font-size:13px">총점 ' + (d.확정합 === '' ? '-' : fmtPt(d.확정합)) + '점 / ' + d.평가.총배점 + '점</span>' +
        (d.확정문항수 < d.문항수 ? '<span class="badge warn">예상 합계 ' + fmtPt(predSum) + '점 · 확정 ' + d.확정문항수 + '/' + d.문항수 + '문항</span>' : '<span class="badge ok">모두 확정</span>') +
        '<span style="flex:1"></span>' +
        '<button class="sm" id="tvPrevTop">◀ 이전 학생</button>' +
        '<button class="sm" id="tvNextTop">다음 학생 ▶</button>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px">' +
        '<span class="small muted">' + esc(d.평가.평가명) + ' · 제출 ' + esc(fmtDate(d.학생.제출시각)) + '</span>' +
        '<span style="flex:1"></span>' +
        '<button class="ghost sm" id="tvPdfOne">PDF 저장·인쇄</button>' +
        '<button class="ghost sm" id="tvReevalAll">전체 AI 재평가</button>' +
        '<button class="sm" id="tvConfirmAll">남은 문항 AI 점수로 확정</button>' +
      '</div>' +
      '<div class="itabs" style="margin-top:8px"><span class="small muted" style="font-weight:600">문항 전환</span>' +
        items.map(function (x, i) {
          var warnMark = x.확정점수 === '' && x.AI요소상세 && (x.AI요소상세.요소 || []).some(function (e) { return e.확인필요; });
          return '<button class="itab' + (i === cur ? ' on' : '') + '" data-itab="' + i + '"' + (warnMark ? ' title="AI가 확인 필요로 표시한 요소가 있습니다"' : '') + '>' +
            (warnMark ? '<span style="color:#d64545">⚠</span> ' : '') + esc(labels[i]) + ' ' + chip(x) + '</button>';
        }).join('') +
      '</div>' +
    '</div>';

  if (String(d.평가.지문 || '').trim()) {
    html += '<details class="card"><summary style="cursor:pointer;font-weight:600">' + esc(d.평가.지문제목 || '공통 지문') + ' 보기</summary>' +
      '<div class="prose small mt">' + esc(d.평가.지문) + '</div></details>';
  }

  if (q) {
    var lab = esc(labels[cur]);
    var teacherItem = q.교사채점 === '예';
    var E = answerElements(q);
    var els = E.list;

    // 1. 문제 · 학생 답안 · 모범 답안
    var rubricHtml = '';
    (q.루브릭 || []).forEach(function (r, i, arr) {
      if (i === 0 || arr[i - 1].평가요소 !== r.평가요소) rubricHtml += '<div class="rubric-item"><b>' + esc(r.평가요소) + '</b></div>';
      rubricHtml += '<div class="rubric-item"><span class="lv">[' + esc(r.수준) + '] ' + esc(r.기준내용) + '</span> — ' + esc(r.점수) + '점' +
        (r.수준예시 ? '<div class="hint">예: ' + esc(r.수준예시) + '</div>' : '') + '</div>';
    });
    html +=
      '<div class="card" id="itemTop" style="scroll-margin-top:60px">' +
        '<div class="card-head"><span class="badge info">' + lab + '</span>' +
          '<span class="badge">' + esc(q.유형) + ' · ' + esc(q.배점) + '점</span>' +
          (teacherItem ? '<span class="badge warn">교사 직접 채점</span>' : '') +
          '<div class="spacer"></div>' + statusBadge(q.상태) + '</div>' +
        '<div class="sbox"><div class="sbox-h">📋 ' + lab + ' 문제</div>' +
          (String(q.문항지문 || '').trim() ? '<div class="sbox-b prose small muted">' + esc(q.문항지문) + '</div>' : '') +
          '<div class="sbox-b prose small">' + esc(q.문항) + '</div></div>' +
        '<div class="sbox mt"><div class="sbox-h">✏️ 학생 답안 <span class="spacer"></span>' + sourceBadge(q.제출방식) + '</div>' +
          '<div class="sbox-b prose">' + esc(q.답안 || '') + '</div>' +
          (q.제출방식 === '손글씨인식' ? '<div class="hint" style="margin:6px 2px 0">종이 답안지를 AI가 옮겨 적은 글입니다. 점수가 이상하면 답안지 원본과 비교해 보세요.</div>' : '') +
        '</div>' +
        '<div class="sbox mt"><div class="sbox-h">🎯 ' + lab + ' 모범 답안 <span class="spacer"></span><span class="badge">배점 ' + esc(q.배점) + '점</span></div>' +
          '<div class="sbox-b prose small' + (q.예시답안 ? '' : ' muted') + '">' + esc(q.예시답안 || '등록된 예시 답안이 없습니다.') + '</div></div>' +
        (String(q.채점유의사항 || '').trim()
          ? '<div class="sbox mt"><div class="sbox-h">⚠️ 채점 유의사항</div><div class="sbox-b prose small">' + esc(q.채점유의사항) + '</div></div>' : '') +
        '<details class="mt"><summary class="small" style="cursor:pointer">루브릭 전체 보기</summary><div class="mt">' +
          (rubricHtml || '<div class="muted small">등록된 루브릭이 없습니다.</div>') + '</div></details>' +
      '</div>';

    // 2. 채점 요소별 점수 조정
    var aiHead = '';
    if (teacherItem) aiHead = '<div class="notice warn">선생님이 직접 채점하는 문항입니다. AI는 채점하지 않습니다. 답안지를 보고 요소별 점수를 넣으세요.</div>';
    else if (q.상태 === 'AI평가실패') aiHead = '<div class="notice bad" style="white-space:pre-wrap">' + esc(q.AI평가내용 || 'AI 평가에 실패했습니다.') + '</div>';
    else if (!E.summary && q.AI예상점수 === '') aiHead = '<div class="notice info">아직 AI 평가 결과가 없습니다. 직접 점수를 넣거나 [AI 재평가]를 누르세요.</div>';
    html +=
      '<div class="card">' +
        '<div class="card-head"><h2 style="font-size:16px">● ' + lab + ' 채점 요소별 점수 조정</h2>' +
          (q.AI모델 && !teacherItem ? '<span class="badge" style="font-weight:500">' + esc(q.AI모델) + '</span>' : '') +
          '<div class="spacer"></div><b style="color:var(--accent)">문항 점수: <span id="elSum">-</span> / ' + esc(q.배점) + '점</b></div>' +
        aiHead +
        (E.summary ? '<div class="small mb"><b>AI 총평</b> · ' + esc(E.summary) + '</div>' : '') +
        els.map(function (e, i) {
          var crit = '';
          if (e.ai) {
            var lv = e.levels.filter(function (l) { return l.수준 === e.ai.수준; })[0];
            crit = lv ? lv.기준 : '';
          }
          return '<div class="elrow">' +
            '<div class="elrow-main">' +
              '<div class="elrow-t">채점 요소 ' + (i + 1) + ': ' + esc(e.el) +
                (e.ai && e.ai.확인 && q.확정점수 === '' ? ' <span class="badge bad" title="AI가 수준 판단이 애매하다고 표시했습니다. 먼저 확인하세요.">⚠ 확인 필요</span>' : '') +
                (e.ai ? ' <span class="badge info" style="font-weight:500">AI 판정 ' + (e.ai.수준 ? esc(e.ai.수준) + ' · ' : '') + fmtPt(e.ai.점수) + '점</span>'
                      : (teacherItem ? '' : ' <span class="badge">AI 판정 없음</span>')) + '</div>' +
              (crit ? '<div class="small muted">' + esc(crit) + '</div>' : '') +
              (e.ai && e.ai.뜻 ? '<div class="elrow-mean"><b>AI가 이해한 학생 답</b> ' + esc(e.ai.뜻) + '</div>' : '') +
              (e.ai && e.ai.근거 ? '<div class="elrow-why"><b>이 점수를 준 까닭</b> ' + esc(e.ai.근거) + '</div>' : '') +
              (e.levels.length ? '<div class="lvbtns">' + e.levels.map(function (l) {
                return '<button class="ghost sm" data-lv="' + i + '" data-v="' + l.점수 + '" title="' + esc(l.기준) + '">' + esc(l.수준) + ' ' + l.점수 + '점</button>';
              }).join('') + '</div>' : '') +
            '</div>' +
            '<div class="elrow-in"><input type="number" class="elv" data-e="' + i + '" min="0" max="' + e.max + '" step="0.5" value="' + esc(e.value) + '">' +
              '<span class="small muted"> / ' + fmtPt(e.max) + '점</span></div>' +
          '</div>';
        }).join('') +
      '</div>';

    // 3. 감점 사유 요약
    html +=
      '<div class="card dedu">' +
        '<div class="card-head"><h2 style="font-size:16px">🔍 ' + lab + ' 감점 사유 요약</h2><div class="spacer"></div>' +
          '<button class="ghost sm" id="dedRegen">점수대로 다시 만들기</button></div>' +
        '<textarea id="dedText" style="min-height:52px" placeholder="감점 없음"></textarea>' +
        '<div class="hint">요소 점수를 바꾸면 자동으로 다시 적힙니다. 직접 고치면 그대로 둡니다. 확정하면 결과 PDF에 들어갑니다.</div>' +
      '</div>';
    html = html.replace(/<\/div>$/, '');   // 아래 "AI와 판정이 다름"을 같은 카드 안에 넣는다

    // 4. AI와 판정이 다름
    var hasAi = !teacherItem && q.상태 !== 'AI평가실패' && (q.AI평가내용 || E.summary);
    if (hasAi) {
      html +=
        '<div class="note-box' + (q.판정다름 ? ' on' : '') + '" id="nb-' + esc(q.답안ID) + '" style="margin:10px 0 0;background:#fff">' +
          '<label class="check" style="margin:0 0 6px"><input type="checkbox" id="df-' + esc(q.답안ID) + '"' + (q.판정다름 ? ' checked' : '') + '> ' +
            '<b>AI와 판정이 다름</b></label>' +
          '<textarea id="nt-' + esc(q.답안ID) + '" style="min-height:44px" ' +
            'placeholder="어느 요소를 왜 다르게 봤는지 한 줄로. 예) 근거 요소 — 지문에 없는 근거라 \'하\'로 봄">' + esc(q.교사의견 || '') + '</textarea>' +
          '<div class="btn-row mt" style="justify-content:space-between;align-items:center">' +
            '<span class="hint" style="margin:0">요소 점수를 AI와 다르게 바꾸면 자동으로 체크됩니다. 관리자 화면 [AI 점검]에 모입니다.</span>' +
            '<button class="ghost sm" data-note="' + esc(q.답안ID) + '">의견만 저장</button>' +
          '</div></div>';
    }
    html += '</div>';

    // 5. 확정 버튼
    html +=
      '<div class="card savebar">' +
        '<span class="small muted">' + (q.확정점수 !== '' ? '확정 ' + fmtPt(q.확정점수) + '점' + (q.확정교사 ? ' · ' + esc(q.확정교사) : '') : '아직 확정 전입니다.') + '</span>' +
        (q.확정점수 !== '' && q.AI예상점수 !== '' && Math.abs(Number(q.AI예상점수) - Number(q.확정점수)) > 0.001
          ? '<span class="badge warn">AI ' + fmtPt(q.AI예상점수) + '점 — 확정 점수와 다름</span>' : '') +
        '<div class="spacer"></div>' +
        (teacherItem || !q.답안ID ? '' : '<button class="ghost sm" data-re="' + esc(q.답안ID) + '">이 문항만 AI 재평가</button>') +
        (q.확정점수 === '' ? '' : '<button class="danger sm" data-no="' + esc(q.답안ID) + '">확정 취소</button>') +
        '<button class="primary" id="elSave">' + (q.확정점수 === '' ? '점수 확정' : '수정 내용 저장') + '</button>' +
        (cur < items.length - 1 ? '<button class="primary" id="elSaveNext">저장하고 다음 문항 →</button>' : '') +
      '</div>';
  }

  var fbs = (d.피드백 || []).filter(function (g) { return g.피드백있음 || d.피드백.length > 1; });
  if (fbs.length) {
    html += '<div class="card"><div class="card-head"><h2>문제별 결과</h2><div class="spacer"></div>' +
      '<span class="small muted">문제의 모든 문항을 확정하면 수준과 피드백이 정해집니다.</span></div>' +
      '<div class="table-scroll"><table><thead><tr><th>문제</th><th>문항</th><th class="num">점수</th><th>수준</th><th>피드백 (학생 결과 PDF에 들어감)</th></tr></thead><tbody>' +
      fbs.map(function (g) {
        return '<tr><td class="nowrap">' + esc(g.이름) + '</td><td class="nowrap">' + esc(g.문항순서.join('·')) + '번</td>' +
          '<td class="num nowrap">' + (g.확정 ? esc(g.점수) : '-') + ' / ' + esc(g.만점) + '</td>' +
          '<td>' + (g.수준 ? '<span class="badge info">' + esc(g.수준) + '</span>' : '<span class="muted small">' + (g.확정 ? '문구 없음' : '확정 전') + '</span>') + '</td>' +
          '<td class="small">' + (g.피드백 ? esc(g.피드백) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  html += '<div class="card" id="tvStuNav"></div>';
  tvBody(html);
  tvPaintStudentNav(evalId, number);

  // [저장하고 다음 문항] 뒤에는 새 문항의 맨 위가 보이게 옮긴다
  if (TV.scrollItem) {
    TV.scrollItem = false;
    var top = $('itemTop');
    if (top) setTimeout(function () { top.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }

  // 위쪽 이전·다음 학생 버튼은 아래 버튼을 그대로 누른다
  on('tvPrevTop', 'click', function () { var b = $('tvPrevStu'); if (b) b.click(); else toast('이전 학생이 없습니다.'); });
  on('tvNextTop', 'click', function () { var b = $('tvNextStu'); if (b) b.click(); else toast('다음 학생이 없습니다.'); });
  on('tvBackSub', 'click', function () { tvSubmissions(TV.evalId); });
  on('tvPdfOne', 'click', function () { savePdf(evalId, number); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-itab]'), function (el) {
    el.addEventListener('click', function () { TV.ansTab = Number(el.getAttribute('data-itab')); tvPaintAnswer(d); });
  });

  var noteCount = items.filter(function (x) { return x.확정점수 === '' && (x.판정다름 || x.교사의견); }).length;
  on('tvReevalAll', 'click', function () {
    var go = function () {
      busy(true);
      call('teacherReevaluateStudent', S.token, evalId, number)
        .then(function () { busy(false); toast('AI 평가를 다시 했습니다.'); tvAnswer(evalId, number); })
        .catch(function (err) { busy(false); toast(errMsg(err), true); });
    };
    if (!noteCount) { go(); return; }
    modal('다시 평가할까요?',
      '<p class="small">확정하지 않은 문항에 남긴 의견 ' + noteCount + '개가 지워집니다. ' +
      '새 AI 판정과 짝이 맞지 않게 되기 때문입니다. 남겨야 할 의견이라면 먼저 확정해 두세요.</p>',
      [{ label: '취소', onClick: closeModal },
       { label: '다시 평가', kind: 'primary', onClick: function () { closeModal(); go(); } }]);
  });
  on('tvConfirmAll', 'click', function () {
    busy(true);
    call('teacherConfirmAllFromAi', S.token, evalId, number)
      .then(function (r) {
        busy(false);
        toast(r.confirmed + '개 문항을 확정했습니다.' + (r.skipped ? ' (AI 점수 없는 ' + r.skipped + '개 제외)' : ''));
        tvAnswer(evalId, number);
      })
      .catch(function (err) { busy(false); toast(errMsg(err), true); });
  });

  if (!q) return;
  var els2 = answerElements(q).list;
  var ded = $('dedText');
  var dedDirty = false;
  var aiDiffers = function () {
    return els2.some(function (e) { return e.ai && e.value !== '' && Number(e.value) !== Number(e.ai.점수); });
  };
  var refresh = function (fromUser) {
    var sum = 0, ok = true;
    els2.forEach(function (e) { if (e.value === '' || isNaN(Number(e.value))) ok = false; else sum += Number(e.value); });
    $('elSum').textContent = ok ? fmtPt(sum) : '-';
    if (!dedDirty) ded.value = makeDeduction(q, els2);
    var box = $('df-' + q.답안ID);
    if (fromUser && box && aiDiffers()) { box.checked = true; paintNoteBox(q.답안ID); }
  };
  ded.value = q.감점사유 || makeDeduction(q, els2);
  dedDirty = !!q.감점사유 && q.감점사유 !== makeDeduction(q, els2);
  ded.addEventListener('input', function () { dedDirty = true; });
  on('dedRegen', 'click', function () { dedDirty = false; refresh(false); });
  Array.prototype.forEach.call(document.querySelectorAll('.elv'), function (el) {
    el.addEventListener('input', function () { els2[Number(el.getAttribute('data-e'))].value = el.value; refresh(true); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-lv]'), function (b) {
    b.addEventListener('click', function () {
      var i = Number(b.getAttribute('data-lv'));
      var inp = document.querySelector('.elv[data-e="' + i + '"]');
      inp.value = b.getAttribute('data-v');
      els2[i].value = inp.value;
      refresh(true);
    });
  });
  on('df-' + q.답안ID, 'change', function () { paintNoteBox(q.답안ID); });
  refresh(false);

  var save = function (goNext) {
    var box = $('df-' + q.답안ID);
    var differs = box ? box.checked : null;
    var note = box ? val('nt-' + q.답안ID).trim() : '';
    if (differs && !note) {
      toast('"AI와 판정이 다름"에 체크했다면 이유를 한 줄 적어 주세요.', true);
      var nt = $('nt-' + q.답안ID); if (nt) nt.focus();
      return;
    }
    var bad = els2.filter(function (e) { return e.value === '' || isNaN(Number(e.value)); })[0];
    if (bad) { toast('"' + bad.el + '" 점수를 넣어 주세요.', true); return; }
    var elemScores = null, score = '';
    if (els2.length === 1 && els2[0].single) score = els2[0].value;
    else { elemScores = {}; els2.forEach(function (e) { elemScores[e.el] = Number(e.value); }); }
    busy(true);
    call('teacherConfirmScore', S.token, q.답안ID, score, differs, note, elemScores, ded.value.trim())
      .then(function () {
        busy(false);
        toast('확정했습니다.');
        if (goNext) { TV.ansTab = cur + 1; TV.scrollItem = true; }
        tvAnswer(evalId, number);
      })
      .catch(function (err) { busy(false); toast(errMsg(err), true); });
  };
  on('elSave', 'click', function () { save(false); });
  on('elSaveNext', 'click', function () { save(true); });

  Array.prototype.forEach.call(document.querySelectorAll('[data-note]'), function (el) {
    el.addEventListener('click', function () {
      var id = el.getAttribute('data-note');
      busy(true);
      call('teacherSaveNote', S.token, id, $('df-' + id).checked, val('nt-' + id))
        .then(function () { busy(false); toast('의견을 저장했습니다.'); tvAnswer(evalId, number); })
        .catch(function (err) { busy(false); toast(errMsg(err), true); });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-re]'), function (el) {
    el.addEventListener('click', function () {
      var id = el.getAttribute('data-re');
      var go = function () {
        busy(true);
        call('teacherReevaluateItem', S.token, id)
          .then(function () { busy(false); toast('다시 평가했습니다.'); tvAnswer(evalId, number); })
          .catch(function (err) { busy(false); toast(errMsg(err), true); });
      };
      if (!(q.판정다름 || q.교사의견)) { go(); return; }
      modal('다시 평가할까요?',
        '<p class="small">이 문항에 남긴 의견이 지워집니다. 새 AI 판정과 짝이 맞지 않게 되기 때문입니다.</p>',
        [{ label: '취소', onClick: closeModal },
         { label: '다시 평가', kind: 'primary', onClick: function () { closeModal(); go(); } }]);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-no]'), function (el) {
    el.addEventListener('click', function () {
      busy(true);
      call('teacherUnconfirmScore', S.token, el.getAttribute('data-no'))
        .then(function () { busy(false); toast('확정을 취소했습니다.'); tvAnswer(evalId, number); })
        .catch(function (err) { busy(false); toast(errMsg(err), true); });
    });
  });
}

/** 채점 결과 PDF 저장. number 를 비우면 우리 반 제출자 전체 */
/**
 * 채점 결과를 인쇄 창으로 연다. 인쇄 대화상자에서 "PDF로 저장"을 고르면 PDF 파일이 된다.
 * 팝업 차단을 피하려고 창은 버튼을 누른 순간 먼저 연다.
 */
function savePdf(evalId, number) {
  var w = window.open('', '_blank');
  if (!w) { toast('팝업이 막혀 있습니다. 이 사이트의 팝업을 허용해 주세요.', true); return; }
  w.document.write('<p style="font-family:sans-serif;padding:24px;color:#6b7280">결과를 만드는 중입니다…</p>');
  busy(true);
  call('teacherExportPdf', S.token, evalId, number || '')
    .then(function (r) {
      busy(false);
      w.document.open();
      w.document.write(r.html);
      w.document.close();
      setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 400);
      toast('인쇄 창에서 "PDF로 저장"을 고르세요.' + (number ? '' : ' (' + r.count + '명)'));
    })
    .catch(function (err) { busy(false); try { w.close(); } catch (e) {} toast(errMsg(err), true); });
}

function paintNoteBox(id) {
  var nb = $('nb-' + id), box = $('df-' + id);
  if (nb && box) nb.className = 'note-box' + (box.checked ? ' on' : '');
}

/* ----------------------------------------------------------
 * 학생 관리 — 교사(우리 반)와 관리자(반 선택)가 같은 화면을 쓴다
 * -------------------------------------------------------- */

/** 학년반번호 비밀번호 (서버 규칙과 같음): 6-3 1번 → 6301 */
function defaultPw(cls, num) {
  var m = String(cls).match(/^(\d+)-(\d+)$/);
  var n = String(Number(String(num).trim()) || String(num).trim());
  if (/^\d$/.test(n)) n = '0' + n;
  return m ? m[1] + m[2] + n : n;
}

/* ---------- 교사 ---------- */
function tvStudents() {
  loadView('tv:students', 'teacherGetStudents', [S.token], function (list) {
    paintStudentManager({
      cls: tvClass(),
      list: list,
      body: tvBody,
      reload: tvStudents,
      api: {
        add: function (n, m, p) { return call('teacherAddStudent', S.token, n, m, p); },
        bulk: function (t) { return call('teacherBulkAddStudents', S.token, t); },
        update: function (id, n, m) { return call('teacherUpdateStudent', S.token, id, n, m); },
        setPw: function (id, p) { return call('teacherResetStudentPassword', S.token, id, p); },
        resetPw: function (id) { return call('teacherResetStudentPasswordDefault', S.token, id); },
        resetAll: function () { return call('teacherResetAllStudentPasswords', S.token); },
        del: function (id) { return call('teacherDeleteStudent', S.token, id); }
      }
    });
  });
}

/* ---------- 관리자 ---------- */
var AS = { cls: '' };

function avStudents() {
  if (!AS.cls) AS.cls = (AV.classes && AV.classes[0]) || (S.opts && S.opts.classes[0]) || '6-1';
  var cls = AS.cls;
  loadView('av:stu:' + cls, 'adminGetStudents', [S.token, cls], function (d) {
    var opt = d.classes.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === cls ? ' selected' : '') + '>' +
             esc(c) + ' (' + (d.counts[c] || 0) + '명)</option>';
    }).join('');
    paintStudentManager({
      cls: cls,
      list: d.list,
      body: avBody,
      reload: avStudents,
      topHtml:
        '<div class="card">' +
          '<div class="row" style="align-items:flex-end">' +
            '<div class="field" style="max-width:220px;margin-bottom:0"><label>학급</label>' +
              '<select id="asCls">' + opt + '</select></div>' +
            '<div class="btn-row" style="flex:0 0 auto">' +
              '<button class="ghost sm" id="asPrev">← 이전 반</button>' +
              '<button class="ghost sm" id="asNext">다음 반 →</button>' +
            '</div>' +
          '</div>' +
        '</div>',
      afterPaint: function () {
        on('asCls', 'change', function () { AS.cls = val('asCls'); avStudents(); });
        var i = d.classes.indexOf(cls);
        on('asPrev', 'click', function () { if (i > 0) { AS.cls = d.classes[i - 1]; avStudents(); } });
        on('asNext', 'click', function () { if (i < d.classes.length - 1) { AS.cls = d.classes[i + 1]; avStudents(); } });
      },
      api: {
        add: function (n, m, p) { return call('adminAddStudent', S.token, cls, n, m, p); },
        bulk: function (t) { return call('adminBulkAddStudents', S.token, cls, t); },
        update: function (id, n, m) { return call('adminUpdateStudent', S.token, cls, id, n, m); },
        setPw: function (id, p) { return call('adminSetStudentPassword', S.token, cls, id, p); },
        resetPw: function (id) { return call('adminResetStudentPasswordDefault', S.token, cls, id); },
        resetAll: function () { return call('adminResetClassPasswords', S.token, cls); },
        del: function (id) { return call('adminDeleteStudent', S.token, cls, id); }
      }
    });
  });
}

/* ---------- 공통 화면 ---------- */
function paintStudentManager(o) {
  var cls = o.cls, list = o.list, api = o.api;
  var ex = defaultPw(cls, 1);

  var html = (o.topHtml || '') +
    '<div class="card">' +
      '<div class="card-head"><h2>' + esc(cls) + ' 학생 등록</h2></div>' +
      '<div class="row">' +
        '<div class="field" style="max-width:110px"><label>번호</label><input type="text" id="stuNum" inputmode="numeric"></div>' +
        '<div class="field"><label>이름</label><input type="text" id="stuName"></div>' +
        '<div class="field"><label>비밀번호</label><input type="text" id="stuPw" placeholder="비우면 학년반번호"></div>' +
        '<div class="field" style="flex:0 0 auto;min-width:0"><label>&nbsp;</label><button class="primary" id="stuAdd">추가</button></div>' +
      '</div>' +
      '<div class="btn-row"><button class="sm" id="stuBulk">여러 명 한 번에 등록</button></div>' +
      '<div class="hint">비밀번호를 비우면 <b>학년반번호</b>가 됩니다. 예) ' + esc(cls) + ' 1번 → ' + esc(ex) + '</div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-head"><h2>' + esc(cls) + ' 학생 목록</h2><div class="spacer"></div>' +
        '<span class="badge">' + list.length + '명</span>' +
        '<button class="danger sm" id="stuResetAll"' + (list.length ? '' : ' disabled') + '>전체 비밀번호 초기화</button></div>';

  if (!list.length) {
    html += '<div class="empty">등록된 학생이 없습니다.</div>';
  } else {
    html += '<div class="table-scroll"><table><thead><tr>' +
            '<th class="num">번호</th><th>이름</th><th>초기 비밀번호</th><th></th></tr></thead><tbody>';
    list.forEach(function (r) {
      html += '<tr><td class="num">' + esc(r.번호) + '</td><td><b>' + esc(r.이름) + '</b></td>' +
              '<td class="muted small">' + esc(defaultPw(cls, r.번호)) + '</td>' +
              '<td class="nowrap" style="text-align:right">' +
                '<button class="ghost sm" data-edit="' + esc(r.학생ID) + '" data-n="' + esc(r.번호) + '" data-m="' + esc(r.이름) + '">수정</button>' +
                '<button class="ghost sm" data-rs="' + esc(r.학생ID) + '" data-n="' + esc(r.번호) + '" data-m="' + esc(r.이름) + '">비밀번호 초기화</button>' +
                '<button class="ghost sm" data-pw="' + esc(r.학생ID) + '" data-m="' + esc(r.이름) + '">직접 지정</button>' +
                '<button class="ghost sm" data-del="' + esc(r.학생ID) + '" data-m="' + esc(r.이름) + '">삭제</button>' +
              '</td></tr>';
    });
    html += '</tbody></table></div>' +
            '<div class="hint">"초기 비밀번호"는 초기화했을 때의 값입니다. 학생이 지금 쓰는 비밀번호는 보이지 않습니다.</div>';
  }
  html += '</div>';
  o.body(html);
  if (o.afterPaint) o.afterPaint();

  var done = function (msg) { return function () { busy(false); closeModal(); toast(msg); o.reload(); }; };
  var fail = function (e) { busy(false); toast(errMsg(e), true); };

  on('stuAdd', 'click', function () {
    busy(true);
    api.add(val('stuNum'), val('stuName'), val('stuPw'))
      .then(function (r) {
        busy(false);
        toast('등록했습니다.' + (r && r.초기비밀번호 ? ' 비밀번호 ' + r.초기비밀번호 : ''));
        o.reload();
      })
      .catch(fail);
  });

  on('stuBulk', 'click', function () {
    modal(cls + ' 여러 명 한 번에 등록',
      '<p class="small muted mb">한 줄에 한 명씩, <b>번호, 이름, 비밀번호</b> 순으로 쉼표나 탭으로 구분해 붙여넣으세요. ' +
      '비밀번호를 빼면 학년반번호(' + esc(cls) + ' 1번 → ' + esc(ex) + ')가 됩니다.</p>' +
      '<textarea id="bulkText" style="min-height:180px" placeholder="1, 김하늘\n2, 이바다\n3, 박구름, 1234"></textarea>',
      [
        { label: '취소', onClick: closeModal },
        { label: '등록', kind: 'primary', onClick: function () {
          busy(true);
          api.bulk(val('bulkText'))
            .then(function (r) {
              busy(false); closeModal();
              toast(r.added + '명 등록' + (r.skipped.length ? ' · ' + r.skipped.length + '건 건너뜀' : ''));
              if (r.skipped.length) {
                setTimeout(function () {
                  modal('건너뛴 줄', '<div class="prose small">' + esc(r.skipped.join('\n')) + '</div>',
                    [{ label: '확인', kind: 'primary', onClick: closeModal }]);
                }, 400);
              }
              o.reload();
            })
            .catch(fail);
        } }
      ]);
  });

  on('stuResetAll', 'click', function () {
    modal(cls + ' 전체 비밀번호 초기화',
      '<p class="small"><b>' + esc(cls) + ' 학생 ' + list.length + '명</b>의 비밀번호를 모두 학년반번호로 바꿉니다.</p>' +
      '<p class="small muted mt">예) 1번 → ' + esc(defaultPw(cls, 1)) + ', 2번 → ' + esc(defaultPw(cls, 2)) + '. 학생이 바꿔 둔 비밀번호는 쓸 수 없게 됩니다.</p>' +
      '<div class="field mt"><label>확인을 위해 <b>초기화</b>라고 입력하세요</label><input type="text" id="raConfirm" autocomplete="off"></div>',
      [
        { label: '취소', onClick: closeModal },
        { label: '전체 초기화', kind: 'danger', onClick: function () {
          if (val('raConfirm').trim() !== '초기화') { toast('"초기화"라고 입력해야 진행됩니다.', true); return; }
          busy(true);
          api.resetAll()
            .then(function (r) { busy(false); closeModal(); toast(r.count + '명의 비밀번호를 초기화했습니다.'); o.reload(); })
            .catch(fail);
        } }
      ]);
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-rs]'), function (el) {
    el.addEventListener('click', function () {
      var pw = defaultPw(cls, el.getAttribute('data-n'));
      modal('비밀번호 초기화',
        '<p class="small"><b>' + esc(el.getAttribute('data-n')) + '번 ' + esc(el.getAttribute('data-m')) + '</b> 학생의 비밀번호를 ' +
        '<b>' + esc(pw) + '</b>(으)로 바꿉니다.</p>',
        [
          { label: '취소', onClick: closeModal },
          { label: '초기화', kind: 'primary', onClick: function () {
            busy(true);
            api.resetPw(el.getAttribute('data-rs'))
              .then(function (r) { busy(false); closeModal(); toast('비밀번호를 ' + r.비밀번호 + '(으)로 초기화했습니다.'); })
              .catch(fail);
          } }
        ]);
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-edit]'), function (el) {
    el.addEventListener('click', function () {
      var id = el.getAttribute('data-edit');
      modal('학생 정보 수정',
        '<div class="row">' +
          '<div class="field" style="max-width:120px"><label>번호</label><input type="text" id="edNum" value="' + esc(el.getAttribute('data-n')) + '"></div>' +
          '<div class="field"><label>이름</label><input type="text" id="edName" value="' + esc(el.getAttribute('data-m')) + '"></div>' +
        '</div>' +
        '<div class="hint">번호나 이름을 바꾸면 로그인 정보가 바뀌므로 비밀번호가 학년반번호로 다시 정해집니다.</div>',
        [
          { label: '취소', onClick: closeModal },
          { label: '저장', kind: 'primary', onClick: function () {
            busy(true);
            api.update(id, val('edNum'), val('edName')).then(function (r) {
              busy(false); closeModal();
              if (r && r.비밀번호초기화) {
                modal('수정했습니다',
                  '<p class="small">번호나 이름이 바뀌어 로그인 정보가 달라졌습니다. 비밀번호를 <b>' + esc(r.비밀번호) +
                  '</b>(학년반번호)로 다시 정했으니 학생에게 알려 주세요.</p>',
                  [{ label: '확인', kind: 'primary', onClick: closeModal }]);
              } else toast('수정했습니다.');
              o.reload();
            }).catch(fail);
          } }
        ]);
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-pw]'), function (el) {
    el.addEventListener('click', function () {
      var id = el.getAttribute('data-pw');
      modal(el.getAttribute('data-m') + ' 비밀번호 직접 지정',
        '<div class="field"><label>새 비밀번호 (4자 이상)</label><input type="text" id="rpPw"></div>',
        [
          { label: '취소', onClick: closeModal },
          { label: '변경', kind: 'primary', onClick: function () {
            busy(true);
            api.setPw(id, val('rpPw'))
              .then(function () { busy(false); closeModal(); toast('변경했습니다.'); })
              .catch(fail);
          } }
        ]);
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (el) {
    el.addEventListener('click', function () {
      var id = el.getAttribute('data-del');
      modal('삭제할까요?',
        '<p class="small"><b>' + esc(el.getAttribute('data-m')) + '</b> 학생을 목록에서 지웁니다. 이미 제출한 답안은 남습니다.</p>',
        [
          { label: '취소', onClick: closeModal },
          { label: '삭제', kind: 'danger', onClick: function () {
            busy(true);
            api.del(id).then(done('삭제했습니다.')).catch(fail);
          } }
        ]);
    });
  });
}


/* ============================================================
 * 관리자 화면
 * ========================================================== */

/* ==========================================================
 * 관리자 화면 — 평가 / 교과 / 학생 / 교사 / 설정
 * ======================================================== */

var AV = { tab: 'evals', classes: [], subjects: [], evalId: '', items: [] };

function adminHome() {
  render(
    '<div class="wrap" style="padding-top:6px">' +
      '<div class="tabs">' +
        '<button class="tab" data-atab="evals">평가 관리</button>' +
        '<button class="tab" data-atab="subjects">교과 관리</button>' +
        '<button class="tab" data-atab="students">학생 관리</button>' +
        '<button class="tab" data-atab="teachers">교사 관리</button>' +
        '<button class="tab" data-atab="settings">설정</button>' +
      '</div>' +
      '<div id="avBody"></div>' +
    '</div>'
  );
  Array.prototype.forEach.call(document.querySelectorAll('[data-atab]'), function (el) {
    el.addEventListener('click', function () { AV.tab = el.getAttribute('data-atab'); adminPaint(); });
  });
  adminPaint();
}

function adminPaint() {
  Array.prototype.forEach.call(document.querySelectorAll('[data-atab]'), function (el) {
    el.classList.toggle('on', el.getAttribute('data-atab') === AV.tab);
  });
  if (AV.tab === 'evals') return avEvalList();
  if (AV.tab === 'subjects') return avSubjects();
  if (AV.tab === 'teachers') return avTeachers();
  if (AV.tab === 'students') return avStudents();
  return avSettings();
}

function avBody(html) { $('avBody').innerHTML = html; }

/* ----------------------------------------------------------
 * 평가 목록
 * -------------------------------------------------------- */
function avEvalList() {
  loadView('av:evals', 'adminGetEvaluations', [S.token], avPaintEvalList);
}

function avPaintEvalList(d) {
  AV.classes = d.classes;
  AV.subjects = d.subjects;

  var html =
    '<div class="card">' +
      '<div class="card-head"><h2>평가 문항</h2><div class="spacer"></div>' +
        '<button class="sm" id="avPdf">PDF로 만들기</button>' +
        '<button class="primary sm" id="avNew">+ 새 평가 등록</button></div>';

  if (!d.subjects.length) {
    html += '<div class="notice warn">교과가 하나도 없습니다. [교과 관리]에서 먼저 교과를 등록하세요.</div>';
  }

  if (!d.list.length) {
    html += '<div class="empty">등록된 평가가 없습니다.</div>';
  } else {
    html += '<div class="table-scroll"><table><thead><tr>' +
            '<th>평가명</th><th>교과</th><th class="num">문항</th><th class="num">총배점</th>' +
            '<th>지문</th><th>대상 학급</th><th class="num">제출</th><th>공개</th><th></th>' +
            '</tr></thead><tbody>';
    d.list.forEach(function (e) {
      html += '<tr>' +
        '<td><b>' + esc(e.평가명) + '</b></td>' +
        '<td class="muted">' + esc(e.교과명) + '</td>' +
        '<td class="num">' + e.문항수 + '개</td>' +
        '<td class="num">' + esc(e.총배점) + '</td>' +
        '<td class="muted small">' + (e.지문있음 ? '있음' : '-') + '</td>' +
        '<td class="muted small">' + esc(e.대상학급) + '</td>' +
        '<td class="num">' + e.제출인원 + '명</td>' +
        '<td><button class="ghost sm" data-toggle="' + esc(e.평가ID) + '" data-open="' + (e.공개여부 === '공개' ? '1' : '0') + '">' +
          '<span class="badge ' + (e.공개여부 === '공개' ? 'ok' : '') + '">' + esc(e.공개여부) + '</span></button></td>' +
        '<td class="nowrap" style="text-align:right">' +
          '<button class="ghost sm" data-rv="' + esc(e.평가ID) + '">AI 점검</button>' +
          '<button class="ghost sm" data-ans="' + esc(e.평가ID) + '">답안 관리</button>' +
          '<button class="ghost sm" data-ed="' + esc(e.평가ID) + '">수정</button>' +
          '<button class="ghost sm" data-rm="' + esc(e.평가ID) + '" data-nm="' + esc(e.평가명) + '">삭제</button>' +
        '</td></tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '</div>';
  avBody(html);

  on('avNew', 'click', function () { avEvalForm(null); });
  on('avPdf', 'click', avPdfDraft);

  Array.prototype.forEach.call(document.querySelectorAll('[data-ans]'), function (el) {
    el.addEventListener('click', function () { avAnswers(el.getAttribute('data-ans'), ''); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-rv]'), function (el) {
    el.addEventListener('click', function () { avAiReview(el.getAttribute('data-rv')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-ed]'), function (el) {
    el.addEventListener('click', function () { avEvalForm(el.getAttribute('data-ed')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-toggle]'), function (el) {
    el.addEventListener('click', function () {
      busy(true);
      call('adminToggleEvaluation', S.token, el.getAttribute('data-toggle'), el.getAttribute('data-open') !== '1')
        .then(function () { busy(false); avEvalList(); })
        .catch(function (e) { busy(false); toast(errMsg(e), true); });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-rm]'), function (el) {
    el.addEventListener('click', function () {
      modal('평가를 삭제할까요?',
        '<p class="small"><b>' + esc(el.getAttribute('data-nm')) + '</b> 평가와 그 문항·루브릭이 모두 지워집니다. 제출된 답안이 있으면 삭제할 수 없습니다.</p>',
        [
          { label: '취소', onClick: closeModal },
          { label: '삭제', kind: 'danger', onClick: function () {
            busy(true);
            call('adminDeleteEvaluation', S.token, el.getAttribute('data-rm'))
              .then(function () { busy(false); closeModal(); toast('삭제했습니다.'); avEvalList(); })
              .catch(function (e) { busy(false); closeModal(); toast(errMsg(e), true); });
          } }
        ]);
    });
  });
}

/* ----------------------------------------------------------
 * AI 채점 점검 — 판정이 다른 사례 모아 보기
 * -------------------------------------------------------- */
function avAiReview(evalId) {
  loadView('av:rv:' + evalId, 'adminGetAiReview', [S.token, evalId], avPaintAiReview);
}

function pct(a, b) { return b ? Math.round((a / b) * 1000) / 10 : 0; }

function avPaintAiReview(d) {
  var html =
    '<div class="card">' +
      '<div class="card-head">' +
        '<button class="ghost sm" id="rvBack">← 평가 목록</button>' +
        '<div class="spacer"></div>' +
        '<button class="primary sm" id="rvCopy"' + (d.사례.length ? '' : ' disabled') + '>개선 요청용 텍스트 복사</button>' +
      '</div>' +
      '<h2>' + esc(d.평가명) + ' · AI 채점 점검</h2>' +
      '<div class="card-sub mt">선생님들이 확정한 점수와 AI 예상 점수를 비교하고, "AI와 판정이 다름"으로 남긴 사례를 모았습니다. ' +
        '학생 이름과 번호는 빠져 있습니다.</div>' +
    '</div>';

  // 문항별 일치 정도
  html += '<div class="card"><div class="card-head"><h2>문항별 일치 정도</h2></div>' +
    '<div class="table-scroll"><table><thead><tr>' +
      '<th class="num">문항</th><th class="num">확정</th><th class="num">점수 일치</th>' +
      '<th class="num">AI가 높음</th><th class="num">AI가 낮음</th><th class="num">판정 다름 표시</th><th style="width:22%"></th>' +
    '</tr></thead><tbody>';
  d.문항.forEach(function (q) {
    var t = q.통계;
    var rate = pct(t.점수같음, t.확정);
    html += '<tr>' +
      '<td class="num"><b>' + esc(q.순서) + '번</b></td>' +
      '<td class="num">' + t.확정 + '</td>' +
      '<td class="num">' + (t.확정 ? rate + '%' : '<span class="muted">-</span>') + '</td>' +
      '<td class="num">' + t.AI더높음 + '</td>' +
      '<td class="num">' + t.AI더낮음 + '</td>' +
      '<td class="num">' + (t.판정다름 ? '<b>' + t.판정다름 + '</b>' : '0') + '</td>' +
      '<td><div class="bar"><i style="width:' + rate + '%"></i></div></td></tr>';
  });
  html += '</tbody></table></div>' +
    '<div class="hint">AI가 높음이 많으면 후하게, 낮음이 많으면 짜게 채점하는 것입니다. 일치율이 낮은 문항은 루브릭 기준 문장부터 살펴보세요.</div></div>';

  // 사례
  html += '<div class="card"><div class="card-head"><h2>판정이 다른 사례</h2><div class="spacer"></div>' +
    '<span class="badge">' + d.사례.length + '건</span></div>';
  if (!d.사례.length) {
    html += '<div class="empty">아직 "AI와 판정이 다름"으로 표시된 답안이 없습니다.</div>';
  } else {
    d.사례.forEach(function (c) {
      html +=
        '<div class="panel mb">' +
          '<header>사례 ' + c.사례 + ' · ' + esc(c.학급) + ' · ' + esc(c.문항번호) + '번 문항' +
            '<div class="spacer"></div>' +
            '<span class="badge">AI ' + esc(c.AI예상점수) + '점</span>' +
            '<span class="badge ' + (c.확정점수 === '' ? '' : 'ok') + '">확정 ' + (c.확정점수 === '' ? '-' : esc(c.확정점수) + '점') + '</span>' +
          '</header>' +
          '<div class="body">' +
            '<div class="small muted">학생 답안</div><div class="prose mb">' + esc(c.답안) + '</div>' +
            '<div class="small muted">AI 판정</div><div class="prose small mb">' + esc(c.AI평가내용) + '</div>' +
            '<div class="notice warn" style="margin:0;white-space:pre-wrap"><b>선생님 의견</b> ' + esc(c.교사의견) + '</div>' +
          '</div>' +
        '</div>';
    });
  }
  html += '</div>';
  avBody(html);

  on('rvBack', 'click', avEvalList);
  on('rvCopy', 'click', function () { copyText(aiReviewText(d)); });
}

/** Claude 등에 붙여넣어 루브릭·채점 지시문 개선을 요청할 수 있는 정리본 */
function aiReviewText(d) {
  var L = [];
  L.push('[AI 채점 점검 자료] ' + d.평가명);
  L.push('AI에 보낸 지문 방식: ' + d.AI지문방식);
  L.push('');
  d.문항.forEach(function (q) {
    var t = q.통계;
    L.push('■ ' + q.순서 + '번 문항 (' + q.유형 + ', ' + q.배점 + '점)');
    L.push('문항: ' + q.문항);
    L.push('예시 답안: ' + q.예시답안);
    if (q.인정표현) L.push('함께 인정하는 표현: ' + q.인정표현);
    if (q.채점유의사항) L.push('채점 유의사항: ' + q.채점유의사항);
    if (q.교사채점 === '예') L.push('교사 직접 채점 문항 (AI 채점 안 함)');
    if (q.근거범위) L.push('근거 인정 범위: ' + q.근거범위);
    L.push('맞춤법 반영: ' + q.맞춤법반영);
    L.push('루브릭:');
    (q.루브릭 || []).forEach(function (r) {
      L.push('  - ' + r.평가요소 + ' [' + r.수준 + '] ' + r.기준내용 + ' → ' + r.점수 + '점' + (r.수준예시 ? ' (예: ' + r.수준예시 + ')' : ''));
    });
    L.push('일치 정도: 확정 ' + t.확정 + '건 중 점수 일치 ' + t.점수같음 + '건 (' + pct(t.점수같음, t.확정) + '%), ' +
           'AI가 높음 ' + t.AI더높음 + '건, AI가 낮음 ' + t.AI더낮음 + '건, 판정 다름 표시 ' + t.판정다름 + '건');
    L.push('');
  });
  L.push('───── 판정이 다른 사례 ─────');
  d.사례.forEach(function (c) {
    L.push('');
    L.push('[사례 ' + c.사례 + '] ' + c.문항번호 + '번 문항 · AI ' + c.AI예상점수 + '점 / 확정 ' + (c.확정점수 === '' ? '미확정' : c.확정점수 + '점') +
           (c.AI모델 ? ' · 모델 ' + c.AI모델 : ''));
    L.push('학생 답안: ' + c.답안);
    L.push('AI 판정:');
    L.push(c.AI평가내용);
    L.push('선생님 의견: ' + c.교사의견);
  });
  L.push('');
  L.push('위 사례를 보고, 판정이 어긋난 원인이 루브릭 문장인지 채점 규칙인지 나누어 고칠 점을 제안해 주세요.');
  return L.join('\n');
}

function copyText(text) {
  var done = function () { toast('복사했습니다. 대화창에 붙여넣으세요.'); };
  var fallback = function () {
    modal('아래 내용을 전체 선택해 복사하세요',
      '<textarea id="cpBox" style="min-height:260px">' + esc(text) + '</textarea>',
      [{ label: '닫기', kind: 'primary', onClick: closeModal }]);
    var b = $('cpBox'); if (b) { b.focus(); b.select(); }
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else { fallback(); }
  } catch (e) { fallback(); }
}

/* ----------------------------------------------------------
 * 답안 관리 — 초기화
 * -------------------------------------------------------- */
var AA = { evalId: '', cls: '', data: null };

function avAnswers(evalId, cls) {
  AA.evalId = evalId;
  AA.cls = cls || '';
  loadView('av:ans:' + evalId, 'adminGetAnswerOverview', [S.token, evalId], function (d) {
    AA.data = d;
    avPaintAnswers();
  });
}

function avPaintAnswers() {
  var d = AA.data;
  var countBy = {};
  d.list.forEach(function (r) { countBy[r.학급] = (countBy[r.학급] || 0) + 1; });

  var rows = d.list.filter(function (r) { return !AA.cls || r.학급 === AA.cls; });
  var confirmedRows = rows.reduce(function (t, r) { return t + r.확정수; }, 0);

  var opt = '<option value="">전체 학급 (' + d.list.length + '명)</option>';
  d.classes.forEach(function (c) {
    opt += '<option value="' + esc(c) + '"' + (c === AA.cls ? ' selected' : '') + '>' +
           esc(c) + ' (' + (countBy[c] || 0) + '명)</option>';
  });

  var scopeLabel = AA.cls ? AA.cls + ' 전체' : '모든 학급';

  var html =
    '<div class="card">' +
      '<div class="card-head">' +
        '<button class="ghost sm" id="aaBack">← 평가 목록</button>' +
        '<div class="spacer"></div>' +
        '<span class="badge">문항 ' + d.문항수 + '개</span>' +
      '</div>' +
      '<h2>' + esc(d.평가명) + ' · 답안 관리</h2>' +
      '<div class="notice warn mt">초기화하면 답안·AI 평가·확정 점수가 모두 지워지고 되돌릴 수 없습니다. ' +
        '학생은 이 평가를 처음부터 다시 쓸 수 있습니다.</div>' +
      '<div class="row" style="align-items:flex-end">' +
        '<div class="field" style="margin-bottom:0"><label>학급</label><select id="aaCls">' + opt + '</select></div>' +
        '<div style="flex:0 0 auto">' +
          '<button class="danger" id="aaResetScope"' + (rows.length ? '' : ' disabled') + '>' +
            esc(scopeLabel) + ' 초기화 (' + rows.length + '명)</button>' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="card"><div class="card-head"><h2>제출한 학생</h2><div class="spacer"></div>' +
      '<span class="badge">' + rows.length + '명</span></div>';

  if (!rows.length) {
    html += '<div class="empty">제출한 학생이 없습니다.</div>';
  } else {
    html += '<div class="table-scroll"><table><thead><tr>' +
            '<th>학급</th><th class="num">번호</th><th>이름</th><th class="num">확정 문항</th><th>제출 시각</th><th></th>' +
            '</tr></thead><tbody>';
    rows.forEach(function (r) {
      html += '<tr>' +
        '<td>' + esc(r.학급) + '</td>' +
        '<td class="num">' + esc(r.번호) + '</td>' +
        '<td><b>' + esc(r.이름) + '</b></td>' +
        '<td class="num">' + r.확정수 + ' / ' + r.답안수 + '</td>' +
        '<td class="muted small nowrap">' + esc(fmtDate(r.제출시각)) + '</td>' +
        '<td class="nowrap" style="text-align:right">' +
          '<button class="danger sm" data-rs-c="' + esc(r.학급) + '" data-rs-n="' + esc(r.번호) + '" ' +
            'data-rs-m="' + esc(r.이름) + '" data-rs-k="' + r.확정수 + '">초기화</button>' +
        '</td></tr>';
    });
    html += '</tbody></table></div>';
  }
  html += '</div>';
  avBody(html);

  on('aaBack', 'click', avEvalList);
  on('aaCls', 'change', function () { AA.cls = val('aaCls'); avPaintAnswers(); });
  on('aaResetScope', 'click', function () {
    avConfirmReset(
      esc(d.평가명) + ' — <b>' + esc(scopeLabel) + '</b> ' + rows.length + '명',
      confirmedRows, AA.cls, '', true);
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-rs-c]'), function (el) {
    el.addEventListener('click', function () {
      avConfirmReset(
        '<b>' + esc(el.getAttribute('data-rs-c')) + ' ' + esc(el.getAttribute('data-rs-n')) + '번 ' +
          esc(el.getAttribute('data-rs-m')) + '</b> 학생',
        Number(el.getAttribute('data-rs-k')) || 0,
        el.getAttribute('data-rs-c'), el.getAttribute('data-rs-n'), false);
    });
  });
}

/** labelHtml 은 이미 이스케이프된 값만 넘긴다. 여러 명을 지울 때는 "초기화" 입력을 받는다 */
function avConfirmReset(labelHtml, confirmedCount, cls, num, needTyping) {
  modal('답안을 초기화할까요?',
    '<p class="small">' + labelHtml + '의 답안을 지웁니다.</p>' +
    (confirmedCount
      ? '<div class="notice bad mt">확정한 점수 ' + confirmedCount + '문항이 함께 지워집니다.</div>'
      : '') +
    (needTyping
      ? '<div class="field mt"><label>확인을 위해 <b>초기화</b>라고 입력하세요</label>' +
        '<input type="text" id="rsConfirm" autocomplete="off"></div>'
      : ''),
    [
      { label: '취소', onClick: closeModal },
      { label: '초기화', kind: 'danger', onClick: function () {
        if (needTyping && val('rsConfirm').trim() !== '초기화') {
          toast('"초기화"라고 입력해야 진행됩니다.', true);
          return;
        }
        busy(true);
        call('adminResetAnswers', S.token, AA.evalId, cls || '', num || '')
          .then(function (r) {
            busy(false); closeModal();
            toast(r.students + '명의 답안 ' + r.rows + '건을 초기화했습니다.');
            avAnswers(AA.evalId, AA.cls);
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      } }
    ]);
}

/* ----------------------------------------------------------
 * 평가 등록 · 수정
 * -------------------------------------------------------- */

/** 루브릭 기준 문장에서 경고할 흐린 표현 */
var VAGUE_WORDS = ['적절히', '적절하게', '알맞게', '알맞은', '충분히', '충분한', '대체로', '어느 정도', '다소', '잘 ', '잘했', '훌륭'];

var DEFAULT_ITEM_LIMIT = 300;

function blankLevels(el) {
  return [
    { 평가요소: el || '', 수준: '상', 기준내용: '', 점수: '', 수준예시: '' },
    { 평가요소: el || '', 수준: '중', 기준내용: '', 점수: '', 수준예시: '' },
    { 평가요소: el || '', 수준: '하', 기준내용: '', 점수: 0, 수준예시: '' }
  ];
}

function blankItem() {
  return {
    문항ID: '', 유형: '서술형', 배점: 10, 문항지문: '', 문항: '', 예시답안: '',
    글자수제한: DEFAULT_ITEM_LIMIT, 인정표현: '', 맞춤법반영: '아니오', 근거범위: '',
    채점유의사항: '', 교사채점: '아니오', 문제: '',
    루브릭: blankLevels('')
  };
}

/**
 * 시험지·답안지(채점 기준표) PDF 를 AI가 읽어 출제 화면을 채운다. 저장은 선생님이 확인한 뒤 직접 한다.
 */
function avPdfDraft() {
  modal('PDF로 평가 만들기',
    '<p class="small">시험지와 답안지(채점 기준표·루브릭) PDF를 넣으면 AI가 읽어서 <b>출제 화면을 채워 줍니다</b>. ' +
    '바로 저장되지 않으니, 채워진 내용을 확인하고 고친 뒤 [저장]하세요.</p>' +
    '<div class="field mt"><label>PDF 파일 (여러 개 가능, 모두 합쳐 6MB 이하)</label>' +
      '<input type="file" id="pdfFiles" accept="application/pdf,.pdf" multiple></div>' +
    '<div class="hint">스캔한 PDF도 읽을 수 있지만, 글자가 흐리면 틀리게 옮길 수 있습니다. 문항이 많으면 1분 정도 걸립니다.</div>',
    [
      { label: '취소', onClick: closeModal },
      { label: '읽어 오기', kind: 'primary', onClick: function () {
        var fs = Array.prototype.slice.call(($('pdfFiles') && $('pdfFiles').files) || []);
        if (!fs.length) { toast('PDF 파일을 골라 주세요.', true); return; }
        var size = fs.reduce(function (t, f) { return t + f.size; }, 0);
        if (size > 6.5 * 1024 * 1024) { toast('PDF가 너무 큽니다. 모두 합쳐 6MB 이하로 줄여 주세요.', true); return; }
        closeModal();
        busy(true);
        toast('AI가 PDF를 읽는 중입니다…');
        Promise.all(fs.map(readPdfBase64))
          .then(function (files) { return call('adminDraftFromPdf', S.token, files); })
          .then(function (draft) {
            busy(false);
            avEvalForm(null, draft);
            toast('채워 넣었습니다. 내용을 확인하고 저장하세요.');
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      } }
    ]);
}

function readPdfBase64(file) {
  return new Promise(function (resolve, reject) {
    var r = new FileReader();
    r.onload = function () {
      var s = String(r.result || '');
      resolve({ name: file.name, mime: 'application/pdf', data: s.slice(s.indexOf(',') + 1) });
    };
    r.onerror = function () { reject(new Error('파일을 읽지 못했습니다: ' + file.name)); };
    r.readAsDataURL(file);
  });
}

function avEvalForm(evalId, draft) {
  var work = function (e) {
    AV.evalId = evalId || '';
    AV.items = (e && e.문항 && e.문항.length) ? e.문항.map(function (q) {
      return {
        문항ID: q.문항ID, 유형: q.유형, 배점: q.배점,
        문항지문: q.문항지문, 문항: q.문항, 예시답안: q.예시답안,
        글자수제한: (q.글자수제한 === '' || q.글자수제한 == null) ? DEFAULT_ITEM_LIMIT : q.글자수제한,
        인정표현: q.인정표현 || '',
        맞춤법반영: q.맞춤법반영 === '예' ? '예' : '아니오',
        근거범위: q.근거범위 || '',
        채점유의사항: q.채점유의사항 || '',
        교사채점: q.교사채점 === '예' ? '예' : '아니오',
        문제: q.문제 || '',
        루브릭: (q.루브릭 && q.루브릭.length)
          ? q.루브릭.map(function (r) {
              return { 평가요소: r.평가요소, 수준: r.수준, 기준내용: r.기준내용, 점수: r.점수, 수준예시: r.수준예시 || '' };
            })
          : blankLevels('')
      };
    }) : [blankItem()];
    AV.feedback = {};
    ((e && e.피드백) || []).forEach(function (f) { if (f && f.문제) AV.feedback[f.문제] = f; });

    var targets = (e && e.대상학급 && e.대상학급 !== '전체') ? e.대상학급.split(',') : null;

    var subjOpt = '<option value="">교과 선택</option>';
    AV.subjects.forEach(function (s) {
      var pickIt = e && (e.교과ID === s.교과ID || (!e.교과ID && e.교과명 && String(s.교과명).replace(/\s/g, '') === String(e.교과명).replace(/\s/g, '')));
      subjOpt += '<option value="' + esc(s.교과ID) + '"' + (pickIt ? ' selected' : '') + '>' + esc(s.교과명) + '</option>';
    });

    var clsBoxes = AV.classes.map(function (c) {
      var on = !targets || targets.indexOf(c) >= 0;
      return '<label class="badge" style="cursor:pointer;padding:6px 11px">' +
             '<input type="checkbox" class="avCls" value="' + esc(c) + '"' + (on ? ' checked' : '') +
             ' style="width:auto;margin-right:5px;vertical-align:-1px"> ' + esc(c) + '</label>';
    }).join(' ');

    var isOpen = e && e.공개여부 === '공개';
    var pmode = (e && e.AI지문방식) ? e.AI지문방식 : '전체';

    avBody(
      '<div class="card">' +
        '<div class="card-head">' +
          '<button class="ghost sm" id="avBack">← 평가 목록</button>' +
          '<div class="spacer"></div>' +
          '<span class="badge info" id="avTotal">총 0점</span>' +
          '<button class="primary" id="avSave">저장</button>' +
        '</div>' +

        '<div class="field">' +
          '<label>공개 여부</label>' +
          '<div class="btn-row">' +
            '<button type="button" class="pick' + (isOpen ? '' : ' on') + '" id="avClose">비공개 — 학생에게 안 보임</button>' +
            '<button type="button" class="pick' + (isOpen ? ' on' : '') + '" id="avOpen">공개 — 학생이 풀 수 있음</button>' +
          '</div>' +
          '<input type="hidden" id="avOpenVal" value="' + (isOpen ? '공개' : '비공개') + '">' +
          '<div class="hint">준비하는 동안은 비공개로 두고, 수업 시간에 공개로 바꾸세요.</div>' +
        '</div>' +

        '<div class="divider"></div>' +
        '<h2>' + (evalId ? '평가 수정' : '새 평가 등록') + '</h2>' +

        '<div class="row mt">' +
          '<div class="field"><label>교과 <span class="req">필수</span></label><select id="avSubj">' + subjOpt + '</select></div>' +
          '<div class="field"><label>평가명 <span class="req">필수</span></label><input type="text" id="avName" value="' + esc(e ? e.평가명 : '') +
            '" placeholder="예) 3단원 글쓴이의 주장 파악하기"></div>' +
        '</div>' +

        '<div class="field"><label>대상 학급 <span class="req">필수</span></label>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px">' + clsBoxes + '</div>' +
          '<div class="hint">모두 선택하면 전체 학급이 대상이 됩니다. ' +
            '<button class="ghost sm" id="avClsAll" type="button">전체 선택</button>' +
            '<button class="ghost sm" id="avClsNone" type="button">전체 해제</button></div>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<div class="card-head"><h2>지문 · 자료</h2><span class="opt">선택</span><div class="spacer"></div>' +
          '<span class="small muted">학생용 지문은 비워 두어도 됩니다 (영상 문항 등)</span></div>' +
        '<div class="field"><label>지문 제목</label>' +
          '<input type="text" id="avPassTitle" value="' + esc(e ? e.지문제목 : '') + '" placeholder="예) 아침 산책"></div>' +
        '<div class="field"><label>지문 본문 (학생에게 보여 줄 원문)</label>' +
          '<textarea id="avPass" style="min-height:160px" placeholder="아이들에게 읽힐 글을 붙여넣으세요.">' +
            esc(e ? e.지문 : '') + '</textarea></div>' +

        '<div class="field"><label>AI에 보낼 자료</label>' +
          '<div class="btn-row">' +
            '<button type="button" class="pick" data-pm="전체">전체 보내기</button>' +
            '<button type="button" class="pick" data-pm="요약">요약만 보내기</button>' +
            '<button type="button" class="pick" data-pm="없음">보내지 않기</button>' +
          '</div>' +
          '<input type="hidden" id="avPMode" value="' + esc(pmode) + '">' +
          '<div class="hint" id="avPModeHint"></div>' +
        '</div>' +
        '<div class="field" id="avSumField">' +
          '<label>AI용 자료 정리 <span class="req">요약일 때 필수</span></label>' +
          '<textarea id="avPassSum" style="min-height:110px" placeholder="영상이나 지문에 나온 사실·수치·사례를 한 줄에 하나씩.\n예) - 카페 컵 로고는 재활용 품질을 떨어뜨린다\n    - 플라스틱은 썩는 데 300~500년 걸린다">' +
            esc(e ? (e.AI지문요약 || '') : '') + '</textarea>' +
          '<div class="hint"><b>학생에게는 보이지 않고 AI만 봅니다.</b> 영상을 보고 쓰는 문항이라면 영상 내용을 여기에 정리하세요. ' +
            '"지문에 있는 근거만 인정"을 고른 문항은 이 목록을 기준으로 근거를 판단하니, 학생이 쓸 만한 사실을 빠짐없이 넣어 주세요.</div>' +
        '</div>' +
      '</div>' +

      '<div id="avItems"></div>' +

      '<div class="card center">' +
        '<button class="primary" id="avAddItem">+ 문항 추가</button>' +
      '</div>' +

      '<div id="avFb"></div>'
    );

    avPaintPassageMode();
    avPaintItems();

    if (e && e.확인할점) {   // PDF 로 만든 초안
      var notes = e.확인할점 || [];
      var box = document.createElement('div');
      box.className = 'card';
      box.innerHTML =
        '<div class="card-head"><h2>PDF에서 읽어 온 초안입니다</h2><div class="spacer"></div>' +
          '<span class="badge info">아직 저장 안 됨</span></div>' +
        '<div class="card-sub">교과와 대상 학급을 고르고, 문항·예시 답안·루브릭이 PDF와 같은지 확인한 뒤 [저장]하세요.</div>' +
        (notes.length
          ? '<div class="notice warn" style="white-space:pre-wrap"><b>확인할 점</b>\n' +
            notes.map(function (n) { return '· ' + esc(n); }).join('\n') + '</div>'
          : '<div class="notice info">AI가 따로 짚은 확인할 점은 없습니다.</div>');
      $('avBody').insertBefore(box, $('avBody').firstChild);
    }

    on('avBack', 'click', avEvalList);
    on('avAddItem', 'click', function () {
      avCollectItems();
      AV.items.push(blankItem());
      avPaintItems();
    });
    on('avOpen', 'click', function () { avSetOpen('공개'); });
    on('avClose', 'click', function () { avSetOpen('비공개'); });
    on('avClsAll', 'click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.avCls'), function (c) { c.checked = true; });
    });
    on('avClsNone', 'click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.avCls'), function (c) { c.checked = false; });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pm]'), function (el) {
      el.addEventListener('click', function () {
        $('avPMode').value = el.getAttribute('data-pm');
        avPaintPassageMode();
      });
    });
    on('avSave', 'click', avSaveEvaluation);
  };

  if (draft) { work(draft); return; }
  if (!evalId) { work(null); return; }
  busy(true);
  call('adminGetEvaluation', S.token, evalId)
    .then(function (e) { busy(false); work(e); })
    .catch(function (e) { busy(false); toast(errMsg(e), true); });
}

function avPaintPassageMode() {
  var m = val('avPMode') || '전체';
  Array.prototype.forEach.call(document.querySelectorAll('[data-pm]'), function (el) {
    el.className = 'pick' + (el.getAttribute('data-pm') === m ? ' on' : '');
  });
  var hint = {
    '전체': '지문 전체를 채점 때마다 보냅니다. 지문이 짧거나, 지문을 꼼꼼히 봐야 채점할 수 있을 때 고르세요.',
    '요약': '아래 정리본만 AI에 보냅니다. 학생에게는 보이지 않습니다. 영상 문항이거나 지문이 길 때 고르세요.',
    '없음': '지문과 문항별 자료를 보내지 않습니다. 예시 답안과 루브릭만으로 채점할 수 있을 때 고르세요.'
  }[m];
  var h = $('avPModeHint'); if (h) h.textContent = hint;
  var f = $('avSumField'); if (f) f.style.display = (m === '요약') ? '' : 'none';
}

function avSetOpen(v) {
  var h = $('avOpenVal');
  if (h) h.value = v;
  var o = $('avOpen'), c = $('avClose');
  if (o) o.className = 'pick' + (v === '공개' ? ' on' : '');
  if (c) c.className = 'pick' + (v === '공개' ? '' : ' on');
}

/** 한 문항의 요소별 최고점 합 */
function rubricMaxSum(q) {
  var maxByEl = {};
  (q.루브릭 || []).forEach(function (r) {
    var el = String(r.평가요소 || '').trim();
    if (!el || !String(r.수준 || '').trim()) return;
    var sc = Number(r.점수) || 0;
    if (maxByEl[el] === undefined || sc > maxByEl[el]) maxByEl[el] = sc;
  });
  var sum = 0, n = 0;
  Object.keys(maxByEl).forEach(function (k) { sum += maxByEl[k]; n++; });
  return { sum: Math.round(sum * 100) / 100, elements: n };
}

function avRefreshSums() {
  var total = 0;
  AV.items.forEach(function (q, i) {
    total += Number(q.배점) || 0;
    var m = rubricMaxSum(q);
    var box = $('avSum-' + i);
    if (!box) return;
    var max = Number(q.배점) || 0;
    var same = Math.abs(m.sum - max) < 0.001;
    box.className = 'badge ' + (same ? 'ok' : 'bad');
    box.textContent = '요소별 최고점 합 ' + m.sum + '점 / 배점 ' + max + '점' + (same ? ' ✓' : ' — 같아야 합니다');
  });
  var t = $('avTotal');
  if (t) t.textContent = '총 ' + (Math.round(total * 100) / 100) + '점';
}

/** 문항 카드들을 다시 그린다 */
function avPaintItems() {
  var box = $('avItems');
  if (!box) return;

  box.innerHTML = AV.items.map(function (q, i) {
    var rubricRows = (q.루브릭 || []).map(function (r, j) {
      return '<tr>' +
        '<td><input type="text" class="rb-el" data-i="' + i + '" data-j="' + j + '" value="' + esc(r.평가요소) + '" placeholder="예) 주장 파악"></td>' +
        '<td><input type="text" class="rb-lv" data-i="' + i + '" data-j="' + j + '" value="' + esc(r.수준) + '" placeholder="상"></td>' +
        '<td><input type="text" class="rb-ct" data-i="' + i + '" data-j="' + j + '" value="' + esc(r.기준내용) + '" placeholder="예) 글쓴이의 주장을 한 문장으로 썼다"></td>' +
        '<td><input type="number" class="rb-sc" data-i="' + i + '" data-j="' + j + '" value="' + esc(r.점수) + '" min="0" step="0.5"></td>' +
        '<td><input type="text" class="rb-ex" data-i="' + i + '" data-j="' + j + '" value="' + esc(r.수준예시 || '') + '" placeholder="(선택) 이 수준의 답 예·예상 오답"></td>' +
        '<td><button class="ghost sm" data-rbdel="' + i + ':' + j + '">✕</button></td>' +
      '</tr>';
    }).join('');

    return '<div class="card">' +
      '<div class="card-head">' +
        '<span class="badge info">' + (i + 1) + '번 문항</span>' +
        '<div class="spacer"></div>' +
        (i > 0 ? '<button class="ghost sm" data-up="' + i + '">↑</button>' : '') +
        (i < AV.items.length - 1 ? '<button class="ghost sm" data-down="' + i + '">↓</button>' : '') +
        (AV.items.length > 1 ? '<button class="ghost sm" data-qdel="' + i + '">문항 삭제</button>' : '') +
      '</div>' +

      '<div class="row">' +
        '<div class="field"><label>유형 <span class="req">필수</span></label><select class="q-type" data-i="' + i + '">' +
          '<option value="서술형"' + (q.유형 === '서술형' ? ' selected' : '') + '>서술형</option>' +
          '<option value="논술형"' + (q.유형 === '논술형' ? ' selected' : '') + '>논술형</option>' +
        '</select></div>' +
        '<div class="field"><label>배점 <span class="req">필수</span></label>' +
          '<input type="number" class="q-max" data-i="' + i + '" min="1" step="1" value="' + esc(q.배점) + '"></div>' +
        '<div class="field"><label>글자 수 상한 <span class="req">필수</span></label>' +
          '<input type="number" class="q-lim" data-i="' + i + '" min="20" step="10" value="' + esc(q.글자수제한) + '"></div>' +
        '<div class="field"><label>문제 번호 <span class="opt">선택</span></label>' +
          '<input type="text" class="q-group" data-i="' + i + '" maxlength="20" value="' + esc(q.문제 || '') + '" placeholder="예) 1">' +
          '<div class="hint">문제 1의 (1)(2)처럼 같은 번호를 넣으면 한 문제로 묶입니다.</div></div>' +
      '</div>' +
      '<label class="check"><input type="checkbox" class="q-teacher" data-i="' + i + '"' + (q.교사채점 === '예' ? ' checked' : '') + '> ' +
        '<b>교사가 직접 채점</b> <span class="muted small">— 그림 그리기·표시하기처럼 AI가 채점할 수 없는 문항. AI 채점에서 빠지고, 선생님이 점수를 넣어 확정합니다.</span></label>' +

      '<div class="field"><label>문항 <span class="req">필수</span></label>' +
        '<textarea class="q-text" data-i="' + i + '" style="min-height:90px" ' +
          'placeholder="학생에게 보여 줄 문항을 그대로 적으세요.">' + esc(q.문항) + '</textarea></div>' +

      '<div class="field"><label>예시 답안 ' + (q.교사채점 === '예' ? '<span class="opt">선택</span>' : '<span class="req">필수</span>') + '</label>' +
        '<textarea class="q-model" data-i="' + i + '" style="min-height:80px" ' +
          'placeholder="핵심만 짧게. AI가 채점 기준으로 삼습니다. 학생에게는 보이지 않습니다.">' + esc(q.예시답안) + '</textarea></div>' +

      '<div class="field"><label>채점 유의사항 <span class="opt">선택</span></label>' +
        '<textarea class="q-note" data-i="' + i + '" style="min-height:60px" ' +
          'placeholder="예) 통분해서 계산해도 정답 / 식만 있어도 바르면 정답 / ①과 ②를 따로 채점해 합산 / \'역수\'라는 말을 써도 조건을 채우면 인정">' + esc(q.채점유의사항 || '') + '</textarea>' +
        '<div class="hint">채점표의 "평가 시 유의 사항"을 옮기세요. AI가 반드시 따르는 규칙으로 받습니다. 학생에게는 보이지 않습니다.</div></div>' +

      '<div class="divider"></div>' +
      '<div class="card-head"><h2 style="font-size:15px">루브릭</h2><span class="req">필수</span><div class="spacer"></div>' +
        '<span class="badge" id="avSum-' + i + '"></span></div>' +
      '<div class="card-sub">평가요소는 2~3개, 요소마다 수준 2~3개. 기준은 눈으로 확인할 수 있는 말로 쓰고, 가장 낮은 수준(0점)의 기준도 적어 주세요. ' +
        '요소별 최고점을 더한 값이 배점과 같아야 합니다.</div>' +
      '<div class="table-scroll"><table><thead><tr>' +
        '<th style="min-width:110px">평가요소</th><th style="width:70px">수준</th><th style="min-width:200px">기준 문장</th>' +
        '<th class="num" style="width:72px">점수</th><th style="min-width:150px">수준 예시·예상 오답 (선택)</th><th style="width:40px"></th>' +
      '</tr></thead><tbody>' + rubricRows + '</tbody></table></div>' +
      '<div class="btn-row mt">' +
        '<button class="sm" data-eladd="' + i + '">+ 평가요소 추가 (상·중·하)</button>' +
        '<button class="ghost sm" data-rbadd="' + i + '">+ 한 줄 추가</button>' +
      '</div>' +

      '<details class="more mt"' + ((q.문항지문 || q.인정표현 || q.맞춤법반영 === '예' || q.근거범위) ? ' open' : '') + '>' +
        '<summary>선택 항목 — 문항별 자료, 근거 인정 범위, 함께 인정하는 표현, 맞춤법</summary>' +
        '<div class="field mt"><label>이 문항만의 자료</label>' +
          '<textarea class="q-pass" data-i="' + i + '" style="min-height:70px" ' +
            'placeholder="공통 지문 말고 이 문항에만 딸린 자료가 있을 때 적으세요.">' + esc(q.문항지문) + '</textarea></div>' +
        '<div class="field"><label>근거 인정 범위</label>' +
          '<select class="q-evi" data-i="' + i + '">' +
            '<option value=""' + (!q.근거범위 ? ' selected' : '') + '>따로 정하지 않음</option>' +
            '<option value="지문만"' + (q.근거범위 === '지문만' ? ' selected' : '') + '>지문(자료)에 있는 근거만 인정</option>' +
            '<option value="지문밖허용"' + (q.근거범위 === '지문밖허용' ? ' selected' : '') + '>지문·예시 답안에 없어도 타당하면 인정</option>' +
          '</select>' +
          '<div class="hint">"지문에 있는 근거만"은 지문을 찾아 쓰는 문항에, "없어도 타당하면"은 자기 생각과 경험을 근거로 쓰는 문항에 고르세요.</div></div>' +
        '<div class="field"><label>함께 인정하는 표현</label>' +
          '<textarea class="q-ok" data-i="' + i + '" style="min-height:60px" ' +
            'placeholder="예) \'환경 보호\' 대신 \'자연 지키기\', \'쓰레기 줄이기\'도 인정">' + esc(q.인정표현) + '</textarea>' +
          '<div class="hint">예시 답안과 말이 달라도 맞게 볼 표현을 적으면, 창의적인 답이 억울하게 깎이는 일을 줄입니다.</div></div>' +
        '<label class="check"><input type="checkbox" class="q-spell" data-i="' + i + '"' + (q.맞춤법반영 === '예' ? ' checked' : '') + '> ' +
          '맞춤법·띄어쓰기를 점수에 반영 <span class="muted small">(체크하지 않으면 감점하지 않습니다)</span></label>' +
      '</details>' +
    '</div>';
  }).join('');

  avRefreshSums();
  avPaintFeedback();

  // 배점이나 점수가 바뀔 때마다 합계 확인
  Array.prototype.forEach.call(box.querySelectorAll('.q-max, .rb-sc, .rb-el, .rb-lv'), function (el) {
    el.addEventListener('input', function () { avCollectItems(); avRefreshSums(); });
  });
  // 문제 묶음이나 배점이 바뀌면 피드백 칸을 다시 그린다
  Array.prototype.forEach.call(box.querySelectorAll('.q-group, .q-max'), function (el) {
    el.addEventListener('change', function () { avCollectItems(); avPaintFeedback(); });
  });
  Array.prototype.forEach.call(box.querySelectorAll('.q-teacher'), function (el) {
    el.addEventListener('change', function () { avCollectItems(); avPaintItems(); });
  });

  Array.prototype.forEach.call(box.querySelectorAll('[data-qdel]'), function (el) {
    el.addEventListener('click', function () {
      avCollectItems();
      AV.items.splice(Number(el.getAttribute('data-qdel')), 1);
      if (!AV.items.length) AV.items.push(blankItem());
      avPaintItems();
    });
  });
  Array.prototype.forEach.call(box.querySelectorAll('[data-up]'), function (el) {
    el.addEventListener('click', function () {
      avCollectItems();
      var i = Number(el.getAttribute('data-up'));
      var tmp = AV.items[i - 1]; AV.items[i - 1] = AV.items[i]; AV.items[i] = tmp;
      avPaintItems();
    });
  });
  Array.prototype.forEach.call(box.querySelectorAll('[data-down]'), function (el) {
    el.addEventListener('click', function () {
      avCollectItems();
      var i = Number(el.getAttribute('data-down'));
      var tmp = AV.items[i + 1]; AV.items[i + 1] = AV.items[i]; AV.items[i] = tmp;
      avPaintItems();
    });
  });
  Array.prototype.forEach.call(box.querySelectorAll('[data-eladd]'), function (el) {
    el.addEventListener('click', function () {
      avCollectItems();
      var i = Number(el.getAttribute('data-eladd'));
      AV.items[i].루브릭 = AV.items[i].루브릭.concat(blankLevels(''));
      avPaintItems();
    });
  });
  Array.prototype.forEach.call(box.querySelectorAll('[data-rbadd]'), function (el) {
    el.addEventListener('click', function () {
      avCollectItems();
      var i = Number(el.getAttribute('data-rbadd'));
      AV.items[i].루브릭.push({ 평가요소: '', 수준: '', 기준내용: '', 점수: '', 수준예시: '' });
      avPaintItems();
    });
  });
  Array.prototype.forEach.call(box.querySelectorAll('[data-rbdel]'), function (el) {
    el.addEventListener('click', function () {
      avCollectItems();
      var p = el.getAttribute('data-rbdel').split(':');
      var i = Number(p[0]), j = Number(p[1]);
      AV.items[i].루브릭.splice(j, 1);
      if (!AV.items[i].루브릭.length) AV.items[i].루브릭 = blankLevels('');
      avPaintItems();
    });
  });
}

/** 화면에 입력된 값을 AV.items 로 모은다 */
function avCollectItems() {
  var box = $('avItems');
  if (!box) return;

  var pick = function (cls, key) {
    Array.prototype.forEach.call(box.querySelectorAll(cls), function (el) {
      var i = Number(el.getAttribute('data-i'));
      if (AV.items[i]) AV.items[i][key] = el.value;
    });
  };
  pick('.q-type', '유형');
  pick('.q-max', '배점');
  pick('.q-lim', '글자수제한');
  pick('.q-pass', '문항지문');
  pick('.q-text', '문항');
  pick('.q-model', '예시답안');
  pick('.q-ok', '인정표현');
  pick('.q-evi', '근거범위');
  pick('.q-note', '채점유의사항');
  pick('.q-group', '문제');
  Array.prototype.forEach.call(box.querySelectorAll('.q-teacher'), function (el) {
    var i = Number(el.getAttribute('data-i'));
    if (AV.items[i]) AV.items[i].교사채점 = el.checked ? '예' : '아니오';
  });
  Array.prototype.forEach.call(box.querySelectorAll('.q-spell'), function (el) {
    var i = Number(el.getAttribute('data-i'));
    if (AV.items[i]) AV.items[i].맞춤법반영 = el.checked ? '예' : '아니오';
  });

  var pickR = function (cls, key) {
    Array.prototype.forEach.call(box.querySelectorAll(cls), function (el) {
      var i = Number(el.getAttribute('data-i'));
      var j = Number(el.getAttribute('data-j'));
      if (AV.items[i] && AV.items[i].루브릭[j]) AV.items[i].루브릭[j][key] = el.value;
    });
  };
  pickR('.rb-el', '평가요소');
  pickR('.rb-lv', '수준');
  pickR('.rb-ct', '기준내용');
  pickR('.rb-sc', '점수');
  pickR('.rb-ex', '수준예시');
}

/**
 * 저장 전에 화면에서 먼저 확인한다.
 * errors: 저장을 막는 것 / warnings: 알려 주되 저장은 할 수 있는 것
 */
function avCheckItems() {
  var errors = [], warnings = [];
  if (val('avPMode') === '요약' && !val('avPassSum').trim()) {
    errors.push('AI에 보낼 자료가 "요약만"인데 AI용 자료 정리가 비어 있습니다.');
  }
  AV.items.forEach(function (q, i) {
    var no = (i + 1) + '번 문항';
    if (!String(q.문항 || '').trim()) errors.push(no + ': 문항 내용이 비어 있습니다.');
    if (q.교사채점 !== '예' && !String(q.예시답안 || '').trim()) errors.push(no + ': 예시 답안이 비어 있습니다.');
    var lim = Number(q.글자수제한);
    if (!lim || lim < 20) errors.push(no + ': 글자 수 상한을 20자 이상으로 입력하세요.');
    if (q.근거범위 === '지문만') {
      var pm = val('avPMode') || '전체';
      if (pm === '없음') errors.push(no + ': "지문에 있는 근거만 인정"인데 AI에 지문을 보내지 않도록 되어 있습니다. 지문 방식을 "전체"나 "요약"으로 바꾸세요.');
      else if (pm === '요약') warnings.push(no + ': "지문에 있는 근거만 인정"인데 AI는 요약만 봅니다. 학생이 쓸 만한 근거가 요약에 모두 들어 있는지 확인하세요.');
    }

    var rows = (q.루브릭 || []).filter(function (r) {
      return String(r.평가요소 || '').trim() && String(r.수준 || '').trim();
    });
    if (!rows.length) { errors.push(no + ': 루브릭이 비어 있습니다.'); return; }

    var m = rubricMaxSum(q);
    if (Math.abs(m.sum - (Number(q.배점) || 0)) > 0.001) {
      errors.push(no + ': 요소별 최고점 합(' + m.sum + '점)과 배점(' + q.배점 + '점)이 다릅니다.');
    }
    if (m.elements > 3) warnings.push(no + ': 평가요소가 ' + m.elements + '개입니다. 2~3개가 판정이 더 일관됩니다.');

    var levels = {}, hasZero = {};
    rows.forEach(function (r) {
      var el = String(r.평가요소).trim();
      levels[el] = (levels[el] || 0) + 1;
      if (Number(r.점수) === 0 && r.점수 !== '') hasZero[el] = true;
      var ct = String(r.기준내용 || '');
      if (!ct.trim()) errors.push(no + ' "' + el + '" [' + r.수준 + ']: 기준 문장이 비어 있습니다.');
      if (r.점수 === '' || isNaN(Number(r.점수))) errors.push(no + ' "' + el + '" [' + r.수준 + ']: 점수가 비어 있습니다.');
      var hits = VAGUE_WORDS.filter(function (w) { return (ct + ' ').indexOf(w) >= 0; });
      if (hits.length) {
        warnings.push(no + ' "' + el + '" [' + r.수준 + ']: "' + hits.join('", "').trim() + '" — 사람마다 다르게 읽히는 말입니다. 확인할 수 있는 말로 바꿔 보세요.');
      }
    });
    Object.keys(levels).forEach(function (el) {
      if (levels[el] < 2) errors.push(no + ' "' + el + '": 수준이 2개 이상이어야 합니다.');
      else if (!hasZero[el]) warnings.push(no + ' "' + el + '": 0점 수준이 없습니다. 답이 없거나 틀린 경우의 기준을 넣어 두면 판정이 흔들리지 않습니다.');
    });
  });
  return { errors: errors, warnings: warnings };
}

/* ---------- 문제별 상·중·하 피드백 ---------- */

/** 문항 순서대로 문제 묶음 [{key, label, nos, max}] — 서버의 groupsOf_ 와 같은 규칙 */
function avGroups() {
  var map = {}, order = [];
  AV.items.forEach(function (q, i) {
    var g = String(q.문제 || '').trim();
    var k = g || ('#' + (i + 1));
    if (!map[k]) { map[k] = { key: k, label: g ? '문제 ' + g : (i + 1) + '번 문항', nos: [], max: 0 }; order.push(k); }
    map[k].nos.push(i + 1);
    map[k].max += Number(q.배점) || 0;
  });
  return order.map(function (k) { map[k].max = Math.round(map[k].max * 100) / 100; return map[k]; });
}

function avCollectFeedback() {
  var box = $('avFb');
  if (!box || !AV.feedback) return;
  Array.prototype.forEach.call(box.querySelectorAll('[data-fbk]'), function (el) {
    var k = el.getAttribute('data-fbk'), f = el.getAttribute('data-fbf');
    if (!AV.feedback[k]) AV.feedback[k] = { 문제: k };
    AV.feedback[k][f] = el.value;
  });
}

function avFeedbackList() {
  avCollectFeedback();
  return avGroups().map(function (g) {
    var f = AV.feedback[g.key] || {};
    return { 문제: g.key, 상기준: f.상기준 === undefined ? '' : f.상기준, 중기준: f.중기준 === undefined ? '' : f.중기준,
             상: f.상 || '', 중: f.중 || '', 하: f.하 || '' };
  }).filter(function (f) { return String(f.상 + f.중 + f.하).trim(); });
}

function avFbRangeText(g, f) {
  var hi = (f.상기준 === '' || f.상기준 == null) ? g.max : Number(f.상기준);
  var mid = (f.중기준 === '' || f.중기준 == null) ? Math.ceil(g.max / 2) : Number(f.중기준);
  if (isNaN(hi) || isNaN(mid) || mid > hi || hi > g.max) return '<span style="color:#9b2c2c">점수 구간을 확인하세요 (0 ≤ 중 ≤ 상 ≤ ' + g.max + ')</span>';
  var r = function (a, b) { return a === b ? a + '점' : a + '~' + b + '점'; };
  return '상 ' + r(hi, g.max) + ' · 중 ' + (mid <= hi - 1 ? r(mid, Math.max(mid, hi - 1)) : '없음') +
         ' · 하 ' + (mid > 0 ? r(0, mid - 1) : '없음');
}

function avPaintFeedback() {
  var box = $('avFb');
  if (!box) return;
  avCollectFeedback();
  if (!AV.feedback) AV.feedback = {};
  var groups = avGroups();
  var html = '<div class="card">' +
    '<div class="card-head"><h2>문제별 피드백</h2><span class="opt">선택</span></div>' +
    '<div class="card-sub">확정 점수의 합에 따라 상·중·하 문구가 <b>학생 결과 PDF</b>에 들어갑니다. 문제의 모든 문항을 확정해야 나옵니다. ' +
      '문구를 비워 두면 그 문제는 피드백 없이 점수만 나옵니다.</div>';
  groups.forEach(function (g) {
    var f = AV.feedback[g.key] || {};
    var k = esc(g.key);
    var num = function (fld, ph) {
      return '<input type="number" data-fbk="' + k + '" data-fbf="' + fld + '" min="0" max="' + g.max + '" step="0.5" ' +
             'value="' + esc(f[fld] === undefined || f[fld] === null ? '' : f[fld]) + '" placeholder="' + ph + '" style="width:90px">';
    };
    var txt = function (lv) {
      return '<div class="field"><label>' + lv + '</label><textarea data-fbk="' + k + '" data-fbf="' + lv + '" style="min-height:64px">' +
             esc(f[lv] || '') + '</textarea></div>';
    };
    html += '<div class="panel mt"><header>' + esc(g.label) +
        ' <span class="muted small" style="font-weight:500">(' + g.nos.join('·') + '번 문항 · ' + g.max + '점)</span></header><div class="body">' +
      '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:8px">' +
        '<span class="small">상: ' + num('상기준', g.max) + '점 이상</span>' +
        '<span class="small">중: ' + num('중기준', Math.ceil(g.max / 2)) + '점 이상</span>' +
        '<span class="small" id="fbr-' + k + '">' + avFbRangeText(g, f) + '</span>' +
      '</div>' + txt('상') + txt('중') + txt('하') +
    '</div></div>';
  });
  html += '</div>';
  box.innerHTML = html;
  Array.prototype.forEach.call(box.querySelectorAll('input[data-fbk]'), function (el) {
    el.addEventListener('input', function () {
      avCollectFeedback();
      var k = el.getAttribute('data-fbk');
      var g = groups.filter(function (x) { return x.key === k; })[0];
      var span = document.getElementById('fbr-' + k);
      if (g && span) span.innerHTML = avFbRangeText(g, AV.feedback[k] || {});
    });
  });
}

function avSaveEvaluation() {
  avCollectItems();

  var targets = [];
  Array.prototype.forEach.call(document.querySelectorAll('.avCls'), function (c) { if (c.checked) targets.push(c.value); });
  if (!targets.length) { toast('대상 학급을 하나 이상 선택하세요.', true); return; }

  var chk = avCheckItems();
  if (chk.errors.length) {
    modal('저장하기 전에 고쳐 주세요',
      '<div class="notice bad" style="white-space:pre-wrap">' + esc(chk.errors.join('\n')) + '</div>' +
      (chk.warnings.length ? '<div class="notice warn" style="white-space:pre-wrap">' + esc(chk.warnings.join('\n')) + '</div>' : ''),
      [{ label: '확인', kind: 'primary', onClick: closeModal }]);
    return;
  }
  if (chk.warnings.length) {
    modal('확인해 볼 점이 있습니다',
      '<p class="small mb">공정하고 일관된 채점을 위해 다듬으면 좋은 부분입니다. 그대로 저장할 수도 있습니다.</p>' +
      '<div class="notice warn" style="white-space:pre-wrap">' + esc(chk.warnings.join('\n')) + '</div>',
      [
        { label: '고치러 가기', onClick: closeModal },
        { label: '그대로 저장', kind: 'primary', onClick: function () { closeModal(); avDoSave(targets); } }
      ]);
    return;
  }
  avDoSave(targets);
}

function avDoSave(targets) {
  var items = AV.items.map(function (q) {
    return {
      문항ID: q.문항ID || '',
      유형: q.유형,
      배점: q.배점,
      문항지문: q.문항지문,
      문항: q.문항,
      예시답안: q.예시답안,
      글자수제한: q.글자수제한,
      인정표현: q.인정표현,
      맞춤법반영: q.맞춤법반영,
      근거범위: q.근거범위 || '',
      채점유의사항: q.채점유의사항 || '',
      교사채점: q.교사채점 === '예' ? '예' : '아니오',
      문제: String(q.문제 || '').trim(),
      루브릭: (q.루브릭 || []).filter(function (r) {
        return String(r.평가요소).trim() && String(r.수준).trim();
      })
    };
  });

  var payload = {
    평가ID: AV.evalId || '',
    교과ID: val('avSubj'),
    평가명: val('avName'),
    지문제목: val('avPassTitle'),
    지문: val('avPass'),
    AI지문방식: val('avPMode') || '전체',
    AI지문요약: val('avPassSum'),
    대상학급: targets,
    공개여부: val('avOpenVal'),
    문항: items,
    피드백: avFeedbackList()
  };

  busy(true);
  call('adminSaveEvaluation', S.token, payload)
    .then(function () { busy(false); toast('저장했습니다.'); avEvalList(); })
    .catch(function (err) { busy(false); toast(errMsg(err), true); });
}

/* ----------------------------------------------------------
 * 교과 관리
 * -------------------------------------------------------- */
function avSubjects() {
  loadView('av:subjects', 'adminGetSubjects', [S.token], avPaintSubjects);
}

function avPaintSubjects(list) {
  var html =
        '<div class="card">' +
          '<div class="card-head"><h2>교과 등록</h2></div>' +
          '<div class="row">' +
            '<div class="field"><label>교과명</label><input type="text" id="subjName" placeholder="예) 국어"></div>' +
            '<div class="field" style="flex:0 0 auto"><label>&nbsp;</label><button class="primary" id="subjAdd">추가</button></div>' +
          '</div>' +
        '</div>' +
        '<div class="card"><div class="card-head"><h2>교과 목록</h2><div class="spacer"></div>' +
          '<span class="badge">' + list.length + '개</span></div>';

      if (!list.length) {
        html += '<div class="empty">등록된 교과가 없습니다.</div>';
      } else {
        html += '<div class="table-scroll"><table><tbody>';
        list.forEach(function (r) {
          html += '<tr><td><b>' + esc(r.교과명) + '</b>' +
                    (String(r.채점지침 || '').trim() ? ' <span class="badge info">채점 지침 있음</span>' : '') + '</td>' +
                  '<td class="nowrap" style="text-align:right">' +
                    '<button class="sm" data-sguide="' + esc(r.교과ID) + '">채점 지침</button>' +
                    '<button class="ghost sm" data-sed="' + esc(r.교과ID) + '" data-nm="' + esc(r.교과명) + '">이름 변경</button>' +
                    '<button class="ghost sm" data-sdel="' + esc(r.교과ID) + '" data-nm="' + esc(r.교과명) + '">삭제</button>' +
                  '</td></tr>';
        });
        html += '</tbody></table></div>';
      }
      html += '</div>';
      avBody(html);

      on('subjAdd', 'click', function () {
        busy(true);
        call('adminAddSubject', S.token, val('subjName'))
          .then(function () { busy(false); toast('추가했습니다.'); avSubjects(); })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      Array.prototype.forEach.call(document.querySelectorAll('[data-sguide]'), function (el) {
        el.addEventListener('click', function () {
          var r = list.filter(function (x) { return x.교과ID === el.getAttribute('data-sguide'); })[0];
          modal(r.교과명 + ' 채점 지침',
            '<p class="small muted">이 교과의 <b>모든 평가</b>를 AI가 채점할 때 함께 보냅니다. 문항의 채점 기준·채점 유의사항과 다르면 문항 쪽이 우선합니다. ' +
              '한 줄에 하나씩, 짧고 분명하게 쓰세요. 비우면 지침 없이 채점합니다.</p>' +
            '<textarea id="sgText" style="min-height:260px" placeholder="예) 질문이 요구하는 원인 → 결과 방향으로 설명했는지 본다.">' + esc(r.채점지침 || '') + '</textarea>' +
            '<div class="hint" id="sgCnt"></div>',
            [{ label: '취소', onClick: closeModal },
             { label: '저장', kind: 'primary', onClick: function () {
               busy(true);
               call('adminSetSubjectGuide', S.token, r.교과ID, val('sgText'))
                 .then(function () { busy(false); closeModal(); toast(r.교과명 + ' 채점 지침을 저장했습니다. 다음 채점부터 적용됩니다.'); avSubjects(); })
                 .catch(function (e) { busy(false); toast(errMsg(e), true); });
             } }]);
          var cnt = function () { $('sgCnt').textContent = val('sgText').length + ' / 4000자'; };
          $('sgText').addEventListener('input', cnt); cnt();
        });
      });

      Array.prototype.forEach.call(document.querySelectorAll('[data-sed]'), function (el) {
        el.addEventListener('click', function () {
          modal('교과 이름 변경',
            '<div class="field"><input type="text" id="sedName" value="' + esc(el.getAttribute('data-nm')) + '"></div>',
            [
              { label: '취소', onClick: closeModal },
              { label: '저장', kind: 'primary', onClick: function () {
                busy(true);
                call('adminRenameSubject', S.token, el.getAttribute('data-sed'), val('sedName'))
                  .then(function () { busy(false); closeModal(); avSubjects(); })
                  .catch(function (e) { busy(false); toast(errMsg(e), true); });
              } }
            ]);
        });
      });

      Array.prototype.forEach.call(document.querySelectorAll('[data-sdel]'), function (el) {
        el.addEventListener('click', function () {
          busy(true);
          call('adminDeleteSubject', S.token, el.getAttribute('data-sdel'))
            .then(function () { busy(false); toast('삭제했습니다.'); avSubjects(); })
            .catch(function (e) { busy(false); toast(errMsg(e), true); });
    });
  });
}

/* ----------------------------------------------------------
 * 교사 관리
 * -------------------------------------------------------- */
function avTeachers() {
  loadView('av:teachers', 'adminGetTeachers', [S.token], avPaintTeachers);
}

function avPaintTeachers(d) {
  var opt = '<option value="">학급 선택</option>';
      d.classes.forEach(function (c) { opt += '<option value="' + esc(c) + '">' + esc(c) + '</option>'; });
      opt += '<option value="' + esc(d.noHomeroom) + '">' + esc(d.noHomeroom) + '</option>';

      var html =
        '<div class="card">' +
          '<div class="card-head"><h2>교사 등록</h2></div>' +
          '<div class="row">' +
            '<div class="field"><label>학급</label><select id="thCls">' + opt + '</select></div>' +
            '<div class="field"><label>이름</label><input type="text" id="thName"></div>' +
            '<div class="field" style="flex:2"><label>Google 계정 이메일</label><input type="email" id="thEmail" autocapitalize="off" spellcheck="false" placeholder="예) teacher@gmail.com"></div>' +
            '<div class="field" style="flex:0 0 auto"><label>&nbsp;</label><button class="primary" id="thAdd">추가</button></div>' +
          '</div>' +
          '<div class="hint">한 학급에는 담임 한 명만 등록할 수 있습니다. 담임이 아닌 선생님은 ' + esc(d.noHomeroom) + '으로 등록하세요. ' +
            '선생님은 등록한 Google 계정으로 로그인합니다. 비밀번호는 따로 없습니다.</div>' +
        '</div>' +

        '<div class="card"><div class="card-head"><h2>교사 목록</h2><div class="spacer"></div>' +
          '<span class="badge">' + d.list.length + '명</span></div>' +
          '<div class="table-scroll"><table><thead><tr>' +
            '<th>학급</th><th>이름</th><th>Google 이메일</th><th>권한</th><th></th></tr></thead><tbody>';

      d.list.forEach(function (r) {
        var roleBadge = r.권한 === '최고관리자' ? '<span class="badge bad">최고관리자</span>'
                      : r.권한 === '관리자' ? '<span class="badge info">관리자</span>'
                      : '<span class="badge">교사</span>';
        html += '<tr>' +
          '<td>' + esc(r.학급) + '</td>' +
          '<td><b>' + esc(r.이름) + '</b></td>' +
          '<td class="small">' + (r.이메일 ? esc(r.이메일) : '<span class="badge warn">이메일 필요</span>') + '</td>' +
          '<td>' + roleBadge + '</td>' +
          '<td class="nowrap" style="text-align:right">' +
            (d.isSuper && r.권한 !== '최고관리자'
              ? '<button class="ghost sm" data-role="' + esc(r.교사ID) + '" data-to="' + (r.권한 === '관리자' ? '교사' : '관리자') + '">' +
                (r.권한 === '관리자' ? '관리자 해제' : '관리자 부여') + '</button>'
              : '') +
            '<button class="ghost sm" data-ted="' + esc(r.교사ID) + '" data-c="' + esc(r.학급) + '" data-n="' + esc(r.이름) + '">수정</button>' +
            '<button class="ghost sm" data-tid="' + esc(r.교사ID) + '" data-i="' + esc(r.이메일 || '') + '" data-n="' + esc(r.이름) + '">이메일</button>' +
            (r.권한 === '최고관리자' ? '' : '<button class="ghost sm" data-tdel="' + esc(r.교사ID) + '" data-n="' + esc(r.이름) + '">삭제</button>') +
          '</td></tr>';
      });

      html += '</tbody></table></div></div>';
      if (!d.isSuper) {
        html += '<div class="notice info">관리자 권한 부여·회수는 최고관리자만 할 수 있습니다.</div>';
      }
      avBody(html);

      on('thAdd', 'click', function () {
        busy(true);
        call('adminAddTeacher', S.token, val('thCls'), val('thName'), val('thEmail'))
          .then(function () { busy(false); toast('등록했습니다. 선생님께 Google 계정으로 로그인하라고 알려 주세요.'); avTeachers(); })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      Array.prototype.forEach.call(document.querySelectorAll('[data-role]'), function (el) {
        el.addEventListener('click', function () {
          busy(true);
          call('adminSetRole', S.token, el.getAttribute('data-role'), el.getAttribute('data-to'))
            .then(function () { busy(false); toast('권한을 바꿨습니다.'); avTeachers(); })
            .catch(function (e) { busy(false); toast(errMsg(e), true); });
        });
      });

      Array.prototype.forEach.call(document.querySelectorAll('[data-ted]'), function (el) {
        el.addEventListener('click', function () {
          var cur = el.getAttribute('data-c');
          var o = '';
          d.classes.forEach(function (c) { o += '<option value="' + esc(c) + '"' + (c === cur ? ' selected' : '') + '>' + esc(c) + '</option>'; });
          o += '<option value="' + esc(d.noHomeroom) + '"' + (cur === d.noHomeroom ? ' selected' : '') + '>' + esc(d.noHomeroom) + '</option>';
          modal('교사 정보 수정',
            '<div class="field"><label>학급</label><select id="tedCls">' + o + '</select></div>' +
            '<div class="field"><label>이름</label><input type="text" id="tedName" value="' + esc(el.getAttribute('data-n')) + '"></div>',
            [
              { label: '취소', onClick: closeModal },
              { label: '저장', kind: 'primary', onClick: function () {
                busy(true);
                call('adminUpdateTeacher', S.token, el.getAttribute('data-ted'), val('tedCls'), val('tedName'))
                  .then(function () { busy(false); closeModal(); avTeachers(); })
                  .catch(function (e) { busy(false); toast(errMsg(e), true); });
              } }
            ]);
        });
      });

      Array.prototype.forEach.call(document.querySelectorAll('[data-tid]'), function (el) {
        el.addEventListener('click', function () {
          modal(el.getAttribute('data-n') + ' Google 이메일',
            '<div class="field"><label>Google 계정 이메일</label><input type="email" id="tidNew" autocapitalize="off" spellcheck="false" value="' +
              esc(el.getAttribute('data-i')) + '"></div>' +
            '<div class="hint">선생님이 로그인할 Google 계정입니다. 바꾸면 예전 계정으로는 들어올 수 없습니다.</div>',
            [
              { label: '취소', onClick: closeModal },
              { label: '저장', kind: 'primary', onClick: function () {
                busy(true);
                call('adminSetTeacherEmail', S.token, el.getAttribute('data-tid'), val('tidNew'))
                  .then(function () { busy(false); closeModal(); toast('이메일을 저장했습니다.'); avTeachers(); })
                  .catch(function (e) { busy(false); toast(errMsg(e), true); });
              } }
            ]);
        });
      });

      Array.prototype.forEach.call(document.querySelectorAll('[data-tdel]'), function (el) {
        el.addEventListener('click', function () {
          modal('삭제할까요?', '<p class="small"><b>' + esc(el.getAttribute('data-n')) + '</b> 선생님 계정을 지웁니다.</p>',
            [
              { label: '취소', onClick: closeModal },
              { label: '삭제', kind: 'danger', onClick: function () {
                busy(true);
                call('adminDeleteTeacher', S.token, el.getAttribute('data-tdel'))
                  .then(function () { busy(false); closeModal(); toast('삭제했습니다.'); avTeachers(); })
                  .catch(function (e) { busy(false); closeModal(); toast(errMsg(e), true); });
              } }
            ]);
    });
  });
}

/** 가져오기 결과 */
function showImportReport(rep) {
  var rows = (rep.교사 || []).map(function (t) {
    return '<tr><td>' + esc(t.학급) + '</td><td><b>' + esc(t.이름) + '</b></td><td>' +
      (t.오류 ? '<span class="badge bad">' + esc(t.오류) + '</span>' : esc(t.권한)) + '</td></tr>';
  }).join('');
  modal('가져오기를 마쳤습니다',
    '<p class="small">교과 ' + rep.교과 + ' · 평가 ' + rep.평가 + ' · 문항 ' + rep.문항 + ' · 루브릭 ' + rep.루브릭 +
    ' · 답안 ' + rep.답안 + '건, 학생 ' + rep.학생 + '명' + (rep.학생건너뜀 ? ' (건너뜀 ' + rep.학생건너뜀 + '명)' : '') + '</p>' +
    (rows
      ? '<div class="notice warn mt">새로 옮긴 선생님입니다. [교사 관리]에서 선생님마다 <b>Google 이메일</b>을 넣어야 로그인할 수 있습니다.</div>' +
        '<div class="table-scroll"><table><thead><tr><th>학급</th><th>이름</th><th>권한</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
      : '<p class="small muted mt">새로 옮긴 선생님 계정은 없습니다.</p>'),
    [{ label: '확인', kind: 'primary', onClick: function () { closeModal(); dropViewCache(); } }]);
}

/* ----------------------------------------------------------
 * 설정
 * -------------------------------------------------------- */
function avSettings() {
  busy(true);
  call('adminGetSettings', S.token)
    .then(function (d) {
      busy(false);
      var html =
        '<div class="card">' +
          '<div class="card-head"><h2>Gemini 연결</h2><div class="spacer"></div>' +
            (d.apiKeySet
              ? '<span class="badge ' + (d.apiKeyNewFormat ? 'warn' : 'ok') + '">키 ' + esc(d.apiKeyHead) + '… ' +
                esc(d.apiKeyTail) + ' (' + d.apiKeyLength + '자)</span>' +
                '<span class="badge">인증 ' + esc(d.authMode) + '</span>'
              : '<span class="badge bad">키 없음</span>') +
          '</div>' +
          (d.apiKeyNewFormat
            ? '<div class="notice warn">등록된 키가 <b>AQ.</b> 로 시작하는 새 형식입니다. ' +
              'AI Studio가 최근 발급하는 Auth 키인데, 서버가 쓰는 REST 엔드포인트에서 거부되는 사례가 있습니다.<br>' +
              '두 가지 인증 방식을 자동으로 번갈아 시도하지만, 그래도 실패하면 ' +
              'Google Cloud 콘솔 → API 및 서비스 → 사용자 인증 정보에서 <b>AIzaSy…</b> 형식 키를 새로 만들어 등록하세요.</div>'
            : '') +
          '<div class="field"><label>API 키</label>' +
            '<input type="text" id="setKey" autocomplete="off" spellcheck="false" placeholder="' +
              (d.apiKeySet ? '바꿀 때만 새 키를 입력하세요' : 'AIza… 로 시작하는 키를 붙여넣으세요') + '">' +
            '<div class="hint">붙여넣은 뒤 반드시 <b>[저장]</b> 또는 <b>[저장 후 연결 테스트]</b>를 누르세요. 입력만 해서는 서버에 저장되지 않습니다.</div></div>' +
          '<div class="field"><label>모델</label>' +
            '<div class="row" style="align-items:flex-start">' +
              '<input type="text" id="setModel" value="' + esc(d.model) + '" spellcheck="false">' +
              '<div style="flex:0 0 auto"><button id="setModels">사용 가능한 모델 불러오기</button></div>' +
            '</div>' +
            '<div id="modelList" class="mt"></div>' +
            '<div class="hint">기본값: ' + esc(d.defaultModel) + ' — 모델 이름은 추측하지 말고 위 버튼으로 계정에서 직접 받아오세요.</div>' +
          '</div>' +
          '<div class="field"><label>보조 모델 (선택)</label>' +
            '<input type="text" id="setFallback" value="' + esc(d.fallbackModel || '') + '" spellcheck="false" placeholder="예) gemini-3.6-flash">' +
            '<div class="hint">주 모델이 붐비거나(503) 한도에 걸리면(429) 이 모델로 자동으로 넘어갑니다. ' +
            '실제로 어느 모델이 매겼는지는 교사 채점 화면의 모델 표시에 남습니다. 비워 두면 넘어가지 않습니다.</div>' +
          '</div>' +
          '<div class="btn-row">' +
            '<button class="primary" id="setSaveTest">저장 후 연결 테스트</button>' +
            '<button id="setSave">저장만</button>' +
            '<button id="setTest">저장된 키로 테스트</button>' +
            '<button id="setPending">모든 반 밀린 채점 처리</button>' +
            '<button id="setDiag">진단 정보</button>' +
          '</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-head"><h2>채점 방식</h2></div>' +
          '<div class="card-sub">같은 반 학생 여러 명을 한 번에 채점하면 지문·루브릭을 묶음마다 한 번만 보내 토큰이 크게 줍니다.</div>' +
          '<label class="check"><input type="checkbox" id="grAuto"' + (d.grading.autoEval ? ' checked' : '') + '> ' +
            '학생이 제출하면 바로 AI 채점 <span class="muted small">(끄면 선생님이 [우리 반 일괄 채점]으로 묶어서 채점)</span></label>' +
          '<label class="check"><input type="checkbox" id="grSummary"' + (d.grading.summary ? ' checked' : '') + '> ' +
            '문항마다 한 문장 총평 쓰기 <span class="muted small">(끄면 출력 토큰이 더 줄어듭니다)</span></label>' +
          '<label class="check"><input type="checkbox" id="grThink"' + (d.grading.thinking ? ' checked' : '') + '> ' +
            '깊게 생각하고 채점하기 <span class="muted small">(기본 끔. 켜면 AI가 채점 전에 더 오래 따져 봅니다. 정확도는 오르지만 시간과 비용이 늘어납니다)</span></label>' +
          '<div class="row mt" style="align-items:flex-end">' +
            '<div class="field" style="max-width:180px;margin-bottom:0"><label>일괄 채점 묶음 크기</label>' +
              '<input type="number" id="grSize" min="1" max="10" step="1" value="' + esc(d.grading.batchSize) + '"></div>' +
            '<div style="flex:0 0 auto"><button class="primary" id="grSave">채점 방식 저장</button></div>' +
          '</div>' +
          '<div class="hint">묶음 크기는 5명을 권합니다. 너무 크면 응답이 잘리거나 학생이 빠질 수 있고, 학생끼리 비교하는 판단이 섞이기 쉽습니다.</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-head"><h2>버전</h2><div class="spacer"></div>' +
            (S.opts && S.opts.app ? '<span class="badge info">v' + esc(S.opts.app.버전) + '</span>' : '') + '</div>' +
          '<div class="card-sub">' + (S.opts && S.opts.app ? '만든이 ' + esc(S.opts.app.만든이) + ' · ' : '') +
            '코드가 조금 바뀌면 +0.01, 구조나 시스템이 바뀌면 +0.1</div>' +
          '<button class="sm" id="setVersions">변경 기록 보기</button>' +
        '</div>' +

        (S.isSuper
          ? '<div class="card">' +
              '<div class="card-head"><h2>기존 자료 가져오기</h2></div>' +
              '<div class="card-sub">앱스스크립트 시절 스프레드시트에서 내보낸 <b>서논술형_내보내기.json</b> 파일을 고르세요. ' +
                '교과·평가·문항·루브릭·답안(AI 평가, 확정 점수, 교사 의견 포함)이 그대로 옮겨집니다. ' +
                '여러 번 가져와도 같은 자료가 겹쳐 생기지 않습니다.</div>' +
              '<div class="notice warn">학생 비밀번호는 모두 <b>학년반번호</b>(예: 6-3 1번 → 6301)로 시작합니다. ' +
                '선생님은 이름·학급·권한만 옮겨지니, 가져온 뒤 [교사 관리]에서 선생님마다 Google 이메일을 넣어 주세요.</div>' +
              '<div class="row" style="align-items:center">' +
                '<input type="file" id="impFile" accept=".json,application/json">' +
                '<div style="flex:0 0 auto"><button class="primary" id="impGo">가져오기</button></div>' +
              '</div>' +
            '</div>'
          : '');

      avBody(html);

      function showTestResult(r) {
        if (r.ok) { toast('연결 정상 (' + r.model + ')'); return; }
        modal('연결 실패',
          '<div class="prose small">' + esc(r.message) + '</div>' +
          '<div class="hint mt">키는 맞는데 실패한다면 모델 이름을 확인해 보세요. ' +
          '없는 모델이면 404, 한도를 넘었으면 429가 함께 표시됩니다.</div>',
          [{ label: '확인', kind: 'primary', onClick: closeModal }]);
      }

      on('setSave', 'click', function () {
        busy(true);
        call('adminSaveSettings', S.token, val('setKey'), val('setModel'), val('setFallback'))
          .then(function (r) {
            busy(false);
            toast(r.apiKeySet ? '저장했습니다. 키 ' + r.apiKeyTail + ' (' + r.apiKeyLength + '자)' : '저장했습니다.');
            avSettings();
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      // 새 서버 함수에 기대지 않고, 이미 있던 두 함수를 차례로 부른다
      on('setSaveTest', 'click', function () {
        if (!val('setKey') && !d.apiKeySet) { toast('먼저 API 키를 입력하세요.', true); return; }
        busy(true);
        call('adminSaveSettings', S.token, val('setKey'), val('setModel'), val('setFallback'))
          .then(function (saved) {
            if (!saved.apiKeySet) throw new Error('키가 저장되지 않았습니다. 입력란을 다시 확인해 주세요.');
            toast('저장됨 ' + saved.apiKeyTail + ' (' + saved.apiKeyLength + '자) — 테스트 중');
            return call('adminTestGemini', S.token);
          })
          .then(function (r) { busy(false); showTestResult(r); avSettings(); })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      on('setTest', 'click', function () {
        if (!d.apiKeySet) {
          toast('저장된 키가 없습니다. 키를 입력하고 [저장 후 연결 테스트]를 누르세요.', true);
          return;
        }
        busy(true);
        call('adminTestGemini', S.token)
          .then(function (r) { busy(false); showTestResult(r); })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      on('setModels', 'click', function () {
        if (!d.apiKeySet && !val('setKey')) { toast('먼저 API 키를 등록하세요.', true); return; }
        busy(true);
        var pre = val('setKey')
          ? call('adminSaveSettings', S.token, val('setKey'), '')
          : Promise.resolve(null);

        pre.then(function () { return call('adminListModels', S.token); })
          .then(function (r) {
            busy(false);
            var box = $('modelList');
            if (!r.ok) {
              box.innerHTML = '<div class="notice bad"><b>모델 목록을 받지 못했습니다.</b><br>' +
                '<span class="small">' + esc(r.message || '') + '</span>' +
                (r.hint ? '<div class="small mt">' + esc(r.hint) + '</div>' : '') + '</div>';
              return;
            }
            if (!r.models.length) {
              box.innerHTML = '<div class="notice warn">이 키로 쓸 수 있는 생성 모델이 없습니다. ' +
                '프로젝트에서 Generative Language API 사용 설정을 확인하세요.</div>';
              return;
            }
            var opts = r.models.map(function (m) {
              return '<option value="' + esc(m.name) + '"' + (m.name === d.model ? ' selected' : '') + '>' +
                     esc(m.name) + (m.displayName ? ' — ' + esc(m.displayName) : '') + '</option>';
            }).join('');
            box.innerHTML =
              '<div class="notice info"><b>키 정상.</b> 인증 방식 <b>' + esc(r.authMode) + '</b>로 ' +
              r.models.length + '개 모델을 확인했습니다. 쓸 모델을 고르세요.</div>' +
              '<div class="row">' +
                '<select id="modelPick">' + opts + '</select>' +
                '<div style="flex:0 0 auto"><button class="primary" id="modelUse">이 모델로 설정</button></div>' +
              '</div>';

            on('modelUse', 'click', function () {
              busy(true);
              call('adminSaveSettings', S.token, '', val('modelPick'))
                .then(function () { busy(false); toast('모델을 ' + val('modelPick') + ' 로 설정했습니다.'); avSettings(); })
                .catch(function (e) { busy(false); toast(errMsg(e), true); });
            });
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      on('setDiag', 'click', function () {
        // 먼저 브라우저가 서버에서 어떤 함수를 볼 수 있는지 확인한다
        var expect = ['adminGetSettings', 'adminSaveSettings', 'adminTestGemini',
                      'adminDiagnostics', 'adminListModels', 'repairSheets',
                      'adminGetAnswerOverview', 'adminResetAnswers',
                      'adminSaveGradingSettings', 'teacherRunClassBatch',
                      'teacherSaveNote', 'adminGetAiReview', 'adminGetVersionInfo', 'teacherExportPdf',
                      'teacherResetAnswers'];
        var fnRows = expect.map(function (f) {
          var ok = hasServerFn(f);
          return '<tr><td class="muted nowrap">' + esc(f) + '</td><td>' +
                 (ok ? '<span class="badge ok">있음</span>' : '<span class="badge bad">없음</span>') + '</td></tr>';
        }).join('');
        var fnTable = '<div class="small muted mb" style="font-weight:600">서버에서 보이는 함수</div>' +
                      '<div class="table-scroll"><table><tbody>' + fnRows + '</tbody></table></div>';

        if (!hasServerFn('adminDiagnostics')) {
          modal('진단 정보', fnTable +
            '<div class="notice bad mt">서버가 최신이 아닙니다. GitHub Actions 배포가 끝났는지 확인하세요.</div>',
            [{ label: '확인', kind: 'primary', onClick: closeModal }]);
          return;
        }

        busy(true);
        call('adminDiagnostics', S.token)
          .then(function (r) {
            busy(false);
            var rows = Object.keys(r).map(function (k) {
              return '<tr><td class="muted nowrap">' + esc(k) + '</td><td><b>' + esc(r[k]) + '</b></td></tr>';
            }).join('');
            modal('진단 정보',
              '<div class="small muted mb" style="font-weight:600">서버 상태</div>' +
              '<div class="table-scroll"><table><tbody>' + rows + '</tbody></table></div>' +
              '<div class="divider"></div>' + fnTable,
              [{ label: '확인', kind: 'primary', onClick: closeModal }]);
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      on('setPending', 'click', function () {
        busy(true);
        call('adminRunPending', S.token)
          .then(function (r) {
            busy(false);
            toast(r.processed + '명을 채점했습니다.' +
              (r.failed ? ' 실패 문항 ' + r.failed + '개.' : '') +
              (r.remaining ? ' ' + r.remaining + '명 남음 — 다시 눌러 주세요.' : ''), !!(r.failed || r.remaining));
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      on('setVersions', 'click', function () {
        busy(true);
        call('adminGetVersionInfo', S.token)
          .then(function (v) {
            busy(false);
            var rows = v.changelog.map(function (c) {
              return '<tr><td class="nowrap"><b>v' + esc(c.버전) + '</b></td>' +
                '<td><span class="badge ' + (c.구분 === '구조' ? 'info' : '') + '">' + esc(c.구분) + '</span></td>' +
                '<td class="small">' + esc(c.내용) +
                  (c.날짜 ? '<div class="hint">' + esc(c.날짜) + '</div>' : '') + '</td></tr>';
            }).join('');
            modal(v.app.이름 + ' 변경 기록',
              '<div class="small muted mb">만든이 ' + esc(v.app.만든이) + ' · 현재 v' + esc(v.app.버전) + '</div>' +
              '<div class="table-scroll"><table><tbody>' + rows + '</tbody></table></div>',
              [{ label: '확인', kind: 'primary', onClick: closeModal }]);
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      on('grSave', 'click', function () {
        busy(true);
        call('adminSaveGradingSettings', S.token, $('grAuto').checked, val('grSize'), $('grSummary').checked, $('grThink').checked)
          .then(function (r) {
            busy(false);
            var g = r.grading;
            toast('저장했습니다. 자동 채점 ' + (g.autoEval ? '켬' : '끔') + ' · ' + g.batchSize + '명씩 · 총평 ' + (g.summary ? '켬' : '끔') + ' · 깊게 생각 ' + (g.thinking ? '켬' : '끔'));
          })
          .catch(function (e) { busy(false); toast(errMsg(e), true); });
      });

      on('impGo', 'click', function () {
        var f = $('impFile') && $('impFile').files[0];
        if (!f) { toast('내보내기 파일(.json)을 고르세요.', true); return; }
        var reader = new FileReader();
        reader.onload = function () {
          var data;
          try { data = JSON.parse(reader.result); } catch (e) { toast('JSON 파일을 읽지 못했습니다.', true); return; }
          if (data && data.자료) data = data.자료;
          modal('기존 자료를 가져올까요?',
            '<p class="small">교과 ' + (data.교과 || []).length + ', 평가 ' + (data.평가 || []).length +
            ', 문항 ' + (data.문항 || []).length + ', 답안 ' + (data.답안 || []).length + '건, 학생 ' + (data.학생 || []).length +
            '명, 교사 ' + (data.교사 || []).length + '명입니다. 학생이 많으면 몇 분 걸립니다.</p>',
            [
              { label: '취소', onClick: closeModal },
              { label: '가져오기', kind: 'primary', onClick: function () {
                closeModal();
                busy(true);
                toast('가져오는 중입니다. 화면을 닫지 마세요…');
                call('importLegacy', data)
                  .then(function (r) { busy(false); showImportReport(r.report); })
                  .catch(function (e) { busy(false); toast(errMsg(e), true); });
              } }
            ]);
        };
        reader.readAsText(f, 'utf-8');
      });
    })
    .catch(function (e) { busy(false); toast(errMsg(e), true); });
}
