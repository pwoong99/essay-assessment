/************************************************************
 * overrides.js — Server.gs · Gemini.gs 를 Firebase 위에서 돌리기 위한 덮어쓰기
 *
 * Server.gs, Gemini.gs 는 앱스스크립트 시절 코드를 거의 그대로 쓴다.
 * 이 파일이 그 뒤에 실행되어
 *   - 시트 읽기·쓰기 → 요청마다 미리 읽어 둔 Firestore 자료(__REQ.store)와 쓰기 목록
 *   - 세션 → Firebase 로그인 사용자(__REQ.me)
 *   - UrlFetchApp(동기) → fetch(비동기) 로 바꾼 채점 함수들
 * 로 바꾼다. 같은 이름의 함수를 다시 정의하면 뒤에 정의한 것이 쓰인다.
 ************************************************************/

/* ---------- 시트 → Firestore 자료 ---------- */

function getSS_() { return {}; }

function getSheet_(name) {
  return {
    name: name,
    deleteRow: function (id) { deleteRow_(name, id); },
    getLastRow: function () { return 0; }
  };
}

function invalidate_(name) { /* 요청 안의 자료는 항상 최신이다 */ }

function readAll_(name) {
  var rows = __REQ.store[name];
  if (!rows) throw new Error('서버가 이 자료를 준비하지 않았습니다: ' + name);
  return rows;
}

function readAllFresh_(name) { return readAll_(name); }

function findRow_(name, header, value) {
  var target = String(value).trim();
  var rows = readAll_(name);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][header]).trim() === target) return rows[i];
  }
  return null;
}

/** 시트 서식 대신 값 형식만 맞춘다. 날짜는 'YYYY-MM-DD HH:mm' (한국 시각) 문자열 */
function castForCell_(v, type) {
  if (v === null || v === undefined) return '';
  if (type === 'number') {
    if (v === '') return '';
    var n = Number(v);
    return isNaN(n) ? '' : n;
  }
  if (type === 'datetime') {
    if (v === '') return '';
    if (v instanceof Date) return fmtDateTime_(v);
    return String(v);
  }
  return String(v);
}

function typeOf_(name, header) {
  var cols = SCHEMA[name] || [];
  for (var i = 0; i < cols.length; i++) if (cols[i][0] === header) return cols[i][1];
  return 'text';
}

function rowById_(name, id) {
  var rows = readAll_(name);
  for (var i = 0; i < rows.length; i++) if (rows[i]._row === id) return rows[i];
  return null;
}

function appendRow_(name, obj) {
  var cols = SCHEMA[name];
  var id = String(obj[cols[0][0]] || '');
  if (!id) throw new Error('ID 가 없는 행은 저장할 수 없습니다: ' + name);
  var row = { _row: id };
  cols.forEach(function (c) { row[c[0]] = castForCell_(obj[c[0]], c[1]); });
  __REQ.store[name] = (__REQ.store[name] || []).filter(function (r) { return r._row !== id; });
  __REQ.store[name].push(row);
  __op('set', name, id, row);
  return id;
}

function writeRow_(sh, name, rowIndex, obj) {
  var cols = SCHEMA[name];
  var row = rowById_(name, rowIndex);
  if (!row) return;
  cols.forEach(function (c) { row[c[0]] = castForCell_(obj[c[0]], c[1]); });
  __op('set', name, rowIndex, row);
}

function writeCell_(sh, name, rowIndex, header, value) {
  var f = {};
  f[header] = value;
  writeFields_(sh, name, rowIndex, f);
}

function writeFields_(sh, name, rowIndex, obj) {
  var row = rowById_(name, rowIndex);
  if (!row) return;
  var changed = {};
  Object.keys(obj).forEach(function (h) {
    var v = castForCell_(obj[h], typeOf_(name, h));
    row[h] = v;
    changed[h] = v;
  });
  __op('update', name, rowIndex, changed);
}

function deleteRow_(name, rowIndex) {
  __REQ.store[name] = readAll_(name).filter(function (r) { return r._row !== rowIndex; });
  __op('delete', name, rowIndex, null);
}

function deleteRowsGrouped_(name, rowIndexes) {
  var kill = {};
  rowIndexes.forEach(function (id) { kill[id] = true; });
  __REQ.store[name] = readAll_(name).filter(function (r) { return !kill[r._row]; });
  rowIndexes.forEach(function (id) { __op('delete', name, id, null); });
}

function newId_(prefix) {
  return prefix + '-' + Utilities.getUuid().replace(/-/g, '').substring(0, 10);
}

/* ---------- 설치·점검 (시트가 없으므로 단순화) ---------- */

function isInstalled_() { return readAll_('교사').length > 0; }
function checkSheetStructure_() { return []; }
function applyColumnFormats_() {}
function ensureSheet_() {}

function repairSheets(token) {
  requireAdmin_(token);
  return { ok: true, created: [], formatted: [], problems: [] };
}

function healthCheck(token) {
  requireTeacher_(token);
  return { problems: [], hasApiKey: !!PROP.getProperty('GEMINI_API_KEY'), model: getGeminiModel_() };
}

/* ---------- 세션 → Firebase 로그인 ---------- */

function getSession_(token) {
  if (!__REQ.me) throw new Error('로그인이 필요합니다.');
  return __REQ.me;
}

function createSession_() { return 'fb'; }
function logout() { return { ok: true }; }

/* ---------- 설정 ---------- */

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
    spreadsheetUrl: '',
    structureProblems: []
  };
}

function adminDiagnostics(token) {
  requireAdmin_(token);
  var key = PROP.getProperty('GEMINI_API_KEY') || '';
  return {
    저장소: 'Firebase (' + __PROJECT_ID + ')',
    버전: APP_INFO.버전,
    API키등록: key ? '등록됨' : '없음',
    API키모양: key ? key.substring(0, 4) + '…' + key.slice(-4) + ' (' + key.length + '자)' : '-',
    인증방식: PROP.getProperty('GEMINI_AUTH_MODE') || '(아직 확인 안 됨)',
    주모델: getGeminiModel_(),
    보조모델: getFallbackModel_() || '(없음)',
    묶음크기: getGradingSettings_().batchSize + '명',
    자동채점: getGradingSettings_().autoEval ? '켬' : '끔'
  };
}

/* ---------- PDF → 인쇄용 HTML ---------- */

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

  var title = safeFileName_(ev['평가명']) + '_' + s.classroom + '_' +
    (num ? (byNum[keys[0]][0]['번호'] + '번_' + safeFileName_(byNum[keys[0]][0]['이름'])) : '전체' + keys.length + '명');

  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + escHtml_(title) + '</title>' +
    '<style>' + reportCss_() + '@page{size:A4;margin:16mm 14mm;}</style></head><body>' + body + '</body></html>';

  return { fileName: title + '.pdf', html: html, count: keys.length };
}

/* ============================================================
 * 채점 — fetch 를 쓰는 비동기 판
 * ========================================================== */

/**
 * 생각하기(thinking)를 켰을 때 모델에 맞는 설정. 모르는 모델이면 보내지 않는다.
 *   Gemini 3.x → thinkingLevel high, Gemini 2.5 → thinkingBudget -1(필요한 만큼)
 */
