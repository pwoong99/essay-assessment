// 가짜 Firestore·Auth 위에서 api 전체 흐름을 시험한다: node test/run.js
process.env.GCLOUD_PROJECT = 'demo-essay';
const Module = require('module');
const fake = require('./fake-admin');
const origLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'firebase-admin') return fake.fakeAdmin;
  return origLoad.call(this, req, ...rest);
};

// 가짜 Gemini: 묶음의 학생 라벨마다 결과를 돌려준다
let GEMINI_CALLS = [];
global.fetch = async (url, opt) => {
  GEMINI_CALLS.push({ url, body: opt.body });
  if (global.__rejectThinking && /thinkingConfig/.test(opt.body)) return { status: 400, text: async () => '{"error":{"message":"Unknown name \\"thinkingConfig\\""}}' };
  if (/models\?/.test(url)) return { status: 200, text: async () => JSON.stringify({ models: [{ name: 'models/gemini-3.6-flash', supportedGenerationMethods: ['generateContent'] }] }) };
  const parts = JSON.parse(opt.body).contents[0].parts;
  if (parts[0].inline_data && /손으로 쓴/.test(parts[parts.length - 1].text)) {
    const exam = /\(문제 1\)/.test(parts[parts.length - 1].text);
    const r = exam
      ? { 문항들: [{ 문항번호: 1, 답안: '[판단] 옳지 않다 [이유] 12-8-1=3 그래서 3개', 칸밖포함: '그래서 3개', 칸밖제외: '' }, { 문항번호: 2, 답안: '[그림] 2층에 3개', 칸밖포함: '', 칸밖제외: '고양이 그림 — 물음과 상관없음' }], 적힌이름: '이바다', 적힌번호: '2', 확인할점: [] }
      : { 문항들: [{ 문항번호: 1, 답안: '일회용품을 줄[?]자', 읽기어려움: true }], 적힌이름: '홍길동', 적힌번호: '2', 확인할점: [] };
    return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(r) }] } }] }) };
  }
  if (parts[0].inline_data) {
    const d = { 평가명: '3단원 주장', 교과명: '국어', 지문: '', AI지문요약: '', 문항: [
      { 문제: '1', 유형: '서술형', 배점: 5, 문항: '주장을 쓰시오', 예시답안: '줄이자', 근거범위: '지문만', 채점유의사항: '의미가 같으면 인정', 루브릭: [
        { 평가요소: '주장', 수준: '상', 기준내용: '썼다', 점수: 3, 수준예시: '오답 예: 몰라요' }, { 평가요소: '주장', 수준: '하', 기준내용: '없다', 점수: 0 }] },
      { 문제: '1', 유형: '서술형', 배점: 2, 문항: '모양을 그리시오', 예시답안: '', 교사채점: true, 루브릭: [
        { 평가요소: '모양', 수준: '상', 기준내용: '맞음', 점수: 2 }, { 평가요소: '모양', 수준: '하', 기준내용: '틀림', 점수: 0 }] } ],
      피드백: [{ 문제: '1', 상: '훌륭', 중: '보통', 하: '노력' }, { 문제: '9', 상: '없는 문제' }],
      확인할점: ['1번 예시 답안은 PDF에 없어 새로 만든 초안'] };
    return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(d) }] } }] }) };
  }
  const prompt = parts[0].text;
  const labels = [...prompt.matchAll(/=== 학생 ([A-J]) ===/g)].map(m => m[1]);
  const out = labels.length
    ? { 학생들: labels.map(l => ({ 학생: l, 문항들: [{ 문항번호: 1, 요소별: [{ 평가요소: '주장', 판정수준: '상', 점수: 9, 근거: '"줄이자"라고 써서 주장 조건을 채웠습니다.' }, { 평가요소: '근거', 판정수준: '중', 점수: 2, 근거: '하나만 썼습니다.', 답의뜻: '이유를 하나 들었다', 확인필요: true }], 총평: '좋아요' }] })) }
    : { 요소별: [], 총평: '연결 정상', 예상점수: 1 };
  return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) };
};

