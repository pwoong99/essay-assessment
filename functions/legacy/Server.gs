/************************************************************
 * 서·논술형 평가 보조 시스템 — Server.gs
 * 만든이: 푸르이든   버전: 아래 APP_INFO 참고
 *
 * 서버 코드 전체가 이 파일에 있습니다.
 * AI 호출만 Gemini.gs 로 분리되어 있습니다.
 *
 * ▶ 설치
 *   1) 아래 SETUP_CONFIG 값을 고친다
 *   2) setup() 을 한 번 실행한다
 *   3) 관리자 화면 설정에서 Gemini API 키를 등록한다
 *   4) 웹앱으로 배포한다 (실행: 나 / 액세스: 모든 사용자)
 *   5) installRetryTrigger() 를 한 번 실행한다 (권장)
 ************************************************************/


/* ============================================================
 * 만든이 · 버전
 *   코드가 조금 바뀌면 +0.01, 구조나 시스템이 바뀌면 +0.1
 *   새 버전을 만들 때 APP_INFO.버전 을 올리고 CHANGELOG 맨 위에 한 줄 추가한다.
 * ========================================================== */

var APP_INFO = {
  이름: '서·논술형 평가 보조 시스템',
  만든이: '푸르이든',
  버전: '2.66'
};

/** 변경 기록 (최신이 위). 날짜를 모르는 예전 기록은 비워 둔다. */
var CHANGELOG = [
  { 버전: '2.66', 날짜: '2026-12-11', 구분: '구조', 내용: '교과 채점 지침(교과 관리에서 교과마다 입력, 그 교과의 모든 채점에 반영) · 새 기준으로 다시 채점(확정 점수·의견은 두고 AI 판정만 새로, 바꾸기 전/후 일치 수 비교) · 확정과 다른 AI 점수 표시' },
  { 버전: '2.56', 날짜: '2026-12-10', 구분: '구조', 내용: '손글씨 읽기 개선(칸 밖 글씨 인정 규칙, 문항 자료·채점 요소·예시 답안 맥락 제공과 맞춰 읽기 금지, 칸 밖에서 넣은 글·뺀 글 따로 표시, 고해상도) · 채점 개선(학생 답의 뜻을 먼저 쓰고 판단, 핵심어만으로 인정 금지 규칙, 확인 필요 표시) · 설정에 깊게 생각하고 채점하기(기본 끔)' },
  { 버전: '2.46', 날짜: '2026-12-10', 구분: '수정', 내용: '다른 학생으로 넘어가면 첫 문항부터 보이게 함' },
  { 버전: '2.45', 날짜: '2026-12-10', 구분: '수정', 내용: '교사·관리자 화면을 촘촘하게(글자·여백 축소), 학급 보기를 상단 바로 이동, 채점 상세 머리·감점 사유 칸 합침' },
  { 버전: '2.44', 날짜: '2026-12-10', 구분: '수정', 내용: '[저장하고 다음 문항]을 누르면 다음 문항의 맨 위가 보이게 화면 이동' },
  { 버전: '2.43', 날짜: '2026-12-10', 구분: '구조', 내용: '채점 상세 화면 새 구성 — 문항 탭(점수 표시), 채점 요소별 점수 조정과 AI가 그 점수를 준 까닭, 감점 사유 요약(결과 PDF 반영), AI와 판정 다름, 손글씨 인식·학생 직접 작성 표시, 위쪽 이전·다음 학생' },
  { 버전: '2.33', 날짜: '2026-12-10', 구분: '수정', 내용: '답안 채점 화면 맨 아래에 이전 학생·다음 학생 버튼(제출한 학생만 번호 순)' },
  { 버전: '2.32', 날짜: '2026-12-09', 구분: '수정', 내용: '결과 PDF에 문항별 점수 표시 — 확정 전 문항은 예상 점수(확정 전)로, 위쪽에 예상 합계 추가' },
  { 버전: '2.31', 날짜: '2026-12-08', 구분: '구조', 내용: '학기말 양식 반영 — 채점 유의사항, 교사 직접 채점 문항, 문제 묶음과 상·중·하 피드백(결과 PDF), PDF로 평가 만들기가 유의사항·예상 오답·피드백까지 읽기, 반 전체 답안지 한 번에 올리기(1명당 장 수로 나눠 AI가 학생 찾기)' },
  { 버전: '2.21', 날짜: '2026-12-08', 구분: '구조', 내용: '교사 대신 제출 — 종이 답안지 사진·PDF를 AI가 옮겨 적고 교사가 확인해 학생 이름으로 제출(비공개 평가도 가능, 다시 제출 지원)' },
  { 버전: '2.11', 날짜: '2026-12-08', 구분: '수정', 내용: '관리자(최고관리자 포함)가 교사 화면에서 학급을 골라 모든 반의 답안·점수를 보고 채점할 수 있게 함' },
  { 버전: '2.10', 날짜: '2026-12-08', 구분: '구조', 내용: 'PDF로 평가 만들기 — 시험지·답안지(채점 기준표) PDF를 AI가 읽어 출제 화면을 채움(확인할 점 표시, 확인 후 저장)' },
  { 버전: '2.00', 날짜: '2026-12-04', 구분: '구조', 내용: 'Firebase로 이전 — GitHub 저장소 관리·자동 배포, Firestore 저장(스프레드시트 대신), Cloud Functions 서버, 선생님·관리자는 Google 계정 로그인(관리자가 이메일로 등록), 학생 로그인은 이름까지 서버에서 확인, 기존 스프레드시트 자료 가져오기, PDF는 인쇄 창에서 저장' },
  { 버전: '1.72', 날짜: '2026-10-23', 구분: '수정', 내용: '교사 화면에서 우리 반 답안 초기화 — 학생 한 명, 이 평가의 우리 반 전체' },
  { 버전: '1.71', 날짜: '2026-10-23', 구분: '수정', 내용: '요소별 근거를 "인용 + 판정 까닭" 한 문장으로 쓰도록 채점 규칙 보강(인용만 쓰는 경우 방지), 선불 잔액 부족(402) 안내 추가' },
  { 버전: '1.70', 날짜: '2026-10-22', 구분: '구조', 내용: '관리자 [학생 관리] 탭 추가(1~12반 반별 관리), 학생 비밀번호 초기화(한 명·반 전체, 학년반번호 규칙 예: 6-3 1번 → 6301), 일괄 등록 기본 비밀번호도 같은 규칙으로' },
  { 버전: '1.67', 날짜: '2026-10-22', 구분: '수정', 내용: 'PDF에서 문항별 점수 줄을 빼고 맨 위 점수 합계만 표시' },
  { 버전: '1.66', 날짜: '2026-10-22', 구분: '수정', 내용: 'PDF에서 AI 관련 표시(모델·상태·AI 예상 점수·교사 의견) 빼고 "평가 결과"와 점수(7 / 10 형식)만 표시' },
  { 버전: '1.65', 날짜: '2026-10-22', 구분: '수정', 내용: '채점 결과 PDF 저장 — 학생 한 명, 우리 반 제출자 전체(학생마다 새 쪽)' },
  { 버전: '1.64', 날짜: '2026-10-22', 구분: '수정', 내용: 'AI용 자료 정리 칸 이름·안내 정리(학생에게 보이지 않음을 명시, 영상 문항 안내), 근거 인정 범위 지시문 다듬기' },
  { 버전: '1.63', 날짜: '2026-10-22', 구분: '수정', 내용: '선생님 로그인의 학급 목록에서 "비담임"을 "관리자"로 표시' },
  { 버전: '1.62', 날짜: '2026-10-22', 구분: '수정', 내용: '만든이·버전을 모든 화면 오른쪽 아래에 고정 표시' },
  { 버전: '1.61', 날짜: '2026-10-22', 구분: '수정', 내용: '만든이·버전 표시와 변경 기록 추가 (로그인 화면, 관리자 설정)' },
  { 버전: '1.60', 날짜: '2026-10-22', 구분: '구조', 내용: '문항별 근거 인정 범위 추가, 교사 채점 화면에 "AI와 판정이 다름" 표시·이유 기록, 관리자 [AI 점검] 화면(일치 정도·사례 모아 보기·개선 요청용 텍스트 복사). 문항·답안 시트에 열 추가' },
  { 버전: '1.50', 날짜: '2026-10-22', 구분: '구조', 내용: '반별 묶음 채점(기본 5명)과 [우리 반 일괄 채점] 버튼, 제출 즉시 자동 채점 기본 끔, 출제 항목 필수·선택 정리(예시 답안·글자 수 상한 필수, 배점=요소별 최고점 합), AI 지문 방식(전체·요약·없음), 수준으로 점수 계산, temperature 0' },
  { 버전: '1.41', 날짜: '2026-10-22', 구분: '수정', 내용: '관리자 [답안 관리] — 학생·학급·평가 전체 단위 답안 초기화' },
  { 버전: '1.40', 날짜: '', 구분: '구조', 내용: 'AI 호출을 문항마다 1회에서 학생 1명당 1회로 변경' },
  { 버전: '1.30', 날짜: '', 구분: '구조', 내용: '평가 구조를 다문항으로 전면 개편 (평가 1개 = 지문 + 문항 여러 개, 문항별 점수 확정)' },
  { 버전: '1.20', 날짜: '', 구분: '구조', 내용: '파일을 12개에서 5개로 통합 (Server.gs, Gemini.gs, Index.html, Styles.html, App.html)' },
  { 버전: '1.11', 날짜: '', 구분: '수정', 내용: '성능 개선 — 서버 시트 읽기 캐시, 날짜 포맷 경량화, 화면 캐시' },
  { 버전: '1.10', 날짜: '', 구분: '구조', 내용: 'Gemini API 연동 — 키 등록, 모델 선택, 인증 방식 자동 전환, 오류 안내' },
  { 버전: '1.00', 날짜: '', 구분: '구조', 내용: '첫 완성 — 관리자·교사·학생 3역할, 로그인, 평가 등록, 답안 제출, 점수 확정' }
];

/** 관리자 화면에서 버전 기록을 볼 때 */
function adminGetVersionInfo(token) {
  requireAdmin_(token);
  return { app: APP_INFO, changelog: CHANGELOG };
}

/* ============================================================
 * 공통 — 상수, 시트 접근, 서식 안전 규칙, 로그인·세션
 * ========================================================== */

/** 학급 목록 (6학년 1반 ~ 12반 + 비담임) */
var CLASS_LIST = ['6-1','6-2','6-3','6-4','6-5','6-6','6-7','6-8','6-9','6-10','6-11','6-12'];
var NO_HOMEROOM = '비담임';

/** 권한 */
var ROLE_TEACHER = '교사';
var ROLE_ADMIN = '관리자';
var ROLE_SUPER = '최고관리자';

/** 답안 상태 */
var ST_SUBMITTED = '제출완료';
var ST_AI_RUNNING = 'AI평가중';
var ST_AI_DONE = 'AI평가완료';
var ST_AI_FAIL = 'AI평가실패';
var ST_CONFIRMED = '확정';
var ST_TEACHER = '교사채점대기';   // AI가 채점하지 않는 문항(그리기 등) — 선생님이 직접 점수를 넣는다

/** 글자 수 상한 (시트 셀 한도 5만 자 대비) */
var MAX_ANSWER_LEN = 8000;
var MAX_AI_TEXT_LEN = 8000;

/** 문항별 글자 수 상한 기본값 (새 문항을 만들 때) */
var DEFAULT_ITEM_LIMIT = 300;

/** AI에 지문을 보내는 방식 */
var PASSAGE_FULL = '전체';
var PASSAGE_SUMMARY = '요약';
var PASSAGE_NONE = '없음';

/** 근거 인정 범위 (문항별, 선택) */
var EVIDENCE_PASSAGE_ONLY = '지문만';
var EVIDENCE_OPEN = '지문밖허용';

/** 채점 설정 기본값 */
var DEFAULT_BATCH_SIZE = 5;
var MAX_BATCH_SIZE = 10;

/** 채점 설정 (스크립트 속성에 저장) */
function getGradingSettings_() {
  var size = Number(PROP.getProperty('BATCH_SIZE'));
  if (!size || isNaN(size)) size = DEFAULT_BATCH_SIZE;
  size = Math.max(1, Math.min(MAX_BATCH_SIZE, Math.round(size)));
  return {
    autoEval: PROP.getProperty('AUTO_EVAL') === 'on',     // 기본: 끔
    batchSize: size,
    thinking: PROP.getProperty('AI_THINKING') === 'on',   // 기본: 끔 (모델 기본값대로)
    summary: PROP.getProperty('AI_SUMMARY') !== 'off'     // 기본: 켬 (한 문장)
  };
}

/**
 * 시트 스키마.
 * 각 열의 타입이 곧 시트 서식이 된다. ('text' → @, 'number' → 0.##, 'datetime' → 날짜시간)
 * 열 순서를 바꾸거나 지우면 checkSheetStructure_() 가 잡아낸다.
 * 새 열은 항상 맨 뒤에 붙인다. (기존 데이터가 밀리지 않도록)
 */
var SCHEMA = {
  '교사':   [['교사ID','text'],['학급','text'],['이름','text'],['비밀번호해시','text'],['권한','text'],['등록일','datetime']],
  '학생':   [['학생ID','text'],['학급','text'],['번호','text'],['이름','text'],['비밀번호해시','text'],['등록일','datetime']],
  '교과':   [['교과ID','text'],['교과명','text'],['등록일','datetime'],['채점지침','text']],
  '평가':   [['평가ID','text'],['교과ID','text'],['평가명','text'],['지문제목','text'],['지문','text'],['대상학급','text'],['공개여부','text'],['등록일','datetime'],
             ['AI지문방식','text'],['AI지문요약','text'],['피드백','text']],
  '문항':   [['문항ID','text'],['평가ID','text'],['순서','number'],['유형','text'],['배점','number'],['문항지문','text'],['문항','text'],['예시답안','text'],
             ['글자수제한','number'],['인정표현','text'],['맞춤법반영','text'],['근거범위','text'],
             ['채점유의사항','text'],['교사채점','text'],['문제','text']],
  '루브릭': [['루브릭ID','text'],['평가ID','text'],['문항ID','text'],['순서','number'],['평가요소','text'],['수준','text'],['기준내용','text'],['점수','number'],
             ['수준예시','text']],
  '답안':   [['답안ID','text'],['평가ID','text'],['문항ID','text'],['학급','text'],['번호','text'],['이름','text'],['답안','text'],['제출시각','datetime'],['상태','text'],['AI평가내용','text'],['AI요소별점수','text'],['AI예상점수','number'],['확정점수','number'],['확정시각','datetime'],['확정교사','text'],['AI모델','text'],
             ['판정다름','text'],['교사의견','text'],['의견시각','datetime'],
             ['AI요소상세','text'],['확정요소점수','text'],['감점사유','text'],['제출방식','text'],
             ['이전AI점수','text'],['AI재채점ID','text']],
  // 작성 중인 글. 학생 한 명당 한 행이고 제출하면 지운다. 교사에게 보이지 않는다.
  '임시저장': [['임시ID','text'],['평가ID','text'],['학급','text'],['번호','text'],['내용','text'],['저장시각','datetime']]
};

var PROP = PropertiesService.getScriptProperties();

/* ============================================================
 * 웹앱 진입점
 * ========================================================== */