function thinkingConfigFor_(model) {
  var m = String(model || '').toLowerCase();
  if (/^gemini-3/.test(m)) return { thinkingLevel: 'high' };
  if (/^gemini-2\.5/.test(m)) return { thinkingBudget: -1 };
  return null;
}

async function callGemini_(prompt, opts) {
  opts = opts || {};
  var retries = opts.retries === undefined ? 0 : opts.retries;

  var key = getGeminiKey_();
  // 모델마다 추가 설정(생각하기·이미지 해상도)이 다를 수 있어 본문을 모델별로 만든다
  var bodyFor = function (model, plain) {
    var gc = {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: opts.schema || responseSchema_()
    };
    if (!plain) {
      if (opts.thinking) { var tc = thinkingConfigFor_(model); if (tc) gc.thinkingConfig = tc; }
      if (opts.highRes && /^gemini-(2\.5|3)/i.test(model)) gc.mediaResolution = 'MEDIA_RESOLUTION_HIGH';
    }
    return JSON.stringify({ contents: [{ role: 'user', parts: opts.parts || [{ text: prompt }] }], generationConfig: gc });
  };

  var waits = [];
  for (var w = 0; w < retries; w++) waits.push(3000 * (w + 1));

  var models = modelCandidates_();
  var modes = authModeOrder_(key);
  var lastErr = '';
  var lastCode = 0;

  for (var i = 0; i < models.length; i++) {
    var model = models[i];
    var url = GEMINI_ENDPOINT + encodeURIComponent(model) + ':generateContent';

    var plain = false;
    for (var m = 0; m < modes.length; m++) {
      var mode = modes[m];
      for (var attempt = 0; attempt <= waits.length; attempt++) {
        var res = await __fetch(url, {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders_(mode, key)),
          body: bodyFor(model, plain)
        });
        lastCode = res.status;
        var text = res.text;

        // 이 모델이 생각하기·해상도 설정을 모르면 그 설정만 빼고 다시 보낸다
        if (lastCode === 400 && !plain && (opts.thinking || opts.highRes) &&
            /thinking|media_?resolution|mediaResolution/i.test(String(text))) {
          plain = true;
          attempt--;
          continue;
        }

        if (lastCode === 200) {
          PROP.setProperty('GEMINI_AUTH_MODE', mode);
          LAST_MODEL_USED = model;
          return parseGeminiSuccess_(text);
        }

        lastErr = '모델 ' + model + ' / 인증방식 ' + mode + ' / HTTP ' + lastCode + '\n' + String(text).substring(0, 400);

        if (isTransient_(lastCode) && attempt < waits.length) {
          await __sleep(waits[attempt]);
          continue;
        }
        break;
      }

      if (!isAuthRejection_(lastCode, lastErr)) break;
    }

    if (!shouldTryOtherModel_(lastCode)) break;
  }

  throw new Error('Gemini 호출 실패\n' + lastErr + '\n\n' + geminiHint_(key, lastCode, lastErr));
}

