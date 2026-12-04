/************************************************************
 * 내보내기.gs — 예전(앱스스크립트) 서·논술형 평가 시스템의 자료를
 * 새 Firebase 판으로 옮기기 위한 파일
 *
 * ▶ 쓰는 법
 *   1) 예전 앱스스크립트 편집기에서 [+] → 스크립트 → 이름 "내보내기" 로 새 파일을 만들고
 *      이 내용을 전부 붙여넣고 저장합니다.
 *   2) 위쪽 함수 목록에서 exportForFirebase 를 고르고 [실행]을 누릅니다.
 *      (처음이면 드라이브 권한을 허용해 달라는 창이 뜹니다)
 *   3) 실행 로그에 나온 주소를 열어 "서논술형_내보내기.json" 을 내려받습니다.
 *   4) 새 앱 → 관리자 화면 → 설정 → [기존 자료 가져오기] 에서 그 파일을 고릅니다.
 *
 * 스프레드시트는 읽기만 하고 아무것도 바꾸지 않습니다.
 * 비밀번호(해시)는 내보내지 않습니다.
 ************************************************************/

function exportForFirebase() {
  var sheets = ['교사', '학생', '교과', '평가', '문항', '루브릭', '답안'];
  var data = {};
  var counts = [];
  sheets.forEach(function (name) {
    var rows = [];
    try { rows = readAllFresh_(name); } catch (e) { rows = []; }
    data[name] = rows.map(function (r) {
      var o = {};
      Object.keys(r).forEach(function (k) {
        if (k === '_row' || k === '비밀번호해시') return;
        o[k] = r[k];
      });
      return o;
    });
    counts.push(name + ' ' + data[name].length);
  });

  var out = {
    앱: '서·논술형 평가 보조 시스템',
    내보낸시각: Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
    자료: data
  };
  var file = DriveApp.createFile('서논술형_내보내기.json', JSON.stringify(out), 'application/json');
  Logger.log('내보냈습니다: ' + counts.join(', '));
  Logger.log('파일 주소: ' + file.getUrl());
  return file.getUrl();
}