function doGet(e) {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('서·논술형 평가 보조 시스템')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/* ============================================================
 * 스프레드시트 접근
 * ========================================================== */

function getSS_() {
  var id = PROP.getProperty('SPREADSHEET_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (err) { /* 아래로 */ }
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('스프레드시트를 찾을 수 없습니다. setup() 을 먼저 실행하세요.');
  return ss;
}

function getSheet_(name) {
  var sh = getSS_().getSheetByName(name);
  if (!sh) throw new Error('시트를 찾을 수 없습니다: ' + name + ' — 관리자 화면의 [시트 점검·복구]를 실행하세요.');
  return sh;
}

function headersOf_(name) {
  return SCHEMA[name].map(function (c) { return c[0]; });
}

function colIndex_(name, header) {
  var i = headersOf_(name).indexOf(header);
  if (i < 0) throw new Error('알 수 없는 열: ' + name + '.' + header);
  return i + 1; // 1-based
}

/* ============================================================
 * 시트 서식 안전 규칙
 * 0으로 시작하는 값, 6-1 같은 날짜로 바뀌는 값, = 로 시작하는 수식 오인 방지
 * ========================================================== */

function numberFormatFor_(type) {
  if (type === 'number') return '0.##';
  if (type === 'datetime') return 'yyyy-mm-dd hh:mm:ss';
  return '@'; // 일반 텍스트
}

/** 시트 전체 열에 서식을 다시 적용한다. (설치 시 + 점검·복구 시) */
function applyColumnFormats_(sh, name) {
  var cols = SCHEMA[name];
  var maxRows = Math.max(sh.getMaxRows(), 1000);
  if (sh.getMaxRows() < maxRows) sh.insertRowsAfter(sh.getMaxRows(), maxRows - sh.getMaxRows());
  for (var i = 0; i < cols.length; i++) {
    var rng = sh.getRange(2, i + 1, maxRows - 1, 1);
    rng.setNumberFormat(numberFormatFor_(cols[i][1]));
  }
  // 머리글 행은 항상 텍스트
  sh.getRange(1, 1, 1, cols.length).setNumberFormat('@');
}

/**
 * 한 행을 쓰기 전에 그 행의 서식을 먼저 확정하고 값을 넣는다.
 * 텍스트 열은 '@' 로 고정되므로 0으로 시작하는 문자열, 6-1, TRUE, = 로 시작하는 답안이 그대로 보존된다.
 */
function writeRow_(sh, name, rowIndex, obj) {
  var cols = SCHEMA[name];
  var formats = [[]];
  var values = [[]];
  for (var i = 0; i < cols.length; i++) {
    var header = cols[i][0];
    var type = cols[i][1];
    formats[0].push(numberFormatFor_(type));
    values[0].push(castForCell_(obj[header], type));
  }
  var rng = sh.getRange(rowIndex, 1, 1, cols.length);
  rng.setNumberFormats(formats); // 값보다 서식을 먼저
  rng.setValues(values);
  invalidate_(name);
}

/** 한 칸만 고칠 때도 서식을 먼저 확인한다. */
function writeCell_(sh, name, rowIndex, header, value) {
  var cols = SCHEMA[name];
  var idx = headersOf_(name).indexOf(header);
  if (idx < 0) throw new Error('알 수 없는 열: ' + name + '.' + header);
  var type = cols[idx][1];
  var rng = sh.getRange(rowIndex, idx + 1);
  if (rng.getNumberFormat() !== numberFormatFor_(type)) {
    rng.setNumberFormat(numberFormatFor_(type));
  }
  rng.setValue(castForCell_(value, type));
  invalidate_(name);
}

/**
 * 한 행의 여러 칸을 한꺼번에 쓴다. { 열이름: 값 }
 * 이어진 열끼리 묶어 서식을 먼저 정하고 값을 넣는다. 칸마다 따로 쓰는 것보다 훨씬 빠르다.
 */
function writeFields_(sh, name, rowIndex, obj) {
  var cols = SCHEMA[name];
  var headers = headersOf_(name);
  var idxs = Object.keys(obj).map(function (h) {
    var i = headers.indexOf(h);
    if (i < 0) throw new Error('알 수 없는 열: ' + name + '.' + h);
    return i;
  }).sort(function (a, b) { return a - b; });

  var k = 0;
  while (k < idxs.length) {
    var start = idxs[k];
    var end = start;
    while (k + 1 < idxs.length && idxs[k + 1] === end + 1) { k++; end = idxs[k]; }
    var formats = [[]], values = [[]];
    for (var c = start; c <= end; c++) {
      formats[0].push(numberFormatFor_(cols[c][1]));
      values[0].push(castForCell_(obj[cols[c][0]], cols[c][1]));
    }
    var rng = sh.getRange(rowIndex, start + 1, 1, end - start + 1);
    rng.setNumberFormats(formats); // 값보다 서식을 먼저
    rng.setValues(values);
    k++;
  }
  invalidate_(name);
}

function castForCell_(v, type) {
  if (v === null || v === undefined) return '';
  if (type === 'number') {
    if (v === '') return '';
    var n = Number(v);
    return isNaN(n) ? '' : n;
  }
  if (type === 'datetime') {
    if (v === '') return '';
    return (v instanceof Date) ? v : new Date(v);
  }
  return String(v); // 텍스트는 무조건 문자열로
}

/**
 * 날짜를 문자열로. Utilities.formatDate 는 칸마다 부르면 느려서 직접 만든다.
 * 시트에서 읽은 Date 는 이미 스크립트 시간대 기준이다.
 */
function fmtDateTime_(d) {
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
         ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

/** 읽을 때도 타입을 통일한다. 번호 "1" 과 1 이 다르게 취급되지 않도록. */
function castFromCell_(v, type) {
  if (type === 'number') {
    if (v === '' || v === null || v === undefined) return '';
    var n = Number(v);
    return isNaN(n) ? '' : n;
  }
  if (type === 'datetime') {
    if (!v) return '';
    var d = (v instanceof Date) ? v : new Date(v);
    if (isNaN(d.getTime())) return '';
    return fmtDateTime_(d); // 화면으로는 문자열로 보낸다 (시간대 어긋남 방지)
  }
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return fmtDateTime_(v);
  return String(v).trim();
}

/* ============================================================
 * 행 읽기 / 쓰기
 * ========================================================== */

/**
 * 한 번의 실행 안에서 같은 시트를 여러 번 읽지 않도록 담아 둔다.
 * 전역 변수는 실행마다 새로 만들어지므로 다음 요청에는 남지 않는다.
 * 시트에 쓰는 순간 해당 시트 것만 버린다.
 */
var _SHEET_CACHE = {};

function invalidate_(name) {
  delete _SHEET_CACHE[name];
}

function readAll_(name) {
  if (_SHEET_CACHE[name]) return _SHEET_CACHE[name];
  var rows = readAllFresh_(name);
  _SHEET_CACHE[name] = rows;
  return rows;
}

function readAllFresh_(name) {
  var sh = getSheet_(name);
  var cols = SCHEMA[name];
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, cols.length).getValues();
  var out = [];
  for (var r = 0; r < values.length; r++) {
    var row = values[r];
    var blank = true;
    for (var c = 0; c < row.length; c++) { if (row[c] !== '' && row[c] !== null) { blank = false; break; } }
    if (blank) continue;
    var obj = { _row: r + 2 };
    for (var i = 0; i < cols.length; i++) obj[cols[i][0]] = castFromCell_(row[i], cols[i][1]);
    out.push(obj);
  }
  return out;
}

function findRow_(name, header, value) {
  var rows = readAll_(name);
  var target = String(value).trim();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][header]).trim() === target) return rows[i];
  }
  return null;
}

function appendRow_(name, obj) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = getSheet_(name);
    var rowIndex = sh.getLastRow() + 1;
    if (rowIndex < 2) rowIndex = 2;
    if (rowIndex > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
    writeRow_(sh, name, rowIndex, obj);
    return rowIndex;
  } finally {
    lock.releaseLock();
  }
}

function deleteRow_(name, rowIndex) {
  getSheet_(name).deleteRow(rowIndex);
  invalidate_(name);
}

/**
 * 여러 행을 지운다. 아래쪽부터, 이어진 행은 한 번에 지워서 호출 수를 줄인다.
 * 위쪽 행 번호가 밀리지 않으므로 순서가 꼬이지 않는다.
 */
function deleteRowsGrouped_(name, rowIndexes) {
  var sh = getSheet_(name);
  var list = rowIndexes.slice().sort(function (a, b) { return b - a; });
  var i = 0;
  while (i < list.length) {
    var end = list[i];
    var start = end;
    while (i + 1 < list.length && list[i + 1] === start - 1) { i++; start = list[i]; }
    sh.deleteRows(start, end - start + 1);
    i++;
  }
  invalidate_(name);
}

function newId_(prefix) {
  return prefix + '-' + Utilities.getUuid().substring(0, 8);
}

/* ============================================================
 * 비밀번호
 * ========================================================== */

function getSalt_() {
  var s = PROP.getProperty('PW_SALT');
  if (!s) {
    s = Utilities.getUuid();
    PROP.setProperty('PW_SALT', s);
  }
  return s;
}

function hashPassword_(plain) {
  var raw = getSalt_() + '::' + String(plain);
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(bytes);
}

function normalizeName_(s) {
  return String(s == null ? '' : s).replace(/\s+/g, '');
}

/** 번호 비교: "01" 과 "1" 을 같은 번호로 본다 */
function numEq_(a, b) {
  var x = String(a == null ? '' : a).trim();
  var y = String(b == null ? '' : b).trim();
  if (x === y) return true;
  if (x === '' || y === '') return false;
  if (/^\d+$/.test(x) && /^\d+$/.test(y)) return Number(x) === Number(y);
  return false;
}

/* ============================================================
 * 세션 (토큰)
 * ========================================================== */

var SESSION_SEC = 6 * 60 * 60; // 6시간 (CacheService 상한)

function createSession_(payload) {
  var token = Utilities.getUuid();
  CacheService.getScriptCache().put('S:' + token, JSON.stringify(payload), SESSION_SEC);
  return token;
}

function getSession_(token) {
  if (!token) throw new Error('로그인이 필요합니다.');
  var raw = CacheService.getScriptCache().get('S:' + token);
  if (!raw) throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  return JSON.parse(raw);
}

function requireStudent_(token) {
  var s = getSession_(token);
  if (s.type !== 'student') throw new Error('권한이 없습니다.');
  return s;
}

function requireTeacher_(token) {
  var s = getSession_(token);
  if (s.type !== 'teacher') throw new Error('권한이 없습니다.');
  return s;
}

function requireAdmin_(token) {
  var s = requireTeacher_(token);
  if (s.role !== ROLE_ADMIN && s.role !== ROLE_SUPER) throw new Error('관리자 권한이 필요합니다.');
  return s;
}

function requireSuper_(token) {
  var s = requireTeacher_(token);
  if (s.role !== ROLE_SUPER) throw new Error('최고관리자만 할 수 있습니다.');
  return s;
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('S:' + token);
  return { ok: true };
}

/* ============================================================
 * 로그인
 * ========================================================== */

function getLoginOptions() {
  return {
    classes: CLASS_LIST,
    noHomeroom: NO_HOMEROOM,
    installed: isInstalled_(),
    app: APP_INFO
  };
}

/** 시작할 때 필요한 것을 한 번에 — 왕복을 두 번에서 한 번으로 줄인다 */
function bootstrap(token) {
  var out = { options: getLoginOptions(), session: null };
  if (token) {
    try { out.session = restoreSession(token); } catch (err) { out.session = null; }
  }
  return out;
}

function isInstalled_() {
  try {
    var ss = getSS_();
    for (var name in SCHEMA) {
      if (!ss.getSheetByName(name)) return false;
    }
    return readAll_('교사').length > 0;
  } catch (err) {
    return false;
  }
}

/** 학생 로그인: 학급 + 번호 + 이름 + 비밀번호 (네 가지 모두 일치) */
function loginStudent(classroom, number, name, password) {
  var cls = String(classroom || '').trim();
  var num = String(number || '').trim();
  var nm = normalizeName_(name);
  var rows = readAll_('학생');
  var hash = hashPassword_(password);
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r['학급']).trim() === cls &&
        numEq_(r['번호'], num) &&
        normalizeName_(r['이름']) === nm &&
        String(r['비밀번호해시']) === hash) {
      var token = createSession_({
        type: 'student',
        studentId: r['학생ID'],
        classroom: r['학급'],
        number: String(r['번호']),
        name: r['이름']
      });
      return { ok: true, token: token, role: 'student', classroom: r['학급'], number: String(r['번호']), name: r['이름'] };
    }
  }
  // 어느 항목이 틀렸는지 알려주지 않는다
  throw new Error('입력한 정보가 일치하지 않습니다.');
}

/** 교사 로그인: 학급 + 비밀번호 (비담임은 이름까지) */
function loginTeacher(classroom, password, name) {
  var cls = String(classroom || '').trim();
  var nm = normalizeName_(name);
  var rows = readAll_('교사');
  var hash = hashPassword_(password);
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r['학급']).trim() !== cls) continue;
    if (cls === NO_HOMEROOM && normalizeName_(r['이름']) !== nm) continue;
    if (String(r['비밀번호해시']) !== hash) continue;
    var token = createSession_({
      type: 'teacher',
      teacherId: r['교사ID'],
      classroom: r['학급'],
      name: r['이름'],
      role: r['권한']
    });
    return {
      ok: true, token: token, role: r['권한'],
      classroom: r['학급'], name: r['이름'],
      isAdmin: (r['권한'] === ROLE_ADMIN || r['권한'] === ROLE_SUPER),
      isSuper: (r['권한'] === ROLE_SUPER),
      isHomeroom: (r['학급'] !== NO_HOMEROOM)
    };
  }
  throw new Error('입력한 정보가 일치하지 않습니다.');
}

/** 새로고침 후 세션 복구 */
function restoreSession(token) {
  var s = getSession_(token);
  if (s.type === 'student') {
    return { ok: true, role: 'student', classroom: s.classroom, number: s.number, name: s.name };
  }
  return {
    ok: true, role: s.role, classroom: s.classroom, name: s.name,
    isAdmin: (s.role === ROLE_ADMIN || s.role === ROLE_SUPER),
    isSuper: (s.role === ROLE_SUPER),
    isHomeroom: (s.classroom !== NO_HOMEROOM)
  };
}

/** 본인 비밀번호 변경 */
function changeMyPassword(token, oldPw, newPw) {
  var s = getSession_(token);
  if (!newPw || String(newPw).length < 4) throw new Error('새 비밀번호는 4자 이상이어야 합니다.');
  var sheetName = (s.type === 'student') ? '학생' : '교사';
  var idHeader = (s.type === 'student') ? '학생ID' : '교사ID';
  var idValue = (s.type === 'student') ? s.studentId : s.teacherId;
  var row = findRow_(sheetName, idHeader, idValue);
  if (!row) throw new Error('계정을 찾을 수 없습니다.');
  if (String(row['비밀번호해시']) !== hashPassword_(oldPw)) throw new Error('현재 비밀번호가 일치하지 않습니다.');
  writeCell_(getSheet_(sheetName), sheetName, row._row, '비밀번호해시', hashPassword_(newPw));
  return { ok: true };
}


/* ============================================================
 * 설치 — 시트 생성, 구조 점검·복구, 편집기용 진단
 * ========================================================== */

var SETUP_CONFIG = {
  최고관리자이름: '관리자',      // 최고 관리자(선생님 본인) 이름
  최고관리자학급: '비담임',      // 담임이면 '6-1' 처럼 학급을 적는다
  초기비밀번호: '0000'           // 첫 로그인 후 반드시 변경할 것
};

/** 최초 1회 실행 */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    ss = SpreadsheetApp.create('서논술형 평가 보조 시스템 데이터');
    PROP.setProperty('SPREADSHEET_ID', ss.getId());
  } else {
    PROP.setProperty('SPREADSHEET_ID', ss.getId());
  }

  for (var name in SCHEMA) {
    ensureSheet_(ss, name);
  }
  removeDefaultSheet_(ss);

  // 최고 관리자 계정
  var teachers = readAll_('교사');
  var hasSuper = teachers.some(function (t) { return t['권한'] === ROLE_SUPER; });
  if (!hasSuper) {
    appendRow_('교사', {
      '교사ID': newId_('T'),
      '학급': SETUP_CONFIG.최고관리자학급,
      '이름': SETUP_CONFIG.최고관리자이름,
      '비밀번호해시': hashPassword_(SETUP_CONFIG.초기비밀번호),
      '권한': ROLE_SUPER,
      '등록일': new Date()
    });
  }

  if (!PROP.getProperty('GEMINI_MODEL')) PROP.setProperty('GEMINI_MODEL', DEFAULT_GEMINI_MODEL);

  Logger.log('설치 완료. 스프레드시트: ' + ss.getUrl());
  return '설치 완료: ' + ss.getUrl();
}