async function listGeminiModels_() {
  var key = getGeminiKey_();
  var modes = authModeOrder_(key);
  var lastErr = '';
  var code = 0;

  for (var m = 0; m < modes.length; m++) {
    var mode = modes[m];
    var res = await __fetch(GEMINI_BASE + 'models?pageSize=200', { method: 'GET', headers: authHeaders_(mode, key) });
    code = res.status;
    var text = res.text;

    if (code === 200) {
      PROP.setProperty('GEMINI_AUTH_MODE', mode);
      var json = JSON.parse(text);
      var list = (json.models || [])
        .filter(function (mo) { return (mo.supportedGenerationMethods || []).indexOf('generateContent') >= 0; })
        .map(function (mo) {
          return {
            name: String(mo.name || '').replace(/^models\//, ''),
            displayName: mo.displayName || '',
            inputLimit: mo.inputTokenLimit || ''
          };
        })
        .sort(function (a, b) { return a.name < b.name ? -1 : 1; });
      return { ok: true, authMode: mode, models: list };
    }

    lastErr = '인증방식 ' + mode + ' / HTTP ' + code + '\n' + String(text).substring(0, 400);
    if (!isAuthRejection_(code, lastErr)) break;
  }

  return { ok: false, message: lastErr, hint: geminiHint_(key, code, lastErr) };
}

function markFailed_(sh, rows, message, model) {
  var stamp = fmtDateTime_(new Date()).substring(5);
  rows.forEach(function (r) {
    if (r['상태'] === ST_CONFIRMED) return; // 이미 확정한 문항은 건드리지 않는다
    writeFields_(sh, '답안', r._row, {
      '상태': ST_AI_FAIL,
      'AI평가내용': '[' + stamp + ' 평가 실패]\n' + message,
      'AI모델': model
    });
  });
}

async function evaluateGroup_(evalId, students, opts) {
  opts = opts || {};
  var sh = getSheet_('답안');
  var withSummary = getGradingSettings_().summary;

  var ev = findRow_('평가', '평가ID', evalId);
  if (!ev) return { ok: false, evaluated: 0, failed: 0, message: '평가를 찾을 수 없습니다.' };

  var allItems = itemsOfEvaluation_(evalId);
  var itemById = {};
  allItems.forEach(function (q) { itemById[q['문항ID']] = q; });

  var group = [];
  students.forEach(function (st) {
    var rows = st.rows.filter(function (a) {
      var q = itemById[a['문항ID']];
      if (!q || q['교사채점'] === '예') return false;   // 교사 직접 채점 문항은 AI에 보내지 않는다
      return opts.keep ? true : a['상태'] !== ST_CONFIRMED;   // 새 기준으로 다시 채점할 때는 확정 문항도 보낸다
    });
    if (rows.length) group.push({ classroom: st.classroom, number: st.number, rows: rows });
  });
  group = group.slice(0, STUDENT_LABELS.length);
  if (!group.length) return { ok: true, evaluated: 0, failed: 0 };

  var neededIds = {};
  group.forEach(function (st) { st.rows.forEach(function (a) { neededIds[a['문항ID']] = true; }); });
  var items = allItems.filter(function (q) { return neededIds[q['문항ID']]; });

  var promptStudents = group.map(function (st, i) {
    st.label = STUDENT_LABELS[i];
    var byItem = {};
    st.rows.forEach(function (a) { byItem[a['문항ID']] = a; });
    return {
      label: st.label,
      items: items.filter(function (q) { return byItem[q['문항ID']]; }).map(function (q) {
        return { 순서: q['순서'], 답안: byItem[q['문항ID']]['답안'] };
      })
    };
  });

  var allRows = [];
  group.forEach(function (st) { allRows = allRows.concat(st.rows); });
  allRows.forEach(function (a) { if (a['상태'] !== ST_CONFIRMED) writeFields_(sh, '답안', a._row, { '상태': ST_AI_RUNNING }); });
  await __flush();

  var prompt = buildFixedPart_(ev, items, withSummary) + buildStudentPart_(promptStudents);

  LAST_MODEL_USED = '';
  var result;
  try {
    result = await callGemini_(prompt, { retries: opts.retries || 0, schema: batchSchema_(withSummary), thinking: getGradingSettings_().thinking });
  } catch (err) {
    markFailed_(sh, freshRows_(allRows), err.message, getGeminiModel_());
    await __flush();
    return { ok: false, evaluated: 0, failed: allRows.length, message: err.message };
  }
  var model = LAST_MODEL_USED || getGeminiModel_();

  var byLabel = {};
  (result['학생들'] || []).forEach(function (s) {
    var lb = String(s['학생'] || '').replace(/^학생\s*/, '').trim().toUpperCase();
    if (!byLabel[lb]) byLabel[lb] = s;
  });

  var rowById = {};
  readAll_('답안').forEach(function (a) { rowById[a['답안ID']] = a; });

  var evaluated = 0;
  var missing = [];
  group.forEach(function (st) {
    var res = byLabel[st.label];
    var byNo = {};
    if (res) (res['문항들'] || []).forEach(function (r) { byNo[String(r['문항번호'])] = r; });
    st.rows.forEach(function (a) {
      var fresh = rowById[a['답안ID']];
      if (!fresh) return;
      var q = itemById[a['문항ID']];
      var r = byNo[String(q['순서'])];
      if (!r) { missing.push(fresh); return; }
      writeItemResult_(sh, fresh._row, q, r, model, { keep: opts.keep, prev: a, runId: opts.runId });
      evaluated++;
    });
  });

  if (missing.length) {
    markFailed_(sh, missing, 'AI가 이 문항의 결과를 빠뜨렸습니다. [이 학생 재평가]를 눌러 주세요.', model);
  }
  await __flush();
  return {
    ok: missing.length === 0,
    evaluated: evaluated,
    failed: missing.length,
    message: missing.length ? missing.length + '개 문항의 결과가 오지 않았습니다.' : ''
  };
}

async function evaluateStudentSubmission_(evalId, classroom, number, opts) {
  var rows = readAll_('답안').filter(function (a) {
    return a['평가ID'] === evalId && String(a['학급']) === String(classroom) && numEq_(a['번호'], number);
  });
  if (!rows.length) return { ok: false, message: '제출된 답안이 없습니다.' };
  var r = await evaluateGroup_(evalId, [{ classroom: classroom, number: number, rows: rows }], opts);
  return { ok: r.ok, message: r.message || '' };
}

async function evaluateAnswerById_(answerId, opts) {
  var ans = findRow_('답안', '답안ID', answerId);
  if (!ans) return { ok: false, message: '답안을 찾을 수 없습니다.' };
  var r = await evaluateGroup_(ans['평가ID'], [{ classroom: ans['학급'], number: ans['번호'], rows: [ans] }], opts);
  return { ok: r.ok, message: r.message || '' };
}

async function runPendingBatches_(filterFn, timeLimitMs) {
  var start = Date.now();
  var size = getGradingSettings_().batchSize;

  var byStudent = {};
  var order = [];
  readAll_('답안').forEach(function (a) {
    if (!filterFn(a)) return;
    if (a['상태'] !== ST_SUBMITTED && a['상태'] !== ST_AI_RUNNING && a['상태'] !== ST_AI_FAIL) return;
    var k = a['평가ID'] + '\t' + a['학급'] + '\t' + a['번호'];
    if (!byStudent[k]) {
      byStudent[k] = { evalId: a['평가ID'], classroom: a['학급'], number: a['번호'], rows: [] };
      order.push(k);
    }
    byStudent[k].rows.push(a);
  });

  var byClass = {};
  var classOrder = [];
  order.forEach(function (k) {
    var st = byStudent[k];
    var ck = st.evalId + '\t' + st.classroom;
    if (!byClass[ck]) { byClass[ck] = []; classOrder.push(ck); }
    byClass[ck].push(st);
  });

  var chunks = [];
  classOrder.forEach(function (ck) {
    var list = byClass[ck].sort(function (x, y) { return (Number(x.number) || 0) - (Number(y.number) || 0); });
    for (var i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  });

  var total = order.length;
  var processed = 0;
  var failed = 0;
  for (var c = 0; c < chunks.length; c++) {
    if (Date.now() - start > timeLimitMs) break;
    var chunk = chunks[c];
    var r = await evaluateGroup_(chunk[0].evalId, chunk, { retries: 0 });
    failed += r.failed || 0;
    processed += chunk.length;
  }
  return { processed: processed, remaining: total - processed, failed: failed };
}

async function adminTestGemini(token) {
  requireAdmin_(token);
  try {
    var r = await callGemini_([
      '아래 형식에 맞춰 연결 확인용으로만 답하세요.',
      '요소별에는 평가요소 "연결확인", 판정수준 "상", 점수 1, 근거 "정상"을 넣고,',
      '총평은 "연결 정상", 예상점수는 1로 하세요.'
    ].join('\n'));
    return { ok: true, model: getGeminiModel_(), sample: r['총평'] };
  } catch (err) {
    return { ok: false, model: getGeminiModel_(), message: '모델: ' + getGeminiModel_() + '\n' + err.message };
  }
}

async function adminListModels(token) {
  requireAdmin_(token);
  try {
    return await listGeminiModels_();
  } catch (err) {
    return { ok: false, message: err.message, hint: '' };
  }
}

async function adminSaveAndTest(token, apiKey, model) {
  requireAdmin_(token);
  var saved = adminSaveSettings(token, apiKey, model);
  var test = await adminTestGemini(token);
  return { saved: saved, test: test };
}

async function adminRunPending(token) {
  requireAdmin_(token);
  var r = await runPendingBatches_(function () { return true; }, __TIME_LIMIT_MS);
  return { ok: true, processed: r.processed, remaining: r.remaining, failed: r.failed };
}

async function teacherRunClassBatch(token, evalId) {
  var s = myClass_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e || !isTargetClass_(e, s.classroom)) throw new Error('우리 반 대상 평가가 아닙니다.');
  var r = await runPendingBatches_(function (a) {
    return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom);
  }, __TIME_LIMIT_MS);
  return { ok: true, processed: r.processed, remaining: r.remaining, failed: r.failed };
}

/**
 * 새 기준으로 다시 채점 — 확정 점수와 선생님 의견은 그대로 두고 AI 판정만 새로 받는다.
 * runId 로 이번 회차에 이미 한 답안을 건너뛰므로, 시간 한도에 걸리면 같은 runId 로 다시 부르면 이어서 한다.
 */
