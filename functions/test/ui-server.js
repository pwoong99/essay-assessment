// 화면 시험용 서버: public/ 를 그대로 주고, boot.js 만 가짜 백엔드로 바꾼다. node test/ui-server.js 8123
process.env.GCLOUD_PROJECT = 'demo-essay';
const Module = require('module');
const fake = require('./fake-admin');
const origLoad = Module._load;
Module._load = function (req, ...rest) { return req === 'firebase-admin' ? fake.fakeAdmin : origLoad.call(this, req, ...rest); };
global.fetch = async (url, opt) => {
  const parts = JSON.parse(opt.body).contents[0].parts;
  if (parts[0].inline_data) {
    global.__readN = (global.__readN || 0) + 1;
    const nos = [...parts[parts.length - 1].text.matchAll(/^■ (\d+)번/gm)].map(m => Number(m[1]));
    const names = ['김하늘', '이바다', '박구름'];
    const k = (global.__readN - 1) % 3;
    await new Promise(r => setTimeout(r, 300));
    const r = { 문항들: nos.map(n => ({ 문항번호: n, 답안: n === 1 ? '[판단] 옳지 않다 [이유] 12-8-1=3이므로 3개입[?]다. 그래서 하린이 기억은 틀렸다' : '[그림] 2층에 3개', 칸밖포함: n === 1 ? '그래서 하린이 기억은 틀렸다' : '', 칸밖제외: n === 2 ? '7×8=56 — 어느 물음에도 속하지 않는 연습 계산' : '', 읽기어려움: n === 1 })),
      적힌이름: names[k], 적힌번호: String(k + 1), 확인할점: [] };
    return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(r) }] } }] }) };
  }
  const prompt = parts[0].text;
  const labels = [...prompt.matchAll(/=== 학생 ([A-J]) ===/g)].map(m => m[1]);
  const out = { 학생들: labels.map(l => ({ 학생: l, 문항들: [{ 문항번호: 1, 요소별: [{ 평가요소: '주장', 답의뜻: '㉡과 ㉢이 불이 켜지지 않는 회로라고 했다', 근거: '"㉡, ㉢"이라고 써서 두 회로를 모두 맞게 골랐습니다.', 판정수준: '상', 점수: 1, 확인필요: false }, { 평가요소: '근거', 답의뜻: '전선이 한쪽에만 연결되어 있어서라고 했지만 어느 회로인지 나누지 않았다', 근거: '"전선이 한쪽에만"이라고만 써서 ㉡·㉢ 각각의 까닭이 드러나지 않았습니다.', 판정수준: '중', 점수: 1, 확인필요: true }], 총평: '잘했어요' }] })) };
  return { status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }) };
};
const { api } = require('../index.js');
const http = require('http');
const fs = require('fs');
const path = require('path');
const PUB = path.join(__dirname, '..', '..', 'public');

const BOOT = `
const T='t.essay.local', S='s.essay.local';
const nn=s=>String(s==null?'':s).replace(/\\s+/g,'');
const p2=n=>{const s=String(n).trim();return /^\\d+$/.test(s)?String(Number(s)).padStart(2,'0'):s;};
const post=(u,b)=>fetch(u,{method:'POST',headers:{'Content-Type':'application/json','X-Uid':sessionStorage.getItem('uid')||''},body:JSON.stringify(b)}).then(r=>r.json()).then(j=>{if(j.error)throw new Error(j.error);return j.data;});
async function login(email,pw){const uid=await post('/login',{email,pw});if(!uid)throw new Error('입력한 정보가 일치하지 않습니다.');sessionStorage.setItem('uid',uid);}
window.FB={ready:Promise.resolve(),
 api:(fn,args,asClass)=>post('/api',asClass?{fn,args,asClass}:{fn,args}),
 studentLogin:(c,n,name,pw)=>login('s-'+String(c).trim()+'-'+p2(n)+'@'+S,'ESSAY|'+nn(name)+'|'+pw),
 teacherLogin:async()=>sessionStorage.setItem('uid','g:'+(window.__GOOGLE||'pwoong99@gmail.com')),
 currentEmail:()=>window.__GOOGLE||'',
 logout:async()=>sessionStorage.removeItem('uid'),
 changePassword:async(who,o,n)=>{const w=p=>who.student?'ESSAY|'+nn(who.name)+'|'+p:p;const r=await post('/chpw',{o:w(o),n:w(n)});if(!r)throw new Error('현재 비밀번호가 일치하지 않습니다.');}};
window.dispatchEvent(new Event('fb-ready'));`;

http.createServer(async (req, res) => {
  const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type }); res.end(body); };
  if (req.method === 'POST') {
    let raw = ''; for await (const c of req) raw += c;
    const b = JSON.parse(raw || '{}');
    const uid = req.headers['x-uid'] || null;
    try {
      let data;
      if (req.url === '/login') data = fake.signIn(b.email, b.pw);
      else if (req.url === '/chpw') { const u = fake.USERS.get(uid); data = !!(u && u.password === b.o); if (data) u.password = b.n; }
      else {
        const auth = !uid ? null : uid.startsWith('g:')
          ? { uid, token: { email: uid.slice(2), email_verified: true, firebase: { sign_in_provider: 'google.com' } } }
          : { uid, token: { firebase: { sign_in_provider: 'password' } } };
        // 실제 함수처럼 한 인스턴스는 한 번에 한 요청만 (concurrency 1)
        const run = (global.__q || Promise.resolve()).then(() => api.run({ data: b, auth, rawRequest: {} }));
        global.__q = run.catch(() => {});
        data = await run;
      }
      return send(200, 'application/json', JSON.stringify({ data: data === undefined ? null : data }));
    } catch (e) { return send(200, 'application/json', JSON.stringify({ error: e.message })); }
  }
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/js/boot.js') return send(200, 'text/javascript', BOOT);
  const f = path.join(PUB, p);
  if (!f.startsWith(PUB) || !fs.existsSync(f)) return send(404, 'text/plain', 'nf');
  const type = p.endsWith('.html') ? 'text/html' : p.endsWith('.css') ? 'text/css' : 'text/javascript';
  send(200, type + '; charset=utf-8', fs.readFileSync(f));
}).listen(Number(process.argv[2] || 8123), () => console.log('ready'));