function ensureSheet_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  var headers = headersOf_(name);

  // 머리글 기록 (항상 텍스트 서식으로)
  var head = sh.getRange(1, 1, 1, headers.length);
  head.setNumberFormat('@');
  head.setValues([headers]);
  head.setFontWeight('bold').setBackground('#f1f3f5');
  sh.setFrozenRows(1);

  applyColumnFormats_(sh, name);
  return sh;
}

function removeDefaultSheet_(ss) {
  var sh = ss.getSheetByName('시트1') || ss.getSheetByName('Sheet1');
  if (sh && ss.getSheets().length > 1 && sh.getLastRow() === 0) {
    ss.deleteSheet(sh);
  }
}

/**
 * 평가·문항·루브릭·답안·임시저장을 모두 비운다. (교사·학생·교과는 남는다)
 * 구조를 바꾼 뒤 처음부터 다시 시작할 때 편집기에서 한 번 실행한다.
 */
function resetEvaluationData() {
  var ss = getSS_();
  ['평가', '문항', '루브릭', '답안', '임시저장'].forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (sh) ss.deleteSheet(sh);
    ensureSheet_(ss, name);
    invalidate_(name);
  });
  return '평가·문항·루브릭·답안·임시저장을 비웠습니다. 교사와 학생 계정은 그대로입니다.';
}

/** 전부 지우고 처음부터. 교사·학생 계정까지 사라지니 주의. */
function resetEverything() {
  var ss = getSS_();
  for (var name in SCHEMA) {
    var sh = ss.getSheetByName(name);
    if (sh) ss.deleteSheet(sh);
    ensureSheet_(ss, name);
    invalidate_(name);
  }
  PROP.deleteProperty('PW_SALT');
  setup();
  return '모든 시트를 비우고 최고 관리자 계정을 다시 만들었습니다.';
}