async function teacherRegradeKeepConfirmed(token, evalId, runId) {
  var s = myClass_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e || !isTargetClass_(e, s.classroom)) throw new Error('우리 반 대상 평가가 아닙니다.');
  var rid = String(runId || '').trim();
  if (!/^R\d{6,}$/.test(rid)) throw new Error('다시 채점 회차가 올바르지 않습니다.');

  var items = itemsOfEvaluation_(evalId);
  var itemById = {};
  items.forEach(function (q) { itemById[q['문항ID']] = q; });
  var isTarget = function (a) {
    var q = itemById[a['문항ID']];
    return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom) && q && q['교사채점'] !== '예' &&
      a['상태'] !== ST_TEACHER;
  };
  var pendingOf = function () {
    return readAll_('답안').filter(function (a) { return isTarget(a) && String(a['AI재채점ID'] || '').indexOf(rid) !== 0; });
  };

  var started = Date.now();
  var size = getGradingSettings_().batchSize;
  var processed = 0, failed = 0;
  while (Date.now() - started < __TIME_LIMIT_MS - 90000) {
    var pend = pendingOf();
    if (!pend.length) break;
    var byStu = {}, order = [];
    pend.forEach(function (a) {
      var k = String(a['번호']);
      if (!byStu[k]) { byStu[k] = { classroom: s.classroom, number: a['번호'], rows: [] }; order.push(k); }
      byStu[k].rows.push(a);
    });
    var chunk = order.slice(0, size).map(function (k) { return byStu[k]; });
    var r = await evaluateGroup_(evalId, chunk, { retries: 1, keep: true, runId: rid });
    processed += r.evaluated || 0;
    // 결과가 오지 않은 답안은 이번 회차에서 실패로 표시해 다시 돌지 않게 한다
    var sh = getSheet_('답안');
    var fresh = {};
    readAll_('답안').forEach(function (a) { fresh[a['답안ID']] = a; });
    chunk.forEach(function (st) {
      st.rows.forEach(function (a) {
        var f = fresh[a['답안ID']];
        if (f && String(f['AI재채점ID'] || '').indexOf(rid) !== 0) {
          writeFields_(sh, '답안', f._row, { 'AI재채점ID': rid + ':fail' });
          failed++;
        }
      });
    });
    await __flush();
  }

  var remaining = pendingOf().length;
  if (remaining) return { done: false, processed: processed, failed: failed, remaining: remaining };

  // 끝났으면 확정 점수와 비교
  var students = {};
  readAll_('학생').forEach(function (st) { if (String(st['학급']) === String(s.classroom)) students[String(Number(st['번호']))] = st['이름']; });
  var stats = {};
  items.forEach(function (q) { stats[q['문항ID']] = { 순서: q['순서'], 문제: q['문제'] || '', 배점: q['배점'], 확정: 0, 이전일치: 0, 이전있음: 0, 지금일치: 0 }; });
  var diffs = [], fails = 0;
  readAll_('답안').forEach(function (a) {
    if (!isTarget(a)) return;
    if (String(a['AI재채점ID']) === rid + ':fail') fails++;
    var st = stats[a['문항ID']];
    if (!(a['상태'] === ST_CONFIRMED && a['확정점수'] !== '')) return;
    st.확정++;
    var conf = Number(a['확정점수']);
    if (a['이전AI점수'] !== '' && a['이전AI점수'] !== null && a['이전AI점수'] !== undefined) {
      st.이전있음++;
      if (Math.abs(Number(a['이전AI점수']) - conf) < 0.001) st.이전일치++;
    }
    if (a['AI예상점수'] !== '' && Math.abs(Number(a['AI예상점수']) - conf) < 0.001) st.지금일치++;
    else if (a['AI예상점수'] !== '') {
      diffs.push({ 번호: a['번호'], 이름: students[String(Number(a['번호']))] || '', 문항순서: st.순서, 문제: st.문제,
                   확정: conf, AI: Number(a['AI예상점수']), 이전AI: a['이전AI점수'] === '' ? '' : Number(a['이전AI점수']) });
    }
  });
  return {
    done: true, processed: processed, failed: fails,
    문항: items.map(function (q) { return stats[q['문항ID']]; }),
    다른답안: diffs.sort(function (x, y) { return Number(x.번호) - Number(y.번호) || x.문항순서 - y.문항순서; })
  };
}

async function teacherReevaluateStudent(token, evalId, number) {
  var s = myClass_(token);
  var r = await evaluateStudentSubmission_(evalId, s.classroom, String(number), { retries: 2 });
  if (!r.ok) throw new Error('AI 평가에 실패했습니다: ' + r.message);
  return { ok: true };
}

async function teacherReevaluateItem(token, answerId) {
  var s = myClass_(token);
  var a = findRow_('답안', '답안ID', answerId);
  if (!a || String(a['학급']) !== String(s.classroom)) throw new Error('우리 반 답안이 아닙니다.');
  if (a['상태'] === ST_CONFIRMED) throw new Error('확정한 문항입니다. 확정을 취소한 뒤 재평가하세요.');
  if (a['상태'] === ST_TEACHER) throw new Error('선생님이 직접 채점하는 문항입니다. 점수를 넣고 확정하세요.');
  var r = await evaluateAnswerById_(answerId, { retries: 2 });
  if (!r.ok) throw new Error('AI 평가에 실패했습니다: ' + r.message);
  return { ok: true };
}

async function studentTriggerEvaluation(token, evalId) {
  var s = requireStudent_(token);
  if (!getGradingSettings_().autoEval) return { ok: true, skipped: true };
  try {
    await evaluateStudentSubmission_(evalId, s.classroom, s.number, { retries: 0 });
  } catch (err) {
    // 실패해도 학생에게는 알리지 않는다. 교사 화면에서 재평가할 수 있다.
  }
  return { ok: true };
}

async function retryPendingEvaluations() {
  if (!getGradingSettings_().autoEval) return 0;
  var r = await runPendingBatches_(function () { return true; }, __TIME_LIMIT_MS);
  return r.processed;
}

/* ============================================================
 * PDF 로 평가 초안 만들기 — 시험지·답안지(루브릭) PDF 를 읽어 출제 화면에 채울 초안을 만든다
 * 저장은 하지 않는다. 관리자가 출제 화면에서 확인·수정한 뒤 [저장]한다.
 * ========================================================== */

function draftSchema_() {
  return {
    type: 'OBJECT',
    properties: {
      평가명: { type: 'STRING' },
      교과명: { type: 'STRING', description: '국어, 수학, 과학처럼 교과 이름. 모르면 빈 문자열' },
      지문제목: { type: 'STRING' },
      지문: { type: 'STRING', description: '모든 문제가 함께 쓰는 공통 지문 원문. 없으면 빈 문자열' },
      AI지문요약: { type: 'STRING', description: '공통 지문이 길 때 채점에 필요한 사실만 한 줄에 하나씩. 짧거나 없으면 빈 문자열' },
      문항: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            문제: { type: 'STRING', description: '시험지의 큰 문제 번호(예: "1"). 같은 문제의 소문항은 같은 값' },
            유형: { type: 'STRING', description: '서술형 또는 논술형' },
            배점: { type: 'NUMBER' },
            문항지문: { type: 'STRING', description: '이 문제의 자료·상황 글과, 채점에 필요한 그림·표의 내용을 글로 설명한 것' },
            문항: { type: 'STRING', description: '소문항 물음과 조건, 답 칸의 이름까지' },
            예시답안: { type: 'STRING' },
            글자수제한: { type: 'NUMBER' },
            인정표현: { type: 'STRING', description: '예시 답안과 말은 달라도 인정할 표현. 없으면 빈 문자열' },
            채점유의사항: { type: 'STRING', description: '평가 시 유의 사항 중 이 소문항에 해당하는 것. 없으면 빈 문자열' },
            교사채점: { type: 'BOOLEAN', description: '그림 그리기·표시하기처럼 글로 답할 수 없어 AI가 채점할 수 없으면 true' },
            근거범위: { type: 'STRING', description: '지문만 / 지문밖허용 / 빈 문자열' },
            루브릭: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  평가요소: { type: 'STRING' },
                  수준: { type: 'STRING' },
                  기준내용: { type: 'STRING' },
                  점수: { type: 'NUMBER' },
                  수준예시: { type: 'STRING', description: '이 수준에 해당하는 답의 예(배점별 예시, 예상 오답). 없으면 빈 문자열' }
                },
                required: ['평가요소', '수준', '기준내용', '점수']
              }
            }
          },
          required: ['유형', '배점', '문항', '예시답안', '루브릭']
        }
      },
      피드백: {
        type: 'ARRAY',
        description: '문제별 상·중·하 피드백 문구. PDF에 없으면 빈 배열',
        items: {
          type: 'OBJECT',
          properties: {
            문제: { type: 'STRING' },
            상: { type: 'STRING' }, 중: { type: 'STRING' }, 하: { type: 'STRING' }
          },
          required: ['문제']
        }
      },
      확인할점: { type: 'ARRAY', items: { type: 'STRING' }, description: 'PDF에 없어서 짐작으로 채웠거나 선생님이 꼭 확인해야 할 부분' }
    },
    required: ['평가명', '문항', '확인할점']
  };
}