const { api } = require('../index.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const G = email => ({ google: email });
const call = async (who, fn, ...args) => {
  let auth = null;
  if (who && who.google) auth = { uid: 'g-' + who.google, token: { email: who.google, email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
  else if (who) auth = { uid: who, token: { firebase: { sign_in_provider: 'password' } } };
  return api.run({ data: { fn, args }, auth, rawRequest: {} });
};
const callAs = async (who, cls, fn, ...args) => {
  const auth = { uid: 'g-' + who.google, token: { email: who.google, email_verified: true, firebase: { sign_in_provider: 'google.com' } } };
  return api.run({ data: { fn, args, asClass: cls }, auth, rawRequest: {} });
};
const throws = async (p, re, m) => { try { await p; fail++; console.log('FAIL(no throw):', m); } catch (e) { if (re.test(e.message)) pass++; else { fail++; console.log('FAIL(wrong):', m, e.message); } } };

const sPw = (n, p) => 'ESSAY|' + n.replace(/\s+/g, '') + '|' + p;
const sEmail = (c, n) => 's-' + c + '-' + String(Number(n)).padStart(2, '0') + '@s.essay.local';

(async () => {
  let b = await call(null, 'bootstrap');
  ok(b.options.installed === false && b.session === null, '설치 전');
  await throws(call(null, 'setupFirstAdmin', '오세웅'), /Google/, '로그인 없이 설치 막음');
  const su = G('pwoong99@gmail.com');
  b = await call(su, 'bootstrap');
  ok(b.session.role === 'unregistered', '등록 전 구글 계정');
  await call(su, 'setupFirstAdmin', '오세웅');
  await throws(call(G('other@gmail.com'), 'setupFirstAdmin', '다른'), /이미 설치/, '두 번째 설치 막음');
  b = await call(su, 'bootstrap');
  ok(b.session.isSuper && b.options.installed, '세션');
  await throws(call(G('stranger@gmail.com'), 'teacherGetStudents'), /등록되지 않은/, '미등록 계정 막음');

  // 교사
  await call(su, 'adminAddTeacher', '6-3', '김담임', 'Kim63@Gmail.com');
  await throws(call(su, 'adminAddTeacher', '6-3', '박', 'park@gmail.com'), /담임이 이미/, '담임 중복');
  await throws(call(su, 'adminAddTeacher', '비담임', '박', 'park'), /이메일/, '이메일 형식');
  await throws(call(su, 'adminAddTeacher', '비담임', '박', 'kim63@gmail.com'), /이미 등록된 이메일/, '이메일 중복');
  const t = G('kim63@gmail.com');
  b = await call(t, 'bootstrap');
  ok(b.session.classroom === '6-3' && !b.session.isAdmin, '담임 로그인');
  ok((await call(t, 'teacherGetStudents')).length === 0, '담임 기능');
  const tl = await call(su, 'adminGetTeachers');
  ok(tl.list.length === 2 && tl.list.some(x => x.이메일 === 'kim63@gmail.com'), '교사 목록 이메일');

  // 학생
  const r1 = await call(t, 'teacherBulkAddStudents', '1, 김하늘\n2, 이바다\n3, 박구름, 1234\n3, 중복');
  ok(r1.added === 3 && r1.skipped.length === 1, '일괄 등록 ' + JSON.stringify(r1));
  ok(!!fake.signIn(sEmail('6-3', 1), sPw('김하늘', '6301')), '학생 기본 비번 6301');
  ok(!fake.signIn(sEmail('6-3', 1), sPw('김하늘틀림', '6301')), '이름 틀리면 실패');
  ok(!!fake.signIn(sEmail('6-3', 3), sPw('박구름', '1234')), '지정 비번');
  const stus = await call(t, 'teacherGetStudents');
  ok(stus.length === 3, '학생 목록');
  const up = await call(t, 'teacherUpdateStudent', stus[1].학생ID, '2', '이 바다');
  ok(up.비밀번호초기화 === false, '공백만 바뀐 이름은 그대로');
  const up2 = await call(t, 'teacherUpdateStudent', stus[1].학생ID, '4', '이바다');
  ok(up2.비밀번호초기화 && up2.비밀번호 === '6304', '번호 변경 → 비번 재설정');
  ok(!!fake.signIn(sEmail('6-3', 4), sPw('이바다', '6304')), '바뀐 번호로 로그인');
  await call(su, 'adminAddStudent', '6-1', '1', '다른반', '');
  await throws(call(t, 'teacherResetStudentPasswordDefault', (await call(su, 'adminGetStudents', '6-1')).list[0].학생ID), /이 학급/, '다른 반 학생 막음');
  ok((await call(t, 'teacherResetAllStudentPasswords')).count === 3, '반 전체 초기화');
  ok(!!fake.signIn(sEmail('6-3', 3), sPw('박구름', '6303')), '초기화 후 6303');

  // 평가
  await call(su, 'adminAddSubject', '국어');
  const subj = (await call(su, 'adminGetSubjects'))[0].교과ID;
  const item = { 유형: '서술형', 배점: 5, 문항: '주장은?', 예시답안: '플라스틱을 줄이자', 글자수제한: 200, 루브릭: [
    { 평가요소: '주장', 수준: '상', 기준내용: '주장을 썼다', 점수: 3 }, { 평가요소: '주장', 수준: '하', 기준내용: '없다', 점수: 0 },
    { 평가요소: '근거', 수준: '상', 기준내용: '2개', 점수: 2 }, { 평가요소: '근거', 수준: '중', 기준내용: '1개', 점수: 1 }, { 평가요소: '근거', 수준: '하', 기준내용: '없음', 점수: 0 }] };
  const ev = await call(su, 'adminSaveEvaluation', { 교과ID: subj, 평가명: '시험', 지문: '지문', 대상학급: ['6-3'], 공개여부: '공개', AI지문방식: '전체', 문항: [item] });
  ok(!!ev.평가ID, '평가 저장');
  const evId = ev.평가ID;
  await call(su, 'adminSaveSettings', 'AIzaTESTKEY', 'gemini-3.6-flash');

  // 학생 응시
  const s1 = fake.signIn(sEmail('6-3', 1), sPw('김하늘', '6301'));
  b = await call(s1, 'bootstrap');
  ok(b.session.role === 'student' && b.session.number === '1', '학생 세션');
  let lst = await call(s1, 'studentGetEvaluations');
  ok(lst.list.length === 1 && !lst.list[0].제출여부, '학생 평가 목록');
  const one = await call(s1, 'studentGetEvaluation', evId);
  ok(!JSON.stringify(one).includes('플라스틱을 줄이자') && !JSON.stringify(one).includes('루브릭'), '예시답안·루브릭 숨김');
  const qid = one.문항[0].문항ID;
  await call(s1, 'studentSaveDraft', evId, { [qid]: '쓰는 중' });
  ok((await call(s1, 'studentGetEvaluation', evId)).문항[0].작성중 === '쓰는 중', '임시저장');
  await throws(call(s1, 'studentSubmitAnswer', evId, { [qid]: 'x'.repeat(201) }), /200자/, '글자 수 상한');
  await call(s1, 'studentSubmitAnswer', evId, { [qid]: '플라스틱 사용을 줄이자' });
  await throws(call(s1, 'studentSubmitAnswer', evId, { [qid]: '또' }), /이미 제출/, '두 번 제출 막음');
  await throws(call(s1, 'teacherGetStudents'), /권한/, '학생은 교사 기능 불가');
  const s3 = fake.signIn(sEmail('6-3', 3), sPw('박구름', '6303'));
  await call(s3, 'studentSubmitAnswer', evId, { [qid]: '줄이자' });
  ok(GEMINI_CALLS.length === 0, '자동 채점 꺼짐');

  // 담임 채점
  let sub = await call(t, 'teacherGetSubmissions', evId);
  ok(sub.대기인원 === 2, '대기 2명');
  const run = await call(t, 'teacherRunClassBatch', evId);
  ok(run.processed === 2 && GEMINI_CALLS.length === 1, '한 번 호출로 2명 ' + JSON.stringify(run));
  ok(!/김하늘|박구름/.test(GEMINI_CALLS[0].body), '이름 미전송');
  const ans = await call(t, 'teacherGetStudentAnswers', evId, '1');
  ok(ans.문항[0].AI예상점수 === 4 && ans.문항[0].상태 === 'AI평가완료', 'AI 점수 4 (9→3 보정) ' + ans.문항[0].AI예상점수);
  await call(t, 'teacherConfirmScore', ans.문항[0].답안ID, 3, true, '근거 부족');
  const rv = await call(su, 'adminGetAiReview', evId);
  ok(rv.사례.length === 1 && rv.문항[0].통계.AI더높음 === 1, 'AI 점검');
  const dash = await call(t, 'teacherDashboard');
  ok(dash.요약.학생수 === 3, '대시보드');
  const pdf = await call(t, 'teacherExportPdf', evId, '');
  ok(/3 \/ 5점<\/span>/.test(pdf.html) && /예상 4 \/ 5점 \(확정 전\)/.test(pdf.html) && /예상 합계/.test(pdf.html), 'PDF 문항별 점수(확정·예상)');
  ok(pdf.count === 2 && /<html/.test(pdf.html) && !/AI/.test(pdf.html.replace(/<style>[^]*?<\/style>/, '')), 'PDF용 HTML');

  // 다른 반 담임은 못 봄
  await call(su, 'adminAddTeacher', '6-1', '최담임', 'choi61@gmail.com');
  const t1 = G('choi61@gmail.com');
  await throws(call(t1, 'teacherGetSubmissions', evId), /우리 반 대상/, '다른 반 평가 막음');

  // 관리자는 학급을 골라 담임처럼 본다
  await throws(call(su, 'teacherGetSubmissions', evId), /담임 학급이 없는/, '최고관리자 학급 없이 막음');
  const suSub = await callAs(su, '6-3', 'teacherGetSubmissions', evId);
  ok(suSub.rows.length === 3 && suSub.rows.some(r => r.확정합 === 3), '최고관리자 6-3 답안·점수 보기');
  const suAns = await callAs(su, '6-3', 'teacherGetStudentAnswers', evId, '1');
  ok(suAns.문항[0].확정점수 === 3, '최고관리자 학생 답안 보기');
  ok((await callAs(su, '6-3', 'teacherGetStudents')).length === 3, '최고관리자 학생 목록');
  await throws(callAs(su, '6-99', 'teacherGetSubmissions', evId), /학급을 올바르게/, '없는 학급 막음');
  await throws(callAs(t1, '6-3', 'teacherGetSubmissions', evId), /관리자 권한/, '담임은 다른 반 못 봄');

  // 교사 대리 제출 (사진·PDF) — 비공개 평가에도
  await call(su, 'adminToggleEvaluation', evId, false);
  const pf = await call(t, 'teacherGetProxyForm', evId, '4');
  ok(pf.제출됨 === false && pf.문항.length === 1 && pf.평가.공개여부 === '비공개', '대리 제출 화면');
  const rd = await call(t, 'teacherReadAnswerFiles', evId, '4', [{ name: 'a.jpg', mime: 'image/jpeg', data: '/9j/' }]);
  ok(rd.답안[qid] === '일회용품을 줄[?]자' && rd.확인할점.some(n => /홍길동/.test(n)) && rd.확인할점.some(n => /\[\?\]/.test(n)), '답안지 옮겨 적기 ' + JSON.stringify(rd.확인할점));
  await throws(call(t, 'teacherReadAnswerFiles', evId, '4', [{ name: 'a.txt', mime: 'text/plain', data: 'x' }]), /사진/, '사진·PDF만');
  const ps = await call(t, 'teacherSubmitForStudent', evId, '4', { [qid]: '일회용품을 줄이자' }, false, 'ocr');
  ok((await call(t, 'teacherGetStudentAnswers', evId, '4')).문항[0].제출방식 === '손글씨인식', '손글씨 인식 표시');
  ok(ps.ok && !ps.다시제출, '대리 제출');
  sub = await call(t, 'teacherGetSubmissions', evId);
  ok(sub.rows.find(r => String(r.번호) === '4').제출, '대리 제출 반영');
  await throws(call(t, 'teacherSubmitForStudent', evId, '4', { [qid]: '다시' }), /이미 제출/, '중복 제출 막음');
  ok((await call(t, 'teacherSubmitForStudent', evId, '4', { [qid]: '다시' }, true)).다시제출, '다시 제출');
  ok((await call(t, 'teacherGetStudentAnswers', evId, '4')).문항[0].답안 === '다시', '다시 제출 내용');
  await throws(call(t1, 'teacherSubmitForStudent', evId, '4', { [qid]: 'x' }), /우리 반 대상/, '다른 반 대리 제출 막음');
  await throws(call(s1, 'teacherSubmitForStudent', evId, '4', { [qid]: 'x' }), /권한/, '학생은 대리 제출 불가');
  await call(su, 'adminToggleEvaluation', evId, true);

  // 초기화·삭제
  ok((await call(t, 'teacherResetAnswers', evId, '3')).students === 1, '교사 답안 초기화');
  await throws(call(su, 'adminDeleteEvaluation', evId), /답안이/, '답안 있으면 평가 삭제 막음');

  // 기존 자료 가져오기
  const legacy = {
    교사: [{ 교사ID: 'T-old', 학급: '6-5', 이름: '정담임', 권한: '교사' }, { 교사ID: 'T-old2', 학급: '비담임', 이름: '한관리', 권한: '관리자' }],
    학생: [{ 학생ID: 'S-1', 학급: '6-5', 번호: '7', 이름: '강별' }],
    교과: [{ 교과ID: 'C-x', 교과명: '사회', 등록일: '2026-10-01 09:00' }],
    평가: [{ 평가ID: 'E-x', 교과ID: 'C-x', 평가명: '옛 평가', 대상학급: '전체', 공개여부: '비공개' }],
    문항: [{ 문항ID: 'Q-x', 평가ID: 'E-x', 순서: 1, 유형: '서술형', 배점: 10, 문항: '옛 문항', 예시답안: '예' }],
    루브릭: [],
    답안: [{ 답안ID: 'A-x', 평가ID: 'E-x', 문항ID: 'Q-x', 학급: '6-5', 번호: '7', 이름: '강별', 답안: '옛 답', 제출시각: '2026-10-20 10:00', 상태: '확정', 확정점수: 8 }]
  };
  const imp = await call(su, 'importLegacy', legacy);
  ok(imp.report.답안 === 1 && imp.report.학생 === 1 && imp.report.교사.length === 2, '가져오기 ' + JSON.stringify(imp.report));
  const tOld = (await call(su, 'adminGetTeachers')).list.find(x => x.학급 === '6-5');
  ok(tOld && tOld.이메일 === '', '옛 담임은 이메일 없이 옮겨짐');
  await call(su, 'adminSetTeacherEmail', tOld.교사ID, 'jung65@gmail.com');
  ok((await call(G('jung65@gmail.com'), 'bootstrap')).session.classroom === '6-5', '이메일 넣은 뒤 로그인');
  ok(!!fake.signIn(sEmail('6-5', 7), sPw('강별', '6507')), '옛 학생 로그인');
  const evs = await call(su, 'adminGetEvaluations');
  ok(evs.list.length === 2 && evs.list.some(e => e.평가명 === '옛 평가' && e.제출인원 === 1), '옛 평가 보임');
  const imp2 = await call(su, 'importLegacy', legacy);
  ok(imp2.report.학생 === 0 && imp2.report.교사.length === 0, '두 번 가져와도 계정 중복 없음 ' + JSON.stringify(imp2.report));
  await throws(call(t, 'importLegacy', legacy), /최고관리자|관리자/, '담임은 가져오기 불가');

  // PDF로 평가 초안
  const dr = await call(su, 'adminDraftFromPdf', [{ name: 'a.pdf', mime: 'application/pdf', data: 'JVBERi0x' }]);
  ok(dr.문항.length === 2 && dr.공개여부 === '비공개' && dr.문항[0].근거범위 === '지문만' && dr.교과명 === '국어', 'PDF 초안');
  ok(dr.문항[0].문제 === '1' && dr.문항[0].채점유의사항 === '의미가 같으면 인정' && dr.문항[0].루브릭[0].수준예시 === '오답 예: 몰라요', 'PDF 초안 새 칸');
  ok(dr.문항[1].교사채점 === '예' && dr.피드백.length === 1 && dr.피드백[0].중 === '보통', 'PDF 초안 교사채점·피드백');
  ok(dr.확인할점.some(n => /배점/.test(n)) && dr.확인할점.some(n => /교사 직접 채점/.test(n)) && dr.확인할점.some(n => /피드백/.test(n)), '확인할점 ' + JSON.stringify(dr.확인할점));
  await throws(call(su, 'adminDraftFromPdf', []), /PDF 파일/, 'PDF 없음');
  await throws(call(t, 'adminDraftFromPdf', [{ data: 'x' }]), /관리자/, '담임은 불가');
  const evN = (await call(su, 'adminGetEvaluations')).list.length;

  // 학기말 양식: 문제 묶음, 채점 유의사항, 교사 직접 채점, 상·중·하 피드백
  const xi1 = { 문제: '1', 유형: '서술형', 배점: 3, 문항: '하린이의 기억이 맞는지 판단하고 이유를 쓰세요', 예시답안: '옳지 않다 12-8-1=3', 글자수제한: 300,
    채점유의사항: '통분해도 정답', 루브릭: [
    { 평가요소: '주장', 수준: '상', 기준내용: '옳지 않다', 점수: 1 }, { 평가요소: '주장', 수준: '하', 기준내용: '옳다', 점수: 0 },
    { 평가요소: '근거', 수준: '상', 기준내용: '개수로 설명', 점수: 2 }, { 평가요소: '근거', 수준: '중', 기준내용: '막연', 점수: 1 }, { 평가요소: '근거', 수준: '하', 기준내용: '없음', 점수: 0 }] };
  const xi2 = { 문제: '1', 유형: '서술형', 배점: 2, 문항: '2층 모양을 그리세요 SECRET-DRAW', 예시답안: '', 글자수제한: 300, 교사채점: '예', 루브릭: [
    { 평가요소: '모양', 수준: '상', 기준내용: '정확', 점수: 2 }, { 평가요소: '모양', 수준: '하', 기준내용: '부정확', 점수: 0 }] };
  const xfb = [{ 문제: '1', 상: '훌륭합니다', 중: '보통입니다', 하: '노력합시다', 상기준: 5, 중기준: 3 }];
  await throws(call(su, 'adminSaveEvaluation', { 교과ID: subj, 평가명: '학기말', 대상학급: ['6-3'], 공개여부: '공개', 문항: [xi1, xi2],
    피드백: [{ 문제: '1', 상: 'a', 상기준: 2, 중기준: 4 }] }), /점수 구간/, '피드백 구간 검사');
  const xev = (await call(su, 'adminSaveEvaluation', { 교과ID: subj, 평가명: '학기말', 대상학급: ['6-3'], 공개여부: '공개', 문항: [xi1, xi2], 피드백: xfb })).평가ID;
  const xget = await call(su, 'adminGetEvaluation', xev);
  ok(xget.문항[1].교사채점 === '예' && xget.문항[0].문제 === '1' && xget.문항[0].채점유의사항 === '통분해도 정답' && xget.피드백[0].중기준 === 3, '새 칸 저장');
  const xone = await call(s1, 'studentGetEvaluation', xev);
  const [xq1, xq2] = xone.문항.map(q => q.문항ID);
  await call(s1, 'studentSubmitAnswer', xev, { [xq1]: '옳지 않다. 12-8-1=3', [xq2]: '그림' });
  await call(s3, 'studentSubmitAnswer', xev, { [xq1]: '옳다', [xq2]: '그림' });
  let xa = await call(t, 'teacherGetStudentAnswers', xev, '1');
  ok(xa.문항[1].상태 === '교사채점대기' && xa.문항[0].상태 === '제출완료', '교사 채점 문항 상태');
  GEMINI_CALLS = [];
  await call(t, 'teacherRunClassBatch', xev);
  const xp = GEMINI_CALLS.map(c => c.body).join('');
  const xcalls = GEMINI_CALLS.length;
  const gb = JSON.parse(GEMINI_CALLS[0].body);
  const elSchema = gb.generationConfig.responseSchema.properties.학생들.items.properties.문항들.items.properties.요소별.items;
  ok(elSchema.propertyOrdering.join(',') === '평가요소,답의뜻,근거,판정수준,점수,확인필요' && !gb.generationConfig.thinkingConfig, '채점 응답 순서·생각하기 기본 끔');
  ok(/핵심 단어가 들어 있는 것만으로 인정하지 않습니다/.test(gb.contents[0].parts[0].text), '핵심어 규칙');
  const xd = (await call(t, 'teacherGetStudentAnswers', xev, '1')).문항[0].AI요소상세;
  ok(xd.요소.some(e => e.확인필요 === true && e.답의뜻 === '이유를 하나 들었다'), '답의뜻·확인필요 저장');
  ok((await call(su, 'adminSaveGradingSettings', false, 5, true, true)).grading.thinking === true, '생각하기 켜기');
  GEMINI_CALLS = [];
  await call(t, 'teacherReevaluateStudent', xev, '3');
  ok(JSON.parse(GEMINI_CALLS[0].body).generationConfig.thinkingConfig.thinkingLevel === 'high', '생각하기 켜면 thinkingLevel high');
  global.__rejectThinking = true; GEMINI_CALLS = [];
  await call(t, 'teacherReevaluateStudent', xev, '3');
  ok(GEMINI_CALLS.length === 2 && !JSON.parse(GEMINI_CALLS[1].body).generationConfig.thinkingConfig && (await call(t, 'teacherGetStudentAnswers', xev, '3')).문항[0].상태 === 'AI평가완료', '모델이 생각하기를 모르면 빼고 다시');
  global.__rejectThinking = false;
  await call(su, 'adminSaveGradingSettings', false, 5, true, false);
  ok(xcalls === 1 && /채점 유의사항/.test(xp) && /통분해도 정답/.test(xp) && !/SECRET-DRAW/.test(xp), 'AI에 유의사항 보내고 그리기 문항은 안 보냄');
  xa = await call(t, 'teacherGetStudentAnswers', xev, '1');
  ok(xa.문항[0].상태 === 'AI평가완료' && xa.문항[1].상태 === '교사채점대기', 'AI 채점 후 상태');
  ok((await call(t, 'teacherGetSubmissions', xev)).rows.find(r => r.번호 === '1').상태 === 'AI평가완료', '학생 요약 상태');
  ok((await call(t, 'teacherGetSubmissions', xev)).대기인원 === 0, '교사 채점 문항은 대기에 안 셈');
  await throws(call(t, 'teacherReevaluateItem', xa.문항[1].답안ID), /직접 채점/, '그리기 문항 AI 재평가 막음');
  ok(xa.피드백[0].확정 === false && xa.피드백[0].수준 === '', '확정 전 피드백 없음');
  ok(xa.문항[0].AI요소상세 && xa.문항[0].AI요소상세.요소.length === 2 && xa.문항[0].AI요소상세.총평 && xa.문항[0].제출방식 === '학생', 'AI 요소 상세·제출방식 ' + JSON.stringify(xa.문항[0].AI요소상세));
  await throws(call(t, 'teacherConfirmScore', xa.문항[0].답안ID, '', false, '', { 주장: 2, 근거: 0 }), /주장.*1점 이하/, '요소 점수 상한');
  await call(t, 'teacherConfirmScore', xa.문항[0].답안ID, '', false, '', { 주장: 1, 근거: 1 }, '근거 −1점: 막연함');
  await call(t, 'teacherConfirmScore', xa.문항[1].답안ID, 2, false, '');
  const xa2 = await call(t, 'teacherGetStudentAnswers', xev, '1');
  ok(xa2.문항[0].확정점수 === 2 && xa2.문항[0].확정요소점수.근거 === 1 && xa2.문항[0].감점사유 === '근거 −1점: 막연함', '요소별 확정·감점 사유');
  xa = await call(t, 'teacherGetStudentAnswers', xev, '1');
  ok(xa.피드백[0].점수 === 4 && xa.피드백[0].수준 === '중' && xa.피드백[0].피드백 === '보통입니다' && xa.피드백[0].이름 === '문제 1', '피드백 중 ' + JSON.stringify(xa.피드백));
  const xpdf = await call(t, 'teacherExportPdf', xev, '1');
  ok(/감점 사유/.test(xpdf.html) && /막연함/.test(xpdf.html), 'PDF 감점 사유');
  ok(/문제 1 피드백/.test(xpdf.html) && /보통입니다/.test(xpdf.html) && /선생님이 채점했습니다/.test(xpdf.html), '결과 PDF 피드백');
  // 교과 채점 지침 + 새 기준으로 다시 채점 (확정 유지)
  await call(su, 'adminSetSubjectGuide', subj, '관찰한 사실과 까닭을 구분해서 본다.');
  ok((await call(su, 'adminGetSubjects')).some(x => x.채점지침 === '관찰한 사실과 까닭을 구분해서 본다.'), '교과 채점 지침 저장');
  await throws(call(t, 'teacherRegradeKeepConfirmed', xev, 'bad'), /회차/, '재채점 회차 검사');
  const before1 = (await call(t, 'teacherGetStudentAnswers', xev, '1')).문항[0];
  GEMINI_CALLS = [];
  const rg = await call(t, 'teacherRegradeKeepConfirmed', xev, 'R1700000001');
  const rgBody = GEMINI_CALLS.map(c => c.body).join('');
  ok(rg.done && GEMINI_CALLS.length === 1 && /채점 지침/.test(rgBody) && /관찰한 사실과 까닭을/.test(rgBody), '재채점: 지침 포함·한 번에 ' + GEMINI_CALLS.length);
  const after1 = (await call(t, 'teacherGetStudentAnswers', xev, '1')).문항[0];
  ok(after1.상태 === '확정' && after1.확정점수 === before1.확정점수 && after1.감점사유 === before1.감점사유 && after1.확정요소점수.근거 === 1, '재채점해도 확정·감점 사유 유지');
  ok(rg.문항[0].확정 >= 1 && Array.isArray(rg.다른답안), '재채점 비교 결과 ' + JSON.stringify(rg.문항[0]));
  GEMINI_CALLS = [];
  const rg2 = await call(t, 'teacherRegradeKeepConfirmed', xev, 'R1700000001');
  ok(rg2.done && GEMINI_CALLS.length === 0, '같은 회차는 이어서(다시 안 함)');
  await call(t, 'teacherUnconfirmScore', xa.문항[1].답안ID);
  xa = await call(t, 'teacherGetStudentAnswers', xev, '1');
  ok(xa.문항[1].상태 === '교사채점대기', '확정 취소하면 교사채점대기로');
  // 교사 채점을 끄면 남은 답안은 AI 대기로
  const xsave = Object.assign({}, xget, { 대상학급: ['6-3'], 문항: xget.문항.map(q => Object.assign({}, q, { 교사채점: '아니오', 예시답안: q.예시답안 || '3개' })) });
  await call(su, 'adminSaveEvaluation', xsave);
  ok((await call(t, 'teacherGetStudentAnswers', xev, '3')).문항[1].상태 === '제출완료', '교사 채점 끄면 제출완료로');
  // 반 전체 올리기: 학생 찾기
  const xr = await call(t, 'teacherReadAnswerFiles', xev, '', [{ name: '1.pdf', mime: 'application/pdf', data: 'JVBERi0x' }]);
  ok(xr.학생 && xr.학생.번호 === '4' && xr.찾은방법 === '이름' && xr.적힌번호 === '2', '이름으로 학생 찾기 ' + JSON.stringify(xr.학생));
  ok(xr.답안[xq1].includes('[판단]') && xr.확인할점.some(n => /적힌 번호/.test(n)), '옮겨 적기·번호 불일치 알림');
  ok(xr.칸밖[xq1].포함 === '그래서 3개' && xr.칸밖[xq2].제외 && xr.확인할점.some(n => /칸 밖에 쓴/.test(n)) && xr.확인할점.some(n => /낙서로 보고 뺐/.test(n)), '칸 밖 글씨 보고');
  const ocrCall = GEMINI_CALLS[GEMINI_CALLS.length - 1];
  const ocrBody = JSON.parse(ocrCall.body);
  const ocrText = ocrBody.contents[0].parts.slice(-1)[0].text;
  ok(/답란 밖에 썼더라도/.test(ocrText) && /예시 답안 사용 규칙/.test(ocrText) && /옳지 않다 12-8-1=3/.test(ocrText) && /\[채점 요소\] 주장, 근거/.test(ocrText), 'OCR 지시문 맥락·칸 밖 규칙');
  ok(ocrBody.generationConfig.mediaResolution === 'MEDIA_RESOLUTION_HIGH', 'OCR 고해상도');
  const tp = await call(t, 'teacherGetProxyItems', xev);
  ok(tp.문항.length === 2 && !('context' in tp) && !tp.문항[0].예시답안, '반 전체 올리기 문항 (예시답안은 화면에 안 보냄)');

  // 설정·진단
  const st = await call(su, 'adminGetSettings');
  ok(st.apiKeySet && st.grading.batchSize === 5, '설정');
  ok((await call(su, 'adminTestGemini')).ok, 'Gemini 연결 테스트');
  ok((await call(su, 'adminListModels')).models.length === 1, '모델 목록');
  await throws(call(su, 'doGet'), /알 수 없는/, '막힌 함수');
  await throws(call(su, 'readAll_'), /알 수 없는/, '내부 함수 막음');

  console.log('통과', pass, '/ 실패', fail);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('중단:', e); process.exit(1); });