/** Gemini API 키 등록 (편집기에서 실행) */
function setGeminiApiKey(key) {
  if (!key) throw new Error('키를 인자로 넣어 실행하세요. 예: setGeminiApiKey("AIza...")');
  var clean = String(key).replace(/\s+/g, '').replace(/^["']|["']$/g, '');
  PROP.setProperty('GEMINI_API_KEY', clean);
  var back = PROP.getProperty('GEMINI_API_KEY');
  Logger.log('저장 후 다시 읽은 값: ' + (back ? back.substring(0, 4) + '…' + back.slice(-4) + ' (' + back.length + '자)' : '(비어 있음)'));
  if (back !== clean) throw new Error('저장은 했지만 다시 읽히지 않습니다. 스크립트 속성 저장에 문제가 있습니다.');
  return 'API 키 저장 완료 (' + clean.length + '자)';
}

/**
 * 편집기에서 실행하는 진단.
 * 웹앱이 보는 값과 편집기가 보는 값이 같은지 확인하는 용도.
 * 실행 후 [실행 로그]를 확인하세요.
 */
function showDiagnostics() {
  var all = PROP.getProperties();
  var key = all['GEMINI_API_KEY'] || '';
  var scriptId = '(확인 불가)';
  try { scriptId = ScriptApp.getScriptId(); } catch (e1) { scriptId = '(권한 없음)'; }
  var account = '(확인 불가)';
  try { account = Session.getEffectiveUser().getEmail() || '(빈 값)'; } catch (e2) { account = '(권한 없음)'; }
  var lines = [
    '── 편집기에서 본 서버 상태 ──',
    '버전           : ' + APP_INFO.버전 + ' (만든이 ' + APP_INFO.만든이 + ')',
    '스크립트 ID    : ' + scriptId,
    '실행 계정      : ' + account,
    '스크립트 속성  : ' + (Object.keys(all).sort().join(', ') || '(없음)'),
    'API 키         : ' + (key ? key.substring(0, 4) + '…' + key.slice(-4) + ' (' + key.length + '자)' : '없음'),
    '모델           : ' + (all['GEMINI_MODEL'] || DEFAULT_GEMINI_MODEL),
    '스프레드시트ID : ' + (all['SPREADSHEET_ID'] || '(미설정)'),
    '시트 구조      : ' + (checkSheetStructure_().join(' / ') || '이상 없음')
  ];
  var out = lines.join('\n');
  Logger.log(out);
  return out;
}

/** 편집기에서 쓸 수 있는 모델 목록을 확인한다. 실행 후 [실행 로그] 확인 */
function listModelsFromEditor() {
  var r = listGeminiModels_();
  if (!r.ok) {
    Logger.log('모델 목록 실패\n' + r.message + '\n' + r.hint);
    return '실패 — 로그를 확인하세요';
  }
  var lines = ['인증 방식: ' + r.authMode, '사용 가능한 모델 ' + r.models.length + '개', ''];
  r.models.forEach(function (m) { lines.push('  ' + m.name + (m.displayName ? '  (' + m.displayName + ')' : '')); });
  Logger.log(lines.join('\n'));
  return r.models.length + '개 확인 — 로그를 보세요';
}

/** 편집기에서 바로 Gemini 호출을 시험한다 (웹앱을 거치지 않음) */
function testGeminiFromEditor() {
  try {
    var r = callGemini_('요소별에 평가요소 "연결확인", 판정수준 "상", 점수 1, 근거 "정상"을 넣고, 총평은 "연결 정상", 예상점수는 1로 답하세요.');
    Logger.log('성공: ' + JSON.stringify(r));
    return '성공 — 모델 ' + getGeminiModel_();
  } catch (err) {
    Logger.log('실패: ' + err.message);
    return '실패 — ' + err.message;
  }
}

/* ============================================================
 * 시트 구조 점검 · 복구 (관리자 화면에서 호출)
 * ========================================================== */

function checkSheetStructure_() {
  var ss = getSS_();
  var problems = [];
  for (var name in SCHEMA) {
    var sh = ss.getSheetByName(name);
    if (!sh) { problems.push('시트 없음: ' + name); continue; }
    var headers = headersOf_(name);
    var actual = sh.getRange(1, 1, 1, headers.length).getValues()[0].map(function (v) { return String(v).trim(); });
    for (var i = 0; i < headers.length; i++) {
      if (actual[i] !== headers[i]) {
        problems.push(name + ' 시트의 ' + (i + 1) + '번째 열이 "' + headers[i] + '" 이어야 하는데 "' + actual[i] + '" 입니다.');
      }
    }
  }
  return problems;
}

/** 관리자 화면 [시트 점검·복구] 버튼 */
function repairSheets(token) {
  requireAdmin_(token);
  var ss = getSS_();
  var created = [];
  var fixed = [];
  for (var name in SCHEMA) {
    var existed = !!ss.getSheetByName(name);
    var sh = ensureSheet_(ss, name);
    if (!existed) created.push(name);
    else fixed.push(name);
    applyColumnFormats_(sh, name); // 서식 재적용
  }
  var problems = checkSheetStructure_();
  return {
    ok: problems.length === 0,
    created: created,
    formatted: fixed,
    problems: problems
  };
}

/** 앱 시작 시 가벼운 점검 */
function healthCheck(token) {
  requireTeacher_(token);
  return {
    problems: checkSheetStructure_(),
    hasApiKey: !!PROP.getProperty('GEMINI_API_KEY'),
    model: PROP.getProperty('GEMINI_MODEL') || DEFAULT_GEMINI_MODEL
  };
}


/* ============================================================
 * 관리자 — 교사·교과·평가·루브릭·권한·설정
 * ========================================================== */

/* ------------------------------------------------------------
 * 교사 관리
 * ---------------------------------------------------------- */

function adminGetTeachers(token) {
  var s = requireAdmin_(token);
  return {
    isSuper: (s.role === ROLE_SUPER),
    classes: CLASS_LIST,
    noHomeroom: NO_HOMEROOM,
    list: readAll_('교사').map(function (r) {
      return { 교사ID: r['교사ID'], 학급: r['학급'], 이름: r['이름'], 권한: r['권한'] };
    })
  };
}

function adminAddTeacher(token, classroom, name, password) {
  requireAdmin_(token);
  var cls = String(classroom || '').trim();
  var nm = String(name || '').trim();
  if (CLASS_LIST.indexOf(cls) < 0 && cls !== NO_HOMEROOM) throw new Error('학급을 올바르게 선택하세요.');
  if (!nm) throw new Error('이름을 입력하세요.');
  if (!password || String(password).length < 4) throw new Error('비밀번호는 4자 이상이어야 합니다.');

  var teachers = readAll_('교사');
  if (cls !== NO_HOMEROOM && teachers.some(function (r) { return String(r['학급']) === cls; })) {
    throw new Error(cls + ' 담임이 이미 등록되어 있습니다.');
  }
  if (cls === NO_HOMEROOM && teachers.some(function (r) {
    return String(r['학급']) === NO_HOMEROOM && normalizeName_(r['이름']) === normalizeName_(nm);
  })) {
    throw new Error('같은 이름의 비담임 교사가 이미 있습니다.');
  }

  appendRow_('교사', {
    '교사ID': newId_('T'),
    '학급': cls,
    '이름': nm,
    '비밀번호해시': hashPassword_(password),
    '권한': ROLE_TEACHER,
    '등록일': new Date()
  });
  return { ok: true };
}

function adminUpdateTeacher(token, teacherId, classroom, name) {
  requireAdmin_(token);
  var row = findRow_('교사', '교사ID', teacherId);
  if (!row) throw new Error('교사를 찾을 수 없습니다.');
  if (row['권한'] === ROLE_SUPER) requireSuper_(token);

  var cls = String(classroom || '').trim();
  if (CLASS_LIST.indexOf(cls) < 0 && cls !== NO_HOMEROOM) throw new Error('학급을 올바르게 선택하세요.');
  if (cls !== NO_HOMEROOM) {
    var dup = readAll_('교사').some(function (r) {
      return r['교사ID'] !== teacherId && String(r['학급']) === cls;
    });
    if (dup) throw new Error(cls + ' 담임이 이미 등록되어 있습니다.');
  }

  var sh = getSheet_('교사');
  writeCell_(sh, '교사', row._row, '학급', cls);
  writeCell_(sh, '교사', row._row, '이름', String(name).trim());
  return { ok: true };
}

function adminResetTeacherPassword(token, teacherId, newPassword) {
  requireAdmin_(token);
  var row = findRow_('교사', '교사ID', teacherId);
  if (!row) throw new Error('교사를 찾을 수 없습니다.');
  if (row['권한'] === ROLE_SUPER) requireSuper_(token);
  if (!newPassword || String(newPassword).length < 4) throw new Error('비밀번호는 4자 이상이어야 합니다.');
  writeCell_(getSheet_('교사'), '교사', row._row, '비밀번호해시', hashPassword_(newPassword));
  return { ok: true };
}

function adminDeleteTeacher(token, teacherId) {
  var s = requireAdmin_(token);
  var row = findRow_('교사', '교사ID', teacherId);
  if (!row) throw new Error('교사를 찾을 수 없습니다.');
  if (row['권한'] === ROLE_SUPER) throw new Error('최고관리자 계정은 삭제할 수 없습니다.');
  if (row['교사ID'] === s.teacherId) throw new Error('본인 계정은 삭제할 수 없습니다.');
  deleteRow_('교사', row._row);
  return { ok: true };
}

/** 관리자 권한 부여·회수 — 최고관리자만 */
function adminSetRole(token, teacherId, role) {
  var s = requireSuper_(token);
  if (role !== ROLE_TEACHER && role !== ROLE_ADMIN) throw new Error('부여할 수 없는 권한입니다.');
  var row = findRow_('교사', '교사ID', teacherId);
  if (!row) throw new Error('교사를 찾을 수 없습니다.');
  if (row['권한'] === ROLE_SUPER) throw new Error('최고관리자의 권한은 바꿀 수 없습니다.');
  writeCell_(getSheet_('교사'), '교사', row._row, '권한', role);
  return { ok: true };
}

/* ------------------------------------------------------------
 * 교과 관리
 * ---------------------------------------------------------- */

function adminGetSubjects(token) {
  requireAdmin_(token);
  return readAll_('교과').map(function (r) { return { 교과ID: r['교과ID'], 교과명: r['교과명'], 채점지침: r['채점지침'] || '' }; });
}

/** 교과 채점 지침 — 이 교과의 모든 평가를 채점할 때 AI에게 함께 보낸다 */
function adminSetSubjectGuide(token, subjectId, text) {
  requireAdmin_(token);
  var row = findRow_('교과', '교과ID', subjectId);
  if (!row) throw new Error('교과를 찾을 수 없습니다.');
  var t = String(text || '').trim();
  if (t.length > 4000) throw new Error('채점 지침은 4000자 이내로 써 주세요.');
  writeCell_(getSheet_('교과'), '교과', row._row, '채점지침', t);
  return { ok: true };
}

function adminAddSubject(token, name) {
  requireAdmin_(token);
  var nm = String(name || '').trim();
  if (!nm) throw new Error('교과명을 입력하세요.');
  if (readAll_('교과').some(function (r) { return r['교과명'] === nm; })) throw new Error('이미 등록된 교과입니다.');
  appendRow_('교과', { '교과ID': newId_('C'), '교과명': nm, '등록일': new Date() });
  return { ok: true };
}

function adminRenameSubject(token, subjectId, name) {
  requireAdmin_(token);
  var row = findRow_('교과', '교과ID', subjectId);
  if (!row) throw new Error('교과를 찾을 수 없습니다.');
  writeCell_(getSheet_('교과'), '교과', row._row, '교과명', String(name).trim());
  return { ok: true };
}

function adminDeleteSubject(token, subjectId) {
  requireAdmin_(token);
  var used = readAll_('평가').some(function (e) { return e['교과ID'] === subjectId; });
  if (used) throw new Error('이 교과로 등록된 평가가 있어 삭제할 수 없습니다.');
  var row = findRow_('교과', '교과ID', subjectId);
  if (!row) throw new Error('교과를 찾을 수 없습니다.');
  deleteRow_('교과', row._row);
  return { ok: true };
}

/* ------------------------------------------------------------
 * 평가 · 루브릭 관리
 * ---------------------------------------------------------- */


function adminGetEvaluations(token) {
  requireAdmin_(token);
  var subjects = {};
  readAll_('교과').forEach(function (r) { subjects[r['교과ID']] = r['교과명']; });

  var itemsByEval = {};
  readAll_('문항').forEach(function (q) {
    if (!itemsByEval[q['평가ID']]) itemsByEval[q['평가ID']] = [];
    itemsByEval[q['평가ID']].push(q);
  });

  // 제출 학생 수 (답안 행이 아니라 사람 수로 센다)
  var submitters = {};
  readAll_('답안').forEach(function (a) {
    if (!submitters[a['평가ID']]) submitters[a['평가ID']] = {};
    submitters[a['평가ID']][a['학급'] + '/' + a['번호']] = true;
  });

  return {
    classes: CLASS_LIST,
    subjects: readAll_('교과').map(function (r) { return { 교과ID: r['교과ID'], 교과명: r['교과명'] }; }),
    list: readAll_('평가').map(function (e) {
      var items = itemsByEval[e['평가ID']] || [];
      var total = 0;
      items.forEach(function (q) { total += Number(q['배점']) || 0; });
      return {
        평가ID: e['평가ID'],
        교과ID: e['교과ID'],
        교과명: subjects[e['교과ID']] || '(교과 없음)',
        평가명: e['평가명'],
        지문있음: !!String(e['지문'] || '').trim(),
        문항수: items.length,
        총배점: total,
        대상학급: e['대상학급'],
        공개여부: e['공개여부'],
        제출인원: Object.keys(submitters[e['평가ID']] || {}).length
      };
    })
  };
}

/** 한 평가의 전체 내용 (문항 + 루브릭 포함) */
function adminGetEvaluation(token, evalId) {
  requireAdmin_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e) throw new Error('평가를 찾을 수 없습니다.');
  return {
    평가ID: e['평가ID'],
    교과ID: e['교과ID'],
    평가명: e['평가명'],
    지문제목: e['지문제목'],
    지문: e['지문'],
    AI지문방식: passageMode_(e),
    AI지문요약: e['AI지문요약'],
    대상학급: e['대상학급'],
    공개여부: e['공개여부'],
    피드백: parseFeedback_(e),
    문항: itemsOfEvaluation_(evalId)
  };
}

/* ------------------------------------------------------------
 * 문제 묶음과 상·중·하 피드백
 *   문항의 '문제' 칸이 같으면 한 문제로 묶는다 (예: 문제 1의 (1)(2)).
 *   비어 있으면 문항 하나가 한 문제다.
 *   평가의 '피드백' 칸 = JSON [{문제, 상기준, 중기준, 상, 중, 하}]
 * ---------------------------------------------------------- */

function groupKey_(q) {
  var g = String(q['문제'] || '').trim();
  return g ? g : ('#' + q['순서']);
}

function groupLabel_(key) {
  return key.charAt(0) === '#' ? key.substring(1) + '번 문항' : '문제 ' + key;
}

/** 문항 순서대로 묶음 목록 [{key, label, items, max}] */
function groupsOf_(items) {
  var map = {}, order = [];
  items.forEach(function (q) {
    var k = groupKey_(q);
    if (!map[k]) { map[k] = { key: k, label: groupLabel_(k), items: [], max: 0 }; order.push(k); }
    map[k].items.push(q);
    map[k].max += Number(q['배점']) || 0;
  });
  return order.map(function (k) { map[k].max = Math.round(map[k].max * 100) / 100; return map[k]; });
}

function parseFeedback_(evalRow) {
  var raw = String((evalRow && evalRow['피드백']) || '').trim();
  if (!raw) return [];
  try { var v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch (err) { return []; }
}

/** 저장할 피드백만 골라 정리한다 (문구가 하나도 없는 묶음은 버린다) */
function normalizeFeedback_(list, items) {
  var groups = {};
  groupsOf_(items.map(function (q, i) { return { 문제: q['문제'], 순서: i + 1, 배점: q['배점'] }; }))
    .forEach(function (g) { groups[g.key] = g; });
  var out = [];
  (list || []).forEach(function (f) {
    var k = String(f['문제'] || '').trim();
    var g = groups[k];
    if (!g) return;
    var txt = { 상: String(f['상'] || '').trim(), 중: String(f['중'] || '').trim(), 하: String(f['하'] || '').trim() };
    if (!txt.상 && !txt.중 && !txt.하) return;
    var hi = Number(f['상기준']), mid = Number(f['중기준']);
    if (f['상기준'] === '' || isNaN(hi)) hi = g.max;
    if (f['중기준'] === '' || isNaN(mid)) mid = Math.ceil(g.max / 2);
    if (hi < 0 || hi > g.max || mid < 0 || mid > hi) {
      throw new Error(g.label + ' 피드백의 점수 구간을 확인하세요. (0 ≤ 중 기준 ≤ 상 기준 ≤ ' + g.max + '점)');
    }
    out.push({ 문제: k, 상기준: hi, 중기준: mid, 상: txt.상, 중: txt.중, 하: txt.하 });
  });
  return out;
}

/**
 * 학생 한 명의 문제별 결과와 피드백.
 * 묶음의 모든 문항이 확정되었을 때만 수준과 피드백을 낸다.
 */
function feedbackFor_(evalRow, items, rows) {
  var fb = {};
  parseFeedback_(evalRow).forEach(function (f) { fb[f['문제']] = f; });
  var byItem = {};
  rows.forEach(function (a) { byItem[a['문항ID']] = a; });
  return groupsOf_(items).map(function (g) {
    var done = g.items.every(function (q) {
      var a = byItem[q['문항ID']];
      return a && a['상태'] === ST_CONFIRMED && a['확정점수'] !== '';
    });
    var score = 0;
    g.items.forEach(function (q) { var a = byItem[q['문항ID']]; if (a) score += Number(a['확정점수']) || 0; });
    score = Math.round(score * 100) / 100;
    var f = fb[g.key];
    var level = '', text = '';
    if (done && f) {
      level = score >= Number(f['상기준']) ? '상' : (score >= Number(f['중기준']) ? '중' : '하');
      text = f[level] || '';
    }
    return {
      문제: g.key, 이름: g.label, 문항순서: g.items.map(function (q) { return q['순서']; }),
      만점: g.max, 점수: done ? score : '', 확정: done, 수준: level, 피드백: text, 피드백있음: !!f
    };
  });
}

/** AI에 지문을 보내는 방식. 예전 평가(빈 칸)는 전체로 본다 */
function passageMode_(evalRow) {
  var m = String(evalRow['AI지문방식'] || '').trim();
  if (m === PASSAGE_SUMMARY || m === PASSAGE_NONE) return m;
  return PASSAGE_FULL;
}

/** 문항의 글자 수 상한. 예전 문항(빈 칸)은 전체 상한을 쓴다 */
function itemLimit_(q) {
  var n = Number(q['글자수제한']);
  if (!n || isNaN(n)) return MAX_ANSWER_LEN;
  return Math.max(1, Math.min(MAX_ANSWER_LEN, Math.round(n)));
}

function normEvidence_(v) {
  v = String(v || '').trim();
  return (v === EVIDENCE_PASSAGE_ONLY || v === EVIDENCE_OPEN) ? v : '';
}

/** 문항 + 각 문항의 루브릭을 순서대로 */
function itemsOfEvaluation_(evalId) {
  var rubricByItem = {};
  readAll_('루브릭')
    .filter(function (r) { return r['평가ID'] === evalId; })
    .sort(function (a, b) { return (a['순서'] || 0) - (b['순서'] || 0); })
    .forEach(function (r) {
      if (!rubricByItem[r['문항ID']]) rubricByItem[r['문항ID']] = [];
      rubricByItem[r['문항ID']].push({
        평가요소: r['평가요소'], 수준: r['수준'], 기준내용: r['기준내용'], 점수: r['점수'],
        수준예시: r['수준예시']
      });
    });

  return readAll_('문항')
    .filter(function (q) { return q['평가ID'] === evalId; })
    .sort(function (a, b) { return (a['순서'] || 0) - (b['순서'] || 0); })
    .map(function (q) {
      return {
        문항ID: q['문항ID'],
        순서: q['순서'],
        유형: q['유형'],
        배점: q['배점'],
        문항지문: q['문항지문'],
        문항: q['문항'],
        예시답안: q['예시답안'],
        글자수제한: q['글자수제한'],
        인정표현: q['인정표현'],
        맞춤법반영: q['맞춤법반영'] === '예' ? '예' : '아니오',
        근거범위: normEvidence_(q['근거범위']),
        채점유의사항: q['채점유의사항'] || '',
        교사채점: q['교사채점'] === '예' ? '예' : '아니오',
        문제: String(q['문제'] || '').trim(),
        루브릭: rubricByItem[q['문항ID']] || []
      };
    });
}

/**
 * 평가 저장 (신규/수정).
 * data.문항 = [{문항ID?, 유형, 배점, 문항지문, 문항, 예시답안, 글자수제한, 인정표현, 맞춤법반영,
 *              루브릭:[{평가요소,수준,기준내용,점수,수준예시}]}]
 * 문항과 루브릭은 통째로 다시 쓴다. 이미 제출된 답안이 있으면 문항을 지울 수 없다.
 *
 * 공정성과 토큰 절약을 위해 지키는 규칙
 *   - 예시 답안 필수
 *   - 평가요소 1개 이상, 요소마다 수준 2개 이상, 기준 문장 필수
 *   - 요소별 최고점의 합 = 배점 (정확히 같아야 한다)
 *   - 글자 수 상한 필수
 *   - AI 지문 방식이 '요약'이면 요약 필수
 */
function adminSaveEvaluation(token, data) {
  requireAdmin_(token);

  var name = String(data['평가명'] || '').trim();
  if (!name) throw new Error('평가명을 입력하세요.');

  var mode = String(data['AI지문방식'] || PASSAGE_FULL);
  if (mode !== PASSAGE_SUMMARY && mode !== PASSAGE_NONE) mode = PASSAGE_FULL;
  var summary = String(data['AI지문요약'] || '').trim();
  if (mode === PASSAGE_SUMMARY && !summary) {
    throw new Error('AI에 보낼 자료가 "요약만"입니다. AI용 자료 정리 칸에 채점에 필요한 내용을 적어 주세요.');
  }

  var items = data['문항'] || [];
  if (!items.length) throw new Error('문항을 하나 이상 넣어 주세요.');

  items.forEach(function (q, i) {
    var no = (i + 1) + '번 문항';
    if (!String(q['문항'] || '').trim()) throw new Error(no + '의 내용을 입력하세요.');

    var sc = Number(q['배점']);
    if (isNaN(sc) || sc <= 0) throw new Error(no + '의 배점을 1점 이상으로 입력하세요.');

    if (q['교사채점'] !== '예' && !String(q['예시답안'] || '').trim()) throw new Error(no + '의 예시 답안을 입력하세요. AI 채점의 기준이 됩니다.');

    if (normEvidence_(q['근거범위']) === EVIDENCE_PASSAGE_ONLY && mode === PASSAGE_NONE) {
      throw new Error(no + '은 "지문에 있는 근거만 인정"인데, AI에 지문을 보내지 않도록 되어 있습니다. ' +
                      'AI가 지문을 봐야 확인할 수 있으니 지문 방식을 "전체"나 "요약"으로 바꾸세요.');
    }

    var lim = Number(q['글자수제한']);
    if (isNaN(lim) || lim < 20 || lim > MAX_ANSWER_LEN) {
      throw new Error(no + '의 글자 수 상한을 20 ~ ' + MAX_ANSWER_LEN + '자 사이로 입력하세요.');
    }

    var rubric = (q['루브릭'] || []).filter(function (r) {
      return String(r['평가요소'] || '').trim() && String(r['수준'] || '').trim();
    });
    if (!rubric.length) throw new Error(no + '에 루브릭(평가요소·수준·기준·점수)을 하나 이상 넣어 주세요.');

    var levelsByEl = {};
    rubric.forEach(function (r) {
      var el = String(r['평가요소']).trim();
      if (!String(r['기준내용'] || '').trim()) {
        throw new Error(no + ' "' + el + '" 요소의 [' + String(r['수준']).trim() + '] 기준 문장을 입력하세요.');
      }
      var p = Number(r['점수']);
      if (r['점수'] === '' || isNaN(p) || p < 0) {
        throw new Error(no + ' "' + el + '" 요소의 [' + String(r['수준']).trim() + '] 점수를 0 이상으로 입력하세요.');
      }
      levelsByEl[el] = (levelsByEl[el] || 0) + 1;
    });
    Object.keys(levelsByEl).forEach(function (el) {
      if (levelsByEl[el] < 2) throw new Error(no + ' "' + el + '" 요소에 수준을 2개 이상 넣어 주세요. (예: 상·중·하)');
    });

    var sum = 0;
    rubricByElementMax_(rubric).forEach(function (v) { sum += v; });
    if (Math.abs(sum - sc) > 0.001) {
      throw new Error(no + '의 요소별 최고점 합(' + sum + '점)과 배점(' + sc + '점)이 같아야 합니다.');
    }
  });

  var evalId = data['평가ID'];

  // 답안이 달린 문항은 지울 수 없다 (쓰기 전에 먼저 확인)
  if (evalId) {
    var answered = {};
    readAll_('답안').forEach(function (a) {
      if (a['평가ID'] === evalId) answered[a['문항ID']] = true;
    });
    var keepIds = {};
    items.forEach(function (q) { if (q['문항ID']) keepIds[q['문항ID']] = true; });
    var removed = Object.keys(answered).filter(function (id) { return !keepIds[id]; });
    if (removed.length) {
      throw new Error('이미 제출된 답안이 있는 문항은 지울 수 없습니다. [답안 관리]에서 답안을 먼저 초기화하세요.');
    }
  }

  var targets = data['대상학급'];
  var targetText = (!targets || !targets.length || targets.length === CLASS_LIST.length) ? '전체' : targets.join(',');

  var payload = {
    '교과ID': String(data['교과ID'] || ''),
    '평가명': name,
    '지문제목': String(data['지문제목'] || ''),
    '지문': String(data['지문'] || ''),
    '대상학급': targetText,
    '공개여부': data['공개여부'] === '공개' ? '공개' : '비공개',
    'AI지문방식': mode,
    'AI지문요약': summary,
    '피드백': JSON.stringify(normalizeFeedback_(data['피드백'], items))
  };

  if (evalId) {
    var row = findRow_('평가', '평가ID', evalId);
    if (!row) throw new Error('평가를 찾을 수 없습니다.');
    writeFields_(getSheet_('평가'), '평가', row._row, payload);
  } else {
    evalId = newId_('E');
    payload['평가ID'] = evalId;
    payload['등록일'] = new Date();
    appendRow_('평가', payload);
  }

  // 문항·루브릭 다시 쓰기
  var oldItems = readAll_('문항').filter(function (q) { return q['평가ID'] === evalId; });
  deleteRowsGrouped_('문항', oldItems.map(function (q) { return q._row; }));

  var oldRubric = readAll_('루브릭').filter(function (r) { return r['평가ID'] === evalId; });
  deleteRowsGrouped_('루브릭', oldRubric.map(function (r) { return r._row; }));

  var savedItems = {};
  items.forEach(function (q, i) {
    var itemId = q['문항ID'] || newId_('Q');
    appendRow_('문항', {
      '문항ID': itemId,
      '평가ID': evalId,
      '순서': i + 1,
      '유형': q['유형'] === '논술형' ? '논술형' : '서술형',
      '배점': Number(q['배점']) || 0,
      '문항지문': String(q['문항지문'] || ''),
      '문항': String(q['문항'] || ''),
      '예시답안': String(q['예시답안'] || ''),
      '글자수제한': Math.round(Number(q['글자수제한'])),
      '인정표현': String(q['인정표현'] || '').trim(),
      '맞춤법반영': q['맞춤법반영'] === '예' ? '예' : '아니오',
      '근거범위': normEvidence_(q['근거범위']),
      '채점유의사항': String(q['채점유의사항'] || '').trim(),
      '교사채점': q['교사채점'] === '예' ? '예' : '아니오',
      '문제': String(q['문제'] || '').trim().substring(0, 20)
    });
    savedItems[itemId] = q['교사채점'] === '예';

    (q['루브릭'] || []).forEach(function (r, j) {
      var el = String(r['평가요소'] || '').trim();
      var lv = String(r['수준'] || '').trim();
      if (!el || !lv) return;
      appendRow_('루브릭', {
        '루브릭ID': newId_('R'),
        '평가ID': evalId,
        '문항ID': itemId,
        '순서': (i + 1) * 100 + (j + 1),
        '평가요소': el,
        '수준': lv,
        '기준내용': String(r['기준내용'] || '').trim(),
        '점수': Number(r['점수']) || 0,
        '수준예시': String(r['수준예시'] || '').trim()
      });
    });
  });

  // 교사 직접 채점으로 바꾸거나 되돌린 문항 — 이미 낸 답안의 상태를 맞춘다
  readAll_('답안').forEach(function (a) {
    if (a['평가ID'] !== evalId || !(a['문항ID'] in savedItems)) return;
    var teacher = savedItems[a['문항ID']];
    if (teacher && (a['상태'] === ST_SUBMITTED || a['상태'] === ST_AI_FAIL || a['상태'] === ST_AI_RUNNING)) {
      writeCell_(getSheet_('답안'), '답안', a._row, '상태', ST_TEACHER);
    } else if (!teacher && a['상태'] === ST_TEACHER) {
      writeCell_(getSheet_('답안'), '답안', a._row, '상태', ST_SUBMITTED);
    }
  });

  return { ok: true, 평가ID: evalId };
}

function parseJson_(v) {
  var t = String(v || '').trim();
  if (!t) return null;
  try { return JSON.parse(t); } catch (err) { return null; }
}

/** 제출할 때 문항의 첫 상태 */
function initialStatus_(q) {
  return q['교사채점'] === '예' ? ST_TEACHER : ST_SUBMITTED;
}

function rubricByElementMax_(rubric) {
  var maxByEl = {};
  rubric.forEach(function (r) {
    var el = String(r['평가요소'] || '').trim();
    if (!el) return;
    var sc = Number(r['점수']) || 0;
    if (maxByEl[el] === undefined || sc > maxByEl[el]) maxByEl[el] = sc;
  });
  return Object.keys(maxByEl).map(function (k) { return maxByEl[k]; });
}

function adminToggleEvaluation(token, evalId, open) {
  requireAdmin_(token);
  var row = findRow_('평가', '평가ID', evalId);
  if (!row) throw new Error('평가를 찾을 수 없습니다.');
  writeCell_(getSheet_('평가'), '평가', row._row, '공개여부', open ? '공개' : '비공개');
  return { ok: true };
}

function adminDeleteEvaluation(token, evalId) {
  requireAdmin_(token);
  var answers = readAll_('답안').filter(function (a) { return a['평가ID'] === evalId; });
  if (answers.length) throw new Error('제출된 답안이 ' + answers.length + '건 있어 삭제할 수 없습니다. [답안 관리]에서 먼저 초기화하거나 비공개로 돌려 두세요.');

  [['문항', '문항'], ['루브릭', '루브릭'], ['임시저장', '임시저장']].forEach(function (pair) {
    var name = pair[0];
    var sh = getSheet_(name);
    readAll_(name)
      .filter(function (r) { return r['평가ID'] === evalId; })
      .sort(function (a, b) { return b._row - a._row; })
      .forEach(function (r) { sh.deleteRow(r._row); });
    invalidate_(name);
  });

  var row = findRow_('평가', '평가ID', evalId);
  if (row) deleteRow_('평가', row._row);
  return { ok: true };
}

/* ------------------------------------------------------------
 * 답안 초기화
 * ---------------------------------------------------------- */

/** 한 평가의 제출자 목록 (학급·번호 순) */
function adminGetAnswerOverview(token, evalId) {
  requireAdmin_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e) throw new Error('평가를 찾을 수 없습니다.');

  var itemCount = readAll_('문항').filter(function (q) { return q['평가ID'] === evalId; }).length;

  var byStu = {};
  readAll_('답안').forEach(function (a) {
    if (a['평가ID'] !== evalId) return;
    var k = a['학급'] + '\t' + a['번호'];
    if (!byStu[k]) {
      byStu[k] = { 학급: a['학급'], 번호: a['번호'], 이름: a['이름'], 제출시각: a['제출시각'], 답안수: 0, 확정수: 0 };
    }
    byStu[k].답안수++;
    if (a['상태'] === ST_CONFIRMED) byStu[k].확정수++;
  });

  var list = Object.keys(byStu).map(function (k) { return byStu[k]; }).sort(function (x, y) {
    var cx = CLASS_LIST.indexOf(x.학급), cy = CLASS_LIST.indexOf(y.학급);
    if (cx !== cy) return cx - cy;
    return (Number(x.번호) || 0) - (Number(y.번호) || 0);
  });

  return { 평가ID: e['평가ID'], 평가명: e['평가명'], 문항수: itemCount, classes: CLASS_LIST, list: list };
}

/**
 * 답안 초기화.
 *   classroom 비움            → 이 평가의 모든 학급
 *   classroom 만              → 그 학급 전체
 *   classroom + number        → 학생 한 명
 * 확정 점수·AI 평가까지 함께 지워진다. 학생은 처음부터 다시 쓸 수 있다.
 */
function adminResetAnswers(token, evalId, classroom, number) {
  requireAdmin_(token);
  return resetAnswers_(evalId, classroom, number);
}

/**
 * 교사: 우리 반 답안 초기화.
 *   number 를 주면 그 학생만, 비우면 이 평가의 우리 반 전체
 */
function teacherResetAnswers(token, evalId, number) {
  var s = myClass_(token);
  var ev = findRow_('평가', '평가ID', evalId);
  if (!ev || !isTargetClass_(ev, s.classroom)) throw new Error('우리 반 대상 평가가 아닙니다.');
  return resetAnswers_(evalId, s.classroom, number);
}

/** 답안 초기화 공통 (관리자·교사) */
function resetAnswers_(evalId, classroom, number) {
  if (!findRow_('평가', '평가ID', evalId)) throw new Error('평가를 찾을 수 없습니다.');

  var cls = String(classroom || '').trim();
  var num = String(number || '').trim();
  if (cls && CLASS_LIST.indexOf(cls) < 0) throw new Error('학급이 올바르지 않습니다.');
  if (num && !cls) throw new Error('학생을 지정하려면 학급도 필요합니다.');

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    invalidate_('답안'); // 잠금 안에서 최신 상태로 다시 읽는다
    var targets = readAll_('답안').filter(function (a) {
      if (a['평가ID'] !== evalId) return false;
      if (cls && String(a['학급']) !== cls) return false;
      if (num && !numEq_(a['번호'], num)) return false;
      return true;
    });
    if (!targets.length) return { ok: true, rows: 0, students: 0, confirmed: 0 };

    var students = {};
    var confirmed = 0;
    targets.forEach(function (a) {
      students[a['학급'] + '\t' + a['번호']] = true;
      if (a['상태'] === ST_CONFIRMED) confirmed++;
    });

    deleteRowsGrouped_('답안', targets.map(function (a) { return a._row; }));

    return { ok: true, rows: targets.length, students: Object.keys(students).length, confirmed: confirmed };
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------
 * AI 채점 점검 — 교사가 "AI와 판정이 다름"으로 표시한 답안 모아 보기
 * ---------------------------------------------------------- */

/**
 * 한 평가의 AI 채점과 교사 확정의 일치 정도 + 판정이 다른 사례 목록.
 * 이름·번호는 담지 않는다. (학급과 일련번호만)
 */
function adminGetAiReview(token, evalId) {
  requireAdmin_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e) throw new Error('평가를 찾을 수 없습니다.');

  var items = itemsOfEvaluation_(evalId);
  var itemById = {};
  var stats = {};
  items.forEach(function (q) {
    itemById[q['문항ID']] = q;
    stats[q['문항ID']] = { 순서: q['순서'], 배점: q['배점'], 확정: 0, 점수같음: 0, 판정다름: 0, AI더높음: 0, AI더낮음: 0 };
  });

  var cases = [];
  var seq = 0;
  readAll_('답안').forEach(function (a) {
    if (a['평가ID'] !== evalId) return;
    var st = stats[a['문항ID']];
    if (!st) return;
    var confirmed = a['상태'] === ST_CONFIRMED && a['확정점수'] !== '';
    var hasAi = a['AI예상점수'] !== '';
    if (confirmed && hasAi) {
      st.확정++;
      var diff = Number(a['AI예상점수']) - Number(a['확정점수']);
      if (Math.abs(diff) < 0.001) st.점수같음++;
      else if (diff > 0) st.AI더높음++;
      else st.AI더낮음++;
    }
    if (a['판정다름'] === '예') {
      st.판정다름++;
      seq++;
      var q = itemById[a['문항ID']];
      cases.push({
        사례: seq,
        학급: a['학급'],
        문항번호: q['순서'],
        배점: q['배점'],
        답안: a['답안'],
        AI요소별점수: a['AI요소별점수'],
        AI평가내용: a['AI평가내용'],
        AI예상점수: a['AI예상점수'],
        확정점수: a['확정점수'],
        교사의견: a['교사의견'],
        의견시각: a['의견시각'],
        AI모델: a['AI모델']
      });
    }
  });

  return {
    평가ID: e['평가ID'],
    평가명: e['평가명'],
    AI지문방식: passageMode_(e),
    문항: items.map(function (q) {
      return {
        순서: q['순서'], 유형: q['유형'], 배점: q['배점'], 문항: q['문항'], 예시답안: q['예시답안'],
        인정표현: q['인정표현'], 맞춤법반영: q['맞춤법반영'], 근거범위: q['근거범위'], 루브릭: q['루브릭'],
        채점유의사항: q['채점유의사항'], 교사채점: q['교사채점'],
        통계: stats[q['문항ID']]
      };
    }),
    사례: cases.sort(function (x, y) { return x.문항번호 - y.문항번호 || x.사례 - y.사례; })
  };
}

/* ------------------------------------------------------------
 * 설정
 * ---------------------------------------------------------- */

function adminGetSettings(token) {
  requireAdmin_(token);
  var key = PROP.getProperty('GEMINI_API_KEY') || '';
  return {
    apiKeySet: !!key,
    apiKeyTail: key ? '…' + key.slice(-4) : '',
    apiKeyLength: key.length,
    apiKeyHead: key ? key.substring(0, 4) : '',
    apiKeyNewFormat: key.indexOf('AQ.') === 0,
    authMode: PROP.getProperty('GEMINI_AUTH_MODE') || '(아직 확인 안 됨)',
    model: getGeminiModel_(),
    fallbackModel: getFallbackModel_(),
    defaultModel: DEFAULT_GEMINI_MODEL,
    grading: getGradingSettings_(),
    spreadsheetUrl: getSS_().getUrl(),
    structureProblems: checkSheetStructure_()
  };
}

/**
 * 설정 저장.
 * 저장한 뒤 곧바로 다시 읽어 확인한다. 저장이 안 됐는데 성공으로 보이는 일이 없도록.
 */
function adminSaveSettings(token, apiKey, model, fallbackModel) {
  requireAdmin_(token);
  var saved = { keyChanged: false, modelChanged: false };

  if (apiKey) {
    // 붙여넣을 때 섞여 들어오는 공백·줄바꿈·따옴표를 털어낸다
    var clean = String(apiKey).replace(/\s+/g, '').replace(/^["']|["']$/g, '');
    if (!clean) throw new Error('입력한 키가 비어 있습니다.');
    PROP.setProperty('GEMINI_API_KEY', clean);
    var back = PROP.getProperty('GEMINI_API_KEY');
    if (back !== clean) throw new Error('키 저장을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    saved.keyChanged = true;
  }

  if (model) {
    var m = String(model).trim();
    PROP.setProperty('GEMINI_MODEL', m);
    if (PROP.getProperty('GEMINI_MODEL') !== m) throw new Error('모델 저장을 확인하지 못했습니다.');
    saved.modelChanged = true;
  }

  // 보조 모델은 빈 문자열로 지울 수 있어야 하므로 undefined 인지로 구분한다
  if (fallbackModel !== undefined && fallbackModel !== null) {
    PROP.setProperty('GEMINI_FALLBACK_MODEL', String(fallbackModel).trim());
  }

  var key = PROP.getProperty('GEMINI_API_KEY') || '';
  return {
    ok: true,
    keyChanged: saved.keyChanged,
    modelChanged: saved.modelChanged,
    fallbackModel: getFallbackModel_(),
    apiKeySet: !!key,
    apiKeyTail: key ? '…' + key.slice(-4) : '',
    apiKeyLength: key.length,
    model: getGeminiModel_()
  };
}

/** 채점 방식 설정 저장: 제출 즉시 자동 채점, 묶음 크기, 총평 */
function adminSaveGradingSettings(token, autoEval, batchSize, summary, thinking) {
  requireAdmin_(token);
  var size = Math.round(Number(batchSize));
  if (isNaN(size) || size < 1 || size > MAX_BATCH_SIZE) {
    throw new Error('묶음 크기는 1 ~ ' + MAX_BATCH_SIZE + '명 사이로 입력하세요.');
  }
  PROP.setProperty('AUTO_EVAL', autoEval ? 'on' : 'off');
  PROP.setProperty('BATCH_SIZE', String(size));
  PROP.setProperty('AI_SUMMARY', summary ? 'on' : 'off');
  if (thinking !== undefined && thinking !== null) PROP.setProperty('AI_THINKING', thinking ? 'on' : 'off');
  return { ok: true, grading: getGradingSettings_() };
}

/** 저장과 테스트를 한 번에. 입력란에 값이 있으면 먼저 저장한 뒤 테스트한다. */
function adminSaveAndTest(token, apiKey, model) {
  requireAdmin_(token);
  var saved = adminSaveSettings(token, apiKey, model);
  var test = adminTestGemini(token);
  return { saved: saved, test: test };
}

/** 서버가 실제로 무엇을 들고 있는지 그대로 보여 준다 */
function adminDiagnostics(token) {
  requireAdmin_(token);
  var all = PROP.getProperties();
  var key = all['GEMINI_API_KEY'] || '';
  // 아래 둘은 추가 권한이 필요할 수 있다. 실패해도 진단 전체가 멈추지 않게 감싼다.
  var scriptId = '(확인 불가)';
  try { scriptId = ScriptApp.getScriptId(); } catch (e1) { scriptId = '(권한 없음: ' + e1.message + ')'; }
  var account = '(확인 불가)';
  try { account = Session.getEffectiveUser().getEmail() || '(빈 값)'; } catch (e2) { account = '(권한 없음)'; }

  return {
    스크립트ID: scriptId,
    실행계정: account,
    스크립트속성목록: Object.keys(all).sort().join(', ') || '(없음)',
    API키등록: key ? '등록됨' : '없음',
    API키길이: key.length,
    API키모양: key ? key.substring(0, 4) + '…' + key.slice(-4) : '-',
    모델: getGeminiModel_(),
    스프레드시트ID: PROP.getProperty('SPREADSHEET_ID') || '(미설정)',
    시트구조: checkSheetStructure_().join(' / ') || '이상 없음'
  };
}

/** 저장된 키·모델로 실제 호출이 되는지 확인 */
function adminTestGemini(token) {
  requireAdmin_(token);
  try {
    var r = callGemini_([
      '아래 형식에 맞춰 연결 확인용으로만 답하세요.',
      '요소별에는 평가요소 "연결확인", 판정수준 "상", 점수 1, 근거 "정상"을 넣고,',
      '총평은 "연결 정상", 예상점수는 1로 하세요.'
    ].join('\n'));
    return { ok: true, model: getGeminiModel_(), sample: r['총평'] };
  } catch (err) {
    return { ok: false, model: getGeminiModel_(), message: '모델: ' + getGeminiModel_() + '\n' + err.message };
  }
}

/** 이 키로 쓸 수 있는 모델 목록 */
function adminListModels(token) {
  requireAdmin_(token);
  try {
    return listGeminiModels_();
  } catch (err) {
    return { ok: false, message: err.message, hint: '' };
  }
}

/** 모든 반의 밀린 AI 평가를 반별 묶음으로 돌린다 (실행 시간 한도 안에서) */
function adminRunPending(token) {
  requireAdmin_(token);
  var r = runPendingBatches_(function () { return true; }, 4 * 60 * 1000);
  return { ok: true, processed: r.processed, remaining: r.remaining, failed: r.failed };
}


/* ============================================================
 * 교사 — 학생 관리, 답안 조회, 점수 확정, 대시보드
 * ========================================================== */

function myClass_(token) {
  var s = requireTeacher_(token);
  if (s.classroom === NO_HOMEROOM) throw new Error('담임 학급이 없는 계정입니다. 관리자 화면을 이용하세요.');
  return s;
}

/* ------------------------------------------------------------
 * 학생 관리
 * ---------------------------------------------------------- */

/**
 * 학생 비밀번호 초기값: 학년 + 반 + 번호 두 자리
 *   6-3 1번  → 6301
 *   6-12 7번 → 61207
 */
function defaultStudentPassword_(classroom, number) {
  var m = String(classroom).match(/^(\d+)-(\d+)$/);
  var n = String(Number(String(number).trim()) || String(number).trim());
  if (/^\d$/.test(n)) n = '0' + n;
  if (!m) return String(classroom).replace(/\D/g, '') + n;
  return m[1] + m[2] + n;
}

/* ---------- 학급을 받아 처리하는 공통 함수 (교사·관리자가 함께 쓴다) ---------- */

function checkClass_(cls) {
  cls = String(cls || '').trim();
  if (CLASS_LIST.indexOf(cls) < 0) throw new Error('학급을 올바르게 선택하세요.');
  return cls;
}

function studentInClass_(cls, studentId) {
  var row = findRow_('학생', '학생ID', studentId);
  if (!row || String(row['학급']) !== String(cls)) throw new Error('이 학급의 학생이 아닙니다.');
  return row;
}

function studentsOf_(cls) {
  return readAll_('학생')
    .filter(function (r) { return String(r['학급']) === String(cls); })
    .sort(function (a, b) { return (Number(a['번호']) || 0) - (Number(b['번호']) || 0); })
    .map(function (r) {
      return { 학생ID: r['학생ID'], 학급: r['학급'], 번호: r['번호'], 이름: r['이름'] };
    });
}

function addStudent_(cls, number, name, password) {
  var num = String(number || '').trim();
  var nm = String(name || '').trim();
  if (!num || !nm) throw new Error('번호와 이름을 모두 입력하세요.');
  var pw = String(password || '').trim() ? String(password) : defaultStudentPassword_(cls, num);
  if (pw.length < 4) throw new Error('비밀번호는 4자 이상이어야 합니다.');

  var dup = readAll_('학생').some(function (r) {
    return String(r['학급']) === String(cls) && numEq_(r['번호'], num);
  });
  if (dup) throw new Error(cls + ' ' + num + '번은 이미 등록되어 있습니다.');

  appendRow_('학생', {
    '학생ID': newId_('S'),
    '학급': cls,
    '번호': num,           // 텍스트 서식이라 "01" 도 그대로 저장된다
    '이름': nm,
    '비밀번호해시': hashPassword_(pw),
    '등록일': new Date()
  });
  return { ok: true, 초기비밀번호: String(password || '').trim() ? '' : pw };
}

/**
 * 일괄 등록: 한 줄에 "번호<탭 또는 쉼표>이름<탭 또는 쉼표>비밀번호"
 * 비밀번호를 생략하면 학년반번호 (예: 6-3 1번 → 6301)
 */
function bulkAddStudents_(cls, text) {
  var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(String);
  if (!lines.length) throw new Error('붙여넣은 내용이 없습니다.');

  var existing = {};
  readAll_('학생').forEach(function (r) {
    if (String(r['학급']) === String(cls)) existing[String(Number(r['번호']) || r['번호'])] = true;
  });

  var added = 0, skipped = [];
  lines.forEach(function (line) {
    var parts = line.split(/[\t,]/).map(function (p) { return p.trim(); });
    var num = parts[0], nm = parts[1], pw = parts[2];
    if (!num || !nm) { skipped.push(line + ' (형식 오류)'); return; }
    var key = String(Number(num) || num);
    if (existing[key]) { skipped.push(line + ' (번호 중복)'); return; }
    if (!pw) pw = defaultStudentPassword_(cls, num);
    if (pw.length < 4) { skipped.push(line + ' (비밀번호 4자 미만)'); return; }
    appendRow_('학생', {
      '학생ID': newId_('S'),
      '학급': cls,
      '번호': num,
      '이름': nm,
      '비밀번호해시': hashPassword_(pw),
      '등록일': new Date()
    });
    existing[key] = true;
    added++;
  });
  return { ok: true, added: added, skipped: skipped };
}

function updateStudent_(cls, studentId, number, name) {
  var row = studentInClass_(cls, studentId);
  var num = String(number || '').trim();
  var nm = String(name || '').trim();
  if (!num || !nm) throw new Error('번호와 이름을 모두 입력하세요.');
  var dup = readAll_('학생').some(function (r) {
    return r['학생ID'] !== studentId && String(r['학급']) === String(cls) && numEq_(r['번호'], num);
  });
  if (dup) throw new Error(cls + ' ' + num + '번은 이미 등록되어 있습니다.');
  writeFields_(getSheet_('학생'), '학생', row._row, { '번호': num, '이름': nm });
  return { ok: true };
}

function setStudentPassword_(cls, studentId, newPassword) {
  var row = studentInClass_(cls, studentId);
  if (!newPassword || String(newPassword).length < 4) throw new Error('비밀번호는 4자 이상이어야 합니다.');
  writeFields_(getSheet_('학생'), '학생', row._row, { '비밀번호해시': hashPassword_(newPassword) });
  return { ok: true };
}

/** 한 명을 학년반번호로 초기화 */
function resetStudentPasswordDefault_(cls, studentId) {
  var row = studentInClass_(cls, studentId);
  var pw = defaultStudentPassword_(cls, row['번호']);
  writeFields_(getSheet_('학생'), '학생', row._row, { '비밀번호해시': hashPassword_(pw) });
  return { ok: true, 비밀번호: pw };
}

/** 한 반 전체를 학년반번호로 초기화 */
function resetClassPasswords_(cls) {
  var sh = getSheet_('학생');
  var rows = readAll_('학생').filter(function (r) { return String(r['학급']) === String(cls); });
  rows.forEach(function (r) {
    sh.getRange(r._row, colIndex_('학생', '비밀번호해시')).setNumberFormat('@')
      .setValue(hashPassword_(defaultStudentPassword_(cls, r['번호'])));
  });
  invalidate_('학생');
  return { ok: true, count: rows.length };
}

function deleteStudent_(cls, studentId) {
  var row = studentInClass_(cls, studentId);
  deleteRow_('학생', row._row);
  return { ok: true };
}

/* ---------- 교사: 우리 반만 ---------- */

function teacherGetStudents(token) {
  return studentsOf_(myClass_(token).classroom);
}

function teacherAddStudent(token, number, name, password) {
  return addStudent_(myClass_(token).classroom, number, name, password);
}

function teacherBulkAddStudents(token, text) {
  return bulkAddStudents_(myClass_(token).classroom, text);
}

function teacherUpdateStudent(token, studentId, number, name) {
  return updateStudent_(myClass_(token).classroom, studentId, number, name);
}

function teacherResetStudentPassword(token, studentId, newPassword) {
  return setStudentPassword_(myClass_(token).classroom, studentId, newPassword);
}

function teacherResetStudentPasswordDefault(token, studentId) {
  return resetStudentPasswordDefault_(myClass_(token).classroom, studentId);
}

function teacherResetAllStudentPasswords(token) {
  return resetClassPasswords_(myClass_(token).classroom);
}

function teacherDeleteStudent(token, studentId) {
  return deleteStudent_(myClass_(token).classroom, studentId);
}

/* ---------- 관리자: 반을 골라서 ---------- */

function adminGetStudents(token, classroom) {
  requireAdmin_(token);
  var cls = checkClass_(classroom);
  var counts = {};
  readAll_('학생').forEach(function (r) { counts[r['학급']] = (counts[r['학급']] || 0) + 1; });
  return { classroom: cls, classes: CLASS_LIST, counts: counts, list: studentsOf_(cls) };
}

function adminAddStudent(token, classroom, number, name, password) {
  requireAdmin_(token);
  return addStudent_(checkClass_(classroom), number, name, password);
}

function adminBulkAddStudents(token, classroom, text) {
  requireAdmin_(token);
  return bulkAddStudents_(checkClass_(classroom), text);
}

function adminUpdateStudent(token, classroom, studentId, number, name) {
  requireAdmin_(token);
  return updateStudent_(checkClass_(classroom), studentId, number, name);
}

function adminSetStudentPassword(token, classroom, studentId, newPassword) {
  requireAdmin_(token);
  return setStudentPassword_(checkClass_(classroom), studentId, newPassword);
}

function adminResetStudentPasswordDefault(token, classroom, studentId) {
  requireAdmin_(token);
  return resetStudentPasswordDefault_(checkClass_(classroom), studentId);
}

function adminResetClassPasswords(token, classroom) {
  requireAdmin_(token);
  return resetClassPasswords_(checkClass_(classroom));
}

function adminDeleteStudent(token, classroom, studentId) {
  requireAdmin_(token);
  return deleteStudent_(checkClass_(classroom), studentId);
}

/* ------------------------------------------------------------
 * 답안 확인 · 채점
 * ---------------------------------------------------------- */

/** 여러 문항의 상태를 학생 한 명의 상태 하나로 요약한다 */
function summarizeStatus_(rows, itemCount) {
  if (!rows.length) return '미제출';
  var confirmed = rows.filter(function (r) { return r['상태'] === ST_CONFIRMED; }).length;
  if (confirmed === itemCount && itemCount > 0) return ST_CONFIRMED;
  if (confirmed > 0) return '일부확정';
  var ai = rows.filter(function (r) { return r['상태'] !== ST_TEACHER; });
  if (!ai.length) return ST_TEACHER;
  if (ai.some(function (r) { return r['상태'] === ST_AI_FAIL; })) return ST_AI_FAIL;
  if (ai.every(function (r) { return r['상태'] === ST_AI_DONE; })) return ST_AI_DONE;
  if (ai.some(function (r) { return r['상태'] === ST_AI_RUNNING; })) return ST_AI_RUNNING;
  return ST_SUBMITTED;
}

function sumNum_(list, key) {
  var t = 0;
  list.forEach(function (r) { var n = Number(r[key]); if (!isNaN(n)) t += n; });
  return Math.round(t * 100) / 100;
}

/** 우리 반이 대상인 평가 목록 + 제출·확정 현황 */
function teacherGetEvaluations(token) {
  var s = myClass_(token);
  var subjects = {};
  readAll_('교과').forEach(function (r) { subjects[r['교과ID']] = r['교과명']; });

  var itemsByEval = {};
  readAll_('문항').forEach(function (q) {
    if (!itemsByEval[q['평가ID']]) itemsByEval[q['평가ID']] = [];
    itemsByEval[q['평가ID']].push(q);
  });

  var total = readAll_('학생').filter(function (r) { return String(r['학급']) === String(s.classroom); }).length;
  var answers = readAll_('답안').filter(function (a) { return String(a['학급']) === String(s.classroom); });

  return readAll_('평가')
    .filter(function (e) { return isTargetClass_(e, s.classroom); })
    .map(function (e) {
      var items = itemsByEval[e['평가ID']] || [];
      var maxScore = 0;
      items.forEach(function (q) { maxScore += Number(q['배점']) || 0; });

      var mine = answers.filter(function (a) { return a['평가ID'] === e['평가ID']; });
      var byStudent = {};
      mine.forEach(function (a) {
        var k = String(a['번호']);
        if (!byStudent[k]) byStudent[k] = [];
        byStudent[k].push(a);
      });
      var nums = Object.keys(byStudent);
      var doneCount = nums.filter(function (k) {
        return byStudent[k].filter(function (a) { return a['상태'] === ST_CONFIRMED; }).length === items.length && items.length > 0;
      }).length;

      return {
        평가ID: e['평가ID'],
        교과명: subjects[e['교과ID']] || '(교과 없음)',
        평가명: e['평가명'],
        문항수: items.length,
        총배점: maxScore,
        공개여부: e['공개여부'],
        학생수: total,
        제출인원: nums.length,
        확정인원: doneCount
      };
    });
}

/** 한 평가의 우리 반 제출 현황 (미제출 학생 포함) */
function teacherGetSubmissions(token, evalId) {
  var s = myClass_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e || !isTargetClass_(e, s.classroom)) throw new Error('우리 반 대상 평가가 아닙니다.');

  var items = itemsOfEvaluation_(evalId);
  var maxScore = 0;
  items.forEach(function (q) { maxScore += Number(q['배점']) || 0; });

  var students = readAll_('학생')
    .filter(function (r) { return String(r['학급']) === String(s.classroom); })
    .sort(function (a, b) { return (Number(a['번호']) || 0) - (Number(b['번호']) || 0); });

  var byNum = {};
  readAll_('답안').forEach(function (a) {
    if (a['평가ID'] !== evalId || String(a['학급']) !== String(s.classroom)) return;
    var k = String(a['번호']);
    if (!byNum[k]) byNum[k] = [];
    byNum[k].push(a);
  });

  var rows = students.map(function (st) {
    var mine = byNum[String(st['번호'])] || [];
    var confirmed = mine.filter(function (a) { return a['상태'] === ST_CONFIRMED; });
    return {
      번호: st['번호'],
      이름: st['이름'],
      제출: mine.length > 0,
      상태: summarizeStatus_(mine, items.length),
      제출시각: mine.length ? mine[0]['제출시각'] : '',
      확정문항수: confirmed.length,
      AI예상합: mine.length ? sumNum_(mine, 'AI예상점수') : '',
      확정합: confirmed.length ? sumNum_(confirmed, '확정점수') : ''
    };
  });

  var waiting = 0;
  Object.keys(byNum).forEach(function (k) {
    if (byNum[k].some(function (a) {
      return a['상태'] === ST_SUBMITTED || a['상태'] === ST_AI_RUNNING || a['상태'] === ST_AI_FAIL;
    })) waiting++;
  });

  return {
    평가: {
      평가ID: e['평가ID'],
      평가명: e['평가명'],
      지문제목: e['지문제목'],
      지문: e['지문'],
      문항수: items.length,
      총배점: maxScore
    },
    대기인원: waiting,
    묶음크기: getGradingSettings_().batchSize,
    rows: rows
  };
}

/** 학생 한 명의 전 문항 답안 + AI 평가 + 점수 */
function teacherGetStudentAnswers(token, evalId, number) {
  var s = myClass_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e || !isTargetClass_(e, s.classroom)) throw new Error('우리 반 대상 평가가 아닙니다.');

  var num = String(number).trim();
  var mine = readAll_('답안').filter(function (a) {
    return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom) && numEq_(a['번호'], num);
  });
  if (!mine.length) throw new Error('제출한 답안이 없습니다.');

  var byItem = {};
  mine.forEach(function (a) { byItem[a['문항ID']] = a; });

  var items = itemsOfEvaluation_(evalId);
  var maxScore = 0;
  items.forEach(function (q) { maxScore += Number(q['배점']) || 0; });

  var list = items.map(function (q) {
    var a = byItem[q['문항ID']] || null;
    return {
      문항ID: q['문항ID'],
      순서: q['순서'],
      유형: q['유형'],
      배점: q['배점'],
      문항지문: q['문항지문'],
      문항: q['문항'],
      예시답안: q['예시답안'],
      루브릭: q['루브릭'],
      채점유의사항: q['채점유의사항'],
      교사채점: q['교사채점'],
      문제: q['문제'],
      답안ID: a ? a['답안ID'] : '',
      답안: a ? a['답안'] : '',
      상태: a ? a['상태'] : '미제출',
      AI평가내용: a ? a['AI평가내용'] : '',
      AI요소별점수: a ? a['AI요소별점수'] : '',
      AI요소상세: a ? parseJson_(a['AI요소상세']) : null,
      확정요소점수: a ? parseJson_(a['확정요소점수']) : null,
      감점사유: a ? String(a['감점사유'] || '') : '',
      제출방식: a ? String(a['제출방식'] || '') : '',
      AI예상점수: a ? a['AI예상점수'] : '',
      AI모델: a ? a['AI모델'] : '',
      판정다름: a ? (a['판정다름'] === '예') : false,
      교사의견: a ? a['교사의견'] : '',
      확정점수: a ? a['확정점수'] : ''
    };
  });

  var confirmed = mine.filter(function (a) { return a['상태'] === ST_CONFIRMED; });

  return {
    평가: {
      평가ID: e['평가ID'], 평가명: e['평가명'],
      지문제목: e['지문제목'], 지문: e['지문'], 총배점: maxScore
    },
    학생: { 번호: mine[0]['번호'], 이름: mine[0]['이름'], 제출시각: mine[0]['제출시각'] },
    확정문항수: confirmed.length,
    문항수: items.length,
    확정합: confirmed.length ? sumNum_(confirmed, '확정점수') : '',
    AI예상합: sumNum_(mine, 'AI예상점수'),
    피드백: feedbackFor_(e, items, mine),
    문항: list
  };
}

/* ------------------------------------------------------------
 * 채점 결과 PDF — 학생 한 명 또는 우리 반 제출자 전체
 * HTML 을 만들어 PDF 로 바꾼 뒤 base64 로 화면에 보낸다. 드라이브에 파일을 만들지 않는다.
 * ---------------------------------------------------------- */

function escHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function htmlLines_(s) {
  return escHtml_(s).replace(/\r?\n/g, '<br>');
}

function safeFileName_(s) {
  return String(s || '').replace(/[\\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim().substring(0, 80);
}

function reportCss_() {
  return [
    'body{font-family:"Noto Sans KR","Malgun Gothic",sans-serif;font-size:10.5pt;color:#1f2430;line-height:1.6;}',
    'h1{font-size:15pt;margin:0 0 4px;}',
    '.meta{color:#6b7280;font-size:9.5pt;margin-bottom:10px;}',
    'table.sum{border-collapse:collapse;margin:6px 0 14px;}',
    'table.sum td{border:1px solid #d9dce1;padding:5px 12px;font-size:10pt;}',
    'table.sum td.k{background:#f3f4f6;font-weight:bold;}',
    '.item{border:1px solid #d9dce1;margin:0 0 12px;}',
    '.ih{background:#eef1ff;padding:6px 10px;font-weight:bold;}',
    '.sec{padding:6px 10px;border-top:1px solid #eceef1;}',
    '.lb{font-size:9pt;color:#6b7280;font-weight:bold;margin-bottom:2px;}',
    '.note{background:#fdf4e3;}',
    '.fail{color:#b42318;}',
    '.fb{border-color:#c9d3ff;}',
    '.ih .sc{float:right;font-weight:700;}',
    '.ih .sc.pred{color:#9a5b00;font-weight:600;}',
    '.fb .ih{background:#e8f6ee;}',
    '.foot{color:#9ca3af;font-size:8.5pt;margin-top:8px;}'
  ].join('');
}

/** 학생 한 명 분량의 HTML — 학생·학부모에게 줄 수 있도록 AI 관련 표시는 넣지 않는다 */
function studentReportHtml_(ev, items, stu, rows, maxScore) {
  var byItem = {};
  rows.forEach(function (a) { byItem[a['문항ID']] = a; });
  var confirmed = rows.filter(function (a) { return a['상태'] === ST_CONFIRMED && a['확정점수'] !== ''; });
  var total = confirmed.length ? sumNum_(confirmed, '확정점수') : '-';
  var pending = confirmed.length < items.length;

  // 문항별 점수: 확정했으면 확정 점수, 아니면 예상 점수
  var itemScore = function (a) {
    if (!a) return { v: '', kind: 'none' };
    if (a['상태'] === ST_CONFIRMED && a['확정점수'] !== '') return { v: Number(a['확정점수']), kind: 'conf' };
    if (a['AI예상점수'] !== '' && a['AI예상점수'] !== null && a['상태'] !== ST_AI_FAIL) return { v: Number(a['AI예상점수']), kind: 'pred' };
    return { v: '', kind: 'none' };
  };
  var mixed = 0, mixedAll = true;
  items.forEach(function (q) {
    var sc = itemScore(byItem[q['문항ID']]);
    if (sc.kind === 'none') mixedAll = false; else mixed += sc.v;
  });
  mixed = Math.round(mixed * 100) / 100;

  var h = [];
  h.push('<h1>' + escHtml_(ev['평가명']) + '</h1>');
  h.push('<div class="meta">' + escHtml_(stu.classroom) + ' ' + escHtml_(stu.number) + '번 ' + escHtml_(stu.name) +
         ' · 제출 ' + escHtml_(rows[0]['제출시각']) + '</div>');
  var sumRows = '<tr><td class="k">' + (pending ? '확정 점수' : '점수') + '</td><td><b>' + total + ' / ' + maxScore + '</b>' +
         (pending ? ' (확정 ' + confirmed.length + ' / ' + items.length + '문항)' : '') + '</td></tr>';
  if (pending) {
    sumRows += '<tr><td class="k">예상 합계</td><td><b>' + mixed + ' / ' + maxScore + '</b>' +
      ' (확정 전 문항은 예상 점수로 더함' + (mixedAll ? '' : ', 채점 전 문항은 0점으로 계산') + ')</td></tr>';
  }
  h.push('<table class="sum">' + sumRows + '</table>');

  var fbByLast = {};
  feedbackFor_(ev, items, rows).forEach(function (g) {
    if (g.피드백) fbByLast[g.문항순서[g.문항순서.length - 1]] = g;
  });

  items.forEach(function (q) {
    var a = byItem[q['문항ID']];
    h.push('<div class="item">');
    var sc = itemScore(a);
    var scTxt = sc.kind === 'conf' ? '<span class="sc">' + sc.v + ' / ' + q['배점'] + '점</span>'
      : sc.kind === 'pred' ? '<span class="sc pred">예상 ' + sc.v + ' / ' + q['배점'] + '점 (확정 전)</span>'
      : '<span class="sc pred">채점 전</span>';
    h.push('<div class="ih">' + q['순서'] + '번 문항 (' + escHtml_(q['유형']) + ', ' + q['배점'] + '점)' + scTxt + '</div>');
    h.push('<div class="sec"><div class="lb">문항</div>' + htmlLines_(q['문항']) + '</div>');
    h.push('<div class="sec"><div class="lb">학생 답안</div>' + (a ? htmlLines_(a['답안']) : '-') + '</div>');

    var result = '';
    if (a && a['상태'] !== ST_AI_FAIL && String(a['AI평가내용'] || '').trim()) {
      result = String(a['AI평가내용']).replace(/AI가 이 요소를 판정하지 않았습니다\./g, '판정 없음');
    }
    var conf = a && a['상태'] === ST_CONFIRMED && a['확정점수'] !== '';
    if (conf && String(a['감점사유'] || '').trim()) {
      h.push('<div class="sec"><div class="lb">감점 사유</div>' + htmlLines_(a['감점사유']) + '</div>');
    }
    if (q['교사채점'] === '예') {
      h.push('<div class="sec"><div class="lb">평가 결과</div>' +
             (conf ? '선생님이 채점했습니다. (' + a['확정점수'] + ' / ' + q['배점'] + '점)' : '선생님이 채점하는 중입니다.') + '</div>');
    } else {
      h.push('<div class="sec"><div class="lb">평가 결과</div>' +
             (result ? htmlLines_(result) : '평가 결과가 아직 없습니다.') + '</div>');
    }
    h.push('</div>');
    var g = fbByLast[q['순서']];
    if (g) {
      h.push('<div class="item fb"><div class="ih">' + escHtml_(g.이름) + ' 피드백 — ' + g.점수 + ' / ' + g.만점 + '점 · ' + g.수준 + '</div>' +
             '<div class="sec">' + htmlLines_(g.피드백) + '</div></div>');
    }
  });
  return h.join('');
}

/**
 * number 를 주면 그 학생만, 비우면 우리 반 제출자 전체 (학생마다 새 쪽에서 시작)
 * 반환: { fileName, base64, count }
 */
function teacherExportPdf(token, evalId, number) {
  var s = myClass_(token);
  var ev = findRow_('평가', '평가ID', evalId);
  if (!ev || !isTargetClass_(ev, s.classroom)) throw new Error('우리 반 대상 평가가 아닙니다.');

  var items = itemsOfEvaluation_(evalId);
  var maxScore = 0;
  items.forEach(function (q) { maxScore += Number(q['배점']) || 0; });

  var num = String(number || '').trim();
  var byNum = {};
  readAll_('답안').forEach(function (a) {
    if (a['평가ID'] !== evalId || String(a['학급']) !== String(s.classroom)) return;
    if (num && !numEq_(a['번호'], num)) return;
    var k = String(Number(a['번호']) || a['번호']);
    if (!byNum[k]) byNum[k] = [];
    byNum[k].push(a);
  });
  var keys = Object.keys(byNum).sort(function (x, y) { return (Number(x) || 0) - (Number(y) || 0); });
  if (!keys.length) throw new Error(num ? '이 학생의 제출 답안이 없습니다.' : '제출한 학생이 없습니다.');

  var stamp = fmtDateTime_(new Date());
  var body = keys.map(function (k, i) {
    var rows = byNum[k];
    var stu = { classroom: s.classroom, number: rows[0]['번호'], name: rows[0]['이름'] };
    return '<div' + (i > 0 ? ' style="page-break-before:always"' : '') + '>' +
           studentReportHtml_(ev, items, stu, rows, maxScore) +
           '<div class="foot">' + escHtml_(APP_INFO.이름) + ' v' + APP_INFO.버전 + ' · 출력 ' + stamp + '</div></div>';
  }).join('');

  var html = '<html><head><meta charset="utf-8"><style>' + reportCss_() + '</style></head><body>' + body + '</body></html>';
  var pdf = Utilities.newBlob(html, 'text/html', 'report.html').getAs('application/pdf');

  var fileName = safeFileName_(ev['평가명']) + '_' + s.classroom + '_' +
    (num ? (byNum[keys[0]][0]['번호'] + '번_' + safeFileName_(byNum[keys[0]][0]['이름'])) : '전체' + keys.length + '명') + '.pdf';

  return { fileName: fileName, base64: Utilities.base64Encode(pdf.getBytes()), count: keys.length };
}

/** 학생 한 명 전체를 한 번의 호출로 다시 평가 */
function teacherReevaluateStudent(token, evalId, number) {
  var s = myClass_(token);
  var r = evaluateStudentSubmission_(evalId, s.classroom, String(number), { retries: 2 });
  if (!r.ok) throw new Error('AI 평가에 실패했습니다: ' + r.message);
  return { ok: true };
}

/** 문항 하나만 다시 평가 */
function teacherReevaluateItem(token, answerId) {
  var s = myClass_(token);
  var a = findRow_('답안', '답안ID', answerId);
  if (!a || String(a['학급']) !== String(s.classroom)) throw new Error('우리 반 답안이 아닙니다.');
  if (a['상태'] === ST_CONFIRMED) throw new Error('확정한 문항입니다. 확정을 취소한 뒤 재평가하세요.');
  var r = evaluateAnswerById_(answerId, { retries: 2 });
  if (!r.ok) throw new Error('AI 평가에 실패했습니다: ' + r.message);
  return { ok: true };
}

/** 문항 하나의 점수 확정 */
/**
 * 점수 확정. elemScores = { 평가요소: 점수 } 를 주면 요소별로 검사하고 합계를 확정 점수로 쓴다.
 * deduction = 감점 사유 요약 (결과 PDF에 들어간다)
 */
function teacherConfirmScore(token, answerId, score, differs, note, elemScores, deduction) {
  var s = myClass_(token);
  var a = findRow_('답안', '답안ID', answerId);
  if (!a || String(a['학급']) !== String(s.classroom)) throw new Error('우리 반 답안이 아닙니다.');
  var q = findRow_('문항', '문항ID', a['문항ID']);
  var max = q ? Number(q['배점']) : 100;

  var n = Number(score);
  var elemJson = '';
  if (elemScores && typeof elemScores === 'object' && Object.keys(elemScores).length) {
    var maxByEl = {};
    readAll_('루브릭').filter(function (r) { return q && r['문항ID'] === q['문항ID']; }).forEach(function (r) {
      var el = String(r['평가요소'] || '').trim();
      var sc = Number(r['점수']) || 0;
      if (el && (maxByEl[el] === undefined || sc > maxByEl[el])) maxByEl[el] = sc;
    });
    var sum = 0, clean = {};
    Object.keys(elemScores).forEach(function (el) {
      var v = Number(elemScores[el]);
      if (elemScores[el] === '' || isNaN(v)) throw new Error('"' + el + '" 요소 점수를 숫자로 입력하세요.');
      var m = maxByEl[el] !== undefined ? maxByEl[el] : max;
      if (v < 0 || v > m) throw new Error('"' + el + '" 요소는 0점 이상 ' + m + '점 이하로 입력하세요.');
      clean[el] = v; sum += v;
    });
    n = Math.round(sum * 100) / 100;
    elemJson = JSON.stringify(clean);
  }
  if (isNaN(n) || score === '' && !elemJson) throw new Error('점수를 숫자로 입력하세요.');
  if (n < 0 || n > max) throw new Error('0점 이상 ' + max + '점 이하로 입력하세요.');

  var fields = {
    '확정점수': n,
    '확정시각': new Date(),
    '확정교사': s.name,
    '상태': ST_CONFIRMED,
    '확정요소점수': elemJson
  };
  if (deduction !== undefined && deduction !== null) fields['감점사유'] = String(deduction || '').trim().substring(0, 1500);
  if (differs !== undefined && differs !== null) {
    fields['판정다름'] = differs ? '예' : '';
    fields['교사의견'] = String(note || '').trim().substring(0, 1000);
    fields['의견시각'] = (differs || String(note || '').trim()) ? new Date() : '';
  }
  writeFields_(getSheet_('답안'), '답안', a._row, fields);
  return { ok: true };
}

/**
 * "AI와 판정이 다름" 표시와 이유만 저장 (확정과 상관없이)
 * 이 기록이 모이면 루브릭과 채점 지시문을 고치는 근거가 된다.
 */
function teacherSaveNote(token, answerId, differs, note) {
  var s = myClass_(token);
  var a = findRow_('답안', '답안ID', answerId);
  if (!a || String(a['학급']) !== String(s.classroom)) throw new Error('우리 반 답안이 아닙니다.');
  var text = String(note || '').trim().substring(0, 1000);
  if (differs && !text) throw new Error('AI와 판정이 다르다면 이유를 한 줄 적어 주세요.');
  writeFields_(getSheet_('답안'), '답안', a._row, {
    '판정다름': differs ? '예' : '',
    '교사의견': text,
    '의견시각': (differs || text) ? new Date() : ''
  });
  return { ok: true };
}

/** 아직 확정하지 않은 문항을 AI 예상 점수 그대로 한꺼번에 확정 */
function teacherConfirmAllFromAi(token, evalId, number) {
  var s = myClass_(token);
  var num = String(number).trim();
  var mine = readAll_('답안').filter(function (a) {
    return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom) && numEq_(a['번호'], num);
  });

  var sh = getSheet_('답안');
  var done = 0, skipped = 0;
  mine.forEach(function (a) {
    if (a['상태'] === ST_CONFIRMED) return;
    if (a['AI예상점수'] === '') { skipped++; return; }
    var det = parseJson_(a['AI요소상세']);
    det = det && det['요소'];
    if (Array.isArray(det) && det.length) {
      var es = {};
      det.forEach(function (e) { if (e && e['평가요소'] && e['판정수준'] !== '(판정 없음)') es[e['평가요소']] = Number(e['점수']) || 0; });
      writeCell_(sh, '답안', a._row, '확정요소점수', JSON.stringify(es));
    }
    writeCell_(sh, '답안', a._row, '확정점수', Number(a['AI예상점수']));
    writeCell_(sh, '답안', a._row, '확정시각', new Date());
    writeCell_(sh, '답안', a._row, '확정교사', s.name);
    writeCell_(sh, '답안', a._row, '상태', ST_CONFIRMED);
    done++;
  });
  return { ok: true, confirmed: done, skipped: skipped };
}

function teacherUnconfirmScore(token, answerId) {
  var s = myClass_(token);
  var a = findRow_('답안', '답안ID', answerId);
  if (!a || String(a['학급']) !== String(s.classroom)) throw new Error('우리 반 답안이 아닙니다.');
  var sh = getSheet_('답안');
  writeCell_(sh, '답안', a._row, '확정점수', '');
  writeCell_(sh, '답안', a._row, '확정시각', '');
  writeCell_(sh, '답안', a._row, '확정교사', '');
  var q = findRow_('문항', '문항ID', a['문항ID']);
  var back = a['AI예상점수'] !== '' ? ST_AI_DONE : (q && q['교사채점'] === '예' ? ST_TEACHER : ST_SUBMITTED);
  writeCell_(sh, '답안', a._row, '상태', back);
  return { ok: true };
}

/**
 * 우리 반 일괄 채점.
 * 아직 채점되지 않았거나 실패한 학생을 묶음 크기(기본 5명)씩 한 번에 채점한다.
 * 실행 시간 한도 앞에서 멈추고 남은 인원을 알려 준다. 화면이 남은 인원이 없을 때까지 다시 부른다.
 */
function teacherRunClassBatch(token, evalId) {
  var s = myClass_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e || !isTargetClass_(e, s.classroom)) throw new Error('우리 반 대상 평가가 아닙니다.');
  var r = runPendingBatches_(function (a) {
    return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom);
  }, 4 * 60 * 1000);
  return { ok: true, processed: r.processed, remaining: r.remaining, failed: r.failed };
}