function draftPrompt_() {
  return [
    '당신은 초등학교 서·논술형 평가 출제를 돕는 도우미입니다.',
    '첨부한 PDF(시험지, 채점 기준표·루브릭)를 읽고, 평가 등록 화면에 채울 초안을 만드세요.',
    'PDF 하나에 여러 문제(여러 단원)가 들어 있을 수 있습니다. 모두 한 평가로 묶어 넣습니다.',
    '',
    '[문항 나누기]',
    '- 시험지의 소문항((1), (2) …) 하나를 문항 하나로 넣습니다. 소문항이 없는 문제는 문제 하나가 문항 하나입니다.',
    '- 문제 칸에는 큰 문제 번호만 넣습니다. 같은 문제의 소문항은 같은 값입니다(예: 문제 1의 (1)과 (2) → 둘 다 "1").',
    '- 문제의 상황 글·자료·조건은 그 문제의 첫 소문항 문항지문에 넣습니다. 그림·표·도형이 채점에 필요하면 "[그림] …"처럼 채점에 필요한 내용(값, 기호, 연결 상태 등)을 글로 설명해 넣습니다.',
    '- 문항에는 소문항 물음과 <조건>, 답 칸의 이름(예: "판단에 대한 이유:", "풀이과정:", "(답: 원)", 표의 칸 이름)을 그대로 옮깁니다. 배점 표시([3점])는 빼도 됩니다.',
    '- 분수는 3/4처럼, 대분수는 1과 3/4처럼 씁니다. 수식 기호(×, ÷, =)와 단위(cm, ㎠)는 살립니다.',
    '',
    '[채점 기준 옮기기]',
    '- 채점 기준표의 과제·채점 기준 번호가 시험지 소문항 번호와 다를 수 있습니다. 배점과 내용으로 어느 소문항의 기준인지 맞추고, 번호가 어긋난 곳은 확인할점에 적습니다.',
    '- 한 소문항에 채점 기준(과제, ①②, (나)(라) 등)이 여럿이면 각각을 평가요소로 넣습니다. 평가요소 이름은 짧게("판단", "이유", "① 계절", "②-(나) 까닭").',
    '- 평가요소마다 PDF의 수준(상·중·하 또는 2점·1점·0점)을 그대로 수준으로 넣고, 기준 문장과 점수를 그대로 옮깁니다. 중·하만 있는 요소도 그대로 둡니다.',
    '- 평가요소별 최고점의 합은 그 소문항의 배점과 같아야 합니다. 맞지 않으면 PDF대로 두고 확인할점에 적습니다.',
    '- 가장 낮은 수준(0점)이 PDF에 없으면 "무응답 또는 관련 없는 내용" 기준을 추가하고 확인할점에 적습니다.',
    '- "평가 시 유의 사항"은 해당 소문항의 채점유의사항에 넣습니다(예: "통분해서 계산해도 정답", "식만 있어도 바르면 정답", "의미가 같은 표현 인정", "①과 ②를 따로 채점해 합산"). 여러 소문항에 해당하면 각각에 넣습니다.',
    '- 예시 답안은 소문항별로 나눠 넣습니다. "배점별 예시"는 해당 점수 수준의 수준예시에 넣습니다.',
    '- "예상 오답"은 몇 점으로 처리한다고 적힌 수준의 수준예시에 "오답 예: …"로 넣습니다(여러 개면 / 로 구분). 점수가 안 적혀 있으면 0점 수준에 넣습니다.',
    '- 기준 문장끼리 겹치거나 서로 어긋나 AI가 헷갈릴 만한 곳은 그대로 옮기되 확인할점에 적습니다.',
    '- 그림을 그리거나 그림에 표시해야 하는 등 글로 답할 수 없는 소문항은 교사채점을 true로 하고, 예시답안에는 정답 모양을 글로 설명합니다.',
    '',
    '[피드백]',
    '- 문제별 "피드백" 상·중·하 문구가 있으면 피드백 배열에 문제 번호와 함께 그대로 옮깁니다. 없으면 빈 배열입니다.',
    '',
    '[그 밖에]',
    '- PDF에 있는 문항, 지문, 예시 답안, 채점 기준, 피드백은 고치지 말고 그대로 옮깁니다. 줄바꿈도 살립니다.',
    '- 객관식처럼 서술형이 아닌 문항은 넣지 말고 확인할점에 적습니다.',
    '- PDF에 예시 답안이나 채점 기준이 없는 문항은 초안을 만들되, "○번 예시 답안(또는 루브릭)은 PDF에 없어 새로 만든 초안"이라고 확인할점에 적습니다.',
    '- 배점이 PDF에 없으면 루브릭 최고점의 합으로 정하고 확인할점에 적습니다.',
    '- 글자수제한은 PDF에 있으면 그대로, 없으면 서술형 300, 논술형 600으로 둡니다.',
    '- 근거범위: 지문에서 근거를 찾게 하는 문항은 "지문만", 자기 생각·경험을 근거로 쓰게 하는 문항은 "지문밖허용", 수학·과학처럼 판단이 필요 없으면 빈 문자열.',
    '- 평가명은 PDF의 제목(예: "2학기 학기말평가 수학")을 쓰고, 교과명도 넣습니다.',
    '- 학생 이름 같은 개인정보가 PDF에 있어도 옮기지 않습니다.',
    '지정된 JSON 형식으로만 답하세요.'
  ].join('\n');
}

