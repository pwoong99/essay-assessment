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

async function callGemini_(prompt, opts) {
  opts = opts || {};
  var retries = opts.retries === undefined ? 0 : opts.retries;

  var key = getGeminiKey_();
  var body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: opts.schema || responseSchema_()
    }
  });

  var waits = [];
  for (var w = 0; w < retries; w++) waits.push(3000 * (w + 1));

  var models = modelCandidates_();
  var modes = authModeOrder_(key);
  var lastErr = '';
  var lastCode = 0;

  for (var i = 0; i < models.length; i++) {
    var model = models[i];
    var url = GEMINI_ENDPOINT + encodeURIComponent(model) + ':generateContent';

    for (var m = 0; m < modes.length; m++) {
      var mode = modes[m];
      for (var attempt = 0; attempt <= waits.length; attempt++) {
        var res = await __fetch(url, {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders_(mode, key)),
          body: body
        });
        lastCode = res.status;
        var text = res.text;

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
    var rows = st.rows.filter(function (a) { return a['상태'] !== ST_CONFIRMED && itemById[a['문항ID']]; });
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
  allRows.forEach(function (a) { writeFields_(sh, '답안', a._row, { '상태': ST_AI_RUNNING }); });
  await __flush();

  var prompt = buildFixedPart_(ev, items, withSummary) + buildStudentPart_(promptStudents);

  LAST_MODEL_USED = '';
  var result;
  try {
    result = await callGemini_(prompt, { retries: opts.retries || 0, schema: batchSchema_(withSummary) });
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
      writeItemResult_(sh, fresh._row, q, r, model);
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