/* ------------------------------------------------------------
 * 대시보드 (우리 반만)
 * ---------------------------------------------------------- */

function teacherDashboard(token) {
  var s = myClass_(token);

  var subjects = {};
  readAll_('교과').forEach(function (r) { subjects[r['교과ID']] = r['교과명']; });

  var evals = {};
  readAll_('평가').forEach(function (e) { evals[e['평가ID']] = e; });

  var itemsByEval = {};
  var itemById = {};
  readAll_('문항').forEach(function (q) {
    itemById[q['문항ID']] = q;
    if (!itemsByEval[q['평가ID']]) itemsByEval[q['평가ID']] = [];
    itemsByEval[q['평가ID']].push(q);
  });

  var students = readAll_('학생').filter(function (r) { return String(r['학급']) === String(s.classroom); });
  var answers = readAll_('답안').filter(function (a) { return String(a['학급']) === String(s.classroom); });

  // 학생 × 평가 로 묶는다
  var group = {};
  answers.forEach(function (a) {
    var k = a['평가ID'] + '\t' + a['번호'];
    if (!group[k]) group[k] = [];
    group[k].push(a);
  });

  var evalAgg = {};     // 평가별 (모든 문항을 확정한 학생만)
  var subjectAgg = {};  // 교과별
  var studentAgg = {};  // 학생별
  var itemAgg = {};     // 문항별

  Object.keys(group).forEach(function (k) {
    var rows = group[k];
    var evalId = rows[0]['평가ID'];
    var e = evals[evalId];
    if (!e) return;
    var items = itemsByEval[evalId] || [];
    if (!items.length) return;

    var maxScore = 0;
    items.forEach(function (q) { maxScore += Number(q['배점']) || 0; });
    if (!maxScore) return;

    var confirmed = rows.filter(function (a) { return a['상태'] === ST_CONFIRMED && a['확정점수'] !== ''; });

    // 문항별은 확정된 것만 개별로 집계
    confirmed.forEach(function (a) {
      var q = itemById[a['문항ID']];
      if (!q) return;
      var key = a['문항ID'];
      if (!itemAgg[key]) {
        itemAgg[key] = {
          평가명: e['평가명'], 순서: q['순서'], 유형: q['유형'],
          배점: Number(q['배점']) || 0, 점수들: []
        };
      }
      itemAgg[key].점수들.push(Number(a['확정점수']));
    });

    if (confirmed.length !== items.length) return; // 아래는 전부 확정된 학생만

    var total = 0;
    confirmed.forEach(function (a) { total += Number(a['확정점수']); });
    var ratio = (total / maxScore) * 100;

    if (!evalAgg[evalId]) {
      evalAgg[evalId] = {
        평가명: e['평가명'], 교과명: subjects[e['교과ID']] || '(교과 없음)',
        총배점: maxScore, 문항수: items.length, 점수들: []
      };
    }
    evalAgg[evalId].점수들.push(total);

    var subj = subjects[e['교과ID']] || '(교과 없음)';
    if (!subjectAgg[subj]) subjectAgg[subj] = { 비율들: [], 건수: 0 };
    subjectAgg[subj].비율들.push(ratio);
    subjectAgg[subj].건수++;

    var num = String(rows[0]['번호']);
    if (!studentAgg[num]) studentAgg[num] = { 비율들: [], 건수: 0 };
    studentAgg[num].비율들.push(ratio);
    studentAgg[num].건수++;
  });

  var avg = function (arr) { return arr.reduce(function (x, y) { return x + y; }, 0) / arr.length; };

  var evalStats = Object.keys(evalAgg).map(function (k) {
    var v = evalAgg[k];
    var m = avg(v.점수들);
    return {
      평가명: v.평가명, 교과명: v.교과명, 배점: v.총배점, 문항수: v.문항수,
      인원: v.점수들.length,
      평균: Math.round(m * 100) / 100,
      백분율: Math.round((m / v.총배점) * 1000) / 10,
      최고: Math.max.apply(null, v.점수들),
      최저: Math.min.apply(null, v.점수들)
    };
  });

  var itemStats = Object.keys(itemAgg).map(function (k) {
    var v = itemAgg[k];
    var m = avg(v.점수들);
    return {
      평가명: v.평가명, 문항번호: v.순서, 유형: v.유형, 배점: v.배점,
      인원: v.점수들.length,
      평균: Math.round(m * 100) / 100,
      백분율: v.배점 ? Math.round((m / v.배점) * 1000) / 10 : 0
    };
  }).sort(function (a, b) {
    if (a.평가명 !== b.평가명) return a.평가명 < b.평가명 ? -1 : 1;
    return a.문항번호 - b.문항번호;
  });

  var subjectStats = Object.keys(subjectAgg).map(function (name) {
    var v = subjectAgg[name];
    return { 교과명: name, 건수: v.건수, 평균백분율: Math.round(avg(v.비율들) * 10) / 10 };
  }).sort(function (a, b) { return b.평균백분율 - a.평균백분율; });

  var studentStats = students.map(function (st) {
    var v = studentAgg[String(st['번호'])];
    return {
      번호: st['번호'], 이름: st['이름'],
      건수: v ? v.건수 : 0,
      평균백분율: v ? Math.round(avg(v.비율들) * 10) / 10 : ''
    };
  }).sort(function (a, b) { return (Number(a.번호) || 0) - (Number(b.번호) || 0); });

  var targetEvals = readAll_('평가').filter(function (e) { return isTargetClass_(e, s.classroom); });
  var submitters = {};
  answers.forEach(function (a) { submitters[a['평가ID'] + '\t' + a['번호']] = true; });
  var expected = targetEvals.length * students.length;
  var submitted = Object.keys(submitters).length;

  return {
    학급: s.classroom,
    요약: {
      학생수: students.length,
      평가수: targetEvals.length,
      제출수: submitted,
      제출률: expected ? Math.round((submitted / expected) * 1000) / 10 : 0,
      확정수: Object.keys(evalAgg).length ? evalStats.reduce(function (x, y) { return x + y.인원; }, 0) : 0,
      확정률: submitted ? Math.round((evalStats.reduce(function (x, y) { return x + y.인원; }, 0) / submitted) * 1000) / 10 : 0,
      AI대기수: answers.filter(function (a) { return a['상태'] === ST_SUBMITTED || a['상태'] === ST_AI_RUNNING; }).length,
      AI실패수: answers.filter(function (a) { return a['상태'] === ST_AI_FAIL; }).length
    },
    평가별: evalStats,
    문항별: itemStats,
    교과별: subjectStats,
    학생별: studentStats
  };
}