async function adminDraftFromPdf(token, files) {
  requireAdmin_(token);
  var list = (files || []).filter(function (f) { return f && f.data; });
  if (!list.length) throw new Error('PDF 파일을 골라 주세요.');
  if (list.length > 4) throw new Error('PDF는 한 번에 4개까지 넣을 수 있습니다.');
  var total = 0;
  list.forEach(function (f) {
    if (String(f.mime || 'application/pdf') !== 'application/pdf') throw new Error('PDF 파일만 넣을 수 있습니다: ' + (f.name || ''));
    total += String(f.data).length;
  });
  if (total > 9 * 1024 * 1024) throw new Error('PDF가 너무 큽니다. 모두 합쳐 6MB 이하로 줄여 주세요.');

  var parts = list.map(function (f) { return { inline_data: { mime_type: 'application/pdf', data: f.data } }; });
  parts.push({ text: draftPrompt_() });

  var draft;
  try {
    draft = await callGemini_(null, { retries: 1, schema: draftSchema_(), parts: parts });
  } catch (err) {
    throw new Error('PDF를 읽지 못했습니다.\n' + err.message);
  }

  // 화면이 바로 쓸 수 있게 다듬는다
  var notes = Array.isArray(draft['확인할점']) ? draft['확인할점'].slice() : [];
  var items = (draft['문항'] || []).map(function (q, i) {
    var rubric = (q['루브릭'] || []).map(function (r) {
      return { 평가요소: String(r['평가요소'] || '').trim(), 수준: String(r['수준'] || '').trim(),
               기준내용: String(r['기준내용'] || '').trim(), 점수: Number(r['점수']) || 0,
               수준예시: String(r['수준예시'] || '').trim() };
    }).filter(function (r) { return r.평가요소 && r.수준; });
    var max = 0;
    rubricByElementMax_(rubric).forEach(function (v) { max += v; });
    var pts = Number(q['배점']) || max || 0;
    if (rubric.length && Math.abs(max - pts) > 0.001) {
      notes.push((i + 1) + '번 문항: 요소별 최고점 합(' + max + '점)과 배점(' + pts + '점)이 다릅니다. 저장 전에 맞춰 주세요.');
    }
    var ev = String(q['근거범위'] || '').trim();
    var type = String(q['유형'] || '') === '논술형' ? '논술형' : '서술형';
    var teacher = q['교사채점'] === true;
    if (teacher) notes.push((i + 1) + '번 문항은 글로 답할 수 없어 "교사 직접 채점"으로 두었습니다. AI가 채점하지 않습니다.');
    return {
      문제: String(q['문제'] || '').trim().substring(0, 20),
      유형: type,
      배점: pts,
      문항지문: String(q['문항지문'] || ''),
      문항: String(q['문항'] || ''),
      예시답안: String(q['예시답안'] || ''),
      글자수제한: Number(q['글자수제한']) || (type === '논술형' ? 600 : 300),
      인정표현: String(q['인정표현'] || ''),
      채점유의사항: String(q['채점유의사항'] || ''),
      교사채점: teacher ? '예' : '아니오',
      맞춤법반영: '아니오',
      근거범위: (ev === '지문만' || ev === '지문밖허용') ? ev : '',
      루브릭: rubric
    };
  });
  if (!items.length) throw new Error('PDF에서 서술형·논술형 문항을 찾지 못했습니다.');

  var groups = {};
  items.forEach(function (q) { if (q.문제) groups[q.문제] = true; });
  var feedback = (draft['피드백'] || []).map(function (f) {
    return { 문제: String(f['문제'] || '').trim(), 상: String(f['상'] || '').trim(), 중: String(f['중'] || '').trim(),
             하: String(f['하'] || '').trim(), 상기준: '', 중기준: '' };
  }).filter(function (f) { return groups[f.문제] && (f.상 || f.중 || f.하); });
  if (feedback.length) notes.push('문제별 피드백 문구를 넣었습니다. 아래 [문제별 피드백]에서 상·중·하 점수 구간을 확인하세요.');

  var passage = String(draft['지문'] || '');
  var summary = String(draft['AI지문요약'] || '').trim();
  return {
    평가명: String(draft['평가명'] || '').trim(),
    교과명: String(draft['교과명'] || '').trim(),
    지문제목: String(draft['지문제목'] || ''),
    지문: passage,
    AI지문방식: summary && passage.length > 800 ? '요약' : '전체',
    AI지문요약: summary,
    대상학급: '전체',
    공개여부: '비공개',
    문항: items,
    피드백: feedback,
    확인할점: notes,
    모델: LAST_MODEL_USED || getGeminiModel_()
  };
}

/* ============================================================
 * 교사 대리 제출 — 종이에 쓴 답안을 사진·PDF로 올려 AI가 옮겨 적고, 교사가 확인해 제출
 *   평가가 공개든 비공개든 우리 반 대상 평가면 제출할 수 있다
 * ========================================================== */

var PROXY_BLANK = '(답안 없음)';

/** 우리 반 대상 평가의 문항 (대리 제출용) */
function proxyItems_(token, evalId) {
  var s = myClass_(token);
  var e = findRow_('평가', '평가ID', evalId);
  if (!e || !isTargetClass_(e, s.classroom)) throw new Error('우리 반 대상 평가가 아닙니다.');
  return {
    s: s, e: e,
    items: itemsOfEvaluation_(evalId).map(function (q) {
      return { 문항ID: q['문항ID'], 순서: q['순서'], 문항: q['문항'], 배점: q['배점'], 문제: q['문제'],
               교사채점: q['교사채점'], 글자수제한: itemLimit_(q) };
    }),
    // 읽기 단계에만 쓰는 맥락 (화면에는 보내지 않음)
    context: itemsOfEvaluation_(evalId).map(function (q) {
      var els = [];
      (q['루브릭'] || []).forEach(function (r) { var el = String(r['평가요소'] || '').trim(); if (el && els.indexOf(el) < 0) els.push(el); });
      return { 순서: q['순서'], 문제: q['문제'], 자료: String(q['문항지문'] || ''), 예시답안: String(q['예시답안'] || ''), 요소: els };
    })
  };
}

/** 반 전체 올리기 화면용 문항 목록 */
function teacherGetProxyItems(token, evalId) {
  var p = proxyItems_(token, evalId);
  return { 평가: { 평가ID: evalId, 평가명: p.e['평가명'], 공개여부: p.e['공개여부'] }, 문항: p.items };
}

/** 대리 제출 화면에 필요한 것: 문항, 학생, 이미 낸 답안 */
function teacherGetProxyForm(token, evalId, number) {
  var p = proxyItems_(token, evalId);
  var s = p.s, e = p.e;
  var num = String(number || '').trim();
  var st = readAll_('학생').filter(function (r) { return String(r['학급']) === String(s.classroom) && numEq_(r['번호'], num); })[0];
  if (!st) throw new Error(num + '번 학생을 찾을 수 없습니다.');
  var mine = readAll_('답안').filter(function (a) {
    return a['평가ID'] === evalId && String(a['학급']) === String(s.classroom) && numEq_(a['번호'], num);
  });
  var byItem = {};
  mine.forEach(function (a) { byItem[a['문항ID']] = a; });
  return {
    평가: { 평가ID: evalId, 평가명: e['평가명'], 공개여부: e['공개여부'] },
    학생: { 번호: st['번호'], 이름: st['이름'] },
    제출됨: mine.length > 0,
    확정문항수: mine.filter(function (a) { return a['상태'] === ST_CONFIRMED; }).length,
    문항: p.items.map(function (q) {
      var a = byItem[q.문항ID];
      return Object.assign({}, q, { 답안: a ? String(a['답안'] || '') : '' });
    })
  };
}

function proxyReadSchema_() {
  return {
    type: 'OBJECT',
    properties: {
      문항들: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            문항번호: { type: 'INTEGER' },
            답안: { type: 'STRING', description: '학생이 쓴 그대로. 칸 밖으로 이어 쓴 글도 포함. 없으면 빈 문자열' },
            칸밖포함: { type: 'STRING', description: '답 칸 밖에 썼지만 이 물음의 답으로 보고 답안에 넣은 글. 없으면 빈 문자열' },
            칸밖제외: { type: 'STRING', description: '이 물음 근처 칸 밖에 있었지만 낙서·연습 계산으로 보고 뺀 글과 그 까닭. 없으면 빈 문자열' },
            읽기어려움: { type: 'BOOLEAN', description: '글씨를 확실히 읽지 못한 곳이 있으면 true' }
          },
          propertyOrdering: ['문항번호', '답안', '칸밖포함', '칸밖제외', '읽기어려움'],
          required: ['문항번호', '답안', '칸밖포함', '칸밖제외']
        }
      },
      적힌이름: { type: 'STRING', description: '답안지에 적힌 학생 이름(없으면 빈 문자열)' },
      적힌번호: { type: 'STRING', description: '답안지에 적힌 번호(없으면 빈 문자열)' },
      확인할점: { type: 'ARRAY', items: { type: 'STRING' } }
    },
    required: ['문항들', '확인할점']
  };
}