/* ============================================================
 * 학생 — 평가 목록, 임시저장, 답안 제출
 * ========================================================== */

function isTargetClass_(evalRow, classroom) {
  var t = String(evalRow['대상학급'] || '').trim();
  if (!t || t === '전체') return true;
  return t.split(',').map(function (s) { return s.trim(); }).indexOf(classroom) >= 0;
}

/** 우리 반에 공개된 평가 목록 (점수는 절대 담지 않는다) */
function studentGetEvaluations(token) {
  var s = requireStudent_(token);

  var subjects = {};
  readAll_('교과').forEach(function (r) { subjects[r['교과ID']] = r['교과명']; });

  var itemsByEval = {};
  readAll_('문항').forEach(function (q) {
    if (!itemsByEval[q['평가ID']]) itemsByEval[q['평가ID']] = [];
    itemsByEval[q['평가ID']].push(q);
  });

  var submitted = {};
  readAll_('답안').forEach(function (a) {
    if (String(a['학급']) === String(s.classroom) && numEq_(a['번호'], s.number)) {
      submitted[a['평가ID']] = a['제출시각'];
    }
  });

  var drafts = {};
  readAll_('임시저장').forEach(function (d) {
    if (String(d['학급']) === String(s.classroom) && numEq_(d['번호'], s.number)) {
      drafts[d['평가ID']] = d['저장시각'];
    }
  });

  var list = readAll_('평가')
    .filter(function (e) { return e['공개여부'] === '공개' && isTargetClass_(e, s.classroom); })
    .map(function (e) {
      var items = itemsByEval[e['평가ID']] || [];
      var total = 0;
      items.forEach(function (q) { total += Number(q['배점']) || 0; });
      return {
        평가ID: e['평가ID'],
        교과명: subjects[e['교과ID']] || '(교과 없음)',
        평가명: e['평가명'],
        문항수: items.length,
        총배점: total,
        제출여부: !!submitted[e['평가ID']],
        제출시각: submitted[e['평가ID']] || '',
        임시저장: !!drafts[e['평가ID']],
        임시저장시각: drafts[e['평가ID']] || ''
      };
    });

  return { student: { classroom: s.classroom, number: s.number, name: s.name }, list: list };
}

function findDraftRow_(evalId, classroom, number) {
  var rows = readAll_('임시저장');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i]['평가ID'] === evalId &&
        String(rows[i]['학급']) === String(classroom) &&
        numEq_(rows[i]['번호'], number)) return rows[i];
  }
  return null;
}

/** 지문 + 문항 목록 + 작성 중이던 글 */
function studentGetEvaluation(token, evalId) {
  var s = requireStudent_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e) throw new Error('평가를 찾을 수 없습니다.');
  if (e['공개여부'] !== '공개' || !isTargetClass_(e, s.classroom)) throw new Error('열람할 수 없는 평가입니다.');

  var submitted = readAll_('답안').some(function (a) {
    return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom) && numEq_(a['번호'], s.number);
  });

  var draftMap = {};
  var draft = findDraftRow_(evalId, s.classroom, s.number);
  if (draft) {
    try { draftMap = JSON.parse(draft['내용'] || '{}'); } catch (err) { draftMap = {}; }
  }

  var items = itemsOfEvaluation_(evalId);
  var total = 0;
  items.forEach(function (q) { total += Number(q['배점']) || 0; });

  return {
    평가ID: e['평가ID'],
    평가명: e['평가명'],
    지문제목: e['지문제목'],
    지문: e['지문'],
    총배점: total,
    제출여부: submitted,
    글자수제한: MAX_ANSWER_LEN,
    임시저장시각: draft ? draft['저장시각'] : '',
    문항: items.map(function (q) {
      return {
        문항ID: q['문항ID'],
        순서: q['순서'],
        유형: q['유형'],
        배점: q['배점'],
        문항지문: q['문항지문'],
        문항: q['문항'],
        글자수제한: itemLimit_(q),
        작성중: draftMap[q['문항ID']] || ''   // 예시답안·루브릭은 학생에게 보내지 않는다
      };
    })
  };
}