/** 첨부 파일 검사 → Gemini parts */
function proxyParts_(files) {
  var list = (files || []).filter(function (f) { return f && f.data; });
  if (!list.length) throw new Error('답안지 사진이나 PDF를 골라 주세요.');
  if (list.length > 12) throw new Error('한 학생의 파일은 12개까지 넣을 수 있습니다.');
  var total = 0;
  list.forEach(function (f) {
    var m = String(f.mime || '');
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(m) && m !== 'application/pdf') {
      throw new Error('사진(JPG·PNG)이나 PDF만 넣을 수 있습니다: ' + (f.name || ''));
    }
    total += String(f.data).length;
  });
  if (total > 18 * 1024 * 1024) throw new Error('파일이 너무 큽니다. 한 학생 분량을 13MB 이하로 줄여 주세요. (스캔 해상도를 150~200dpi로 낮추면 됩니다)');
  return list.map(function (f) { return { inline_data: { mime_type: f.mime, data: f.data } }; });
}

function proxyPrompt_(items, context) {
  var ctx = {};
  (context || []).forEach(function (c) { ctx[c.순서] = c; });
  var qs = items.map(function (q) {
    var c = ctx[q.순서] || {};
    var L = ['■ ' + q.순서 + '번' + (q.문제 ? ' (문제 ' + q.문제 + ')' : '') + (q.교사채점 === '예' ? ' [그리기·표시 문항]' : '')];
    if (String(c.자료 || '').trim()) L.push('  [자료] ' + String(c.자료).trim());
    L.push('  [물음] ' + String(q.문항 || '').trim());
    if (c.요소 && c.요소.length) L.push('  [채점 요소] ' + c.요소.join(', '));
    if (String(c.예시답안 || '').trim()) L.push('  [예시 답안 — 어느 물음의 답인지 구분하는 데만 쓸 것] ' + String(c.예시답안).trim());
    return L.join('\n');
  }).join('\n');
  return [
    '첨부한 사진·PDF는 초등학생 한 명이 종이에 손으로 쓴 서·논술형 답안지(시험지에 직접 쓴 것일 수 있음)입니다.',
    '아래 물음별로 학생이 쓴 답을 글자 그대로 옮겨 적으세요.',
    '',
    '[문항]',
    qs,
    '',
    '[예시 답안 사용 규칙 — 반드시 지킬 것]',
    '- 예시 답안은 어느 글이 어느 물음의 답인지, 칸 밖 글이 풀이의 연장인지 구분하는 데만 씁니다.',
    '- 글씨는 보이는 그대로 읽습니다. 흐리거나 애매한 글씨를 예시 답안에 맞춰 읽지 않습니다. 확실하지 않으면 [?]로 적습니다.',
    '- 학생이 틀리게 쓴 내용, 예시 답안과 다른 내용도 그대로 옮깁니다. 고치거나 보태지 않습니다.',
    '',
    '[칸 밖 글씨 — 반드시 지킬 것]',
    '- 답란 밖에 썼더라도 어느 물음의 답인지 분명하면 그 물음의 답으로 인정해 답안에 넣습니다.',
    '- 예: 칸이 모자라 칸 아래·옆·여백으로 이어 쓴 글, 화살표나 ※·* 표시로 이어 붙인 글, 칸 위나 줄 사이에 끼워 넣은 글, 칸 밖에 쓴 풀이 과정·식·답.',
    '- 이어 쓴 글은 읽는 순서대로 칸 안 글 뒤(또는 끼워 넣은 자리)에 붙입니다. 칸 밖 표시는 하지 않고 자연스럽게 이어 붙입니다.',
    '- 그렇게 넣은 칸 밖 글은 칸밖포함에도 그대로 한 번 더 적습니다.',
    '- 낙서로 보고 빼는 것은 다음뿐입니다: 물음과 상관없는 말·그림, 줄 긋거나 지운 글씨, 어느 물음에도 속하지 않는 연습 계산. 뺀 글은 칸밖제외에 "글 — 뺀 까닭"으로 적습니다.',
    '- 답인지 낙서인지 헷갈리면 빼지 말고 답안에 넣은 뒤, 칸밖포함에 적고 확인할점에도 "○번: 칸 밖 \'…\'를 답에 넣음 — 확인 필요"라고 씁니다.',
    '- 종이 가장자리, 다음 물음 칸 근처, 쪽 아래쪽 여백까지 빠짐없이 살펴봅니다. 글씨가 작거나 연해도 놓치지 않습니다.',
    '',
    '[옮겨 적기 규칙]',
    '- 맞춤법·띄어쓰기·계산 실수를 고치지 말고 학생이 쓴 그대로 옮깁니다. 지운 글씨(줄 긋거나 지운 것)는 옮기지 않습니다.',
    '- 인쇄된 문항 글자는 옮기지 않습니다. 다만 답 칸에 인쇄된 이름(예: "판단에 대한 이유:", "풀이과정:", "비례식:", "(답: 원)", 표의 칸 이름)이 있으면 "[풀이과정] …", "[답] 100000원"처럼 칸 이름을 붙여 옮깁니다.',
    '- 인쇄된 선택지(예: "옳다 / 옳지 않다") 중 학생이 동그라미 치거나 표시한 것은 "[판단] 옳지 않다"처럼 적습니다. 표시가 없거나 둘 다 표시했으면 그대로 적고 확인할점에 씁니다.',
    '- 표 안에 쓴 답은 "(나) 여름 / (라) 겨울"처럼 칸 이름과 함께 옮깁니다.',
    '- 분수는 3/4처럼, 대분수는 1과 3/4처럼 적습니다. 수식 기호(×, ÷, =)와 단위는 쓴 그대로 둡니다.',
    '- [그리기·표시 문항]은 "[그림] 2층: 왼쪽 뒤, 가운데 …"처럼 학생이 그리거나 표시한 내용을 짧게 설명합니다. 아무것도 없으면 빈 문자열입니다.',
    '- 문단을 나눈 곳만 줄을 바꿉니다. 칸이 좁아서 줄이 바뀐 곳은 이어 씁니다.',
    '- 읽을 수 없는 글자는 [?]로 적고 읽기어려움을 true로 합니다.',
    '- 답이 비어 있으면 빈 문자열로 둡니다. 어느 물음의 답인지 헷갈리면 확인할점에 적습니다.',
    '- 답안지 위쪽에 적힌 번호와 이름을 적힌번호, 적힌이름에 넣습니다. (반)과 (번)을 헷갈리지 않습니다.',
    '- 다른 학생의 답안지가 섞여 있는 것 같으면(이름·번호·글씨가 바뀜) 확인할점에 적습니다.',
    '지정된 JSON 형식으로만 답하세요.'
  ].join('\n');
}