/** 작성 중인 글 저장 (학생 한 명당 한 행을 덮어쓴다) */
function studentSaveDraft(token, evalId, answerMap) {
  var s = requireStudent_(token);

  var already = readAll_('답안').some(function (a) {
    return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom) && numEq_(a['번호'], s.number);
  });
  if (already) return { ok: false, message: '이미 제출한 평가입니다.' };

  var text = JSON.stringify(answerMap || {});
  if (text.length > MAX_ANSWER_LEN * 10) throw new Error('작성한 글이 너무 깁니다.');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var row = findDraftRow_(evalId, s.classroom, s.number);
    if (row) {
      var sh = getSheet_('임시저장');
      writeCell_(sh, '임시저장', row._row, '내용', text);
      writeCell_(sh, '임시저장', row._row, '저장시각', new Date());
    } else {
      appendRow_('임시저장', {
        '임시ID': newId_('D'),
        '평가ID': evalId,
        '학급': s.classroom,
        '번호': s.number,
        '내용': text,
        '저장시각': new Date()
      });
    }
  } finally {
    lock.releaseLock();
  }
  return { ok: true, 저장시각: fmtDateTime_(new Date()) };
}

function deleteDraft_(evalId, classroom, number) {
  var row = findDraftRow_(evalId, classroom, number);
  if (row) deleteRow_('임시저장', row._row);
}

/** 전 문항 제출 — 한 번 제출하면 끝 */
function studentSubmitAnswer(token, evalId, answerMap) {
  var s = requireStudent_(token);

  var e = findRow_('평가', '평가ID', evalId);
  if (!e) throw new Error('평가를 찾을 수 없습니다.');
  if (e['공개여부'] !== '공개' || !isTargetClass_(e, s.classroom)) throw new Error('제출할 수 없는 평가입니다.');

  var items = itemsOfEvaluation_(evalId);
  if (!items.length) throw new Error('문항이 등록되지 않은 평가입니다.');

  var map = answerMap || {};
  var empty = [];
  items.forEach(function (q) {
    var t = String(map[q['문항ID']] || '').trim();
    if (!t) empty.push(q['순서']);
    var lim = itemLimit_(q);
    if (t.length > lim) {
      throw new Error(q['순서'] + '번 답안이 너무 깁니다. ' + lim + '자 이내로 줄여 주세요.');
    }
  });
  if (empty.length) throw new Error(empty.join(', ') + '번 문항의 답안을 작성해 주세요.');

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var dup = readAll_('답안').some(function (a) {
      return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom) && numEq_(a['번호'], s.number);
    });
    if (dup) throw new Error('이미 제출한 평가입니다. 제출 후에는 수정할 수 없습니다.');

    var now = new Date();
    items.forEach(function (q) {
      appendRow_('답안', {
        '답안ID': newId_('A'),
        '평가ID': evalId,
        '문항ID': q['문항ID'],
        '학급': s.classroom,
        '번호': s.number,
        '이름': s.name,
        '답안': String(map[q['문항ID']]),
        '제출시각': now,
        '상태': initialStatus_(q),
        '제출방식': '학생',
        'AI평가내용': '',
        'AI요소별점수': '',
        'AI예상점수': '',
        '확정점수': '',
        '확정시각': '',
        '확정교사': '',
        'AI모델': ''
      });
    });

    deleteDraft_(evalId, s.classroom, s.number);
  } finally {
    lock.releaseLock();
  }

  // 답안은 이미 저장되었다. 이후 AI 평가가 실패해도 답안은 남는다.
  return { ok: true, 문항수: items.length };
}

/** 제출 직후 학생 화면이 따로 부르는 자동 평가 (설정에서 켰을 때만. 학생은 결과를 보지 않는다) */
function studentTriggerEvaluation(token, evalId) {
  var s = requireStudent_(token);
  // 기본은 꺼져 있다. 선생님이 [우리 반 일괄 채점]으로 묶어서 채점한다.
  if (!getGradingSettings_().autoEval) return { ok: true, skipped: true };
  try {
    evaluateStudentSubmission_(evalId, s.classroom, s.number, { retries: 0 });
  } catch (err) {
    // 실패해도 학생에게는 알리지 않는다. 교사 화면에서 재평가할 수 있다.
  }
  return { ok: true };
}