/**
 * 사진·PDF 속 손글씨 답안을 문항별 글로 옮긴다 (저장하지 않음)
 * number 를 비우면(반 전체 올리기) 답안지에 적힌 번호·이름으로 학생을 찾는다.
 */
async function teacherReadAnswerFiles(token, evalId, number, files) {
  var p = proxyItems_(token, evalId);
  if (!p.items.length) throw new Error('문항이 등록되지 않은 평가입니다.');
  var parts = proxyParts_(files);
  parts.push({ text: proxyPrompt_(p.items, p.context) });

  var out;
  try {
    out = await callGemini_(null, { retries: 1, schema: proxyReadSchema_(), parts: parts, highRes: true });
  } catch (err) {
    throw new Error('답안지를 읽지 못했습니다.\n' + err.message);
  }

  var notes = Array.isArray(out['확인할점']) ? out['확인할점'].slice() : [];
  var byNo = {};
  (out['문항들'] || []).forEach(function (r) { byNo[Number(r['문항번호'])] = r; });
  var answers = {};
  var outside = {};
  var unread = 0;
  p.items.forEach(function (q) {
    var r = byNo[Number(q.순서)];
    var t = r ? String(r['답안'] || '').trim() : '';
    answers[q.문항ID] = t;
    var inc = r ? String(r['칸밖포함'] || '').trim() : '', exc = r ? String(r['칸밖제외'] || '').trim() : '';
    if (inc || exc) outside[q.문항ID] = { 포함: inc, 제외: exc };
    if (inc) notes.push(q.순서 + '번: 칸 밖에 쓴 "' + inc.slice(0, 60) + (inc.length > 60 ? '…' : '') + '"을(를) 답에 넣었습니다.');
    if (exc) notes.push(q.순서 + '번: 칸 밖 "' + exc.slice(0, 80) + (exc.length > 80 ? '…' : '') + '"은(는) 낙서로 보고 뺐습니다. 답이면 직접 넣어 주세요.');
    if (!t) { notes.push(q.순서 + '번 답을 찾지 못했습니다. 비어 있으면 그대로 두세요.'); return; }
    if (r['읽기어려움'] || /\[\?\]/.test(t)) { unread++; notes.push(q.순서 + '번에 읽기 어려운 글씨가 있습니다. [?] 부분을 답안지와 비교해 고쳐 주세요.'); }
    if (t.length > q.글자수제한) notes.push(q.순서 + '번은 ' + t.length + '자로 글자 수 제한(' + q.글자수제한 + '자)보다 깁니다.');
  });

  // 학생 찾기
  var written = { 번호: String(out['적힌번호'] || '').replace(/[^0-9]/g, ''), 이름: String(out['적힌이름'] || '').trim() };
  var roster = readAll_('학생').filter(function (r) { return String(r['학급']) === String(p.s.classroom); });
  var norm = function (x) { return String(x || '').replace(/\s+/g, ''); };
  var target = null, match = '';
  if (String(number || '').trim()) {
    target = roster.filter(function (r) { return numEq_(r['번호'], String(number).trim()); })[0] || null;
    if (!target) throw new Error(number + '번 학생을 찾을 수 없습니다.');
    if (written.이름 && norm(written.이름) !== norm(target['이름'])) {
      notes.unshift('답안지에 적힌 이름은 "' + written.이름 + '"입니다. ' + target['번호'] + '번 ' + target['이름'] + ' 학생의 답안지가 맞는지 확인하세요.');
    }
    if (written.번호 && Number(written.번호) !== Number(target['번호'])) {
      notes.unshift('답안지에 적힌 번호는 ' + written.번호 + '번입니다. ' + target['번호'] + '번 학생의 답안지가 맞는지 확인하세요.');
    }
    match = '지정';
  } else {
    var byNum = written.번호 ? roster.filter(function (r) { return Number(r['번호']) === Number(written.번호); })[0] : null;
    var byName = written.이름 ? roster.filter(function (r) { return norm(r['이름']) === norm(written.이름); }) : [];
    if (byNum && (!written.이름 || norm(byNum['이름']) === norm(written.이름))) { target = byNum; match = '번호·이름'; }
    else if (byName.length === 1) {
      target = byName[0]; match = '이름';
      if (written.번호) notes.unshift('적힌 번호(' + written.번호 + '번)와 이름이 명렬표와 다릅니다. 이름으로 ' + target['번호'] + '번을 골랐습니다.');
    } else if (byNum) {
      target = byNum; match = '번호';
      notes.unshift('적힌 이름 "' + written.이름 + '"이(가) ' + byNum['번호'] + '번 ' + byNum['이름'] + '과(와) 다릅니다. 학생을 확인하세요.');
    } else {
      notes.unshift('답안지의 번호·이름(' + (written.번호 || '번호 없음') + ', ' + (written.이름 || '이름 없음') + ')으로 학생을 찾지 못했습니다. 학생을 직접 고르세요.');
    }
  }

  return {
    답안: answers, 칸밖: outside, 확인할점: notes, 읽기어려움: unread,
    적힌번호: written.번호, 적힌이름: written.이름,
    학생: target ? { 번호: target['번호'], 이름: target['이름'] } : null, 찾은방법: match,
    모델: LAST_MODEL_USED || getGeminiModel_()
  };
}

/** 교사가 확인한 답안을 그 학생 이름으로 제출. replace 이면 이미 낸 답안(확정 점수 포함)을 지우고 새로 낸다 */
function teacherSubmitForStudent(token, evalId, number, answerMap, replace, source) {
  var form = teacherGetProxyForm(token, evalId, number);
  var s = myClass_(token);
  if (!form.문항.length) throw new Error('문항이 등록되지 않은 평가입니다.');
  var map = answerMap || {};
  var filled = 0;
  form.문항.forEach(function (q) {
    var t = String(map[q.문항ID] || '').trim();
    if (t) filled++;
    if (t.length > 5000) throw new Error(q.순서 + '번 답안이 너무 깁니다.');
  });
  if (!filled) throw new Error('옮겨 적은 답안이 하나도 없습니다.');
  if (form.제출됨 && !replace) throw new Error('이미 제출한 답안이 있습니다. 바꾸려면 [다시 제출]을 선택하세요.');

  if (form.제출됨) resetAnswers_(evalId, s.classroom, form.학생.번호);
  var now = new Date();
  form.문항.forEach(function (q) {
    var t = String(map[q.문항ID] || '').trim();
    appendRow_('답안', {
      '답안ID': newId_('A'), '평가ID': evalId, '문항ID': q.문항ID,
      '학급': s.classroom, '번호': form.학생.번호, '이름': form.학생.이름,
      '답안': t || PROXY_BLANK, '제출시각': now, '상태': initialStatus_(q),
      '제출방식': source === 'ocr' ? '손글씨인식' : '교사입력',
      'AI평가내용': '', 'AI요소별점수': '', 'AI예상점수': '', '확정점수': '', '확정시각': '', '확정교사': '', 'AI모델': ''
    });
  });
  deleteDraft_(evalId, s.classroom, form.학생.번호);
  return { ok: true, 문항수: form.문항.length, 빈문항: form.문항.length - filled, 다시제출: form.제출됨 };
}
