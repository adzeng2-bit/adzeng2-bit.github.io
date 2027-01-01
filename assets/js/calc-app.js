/* 벤츠 프로모션 · 즉석 견적 계산기 — app logic */
(function () {
  'use strict';

  var DATA = (window.MB_PROMO && window.MB_PROMO.entries) || [];
  var CLS = {
    E: 'E-Class', GLC: 'GLC', S: 'S-Class', C: 'C-Class', GLE: 'GLE·GLS', G: 'G-Class',
    CLE: 'CLE', A: 'A·CLA·GLA·GLB', EQ: 'EQ 전기', AMG: 'Mercedes-AMG',
    Maybach: 'Mercedes-Maybach', V: 'V-Class', '기타': '기타'
  };
  var CLASS_ORDER = ['E', 'GLC', 'S', 'C', 'GLE', 'G', 'CLE', 'A', 'EQ', 'AMG', 'Maybach', 'V'];
  var PAY_LABEL = { cash: '현금', inst: '할부', defer: '유예할부', fl: '금융리스', op: '운용리스' };
  /* 2027년 1월 Aged Consignment & Display Car Program (p.18): 3~8월 도착 위탁 +2% / 전시 +4%, 9~11월 도착 전시 +1%, 12월 도착 없음 */
  var STOCK_OPTS = {
    normal: { label: '일반', pct: 0 },
    consign: { label: '위탁 (3~8월 도착)', pct: 2 },
    show37: { label: '전시 (3~8월 도착)', pct: 4 },
    show810: { label: '전시 (9~11월 도착)', pct: 1 }
  };
  var KB = window.KB_DATA || null;
  var MBF_PKG = { A: 1, B: 3, C: 5 };
  /* 인피니트 MBF 운용리스 보증금 할인 크레딧 — 보증금 × 연 4.4% / 12 (2026-12-23 인피니트 실측: 4.5% → 4.4% 로 교정) */
  var MBF_DEP_CREDIT = 0.044;
  var MBF_KM = [10000, 20000, 30000];
  var KB_KM = [10000, 15000, 20000, 25000, 30000];
  var TAX_RATE = 0.07;
  /* 전기차 취득세 감면 상한 — 2027년 확정 90만원(지방세특례제한법 법률 제22178호 · 2026-12-31 공포, 2027-01-01 시행) */
  var EV_TAX_CREDIT_MAX = 900000;
  var SHOP = { site: 'HS효성더클래스 분당정자 전시장', team: '영업2팀', hall: '분당정자 전시장', rep: '임정빈 차장' };
  /* ---------------- 지방 공채(지역개발채권) 매입률 · 2026년 비사업용 승용 신규등록 기준 ----------------
     · 부산·경남·제주: 비사업용 매입 면제 → 0원
     · 전기차(서울 외): 신규등록 매입 면제·배기량 기준 지역은 대상 아님 → 0원 (경기·부산·인천(고시) 면제, 대구는 대형 외 면제)
     · 서울 전기차(서울시 도시철도공채 조례 제3조①1호 · 도시철도법 시행령 별표2, 2026-01-01 시행):
       7인승 이상 정액 39만원(친환경차 250만원 감면 대상 아님) · 다목적형(SUV) 5% · 그 밖(세단)은 규격 소형 9% / 중형 12% / 대형 20%
       (소형 = 길이 4.7m·너비 1.7m·높이 2.0m 이하, 셋 다 초과 = 대형) → 매입액에서 250만원 감면(초과분만, 2026-12-31 등록분까지)
     · 인천·대구: 2,000cc 이상 일반형(세단)만 5%, 2,000cc 미만·SUV·하이브리드·다인승은 면제
     · 경기: 1,600cc 초과 8% / 2,000cc 초과 12% (강원·울산·세종·충북은 1,600cc 이상 8%)
     · 충남·전북·대전·광주·전남: 2,000cc 이하 4% / 초과 5%, 경북 4% / 8%
     · 서울: 1,600cc 미만 면제 · 7인승 이상 정액 39만원 · SUV 5% · 2,000cc 이상 세단 20% · 그 외 12% */
  var BOND_REGIONS = [
    { n: '경기', k: 'tier', lo: 8, hi: 12, from: 1601 },
    { n: '서울', k: 'seoul' },
    { n: '인천', k: 'strict' },
    { n: '대구', k: 'strict' },
    { n: '부산', k: 'free' },
    { n: '대전', k: 'tier2', lo: 4, hi: 5 },
    { n: '광주', k: 'tier2', lo: 4, hi: 5 },
    { n: '울산', k: 'tier', lo: 8, hi: 12, from: 1600 },
    { n: '세종', k: 'tier', lo: 8, hi: 12, from: 1600 },
    { n: '강원', k: 'tier', lo: 8, hi: 12, from: 1600 },
    { n: '충북', k: 'tier', lo: 8, hi: 12, from: 1600 },
    { n: '충남', k: 'tier2', lo: 4, hi: 5 },
    { n: '전북', k: 'tier2', lo: 4, hi: 5 },
    { n: '전남', k: 'tier2', lo: 4, hi: 5 },
    { n: '경북', k: 'tier2', lo: 4, hi: 8 },
    { n: '제주', k: 'free' },
    { n: '경남', k: 'free' }
  ];

  /* 전기차 규격 판정 — 도시철도법 시행령 별표2: 길이 4.7m·너비 1.7m·높이 2.0m 이하가 소형, 셋 다 초과가 대형, 나머지 중형 */
  var EV_SMALL_MM = { len: 4700, wid: 1700, hgt: 2000 };
  function evSizeClass(t) {
    if (!t || !t.len || !t.wid || !t.hgt) return null;
    var over = (t.len > EV_SMALL_MM.len ? 1 : 0) + (t.wid > EV_SMALL_MM.wid ? 1 : 0) + (t.hgt > EV_SMALL_MM.hgt ? 1 : 0);
    return over === 0 ? '소형' : (over === 3 ? '대형' : '중형');
  }

  /* 지역 + 트림(전기·SUV·세단·배기량·인승·전기차 규격)으로 공채 매입률을 판정한다 */
  function bondRuleFor(region, t) {
    var g = null, k;
    for (k = 0; k < BOND_REGIONS.length; k++) if (BOND_REGIONS[k].n === region) g = BOND_REGIONS[k];
    if (!g) g = BOND_REGIONS[0];
    var cc = (t && t.cc) || 0;
    var ev = !!(t && t.fuel === '전기');
    var suv = !!(t && t.body === 'SUV');
    var seats = (t && t.seats) || 5;
    if (g.k === 'free') return { rate: 0, exempt: true, note: g.n + ' · 비사업용 신규등록 공채 매입 면제 — 0원' };
    if (ev) {
      if (g.k === 'seoul') {
        if (seats >= 7) return { rate: 0, fixed: 390000, note: '서울 · 전기차 ' + seats + '인승 정액 39만원 (250만원 감면 대상 아님)' };
        var sz = evSizeClass(t);
        var evRate = suv ? 5 : (sz === '소형' ? 9 : (sz === '대형' ? 20 : 12));
        var evKind = suv ? 'SUV(다목적형)' : (sz === '소형' ? '소형(규격)' : (sz === '대형' ? '대형(규격)' : '세단(중형 규격)'));
        return { rate: evRate, credit: 2500000, note: '서울 · 전기차 ' + evKind + ' ' + evRate + '% → 250만원 감면(초과분만)' };
      }
      return { rate: 0, exempt: true, note: g.n + ' · 전기차 신규등록 공채 매입 면제·대상 아님 — 0원' };
    }
    if (g.k === 'seoul') {
      if (seats >= 7) return { rate: 0, fixed: 390000, note: '서울 · ' + seats + '인승 정액 39만원' };
      if (suv) return { rate: 5, note: '서울 · SUV(다목적형) 5%' };
      if (cc >= 2000) return { rate: 20, note: '서울 · 2,000cc 이상 세단 20%' };
      if (cc < 1600) return { rate: 0, exempt: true, note: '서울 · 1,600cc 미만 면제 — 0원' };
      return { rate: 12, note: '서울 · 중형 12%' };
    }
    if (g.k === 'strict') {
      if (cc >= 2000 && !suv && seats < 7) return { rate: 5, note: g.n + ' · 2,000cc 이상 일반형(세단) 5%' };
      return { rate: 0, exempt: true, note: g.n + ' · 2,000cc 미만·SUV·다인승 면제 — 0원' };
    }
    if (g.k === 'tier2') {
      if (cc > 2000) return { rate: g.hi, note: g.n + ' · 2,000cc 초과 ' + g.hi + '%' };
      return { rate: g.lo, note: g.n + ' · 2,000cc 이하 ' + g.lo + '% (' + (cc || '—') + 'cc)' };
    }
    if (cc > 2000) return { rate: g.hi, note: g.n + ' · 2,000cc 초과 ' + g.hi + '% (' + cc + 'cc)' };
    if (cc >= g.from) return { rate: g.lo, note: g.n + ' · ' + (g.from === 1600 ? '1,600cc 이상' : '1,600cc 초과') + '~2,000cc ' + g.lo + '% (' + cc + 'cc)' };
    return { rate: 0, exempt: true, note: g.n + ' · 1,600cc 이하 면제 — 0원 (' + (cc || '—') + 'cc)' };
  }

  /* 전기차(취득세 감면 대상) 판정 — 트림 fuel 또는 KB 차량DB cat */
  function isEvTax(t) {
    if (!t) return false;
    if (t.fuel === '전기' || t.cat === '전기차') return true;
    if (KB && KB.mapping && t.id && KB.mapping[t.id] && KB.mapping[t.id].cat === '전기차') return true;
    return false;
  }
  /* 취득세 감면액 — 전기차는 자동 min(취득세, EV_TAX_CREDIT_MAX). 전기차 스위치를 직접 끄면(evCreditOff) 0.
     전기차 외(PHEV 등)는 기존 수동 스위치·금액 입력 그대로. */
  function taxCreditFor(t, taxRaw, s) {
    var raw = Math.max(0, Math.round(taxRaw || 0));
    if (!raw) return 0;
    if (isEvTax(t)) {
      if (s && s.evCreditOff === true) return 0;
      return Math.min(raw, EV_TAX_CREDIT_MAX);
    }
    if (s && s.creditOn) return Math.min(Math.round((s.creditMan || 0) * 10000), raw);
    return 0;
  }

  /* ---------------- state ---------------- */
  var S = {
    trimId: null, my: 'all', cls: 'all', q: '',
    pay: 'cash', cashOn: true, mbfOn: false,
    chips: [], extraManual: 0, autoOptsOff: false, evCreditOff: false,
    stock: 'normal', oldShow: false,
    creditOn: false, creditMan: 0,
    custName: '', custColor: '', custWheel: '', custSeat: '', seatId: '', seatCost: 0,
    extId: 'std', extCost: 0, extName: '', wheelId: 'std', wheelCost: 0, wheelName: '',
    opts: [],
    region: '경기', bondRate: 8, bondAuto: true, bondDisc: 13, etc: 80000, regInclude: true,
    downPct: 20, downTaxIncl: false, months: 36, balloonPct: 30, rate: 5.5, resid: 45,
    rateMbf: 5.58, rateKb: 6.95, showRate: true,
    kbKm: 20000, kbResidMode: 'normal', kbResidPct: null, kbResidManual: false, kbPrepayPct: 0,
    kbLeaseFee: 0, kbUserTitle: false,
    mbfKm: 20000, mbfPkg: 'B', mbfResidPct: null, mbfResidManual: false
  };

  var LS_PREFIX = 'bqc_';
  function save(key, val) {
    try { localStorage.setItem(LS_PREFIX + key, JSON.stringify(val)); } catch (e) {}
  }
  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(LS_PREFIX + key);
      if (raw === null) return fallback;
      var v = JSON.parse(raw);
      return v === null || v === undefined ? fallback : v;
    } catch (e) { return fallback; }
  }

  /* ---------------- helpers ---------------- */
  function group(n) {
    var s = String(Math.abs(Math.round(n))), out = '', c = 0, k;
    for (k = s.length - 1; k >= 0; k--) {
      out = s.charAt(k) + out;
      c++;
      if (c % 3 === 0 && k > 0) out = ',' + out;
    }
    return (n < 0 ? '-' : '') + out;
  }
  function won(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return group(n);
  }
  function man(n) { return group(n / 10000); }
  function round1(n) { return Math.round(n * 10) / 10; }
  function round2(n) { return Math.round(n * 100) / 100; }
  function pctText(p) { return (Math.round(p * 10) / 10).toFixed(1) + '%'; }
  function fmtPct(p) { return String(Math.round((Number(p) || 0) * 100) / 100); }
  function fmtManInput(wonAmt) {
    var m = Math.round((Number(wonAmt) || 0) / 1000) / 10;
    var q = String(m).split('.');
    var out = group(parseInt(q[0], 10) || 0);
    return q.length > 1 ? out + '.' + q[1] : out;
  }
  function parseManInput(str) {
    var s = String(str || '').replace(/,/g, '').trim();
    if (!s) return 0;
    var v = parseFloat(s);
    return isNaN(v) ? 0 : Math.max(0, v);
  }
  function formatManInput(raw) {
    var c = String(raw || '').replace(/[^0-9.]/g, '');
    var dot = c.indexOf('.');
    if (dot >= 0) c = c.slice(0, dot + 1) + c.slice(dot + 1).replace(/\./g, '');
    var parts = c.split('.');
    var ip = parts[0].replace(/^0+(?=\d)/, '');
    var out = ip ? group(parseInt(ip, 10)) : (dot >= 0 ? '0' : '');
    if (parts.length > 1) out += '.' + parts[1].slice(0, 1);
    return out;
  }
  function rateShown() { return S.showRate !== false; }

  /* ---------------- MBF 금리 모델 (12월 인피니트 실측 기반) ---------------- */
  var PROMO = window.MB_PROMO || {};
  var TERM_ADJ = PROMO.rateTermAdj || { '24': -0.67, '36': -0.27, '48': -0.13, '60': 0, '72': 0.05 };
  var DOWN_ADJ = PROMO.rateDownAdj || [[0, 0.46], [30, 0], [60, 0.41]];
  var KB_RATE = typeof PROMO.kbRate === 'number' ? PROMO.kbRate : 6.95;
  var STANDARD_RATE = 7.43;   // 금리표 'ALL The Others'
  var CP_PCT = 1;             // 취급수수료 1%

  function downAdj(p) {
    var pts = DOWN_ADJ, k, a, b, t;
    if (!pts || !pts.length) return 0;
    if (p <= pts[0][0]) return pts[0][1];
    for (k = 1; k < pts.length; k++) {
      if (p <= pts[k][0]) {
        a = pts[k - 1]; b = pts[k];
        t = (p - a[0]) / ((b[0] - a[0]) || 1);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return pts[pts.length - 1][1];
  }
  /* 12월 MBF 특별할부 0% 무이자 조건표 (12월 MBF 조건표 p.4·p.10)
     terms = 0%가 되는 기간(개월), down = 필요한 선수금(%). */
  var FREE_RULES = [
    /* 2027년 1월 MBM 금리표(26~28쪽) 무이자할부 — 1월 종료: E 200(26·27MY)·27MY GLC 300 4M CP·MY26 AMG E 53·27MY V 300 d */
    /* 24개월 · 선수금 75% / 65% */
    { re: /^E 300 4MATIC (EXCLUSIVE|AMG LINE)/i, my: ['27'], terms: [24], down: 75 },
    { re: /^E 300 4MATIC (EXCLUSIVE|AMG LINE)/i, my: ['26'], terms: [24], down: 65 },
    { re: /^S 450 4MATIC(?!.*LONG)/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLC 300 4MATIC/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLE 350 4MATIC/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLE 450 4MATIC COUP/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLE 450 d 4MATIC COUP/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLS 450 4MATIC/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLS 580 4MATIC/i, my: ['26'], terms: [24], down: 65 },
    { re: /^MAYBACH GLS 600/i, my: ['26'], terms: [24], down: 65 },
    /* AMG 특별할부 24·36·48개월 · 선수금 65% (AMG E 53은 1월 종료) */
    { re: /^(MERCEDES-)?AMG GLB 35/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    { re: /^(MERCEDES-)?AMG S 63/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    { re: /^(MERCEDES-)?AMG GLE 53/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    { re: /^(MERCEDES-)?AMG GLS 63/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    /* 1월: AMG G 63 24·36개월만 (48개월 종료) */
    { re: /^(MERCEDES-)?AMG G 63/i, my: ['26', '27'], terms: [24, 36], down: 65 }
  ];
  /* 이 트림의 0% 무이자 조건 { terms, down } — 없으면 null */
  function freeInterestFor(t) {
    if (!t) return null;
    var my = String(t.my || ''), nm = String(t.name || ''), k, r;
    for (k = 0; k < FREE_RULES.length; k++) {
      r = FREE_RULES[k];
      if (r.my.indexOf(my) < 0) continue;
      if (r.re.test(nm)) return { terms: r.terms, down: r.down, my: my };
    }
    return null;
  }
  /* 27MY S·마이바흐 S — S클래스 재구매(K2K) 시 24개월 0% 별도 */
  function k2kFree(t) {
    return !!t && t.my === '27' && (t.cls === 'S' || /^Maybach S /.test(t.name));
  }
  function freeDownWord(fi) {
    var w = fi.terms.join('·') + '개월 · 선수금 ' + fi.down + '% 이상';
    return w;
  }
  /* ---------------- 판매왕 MBF 실측 금리 (2026-12-16 추출) ----------------
     · 할부(IF)   : 트림별 hbt(기준금리 rb + 고정 지원금 s + 원단위 절사 v) → 대출금액별 금리·월납입금 (판매왕 hbCalc 동일)
     · 운용리스(OL): 트림·패키지·기간·km별 표준금리·rf·k → 월 리스료·표시금리 (판매왕 olCalc 동일)
     · 유예할부(MB-SURE): 12월 MBF 프로모션 요약표 MB-SURE 60개월·선수30% + 기간·선수금 보정
     · 금융리스(FL): 판매왕 데이터 없음 → 할부(IF) 금리 기준 */
  var HB_RB0 = { '24': 8.624, '36': 7.880, '48': 7.433, '60': 7.2058 };
  function mbfAf(r, n) {
    var i = (r || 0) / 1200;
    return i === 0 ? 1 / n : i / (1 - Math.pow(1 + i, -n));
  }
  function mbfSolve(L, n, t) {
    var lo = 0, hi = 40, k, md;
    for (k = 0; k < 200; k++) {
      md = (lo + hi) / 2;
      if (L * mbfAf(md, n) < t) lo = md; else hi = md;
    }
    return (lo + hi) / 2;
  }
  function mbfOlPst(r, n, L, R) {
    var i = (r || 0) / 1200;
    return (L - R * Math.pow(1 + i, -n)) * mbfAf(r, n);
  }
  function mbfOlSolve(n, L, R, P) {
    var lo = 0, hi = 40, k, md;
    for (k = 0; k < 200; k++) {
      md = (lo + hi) / 2;
      if (mbfOlPst(md, n, L, R) < P) lo = md; else hi = md;
    }
    return (lo + hi) / 2;
  }
  /* 판매왕 hbCalc(tid, n, L) 그대로 — L = 할인 후 차량가 − 선수금 */
  function mbfIfCalc(t, n, L) {
    var e = t && t.ifr;
    if (!e) return null;
    var tm = e.tm || [];
    if (e.st === 'f' || (e.fr != null && tm.indexOf(n) < 0)) {
      if (e.fr == null) return null;
      return { rate: e.fr, monthly: floorTo(L * mbfAf(e.fr, n), 10), kind: 'flat' };
    }
    if (e.st === 'm') return null;
    var rb = (e.rb && e.rb[String(n)]) || HB_RB0[String(n)];
    if (!rb) return null;
    var kind = e.st === 'c' ? (tm.indexOf(n) >= 0 ? 'ok' : 'term') : 'est';
    if (L <= 0) return { rate: 0, monthly: 0, kind: kind };
    var s = (e.sn && e.sn[String(n)] != null) ? e.sn[String(n)] : (e.s || 0);
    var ts = (L - s) * mbfAf(rb, n);
    var pay = e.v === 1 ? Math.floor(ts + 1e-9) : floorTo(ts, 10);
    if (pay * n <= L) return { rate: 0, monthly: floorTo(L / n, 10), kind: kind };
    var r = Math.round(mbfSolve(L, n, pay) * 10000) / 10000;
    return { rate: r, monthly: floorTo(L * mbfAf(r, n), 10), kind: kind };
  }
  /* 인피니트 FL-Basic-Retail [프리미엄]_금융리스 금리 — 2026-12-23 실측(m048: 36개월 7.7797% · 60개월 7.4305%). 없으면 할부 기준금리 */
  function mbfFlRate(t, n) {
    var v = t && t.flr && t.flr[String(n)];
    if (typeof v === 'number') return v;
    var e = t && t.ifr;
    if (e && e.rb && typeof e.rb[String(n)] === 'number') return e.rb[String(n)];
    return HB_RB0[String(n)] || null;
  }
  function mbfOlCombo(s) { return String(s.months) + '/' + (s.mbfKm / 1000) + 'k'; }
  function mbfOlRec(t, s) {
    var o = t && t.olr;
    if (!o || !o.c) return null;
    return o.c[mbfOlCombo(s)] || null;
  }
  function mbfOlKOf(o, pkg) {
    if (!o || !o.k) return null;
    var k = pkg === 'A' ? o.k[0] : (pkg === 'B' ? o.k[1] : o.k[2]);
    return (typeof k === 'number') ? k : null;
  }
  /* 운용리스 표시금리(연 %) — 판매왕 olCalc 공식(rf·k → 월 리스료 → 금리 역산). 데이터 없으면 null */
  function mbfOlRate(t, s) {
    if (!t || !t.olr) return null;
    var rec = mbfOlRec(t, s);
    if (!rec) return null;
    var kk = mbfOlKOf(t.olr, s.mbfPkg || 'B');
    var rf = rec[2], c1 = rec[1];
    if (rf == null && c1 == null) return null;
    var parts = carParts(t, s);
    var spec = parts.spec, car = parts.carMbf;
    var D = Math.round(spec * (s.downPct || 0) / 100);
    var base = car / 1.1, tax = floorTo(base * TAX_RATE, 10);
    tax = Math.max(0, tax - taxCreditFor(t, tax, s));
    /* 인피니트 대출금액 = 세금계산서 가격 + 취득세 (부대비용·인지대는 대출금액 미포함 — 2026-12-23 실측: 137,166,540) */
    var L = car + tax;
    var R = Math.round(spec * mbfResidFor(s, t) / 100);
    var n = s.months, P;
    if (rf != null && kk != null) P = ((1 + kk) * L - R * Math.pow(1 + rf / 1200, -n)) * mbfAf(rf, n);
    else P = (L - R * Math.pow(1 + c1 / 1200, -n)) * mbfAf(c1, n);
    var cr = D ? Math.ceil(D * MBF_DEP_CREDIT / 12 / 10 - 0.5 - 1e-9) * 10 : 0;
    if (P - cr <= 0) return 0;
    var mo = floorTo(P - cr, 10);
    /* 인피니트는 월 납입금(10원 절사)에서 이자율을 역산해 소수 4자리 올림으로 표시 */
    return Math.ceil(mbfOlSolve(n, L, R, mo) * 10000 - 1e-9) / 10000;
  }
  function mbfRateFor(t, s) {
    var pay = (s && s.pay) || 'cash';
    var fi = freeInterestFor(t);
    if ((pay === 'inst' || pay === 'defer') && fi && fi.terms.indexOf(s.months) >= 0 && (s.downPct || 0) >= fi.down) return 0;
    if (t && pay === 'fl') {
      var fr = mbfFlRate(t, s.months);
      if (fr != null) return fr;
    }
    if (t && pay === 'inst') {
      var parts = carParts(t, s);
      var L = parts.carMbf - Math.round(parts.carMbf * (s.downPct || 0) / 100);
      var c = mbfIfCalc(t, s.months, L);
      if (c) return c.rate;
    }
    if (t && pay === 'op') {
      var or = mbfOlRate(t, s);
      if (or != null) return or;
    }
    if (t && pay === 'defer' && typeof t.msr === 'number') {
      return Math.max(0, round2(t.msr + (TERM_ADJ[String(s.months)] || 0) + downAdj(s.downPct || 0)));
    }
    var base = (t && typeof t.r === 'number') ? t.r : STANDARD_RATE;
    var adj = (TERM_ADJ[String(s.months)] || 0) + downAdj(s.downPct || 0);
    return Math.max(0, round2(base + adj));
  }
  function rateNoteFor(t, s) {
    if (!t) return '차종을 선택하면 1월 금리표가 들어갑니다';
    s = s || S;
    var months = s.months, down = s.downPct || 0;
    var fi = freeInterestFor(t);
    if (fi) {
      var cond = freeDownWord(fi);
      var okTerm = fi.terms.indexOf(months) >= 0;
      var okDown = down >= fi.down;
      if (okTerm && okDown) {
        return '무이자 0.00% 자동 적용 (' + cond + ')';
      }
      if (!okTerm) return cond + ' 선택 시 무이자 0.00% · 지금 ' + months + '개월';
      return cond + ' 선택 시 무이자 0.00% · 지금 선수금 ' + fmtPct(down) + '%';
    }
    if (t.ifr) {
      var parts = carParts(t, s);
      var L = parts.carMbf - Math.round(parts.carMbf * down / 100);
      var c = mbfIfCalc(t, months, L);
      if (c) {
        if (c.kind === 'flat') return '판매왕 MBF 할부 표 금리 ' + c.rate.toFixed(2) + '% (전 기간 동일)';
        if (c.kind === 'term') return '판매왕 MBF 할부 기준금리·지원금 자동 (' + months + '개월은 판독 전 예상)';
        if (c.kind === 'est') return '판매왕 MBF 할부 예상 금리 (기준금리·지원금 자동 · 확인 필요)';
        return '판매왕 MBF 할부 실측 금리 (트림별 기준금리·지원금 자동)' + (c.rate === 0 ? ' · 무이자' : '');
      }
    }
    var base2 = typeof t.r === 'number' ? t.r : STANDARD_RATE;
    var note = '1월 금리표 ' + base2.toFixed(2) + '% (60개월·선수금 30%) + 기간·선수금 보정 · 판매왕 실측 없음';
    if (k2kFree(t)) note += ' · S 재구매(K2K)면 24개월 0% 별도';
    return note;
  }
  function annuity(P, i, n) {
    if (P <= 0 || n <= 0) return 0;
    if (i <= 0) return P / n;
    return P * i / (1 - Math.pow(1 + i, -n));
  }
  function trimById(id) {
    for (var k = 0; k < DATA.length; k++) if (DATA[k].id === id) return DATA[k];
    return null;
  }
  function fuelTag(f) { return f === 'PHEV' ? '플러그인 하이브리드' : f; }
  function familyPrefix(t) {
    var n = t.name;
    if (/^Maybach /.test(n)) return 'Mercedes-';
    if (/^AMG /.test(n)) return 'Mercedes-';
    if (/^E \d/.test(n)) return 'E-Class ';
    if (/^S \d/.test(n)) return 'S-Class ';
    if (/^C \d/.test(n)) return 'C-Class ';
    if (/^G \d/.test(n)) return 'G-Class ';
    return '';
  }

  /* ---------------- calculation ---------------- */
  function optSum(s) {
    var list = (s && s.opts) || [], sum = 0, k;
    for (k = 0; k < list.length; k++) sum += Math.max(0, Math.round(list[k].a || 0));
    sum += Math.max(0, Math.round((s && s.seatCost) || 0));
    sum += Math.max(0, Math.round((s && s.extCost) || 0));
    sum += Math.max(0, Math.round((s && s.wheelCost) || 0));
    return sum;
  }
  function stockPctOf(s) {
    var o = STOCK_OPTS[s && s.stock] || STOCK_OPTS.normal;
    return round1(o.pct || 0);
  }
  function stockLabelOf(s) {
    var o = STOCK_OPTS[s && s.stock] || STOCK_OPTS.normal;
    var lab = o.label;
    return lab;
  }
  function floor10(n) { return Math.floor(n / 10) * 10; }
  function floor5k(n) { return Math.floor(n / 5000) * 5000; }

  /* ---------------- STS 정밀 계산식 (12월 조건표 calc.js 와 동일) ----------------
     · 항목별 부가세 제외  E = round_half_up(차량가×0.90909091) + round_half_up(유료시트×0.90909091)
         + round_half_up(필수옵션×0.90909091)  (+ 유료 외장·휠·추가옵션도 항목별 반올림해 합산)
         단, 정확히 .5는 내림(버림) — STS 실측: 250,000,000×0.90909091=227,272,727.5 → 227,272,727 (m138 AMG SL 63)
     · 캠페인별 할인 = ceil(E × pct / 100)   (각 % 캠페인 개별 올림)
     · 공급가액 = E − Σ할인, 부가세 = round_half_up(공급가액 × 10%), 최종 차량가 = floor_10k(공급가액 + 부가세) */
  var STS_FN = 90909091n, STS_FD = 100000000n;
  function stsExclTotal(specIncl) {
    var v = BigInt(Math.round(Number(specIncl) || 0));
    var num = v * STS_FN, q = num / STS_FD, r = num % STS_FD;
    return Number(r * 2n > STS_FD ? q + 1n : q);
  }
  function stsPctDiscount(exclTotal, pct) {
    var p = BigInt(Math.max(0, Math.round(Number(pct) || 0)));
    if (p === 0n) return 0;
    return Number((BigInt(Math.round(exclTotal)) * p + 99n) / 100n);
  }
  function stsVat(supply) {
    var v = Math.round(Number(supply) || 0);
    if (v <= 0) return 0;
    return Math.floor((v + 5) / 10);
  }
  function stsInclFloor10k(supply) {
    var v = Math.round(Number(supply) || 0);
    if (v <= 0) return 0;
    return Math.floor((v + stsVat(v)) / 10000) * 10000;
  }
  /* 목록 미리보기(실구매가) — STS 최종가 공식을 그대로 호출. 정액 할인 행(6행)은 기존 방식 유지 */
  function stsListPreview(e) {
    var autoCost = 0;
    (e.opts || []).forEach(function (o) { if (o && o.auto) autoCost += Number(o.cost) || 0; });
    var cp = (e.cash && e.cash.p > 0) ? e.cash.p : 0;
    var mp = (e.mbf && e.mbf.p > 0) ? e.mbf.p : 0;
    if (!cp && !mp) {
      return e.rrp + autoCost - ((e.cash && e.cash.amt) || 0) - ((e.mbf && e.mbf.amt) || 0);
    }
    var E = stsExclTotal(e.rrp) + (autoCost > 0 ? stsExclTotal(autoCost) : 0);
    return stsInclFloor10k(E - (cp ? stsPctDiscount(E, cp) : 0) - (mp ? stsPctDiscount(E, mp) : 0));
  }

  /* 트림에 기본 포함된 필수 옵션 (예: MY27 GLE 450 4M AMG Line 신형 P53 공기 청정 패키지 +500,000) */
  function autoOptsOf(t) {
    var list = (t && t.opts) || [], out = [];
    for (var k = 0; k < list.length; k++) if (list[k] && list[k].auto) out.push(list[k]);
    return out;
  }
  function autoCostOf(t) {
    var list = autoOptsOf(t), sum = 0;
    for (var k = 0; k < list.length; k++) sum += Math.max(0, Math.round(Number(list[k].cost) || 0));
    return sum;
  }
  /* P53 등 자동 포함 필수옵션 — 사용자가 토글을 끄면(autoOptsOff) 제외하고 계산 */
  function autoOptsFor(t, s) { return (s && s.autoOptsOff) ? [] : autoOptsOf(t); }
  function autoCostFor(t, s) {
    var list = autoOptsFor(t, s), sum = 0;
    for (var k = 0; k < list.length; k++) sum += Math.max(0, Math.round(Number(list[k].cost) || 0));
    return sum;
  }

  function carParts(t, s) {
    var userOpts = optSum(s);
    var autoList = autoOptsFor(t, s);
    var autoCost = autoCostFor(t, s);
    var opts = userOpts + autoCost;
    var spec = t.rrp + opts;
    var pctBased = !!((t.cash && t.cash.p > 0) || (t.mbf && t.mbf.p > 0));
    var extraPct = extraPctOf(t, s);
    var stockPct = stockPctOf(s);
    var k;

    if (!pctBased) {
      /* 정액 할인 트림(CLA·GLB electric 등)은 기존 계산 유지 */
      var cashF = 0, mbfF = 0;
      if (s.cashOn && t.cash && t.cash.amt) cashF = t.cash.amt;
      if (s.mbfOn && t.mbf && t.mbf.amt) mbfF = t.mbf.amt;
      var extraF = Math.round(spec * extraPct / 100);
      var stockF = Math.round(spec * stockPct / 100);
      var carMbfF = floorMan(Math.max(0, spec - cashF - mbfF - extraF));
      var carKbF = floorMan(Math.max(0, spec - cashF - extraF));
      return { opts: opts, userOpts: userOpts, autoOpts: autoList, autoCost: autoCost, spec: spec,
        e: null, pctBased: false, cash: cashF, mbf: mbfF, extra: extraF, extraPct: extraPct,
        stockPct: stockPct, stockAmt: stockF, chipDisc: extraF, manualAmt: 0,
        discSum: cashF + mbfF + extraF, supply: null, vat: 0,
        carMbf: carMbfF, carKb: carKbF };
    }

    /* 항목별 부가세 제외 합계 E */
    var E = stsExclTotal(t.rrp);
    if (autoCost > 0) E += stsExclTotal(autoCost);
    if (s.seatCost > 0) E += stsExclTotal(s.seatCost);
    if (s.extCost > 0) E += stsExclTotal(s.extCost);
    if (s.wheelCost > 0) E += stsExclTotal(s.wheelCost);
    var mo = s.opts || [];
    for (k = 0; k < mo.length; k++) {
      var ma = Math.max(0, Math.round(mo[k].a || 0));
      if (ma > 0) E += stsExclTotal(ma);
    }

    /* 캠페인별 할인 = ceil(E × pct / 100) — 각 % 캠페인 개별 올림 */
    var cash = 0, mbf = 0;
    if (s.cashOn && t.cash) cash = (t.cash.p > 0) ? stsPctDiscount(E, t.cash.p) : (t.cash.amt || 0);
    if (s.mbfOn && t.mbf) mbf = (t.mbf.p > 0) ? stsPctDiscount(E, t.mbf.p) : (t.mbf.amt || 0);

    var chipList = chipsFor(t), chipDisc = 0, chipParts = [];
    for (k = 0; k < chipList.length; k++) {
      if (s.chips.indexOf(chipList[k].id) >= 0 && chipList[k].pct > 0) {
        var camt = stsPctDiscount(E, chipList[k].pct);
        chipDisc += camt;
        chipParts.push({ id: chipList[k].id, label: chipList[k].label, pct: chipList[k].pct, amount: camt });
      }
    }
    var stockAmt = stockPct > 0 ? stsPctDiscount(E, stockPct) : 0;
    var manualAmt = (s.extraManual || 0) > 0 ? stsPctDiscount(E, s.extraManual) : 0;
    var extra = chipDisc + stockAmt + manualAmt;

    var discSum = cash + mbf + extra;
    var supply = E - discSum;
    var supplyKb = E - (cash + extra);
    return { opts: opts, userOpts: userOpts, autoOpts: autoList, autoCost: autoCost, spec: spec,
      e: E, pctBased: true, cash: cash, mbf: mbf, extra: extra, extraPct: extraPct,
      stockPct: stockPct, stockAmt: stockAmt, chipDisc: chipDisc, chipParts: chipParts, manualAmt: manualAmt,
      discSum: discSum, supply: supply, vat: stsVat(supply),
      carMbf: stsInclFloor10k(supply), carKb: stsInclFloor10k(supplyKb) };
  }

  function calc(t, s) {
    var parts = carParts(t, s);
    var opts = parts.opts, spec = parts.spec, cash = parts.cash, mbf = parts.mbf, extra = parts.extra, extraPct = parts.extraPct;
    /* 계산서 금액(할인 후 최종 차량가)은 만원 단위 — 천원 이하 버림, 이후 취득세·선수금·할부·월납입금이 이 금액 기준 */
    var car = parts.carMbf;

    /* 등록비 — 취득세 과세표준은 차량가 ÷ 1.1 (VAT 제외) */
    var base = car / 1.1;
    var taxRaw = floor10(base * TAX_RATE);
    var credit = taxCreditFor(t, taxRaw, s);
    var tax = Math.max(0, taxRaw - credit);
    /* 운용리스(op)는 MBF·KB 모두 공채 매입 면제(부산 기준) — 선택 지역과 무관하게 0원 고정 */
    var bondOp = s.pay === 'op';
    var rule = bondOp ? { rate: 0, exempt: true, note: '운용리스 · 공채 매입 면제(부산 기준) — 0원' } : bondRuleFor(s.region, t);
    var bondAuto = s.bondAuto !== false;
    var bondRate = bondOp ? 0 : (bondAuto ? rule.rate : (typeof s.bondRate === 'number' ? s.bondRate : rule.rate));
    var bond = bondOp ? 0 : ((bondAuto && rule.fixed) ? rule.fixed : floor5k(base * bondRate / 100));
    if (!bondOp && bondAuto && rule.credit) bond = Math.max(0, bond - rule.credit);
    var bondLoss = bondOp ? 0 : Math.round(bond * (s.bondDisc || 0) / 100);
    var etc = Math.max(0, Math.round(s.etc || 0));
    var reg = tax + bondLoss + etc;
    var total = car + (s.regInclude === false ? 0 : reg);
    var discount = cash + mbf + extra;

    var out = {
      rrp: t.rrp, opts: opts, spec: spec, cash: cash, mbf: mbf, extra: extra, extraPct: extraPct,
      stockPct: parts.stockPct, stockAmt: parts.stockAmt, extraOther: Math.max(0, extra - parts.stockAmt),
      car: car, carKb: parts.carKb, base: base, taxRaw: taxRaw, credit: credit, tax: tax,
      bond: bond, bondRate: bondRate, bondLoss: bondLoss, etc: etc, reg: reg, bondNote: rule.note, bondAuto: bondAuto,
      total: total, fee: reg,
      discount: discount, discountPct: spec ? discount / spec * 100 : 0,
      down: Math.round(car * s.downPct / 100), principal: 0,
      monthly: 0, payTotal: 0, finCost: 0, residual: 0, cp: 0, burden: 0,
      rate: s.rateMbf || 0
    };

    var i = out.rate / 1200;
    var n = s.months;
    if (s.pay === 'inst') {
      out.principal = Math.max(0, car - out.down);
      var fi = freeInterestFor(t);
      var isFree = !!(fi && fi.terms.indexOf(n) >= 0 && (s.downPct || 0) >= fi.down);
      var ifc = isFree ? { rate: 0, monthly: floorTo(out.principal / n, 10) } : mbfIfCalc(t, n, out.principal);
      if (ifc) { out.rate = ifc.rate; out.monthly = ifc.monthly; }
      else out.monthly = annuity(out.principal, i, n);
      out.payTotal = out.monthly * n;
      out.finCost = Math.max(0, out.payTotal - out.principal);
      out.cp = Math.round(out.principal * CP_PCT / 100);
      out.burden = car + out.finCost + out.cp;
    }
    return out;
  }

  /* ---------------- 공통 금융 수식 ---------------- */
  function pmtR(annualPct, n, pv, fv) {
    var i = (annualPct || 0) / 1200;
    if (n <= 0) return 0;
    if (Math.abs(i) < 1e-12) return (pv - (fv || 0)) / n;
    var q = Math.pow(1 + i, n);
    return (pv * q - (fv || 0)) * i / (q - 1);
  }
  function solveAnnual(n, pay, pv, fv) {
    if (pay <= 0 || pv <= 0) return 0;
    var lo = -50, hi = 120, k, mid;
    for (k = 0; k < 160; k++) {
      mid = (lo + hi) / 2;
      if (pmtR(mid, n, pv, fv) > pay) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }
  function floorTo(n, u) { return Math.floor((n + 1e-7) / u) * u || 0; }
  function ceilTo(n, u) { return Math.ceil((n - 1e-7) / u) * u || 0; }
  function roundTo(n, u) { return Math.round(n / u) * u || 0; }

  /* ---------------- KB캐피탈 견적표 엔진 (2026.12 ver 26.12.04) ---------------- */
  function kbEntryFor(t) {
    if (!KB || !KB.mapping || !t) return null;
    return KB.mapping[t.id] || null;
  }
  function kbBaseParts(t, s) {
    var parts = carParts(t, s);
    var f = parts.carKb;
    var base = f / 1.1;
    var regtax = floorTo(base * 0.05, 10);
    var acqtax = floorTo(base * 0.02, 10);
    if (t.cat === '경차') { regtax = 0; acqtax = 0; }
    var taxRaw = regtax + acqtax;
    var credit = taxCreditFor(t, taxRaw, s);
    var tax = Math.max(0, taxRaw - credit);
    var etc = Math.max(0, Math.round(s.etc || 0));
    return { f: f, base: base, taxRaw: taxRaw, credit: credit, tax: tax, etc: etc, A: f + tax + etc,
      parts: parts };
  }
  function kbResidRow(t, km) {
    var e = kbEntryFor(t);
    if (!e || !KB || !KB.residual) return null;
    var tbl = KB.residual[e.group];
    if (!tbl) return null;
    return tbl[String(km)] || null;
  }
  function kbTableRate(t, months, km) {
    if (!KB) return null;
    var row = kbResidRow(t, km);
    if (!row) return null;
    var idx = KB.params.terms.indexOf(months);
    if (idx < 0) return null;
    var v = row[idx];
    if (v === null || v === undefined || v <= 2) return null;
    return v / 100;
  }
  function kbHighAllowed(t, km) {
    var e = kbEntryFor(t);
    return !!(e && e.high === 'Y' && km <= 20000);
  }
  function kbHighRate(t, months, km) {
    var n = kbTableRate(t, months, km);
    if (n === null) return null;
    if (!kbHighAllowed(t, km)) return null;
    var e = kbEntryFor(t);
    return n + (Number(e.up) || 0);
  }
  function kbStampTax(loan) {
    if (loan <= 50000000) return 0;
    if (loan <= 100000000) return 35000;
    return 75000;
  }

  /* KB 공채 — 기준은 KB 차량판매금액(할인 후 계산서 금액 carKb = f). 운용리스(op)는 공채 0원 고정이라 호출하지 않는다 */
  function kbBondFor(t, s, f) {
    var base = (Number(f) || 0) / 1.1;
    var rule = bondRuleFor(s && s.region, t);
    var auto = !s || s.bondAuto !== false;
    var rate = auto ? rule.rate : (typeof s.bondRate === 'number' ? s.bondRate : rule.rate);
    var bond = (auto && rule.fixed) ? rule.fixed : floor5k(base * rate / 100);
    if (auto && rule.credit) bond = Math.max(0, bond - rule.credit);
    var loss = Math.round(bond * ((s && s.bondDisc) || 0) / 100);
    return { bond: bond, bondRate: rate, bondLoss: loss, note: rule.note, auto: auto };
  }

  /* KB 운용리스 — 운용리스(비교견적) 시트 수식 그대로 */
  function calcKbLease(t, s) {
    if (s && s.kbResidMode === 'kj') {
      var kj = calcKjLease(t, s);
      if (kj) return kj;
    }
    var e = kbEntryFor(t);
    if (!KB || !e) return { ok: false, why: 'KB 견적표에 이 차종 매핑이 없습니다' };
    var bp = kbBaseParts(t, s), f = bp.f, A = bp.A, n = s.months, km = s.kbKm;
    var P = KB.params;
    if (P.terms.indexOf(n) < 0 || KB_KM.indexOf(km) < 0) return { ok: false, why: '기간·주행거리 조건을 확인하세요' };
    var normalRate = kbTableRate(t, n, km);
    if (normalRate === null) {
      return { ok: false, why: 'KB 잔가표에 이 차종·' + n + '개월·' + (km / 10000) + '만km 잔가가 없습니다' + (e.group === 'R012' ? ' (KB 견적표에 R012 잔가군 미등재)' : '') };
    }
    var highRate = kbHighRate(t, n, km);
    var mode = s.kbResidMode === 'high' ? 'high' : 'normal';
    if (mode === 'high' && highRate === null) {
      return { ok: false, why: '고잔가는 연 2만km 이하 · 고잔가 가능 차종(Y)만 적용됩니다' };
    }
    var residRate = (s.kbResidManual && typeof s.kbResidPct === 'number') ? s.kbResidPct / 100 : (mode === 'high' ? highRate : normalRate);
    if (!(residRate > 0)) return { ok: false, why: '잔가율을 확인하세요' };
    var R = ceilTo(f * residRate, 1000);
    var D = ceilTo(f * (s.downPct || 0) / 100, 1000);
    var Pre = ceilTo(f * (s.kbPrepayPct || 0) / 100, 1000);
    var minResid = ceilTo(f * (P.minResid[n] || 0), 1000);
    var high = residRate > normalRate + 1e-9;
    if (high && !(highRate !== null && e.high === 'Y')) { /* manual high is allowed */ }

    var leaseFeePct = Math.max(0, Number(s.kbLeaseFee) || 0);
    var dealerFee = floorTo(A * leaseFeePct / 100, 1);
    var agentFee = floorTo(A * P.agentOperRate, 1);
    var sellerFee = floorTo(A * P.operFee, 1);
    var designatedFee = 0;
    var feeTotal = dealerFee + agentFee + sellerFee + designatedFee;
    var cmRate = P.cmMax[n] || 0.097, cmAgRate = P.cmAgMax[n] || 0.10;
    var cmMaxAmt = Math.max(0, Math.min(floorTo((A - Pre) * cmAgRate, 1) - agentFee, floorTo((A - Pre) * cmRate, 1)));
    var cmMaxPct = A > 0 ? cmMaxAmt / A * 100 : 0;

    var ratio = (D + Pre) / f, dep = D / f;
    var surcharge = ratio > 0.601 ? 0.03 : ratio > 0.55 ? (dep > 0.4001 ? 0.03 : 0.015) :
      ratio > 0.5 ? (dep > 0.4001 ? 0.02 : 0.01) : ratio > 0.4001 ? (dep > 0.4001 ? 0.01 : 0.005) : 0;
    var baseIrr = (e.irrOther && e.irrOther > 0) ? e.irrOther : P.irr;
    /* KB 견적표 AQ26: IF(AND(벤츠,더클래스효성, AF7=6 → 'S-클래스'), 0.2%, 0) — 차량DB 대표차종명 'S-클래스'(마이바흐 S 포함) */
    var isSClass = (t.cls === 'S' || /^Maybach S /.test(t.name));
    var irr = baseIrr + (high ? (Number(e.irrUp) || 0) : 0) + surcharge + (isSClass ? P.sClassAdd : 0) + (s.kbUserTitle ? P.userRateAdd : 0);
    var fin = A - Pre - D + feeTotal;
    var monthlyRaw = pmtR(irr * 100, n, fin, R - D);
    var monthly = floorTo(monthlyRaw, 10);
    var TR = solveAnnual(n, monthly, A - Pre, R);

    var warns = [];
    if (leaseFeePct > cmMaxPct + 1e-6) warns.push('리스피 한도(' + cmMaxPct.toFixed(2) + '%) 초과');
    if (D > f * 0.60 + 1) warns.push('보증금 60% 초과');
    if (D + Pre + R > f * 0.95 + 1) warns.push('보증금+선납+잔가 95% 한도 초과');
    if (R < minResid) warns.push('최소 잔가(' + won(minResid) + '원) 미달');
    var ok = warns.length === 0;
    var payTotal = monthly * n;
    var finCost = payTotal + Pre - (A - R);
    return {
      ok: ok, why: ok ? '' : warns.join(' · '), src: 'KB', kind: 'op', car: f, A: A, tax: bp.tax, etc: bp.etc,
      down: D, prepay: Pre, residRate: residRate * 100, residAmount: R, normalRate: normalRate * 100,
      highRate: highRate === null ? null : highRate * 100, high: high, mode: mode,
      monthly: monthly, monthlyRaw: monthlyRaw, rate: TR, irr: irr * 100, irrBase: baseIrr * 100,
      fees: feeTotal, feeParts: { dealer: dealerFee, agent: agentFee, seller: sellerFee, designated: designatedFee },
      leaseFeePct: leaseFeePct, cmMaxPct: cmMaxPct, cp: feeTotal, payTotal: payTotal, finCost: finCost,
      burden: Pre + payTotal + feeTotal, residual: R, balloon: 0, entry: e, minResid: minResid, warns: warns
    };
  }

  /* KB 특별 고잔가 전용 프로그램 (KB캐피탈 & MBK 제휴상품 · 2026.12 ver 26.12.01 · 24트림) — 판매왕 kjCalc 이식
     · 차량가 = 소비자가 + 옵션 − round((소비자가+옵션)×dr) [KB 현금 할인], 이손금 = round((소비자가+옵션)/1.1×ir)
     · 잔가 = KB 특별 고잔가 잔가표(그룹+km) × 36/48/60개월 + 2만km 이하 고잔가 상향(up, 보통 +6%)
     · IRR = 6.2% + 기간가산(36 +0.2%p · 48 +0.1%p) + 보증/선납 가산 + S클래스(x.clsIdx 6) +0.1%p + 이용자명의 +1%p
     · 커미션(리스피) = 취득원가 A × 1.0% 또는 3.0% (전용 프로그램) · 공채 0원 */
  function kjRowFor(t) {
    if (!KB || !KB.kj || !KB.kj.rows || !t) return null;
    var key = (KB.kjmap && KB.kjmap[t.id]) || null;
    return key ? (KB.kj.rows[key] || null) : null;
  }
  function calcKjLease(t, s) {
    var row = kjRowFor(t);
    if (!KB || !KB.kj || !row) return null;
    var P = KB.kj.params, parts = carParts(t, s), n = s.months, km = s.kbKm;
    var spec = parts.spec;
    var dc = Math.round(spec * row.dr);
    var f = spec - dc;
    var iso = Math.round((spec / 1.1) * row.ir);
    var base = f / 1.1;
    var regtax = floorTo(base * ((row.seats >= 11 || String(row.body) === '10') ? 0.03 : 0.05), 10);
    var acqtax = floorTo(base * 0.02, 10);
    if (row.cat === '경차') { regtax = 0; acqtax = 0; }
    var taxRaw = regtax + acqtax;
    var credit = taxCreditFor(t, taxRaw, s);
    if (credit > 0) { var cut = Math.min(regtax, credit); regtax -= cut; acqtax = Math.max(0, acqtax - (credit - cut)); }
    var etc = Math.max(0, Math.round(s.etc || 0));
    var A = f + regtax + acqtax + etc;
    var D = ceilTo(f * (s.downPct || 0) / 100, 1000);
    var Pre = ceilTo(f * (s.kbPrepayPct || 0) / 100, 1000);
    var table = KB.kj.residual[String(row.group) + String(km)] || null;
    var rvtable = table ? table[String(n)] : null;
    if (rvtable == null) return { ok: false, why: 'KB 특별 고잔가 잔가표에 이 차종·' + n + '개월·' + (km / 10000) + '만km 잔가가 없습니다' };
    var normal = ceilTo(f * rvtable, 1000);
    var extra = km <= 20000 ? ceilTo(f * (Number(row.up) || 0), 1000) : 0;
    var max = normal + extra;
    var min = floorTo(f * ({ 36: 0.3, 48: 0.2, 60: 0.1 }[n] || 0), 1000);
    var high = max > normal;
    var R = high ? max : normal;
    var ratio = (D + Pre) / f, dep = D / f;
    var surcharge = ratio > 0.601 ? 0.03 : ratio > 0.55 ? (dep > 0.4001 ? 0.03 : 0.015) :
      ratio > 0.5 ? (dep > 0.4001 ? 0.02 : 0.01) : ratio > 0.4001 ? (dep > 0.4001 ? 0.01 : 0.005) : 0;
    var irr = P.irr + (n === 36 ? P.t36 : 0) + (n === 48 ? P.t48 : 0) + (high ? (Number(row.irrUp) || 0) : 0) +
      surcharge + (s.kbUserTitle ? 0.01 : 0) + (row.clsIdx === 6 ? P.sCls : 0);
    var cm = Math.max(0, Number(s.kbLeaseFee) || 0) / 100;
    var dealerFee = floorTo(A * cm, 1);
    var agentFee = floorTo(A * P.agent, 1);
    var sellerFee = floorTo(A * P.seller, 1);
    var designatedFee = floorTo(A * P.designated, 1);
    var feeTotal = dealerFee + agentFee + sellerFee + designatedFee;
    var cmMaxAmt = floorTo(A * P.cmMax, 1);
    var fin = A - iso - Pre - D + feeTotal;
    var warns = [];
    if (!(n === 36 || n === 48 || n === 60)) warns.push('KB 특별 고잔가는 36·48·60개월만 지원합니다');
    if (R < min || R > max) warns.push('잔가 허용범위 ' + won(min) + '~' + won(max));
    if (D + Pre + R > f * 0.95 + 1e-7 || ratio > 0.601 + 1e-10) warns.push('선납+보증+잔가 95% / 선납+보증 60.1% 한도 초과');
    if (cm < 0 || dealerFee > cmMaxAmt || cm > P.cmMax + 1e-12) warns.push('리스피 한도(취득원가의 ' + (P.cmMax * 100).toFixed(1) + '%) 초과');
    var ok = warns.length === 0;
    var monthly = ok ? floorTo(pmtR(irr * 100, n, fin, R - D), 10) : 0;
    var TR = ok ? solveAnnual(n, monthly, A - Pre, R) : 0;
    return {
      ok: ok, why: ok ? '' : warns.join(' · '), src: 'KB', kind: 'op', isKj: true, kjRow: row,
      car: f, A: A, tax: regtax + acqtax, etc: etc, down: D, prepay: Pre,
      residRate: f > 0 ? R / f * 100 : 0, residAmount: R, normalRate: f > 0 ? normal / f * 100 : 0,
      highRate: f > 0 ? max / f * 100 : 0, high: high, mode: 'kj', monthly: monthly, rate: TR, irr: irr * 100, irrBase: P.irr * 100,
      fees: feeTotal, feeParts: { dealer: dealerFee, agent: agentFee, seller: sellerFee, designated: designatedFee },
      leaseFeePct: cm * 100, cmMaxPct: P.cmMax * 100, cp: feeTotal,
      payTotal: monthly * n, finCost: Math.max(0, monthly * n - (A - R)), burden: Pre + monthly * n + feeTotal,
      residual: R, balloon: 0, entry: kbEntryFor(t), minResid: min, warns: warns,
      dc: dc, dcPct: row.dr * 100, iso: iso, isoPct: row.ir * 100, credit: credit
    };
  }

  /* KB 할부 / 금융리스 — 할부금융리스 시트 수식 */
  function calcKbLoan(t, s, kind) {
    var bp = kbBaseParts(t, s), f = bp.f, P = KB ? KB.params : null;
    if (!P) return { ok: false, why: 'KB 데이터를 불러오지 못했습니다' };
    var n = s.months;
    var down = floorTo(f * (s.downPct || 0) / 100, 10000);
    var loan = Math.max(0, f - down);
    if (loan <= 0.9) return { ok: false, why: '선수금이 차량가 전액입니다' };
    /* KB 할부금융리스 시트: 에이전트 수수료 = 딜러사AG입력!L18 = ROUNDDOWN(0.3% × 대출원금, 0) (고정 9만원 아님) */
    var agentRate = (typeof P.agentLoanRate === 'number') ? P.agentLoanRate : 0.003;
    var agentFee = floorTo(loan * agentRate, 1);
    var sellerFee = floorTo(loan * P.loanFee, 1);
    var designatedFee = floorTo(loan * P.designatedFee, 1);
    /* 인지세(R32): 할부(AE11=1)만, 금융리스는 0 — 수수료(AQ18)가 아니라 초기 세금·부대비용(V32)에 포함 */
    var stamp = kind === 'inst' ? kbStampTax(loan) : 0;
    var fees = agentFee + sellerFee + designatedFee;
    /* KB 할부·금융리스 공채 — MBF 할인 후 car가 아니라 KB 계산서 금액(carKb=f) 기준으로 매입액·할인매도액 산출 */
    var bondInfo = kbBondFor(t, s, f);
    var bondLoss = bondInfo.bondLoss;
    var reg = bp.tax + bondLoss + bp.etc + stamp;
    var irr = (kind === 'fl' ? P.leaseIrr : P.loanIrr) * 100 + (n === 72 ? 0.5 : 0);
    var monthlyBase = floorTo(pmtR(irr, n, loan + fees, 0), 1);
    var TR = solveAnnual(n, monthlyBase, loan, 0);
    /* KB 견적표 AD38: ROUND(RATE(...)*12, IF(AD11=2(할부),4,7)) — 비율 소수 4자리(할부 → % 2자리) / 7자리(금융리스 → % 5자리) */
    TR = kind === 'inst' ? Math.round(TR * 100) / 100 : Math.round(TR * 1e5) / 1e5;
    /* KB 견적표 AD39: ROUNDDOWN(PMT(TR/12, n, -대출원금), IF(AD11=2,0,-1)) — 할부 1원 단위 / 금융리스 10원 단위 */
    var unit = kind === 'inst' ? 1 : 10;
    var monthly = floorTo(pmtR(TR, n, loan, 0), unit);
    var payTotal = monthly * n;
    var finCost = Math.max(0, payTotal - loan);
    return { ok: true, why: '', src: 'KB', kind: kind, car: f, A: f, tax: bp.tax, taxRaw: bp.taxRaw, credit: bp.credit, etc: bp.etc,
      bond: bondInfo.bond, bondRate: bondInfo.bondRate, bondLoss: bondLoss, bondNote: bondInfo.note,
      down: down, prepay: 0, principal: loan, balloon: 0, residual: 0,
      monthly: monthly, monthlyBase: monthlyBase, rate: TR, irr: irr, fees: fees, stamp: stamp, reg: reg, initial: down + reg,
      feeParts: { agent: agentFee, seller: sellerFee, designated: designatedFee, stamp: stamp },
      cp: fees, payTotal: payTotal, finCost: finCost, burden: down + stamp + payTotal + fees };
  }

  /* KB 유예할부 — 유예리스 시트(상품여부=유예할부) 수식 */
  function calcKbDefer(t, s) {
    var bp = kbBaseParts(t, s), f = bp.f, P = KB ? KB.params : null;
    if (!P) return { ok: false, why: 'KB 데이터를 불러오지 못했습니다' };
    var n = s.months;
    var down = floorTo(f * (s.downPct || 0) / 100, 10000);
    var loan = Math.max(0, f - down);
    if (loan <= 0.9) return { ok: false, why: '선수금이 차량가 전액입니다' };
    var balloon = Math.round(f * (s.balloonPct || 0) / 100);
    /* KB 유예리스 시트: 에이전트 수수료 = 딜러사AG입력!L19 = ROUNDDOWN(0.3% × 대출신청금액, 0) */
    var agentRate = (typeof P.agentDeferRate === 'number') ? P.agentDeferRate : 0.003;
    var agentFee = floorTo(loan * agentRate, 1);
    var sellerFee = floorTo(loan * P.deferFee, 1);
    var designatedFee = floorTo(loan * P.deferDesignated, 1);
    /* 인지세(R29): 유예할부(AD9=1)만 — 수수료(AQ17)가 아니라 초기 세금·부대비용(V29)에 포함 */
    var stamp = kbStampTax(loan);
    var fees = agentFee + sellerFee + designatedFee;
    var bondInfo = kbBondFor(t, s, f);
    var bondLoss = bondInfo.bondLoss;
    var reg = bp.tax + bondLoss + bp.etc + stamp;
    var irr = P.deferIrr * 100 + (n === 72 ? 0.5 : 0);
    var monthly = floorTo(pmtR(irr, n, loan + fees, balloon), 1);
    var TR = solveAnnual(n, monthly, loan, balloon);
    var payTotal = monthly * n;
    var finCost = Math.max(0, payTotal + balloon - loan);
    return { ok: true, why: '', src: 'KB', kind: 'defer', car: f, A: f, tax: bp.tax, taxRaw: bp.taxRaw, credit: bp.credit, etc: bp.etc,
      bond: bondInfo.bond, bondRate: bondInfo.bondRate, bondLoss: bondLoss, bondNote: bondInfo.note,
      down: down, prepay: 0, principal: loan, balloon: balloon, residual: balloon,
      monthly: monthly, rate: TR, irr: irr, fees: fees, stamp: stamp, reg: reg, initial: down + reg,
      feeParts: { agent: agentFee, seller: sellerFee, designated: designatedFee, stamp: stamp },
      cp: fees, payTotal: payTotal, finCost: finCost, burden: down + stamp + payTotal + balloon + fees };
  }

  /* MBF 금융 4종 — MBF 금리표 자동 + 수동 조정 */
  function defaultMbfResidPct(n, km) {
    var base = { 12: 60, 24: 55, 36: 50, 48: 47, 60: 43 }[n] || 45;
    var adj = km <= 10000 ? 5 : km >= 30000 ? -5 : 0;
    return Math.max(20, Math.min(75, base + adj));
  }
  /* 인피니트 MBF 운용리스 잔가표 — 트림별 24/36/48/60개월 × 1·2·3만km 실측 잔가율 */
  var RV_TERMS = [24, 36, 48, 60];
  function rvPctForTrim(t, months, km) {
    var rv = t && t.rv;
    if (!rv) return null;
    var terms = RV_TERMS.filter(function (x) { return rv[String(x)]; });
    if (!terms.length) return null;
    var i, use = null, lo = null, hi = null;
    for (i = 0; i < terms.length; i++) {
      if (terms[i] === months) { use = terms[i]; break; }
      if (terms[i] < months) lo = terms[i];
      if (terms[i] > months && hi === null) hi = terms[i];
    }
    function valAt(term) {
      var row = rv[String(term)];
      if (!row) return null;
      var k = km / 1000, exact = row[String(k)], j;
      if (typeof exact === 'number') return exact;
      var kms = Object.keys(row).map(Number).sort(function (a, b) { return a - b; });
      if (!kms.length) return null;
      if (k < kms[0]) return row[String(kms[0])];
      if (k > kms[kms.length - 1]) return row[String(kms[kms.length - 1])];
      for (j = 0; j < kms.length - 1; j++) {
        if (k > kms[j] && k < kms[j + 1]) {
          var y0 = row[String(kms[j])], y1 = row[String(kms[j + 1])];
          if (typeof y0 !== 'number' || typeof y1 !== 'number') return null;
          return y0 + (y1 - y0) * (k - kms[j]) / (kms[j + 1] - kms[j]);
        }
      }
      return null;
    }
    if (use !== null) return valAt(use);
    var vHi = hi !== null ? valAt(hi) : null;
    var vLo = lo !== null ? valAt(lo) : null;
    if (vLo !== null && vHi !== null && hi !== lo) return vLo + (vHi - vLo) * (months - lo) / (hi - lo);
    return vHi !== null ? vHi : vLo;
  }
  /* 차종·기간·주행거리별 인피니트 MBF 최대잔가율(상한) — 잔가표 실측값, 없으면 기본값. 소수 첫째 자리 반올림 */
  function mbfMaxResidPct(t, months, km) {
    var v = rvPctForTrim(t, months, km);
    if (typeof v !== 'number' || !isFinite(v)) v = defaultMbfResidPct(months, km);
    return Math.round(v * 10) / 10;
  }
  function mbfResidFor(s, t) {
    var maxRp = mbfMaxResidPct(t, s.months, s.mbfKm);
    if (s.mbfResidManual && typeof s.mbfResidPct === 'number') return Math.min(s.mbfResidPct, maxRp);
    var v = rvPctForTrim(t, s.months, s.mbfKm);
    if (typeof v === 'number' && isFinite(v)) return Math.min(Math.round(v * 10) / 10, maxRp);
    return Math.min(defaultMbfResidPct(s.months, s.mbfKm), maxRp);
  }
  function calcMbfFin(t, s, kind) {
    var parts = carParts(t, s);
    var car = parts.carMbf, n = s.months, rate = s.rateMbf || 0;
    var down = Math.round(car * (s.downPct || 0) / 100);
    var principal = Math.max(0, car - down);
    var monthly = 0, balloon = 0, residual = 0, cp = 0, feeNote = '';
    if (kind === 'inst') {
      var fi = freeInterestFor(t);
      var isFree = !!(fi && fi.terms.indexOf(n) >= 0 && (s.downPct || 0) >= fi.down);
      var ifc = isFree ? { rate: 0, monthly: floorTo(principal / n, 10) } : mbfIfCalc(t, n, principal);
      if (ifc) { rate = ifc.rate; monthly = ifc.monthly; }
      else monthly = annuity(principal, rate / 1200, n);
      cp = Math.round(principal * CP_PCT / 100);
      feeNote = '취급수수료 1%';
    } else if (kind === 'defer') {
      balloon = Math.round(car * (s.balloonPct || 0) / 100);
      monthly = pmtR(rate, n, principal, balloon);
      cp = Math.round(principal * CP_PCT / 100);
      feeNote = '취급수수료 1%';
    } else if (kind === 'fl') {
      /* 인피니트 FL-Basic-Retail: 취득세·공채(할인 매도)를 대출원금에 포함(Financed — 화면에 변경 토글 없음) · 부대비용·인지대 미포함
         대출원금 = 차량가 + 취득세 + 공채 − 선수금 · 월 납입금 = 10원 절사(연금현가) (2026-12-23 실측) */
      var baseF = car / 1.1;
      var taxF = floor10(baseF * TAX_RATE);
      taxF = Math.max(0, taxF - taxCreditFor(t, taxF, s));
      var ruleF = bondRuleFor(s.region, t);
      var bondAutoF = s.bondAuto !== false;
      var bondRateF = bondAutoF ? ruleF.rate : (typeof s.bondRate === 'number' ? s.bondRate : ruleF.rate);
      var bondF = (bondAutoF && ruleF.fixed) ? ruleF.fixed : floor5k(baseF * bondRateF / 100);
      if (bondAutoF && ruleF.credit) bondF = Math.max(0, bondF - ruleF.credit);
      var bondLossF = Math.round(bondF * (s.bondDisc || 0) / 100);
      var Afl = car + taxF + bondLossF;
      var principalF = Math.max(0, Afl - down);
      var flRate = mbfFlRate(t, n);
      if (flRate != null) rate = flRate;
      monthly = floorTo(annuity(principalF, rate / 1200, n), 10);
      cp = floorTo(principalF * CP_PCT / 100, 10);
      return { ok: true, src: 'MBF', kind: 'fl', car: car, A: Afl, down: down, prepay: 0, principal: principalF,
        balloon: 0, residual: 0, rate: rate, monthly: monthly, payTotal: monthly * n,
        finCost: Math.max(0, monthly * n - (Afl - down)), cp: cp, burden: monthly * n + cp, feeNote: '취급수수료 1%' };
    } else if (kind === 'op') {
      var spec = parts.spec;
      var base = car / 1.1;
      var tax = floor10(base * TAX_RATE);
      tax = Math.max(0, tax - taxCreditFor(t, tax, s));
      /* 인피니트 대출금액 = 세금계산서 가격 + 취득세 (부대비용·인지대 미포함 — 실측) */
      var L = car + tax;
      var residPct = mbfResidFor(s, t);
      residual = Math.round(spec * residPct / 100);
      var pkgPct = MBF_PKG[s.mbfPkg] || 3;
      cp = floorTo(L * pkgPct / 100, 10);
      var D = Math.round(spec * (s.downPct || 0) / 100);
      var rec = mbfOlRec(t, s);
      if (rec) {
        var kk = mbfOlKOf(t.olr, s.mbfPkg || 'B');
        var rf = rec[2], c1 = rec[1];
        var P;
        if (rf != null && kk != null) P = ((1 + kk) * L - residual * Math.pow(1 + rf / 1200, -n)) * mbfAf(rf, n);
        else P = (L - residual * Math.pow(1 + c1 / 1200, -n)) * mbfAf(c1, n);
        var cr = D ? Math.ceil(D * MBF_DEP_CREDIT / 12 / 10 - 0.5 - 1e-9) * 10 : 0;
        monthly = Math.max(0, floorTo(P - cr, 10));
        if (P - cr > 0) rate = Math.ceil(mbfOlSolve(n, L, residual, monthly) * 10000 - 1e-9) / 10000;
        return {
          ok: true, src: 'MBF', kind: 'op', car: car, A: L, down: D, prepay: 0, residual: residual,
          residPct: residPct, rate: rate, monthly: monthly, payTotal: monthly * n,
          finCost: Math.max(0, monthly * n - (L - residual)), cp: cp, pkgPct: pkgPct,
          burden: monthly * n + cp, feeNote: '취급수수료 CP ' + pkgPct + '%'
        };
      }
      /* 판매왕 운용리스 실측(olt)이 없는 트림·조건 → 기존 방식(할부 금리 기준)으로 계산 */
      monthly = pmtR(rate, n, L, residual);
      var depCredit = down ? roundTo(down * MBF_DEP_CREDIT / 12, 10) : 0;
      monthly = Math.max(0, floorTo(monthly - depCredit, 10));
      return {
        ok: true, src: 'MBF', kind: 'op', car: car, A: L, down: down, prepay: 0, residual: residual,
        residPct: residPct, rate: rate, monthly: monthly, payTotal: monthly * n,
        finCost: Math.max(0, monthly * n - (L - residual)), cp: cp, pkgPct: pkgPct,
        burden: monthly * n + cp, feeNote: '취급수수료 CP ' + pkgPct + '%'
      };
    }
    var payTotal = monthly * n;
    var finCost = Math.max(0, payTotal + balloon - principal);
    return { ok: true, src: 'MBF', kind: kind, car: car, A: car, down: down, prepay: 0, principal: principal,
      balloon: balloon, residual: balloon, rate: rate, monthly: monthly, payTotal: payTotal,
      finCost: finCost, cp: cp, burden: down + payTotal + balloon + cp, feeNote: feeNote };
  }

  /* 기존 테스트 훅 호환 */
  function calcKb(t, s) { return calcKbLoan(t, s, 'inst'); }

  function isMy27S(t) {
    return t.my === '27' && (t.cls === 'S' || /^Maybach S /.test(t.name));
  }
  function isTevPlus(t) {
    return t.cls === 'S' || t.cls === 'Maybach' || t.cls === 'AMG' || t.cls === 'G' ||
      /^GLS /.test(t.name) || /^EQS /.test(t.name);
  }
  function conquestPct(t) {
    if (t.my === '26' && /Maybach S 680|Maybach GLS 600|Maybach EQS 680|Maybach SL 680/.test(t.name)) return 7;
    if (t.my === '26' && /^EQS 580 4MATIC SUV/.test(t.name)) return 7;
    if (isMy27S(t)) return 2;
    if (t.my === '27' && /^V 300 d/.test(t.name)) return 2;
    if ((t.cls === 'GLC' || /^AMG GLC /.test(t.name)) && t.fuel !== '전기') return 1;
    if ((t.cls === 'GLE' && !/^GLS /.test(t.name)) || /^AMG GLE /.test(t.name)) return 1;
    return 0;
  }
  function isE300Tradeup(t) {
    return (t.my === '26' || t.my === '27') && /^E 300 4MATIC (EXCLUSIVE|AMG LINE)/i.test(t.name);
  }
  function chipsFor(t) {
    var list = [];
    if (isMy27S(t)) list.push({ id: 's_ret', label: 'K2K 재구매 +4%', pct: 4 });
    var rep = (t.my === '26' && /Maybach S 680|Maybach GLS 600|Maybach EQS 680|Maybach SL 680/.test(t.name)) ? 9
      : ((t.my === '26' && /^EQS 580 4MATIC SUV/.test(t.name)) ? 9 : (isTevPlus(t) ? 2 : 1));
    list.push({ id: 'rep', label: '재구매 +' + rep + '%', pct: rep });
    if (isMy27S(t)) {
      list.push({ id: 's_trd', label: 'K2K 트레이드인 +3%', pct: 3 });
      list.push({ id: 'trd', label: '트레이드인 +1%', pct: 1 });
    } else if (t.cls !== 'V') {
      list.push({ id: 'trd', label: '트레이드인 +1%', pct: 1 });
    }
    if (isE300Tradeup(t)) list.push({ id: 'tradeup', label: 'E 300 Trade-up +5%', pct: 5 });
    var cq = conquestPct(t);
    if (cq > 0) {
      list.push({ id: 'conq', label: '타브랜드 +' + cq + '%', pct: cq });
    }
    if (govEligible(t)) list.push({ id: 'gov', label: '협약기업 +7%', pct: 7 });
    list.push({ id: 'mou_emp', label: '제휴 임직원 +2%', pct: 2 });
    list.push({ id: 'mou_ceo', label: '제휴 CEO +5%', pct: 5 });
    if (isTevPlus(t) && t.cls !== 'G') {
      var smePct = (t.my === '26' && /^Maybach S /.test(t.name)) ? 4 : 2;
      list.push({ id: 'sme', label: '중소법인 +' + smePct + '%', pct: smePct });
    }
    list.push({ id: 'rep_hist', label: '하자수리 +1%', pct: 1 });
    list.push({ id: 'high_km', label: '하이마일리지 +1%', pct: 1 });
    return list;
  }
  function govEligible(t) {
    if (t.cls === 'E') return (t.my === '26' || t.my === '27') && !/^E 200/.test(t.name);
    if (t.cls === 'GLC') return (t.my === '26' || t.my === '27') && t.fuel !== '전기';
    if (t.cls === 'GLE') return t.my === '26' && /^GLE /.test(t.name);
    return false;
  }
  function extraPctOf(t, s) {
    var sum = stockPctOf(s);
    var opts = chipsFor(t);
    for (var k = 0; k < opts.length; k++) if (s.chips.indexOf(opts[k].id) >= 0) sum += opts[k].pct;
    return Math.min(35, round1(sum + (s.extraManual || 0)));
  }

  /* ---------------- quote text ---------------- */
  function promoEnd() {
    var label = PROMO.promoLabel || '';
    var m = label.match(/(\d{4})\D+(\d{1,2})/);
    if (!m) return null;
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10);
    var last = new Date(y, mo, 0).getDate();
    return { y: y, mo: mo, last: last, text: y + '년 ' + mo + '월 ' + last + '일' };
  }
  function optionRows() {
    return (S.opts || []).filter(function (o) { return (o.n || '').length || (o.a || 0) > 0; });
  }

  function quoteText() {
    var t = trimById(S.trimId);
    if (!t) return '';
    var c = calc(t, S);
    var nm = (S.custName || '').trim();
    var L = [];
    L.push('안녕하세요 임정빈차장입니다.');
    L.push((nm ? nm + '님, ' : '') + familyPrefix(t) + t.name + ' (MY' + t.my + ') 견적 안내드립니다.');
    L.push('');
    L.push('· 차량가격 ' + won(t.rrp) + '원');
    if (S.extCost > 0) L.push('· 옵션 외장 ' + ((S.custColor || '').trim() || S.extName || '유료 외장') + ' +' + won(Math.round(S.extCost)) + '원');
    if (S.wheelCost > 0) L.push('· 옵션 휠 ' + ((S.custWheel || '').trim() || S.wheelName || '유료 휠') + ' +' + won(Math.round(S.wheelCost)) + '원');
    if (S.seatCost > 0) L.push('· 옵션 시트 ' + ((S.custSeat || '').trim() || '유료 시트') + ' +' + won(Math.round(S.seatCost)) + '원');
    autoOptsFor(t, S).forEach(function (o) {
      L.push('· 필수옵션 ' + (o.label || o.code) + ' +' + won(Math.round(Number(o.cost) || 0)) + '원');
    });
    optionRows().forEach(function (o) {
      L.push('· 옵션 ' + (o.n || '추가 옵션') + ' +' + won(Math.round(o.a || 0)) + '원');
    });
    if (c.cash) L.push('· 프로모션 할인(부가세 별도) -' + won(c.cash) + '원' + (t.cash && t.cash.p ? ' (' + t.cash.p + '%)' : ''));
    if (c.mbf) L.push('· 금융 할인(부가세 별도) -' + won(c.mbf) + '원 (' + (t.mbf ? t.mbf.label : '금융') + ')');
    if (c.stockAmt > 0) L.push('· 재고 구분 할인(부가세 별도) -' + won(c.stockAmt) + '원 (' + stockLabelOf(S) + ' +' + pctText(c.stockPct) + ')');
    var extraOther = c.extra - c.stockAmt;
    if (extraOther > 0) L.push('· 추가 할인(부가세 별도) -' + won(extraOther) + '원' + ((c.extraPct - c.stockPct) > 0 ? ' (' + pctText(round1(c.extraPct - c.stockPct)) + ')' : ''));
    if (c.discount > 0 || c.spec - c.car > 0) L.push('· 총 할인(부가세 별도) -' + won(c.discount) + '원 · 총 할인(VAT 포함) -' + won(Math.max(0, c.spec - c.car)) + '원');
    L.push('· 최종 차량가 ' + won(c.car) + '원' + (c.mbf ? ' (MBF 금융할인 ' + won(c.mbf) + '원 포함 · KB캐피탈 기준 ' + won(c.carKb) + '원)' : ''));
    L.push('· 취득세 ' + won(c.tax) + '원' + (c.credit ? ' (감면 ' + won(c.credit) + '원 반영)' : ''));
    L.push(S.pay === 'op' ? '· 공채 매입 면제 (부산 기준) 0원' : ('· 공채 할인 매도 (' + S.region + ') ' + won(c.bondLoss) + '원'));
    L.push('· 부대비용 ' + won(c.etc) + '원');
    L.push('· 등록비 합계 ' + won(c.reg) + '원');
    L.push((S.regInclude === false ? '· 차량 최종가 ' : '· 예상 총 구매비용 ') + won(c.total) + '원');
    if (S.pay !== 'cash') {
      var rs = rateShown();
      var mbf = calcMbfFin(t, S, S.pay);
      var kb = S.pay === 'op' ? calcKbLease(t, S) : (S.pay === 'defer' ? calcKbDefer(t, S) : calcKbLoan(t, S, S.pay));
      L.push('');
      if (S.pay === 'inst') {
        L.push('· 할부 ' + S.months + '개월 / 선수금 ' + fmtPct(S.downPct) + '% (' + won(mbf.down) + '원) 기준');
        L.push('· [MBF] ' + (rs ? (mbf.rate < 0.005 ? '무이자 0%' : '연 ' + mbf.rate.toFixed(2) + '%') + ' → ' : '') + '월 약 ' + won(Math.round(mbf.monthly / 10) * 10) + '원 / 총 납입 ' + won(Math.round(mbf.payTotal)) + '원');
        if (kb.ok) L.push('· [KB캐피탈] ' + (rs ? '연 ' + kb.rate.toFixed(2) + '% → ' : '') + '월 ' + won(Math.round(kb.monthly)) + '원 / 총 납입 ' + won(Math.round(kb.payTotal)) + '원');
        else L.push('· [KB캐피탈] 조건 확인 필요 — ' + kb.why);
      } else if (S.pay === 'defer') {
        L.push('· 유예할부 ' + S.months + '개월 / 선수금 ' + fmtPct(S.downPct) + '% (' + won(mbf.down) + '원) / 유예금 ' + S.balloonPct + '% 기준');
        L.push('· [MBF] ' + (rs ? '연 ' + mbf.rate.toFixed(2) + '% → ' : '') + '월 약 ' + won(Math.round(mbf.monthly / 10) * 10) + '원 / 만기 유예금 ' + won(mbf.balloon) + '원');
        if (kb.ok) L.push('· [KB캐피탈] ' + (rs ? '연 ' + kb.rate.toFixed(2) + '% → ' : '') + '월 ' + won(Math.round(kb.monthly)) + '원 / 만기 유예금 ' + won(kb.balloon) + '원');
        else L.push('· [KB캐피탈] 조건 확인 필요 — ' + kb.why);
      } else if (S.pay === 'fl') {
        L.push('· 금융리스 ' + S.months + '개월 / 선수금 ' + fmtPct(S.downPct) + '% (' + won(mbf.down) + '원) 기준');
        L.push('· [MBF] 월 약 ' + won(Math.round(mbf.monthly / 10) * 10) + '원 / 총 납입 ' + won(Math.round(mbf.payTotal)) + '원');
        if (kb.ok) L.push('· [KB캐피탈] 월 ' + won(Math.round(kb.monthly)) + '원 / 총 납입 ' + won(Math.round(kb.payTotal)) + '원');
        else L.push('· [KB캐피탈] 조건 확인 필요 — ' + kb.why);
      } else if (S.pay === 'op') {
        L.push('· 운용리스 ' + S.months + '개월 / 연 ' + (S.mbfKm / 10000) + '만km / 보증금 ' + fmtPct(S.downPct) + '% 기준');
        L.push('· [MBF] 보증금 ' + won(mbf.down) + '원 / 잔가 ' + mbf.residPct + '% (' + won(mbf.residual) + '원) → 월 약 ' + won(Math.round(mbf.monthly / 10) * 10) + '원 (CP ' + mbf.pkgPct + '% ' + won(mbf.cp) + '원 별도)');
        if (kb.ok) {
          L.push('· [KB캐피탈' + (kb.isKj ? ' 특별 고잔가' : '') + '] 보증금 ' + won(kb.down) + '원 / 잔가 ' + (Math.round(kb.residRate * 100) / 100) + '% (' + won(kb.residual) + '원) → 월 ' + won(Math.round(kb.monthly)) + '원' + (S.kbPrepayPct ? ' / 선납 ' + won(kb.prepay) + '원' : ''));
        } else L.push('· [KB캐피탈 운용리스] 조건 확인 필요 — ' + kb.why);
      }
    }
    L.push('');
    L.push('차량 색상·재고와 금융 심사에 따라 조건이 달라질 수 있습니다.');
    L.push('방문하시면 원하는 사양으로 다시 잡아드리겠습니다.');
    var pe = promoEnd();
    if (pe) L.push('견적 유효기간: ' + pe.text + '까지');
    L.push('감사합니다.');
    return L.join('\n');
  }

  /* ---------------- DOM ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var el = {};

  function cacheEls() {
    ['myChips', 'clsChips', 'q', 'trimList', 'pickBody', 'selCard', 'selMeta', 'selName', 'selPrice', 'selBadge',
      'selHint', 'changeBtn', 'paySeg', 'cashDesc', 'cashAmt', 'cashSw', 'mbfTag', 'mbfDesc', 'mbfAmt',
      'mbfSw', 'extraPctTxt', 'extraWonTxt', 'extraChips', 'extraRange', 'extraAmt', 'taxDesc', 'taxAmt',
      'creditRow', 'creditDesc', 'creditWrap', 'creditInput', 'creditSw',
      'custName', 'custColor', 'custWheel', 'custSeat', 'seatPickWrap', 'seatChips', 'seatNote', 'swFoot', 'seatAmt',
      'extChips', 'wheelChips', 'extAmt', 'wheelAmt', 'colorEmptyNote', 'colorManual', 'selSeat', 'selNote', 'validChip', 'optList', 'optAdd', 'optTxt', 'autoOptNote', 'autoOptChips',
      'stockGrid', 'stockPctTxt', 'stockWonTxt', 'oldShowBtn',
      'regionSel', 'bondRate', 'bondDesc', 'bondAmt', 'discDown', 'discUp', 'discTxt', 'etcInput',
      'regAmt', 'regSw', 'docBtn', 'qsheet', 'docWrap', 'docStatus', 'docTabs', 'docSaveMbf', 'docSaveKb', 'docSaveCash', 'docCopy',
      'totalNum', 'gauge', 'lgCar', 'lgTax', 'lgFee', 'discSum', 'discSumVal', 'discSumPct',
      'paySeg2', 'finCashNote', 'finBody', 'downLabel', 'downTxt', 'downAmt', 'downRange', 'downAmtLabel', 'downAmtInput',
      'downQuickChips', 'downTaxSw', 'downTaxLbl', 'downTotalNote', 'monthSeg', 'monthNote',
      'rateShowSw', 'barTotal', 'copyBtn', 'copyBtn2', 'sheet', 'quoteText', 'copyStatus', 'copyAgain', 'toast',
      'instBlock', 'leaseBlock', 'cardMbf', 'cardKb',
      'mbfName', 'kbName', 'mbfMonthly', 'mbfRateChip', 'mbfTermChip', 'mbfCar', 'mbfL2', 'mbfL2v', 'mbfL3', 'mbfL3v',
      'mbfL4', 'mbfL4v', 'mbfL5', 'mbfL5v', 'mbfBurden', 'mbfWin', 'kbMonthly', 'kbRateChip', 'kbTermChip',
      'kbCar', 'kbL2', 'kbL2v', 'kbL3', 'kbL3v', 'kbL4', 'kbL4v', 'kbL5', 'kbL5v', 'kbBurden', 'kbWin',
      'cmpDiff', 'cmpNote', 'kbTermsNote', 'mbfRateBlock', 'mbfRateLabel', 'rateTxt', 'rateSrc',
      'rateFixedTag', 'freeBtn', 'kbRateBlock', 'kbRateTxt', 'kbRateSrc',
      'balloonBlock', 'balloonRange', 'balloonTxt', 'balloonAmt',
      'mbfLeaseBlock', 'mbfKmChips', 'mbfPkgChips', 'mbfResidTxt', 'mbfResidRange', 'mbfResidNote',
      'kbLeaseBlock', 'kbKmChips', 'kbResidInfo', 'kbResidModeChips', 'kbResidInput', 'kbPrepayInput', 'kbPrepayAmtInput', 'kbPrepayNote',
      'kbResidTable', 'kbResidNote', 'kbFeeVal', 'kbFeeInput', 'kbFeeGrid', 'kbFeeNote', 'kbFeeMaxTxt', 'kbLeaseMsg',
      'mbfBasis', 'kbBasis', 'mbfCond', 'kbCond', 'kbFeeQuick', 'kbFeeToggle', 'totalBasis'
    ].forEach(function (id) { el[id] = $(id); });
  }

  /* ---------------- seat options by model ----------------
     근거: downloads/벤츠옵션표_원본_2026-12-14.xlsx '모델DB' 시트의 트림별 '옵션가 메모'
     (유료 시트 코드·금액). 원문에 유료 시트가 없는 트림은 기본 시트만 두고 사유를 note에 남긴다. */
  var SEAT_BASIC_LABEL = function (name) { return '기본 (' + name + ')'; };

  function seatKeyFor(t) {
    if (!t) return '';
    var mid = t.mid || '', n = t.name || '';
    if (mid) return mid;
    /* mid가 비어 있는 11개 트림은 이름으로 차종을 찾는다 */
    if (/^A 220/.test(n)) return 'a-class-hatch';
    if (/^GLA /.test(n)) return 'gla';
    if (/^GLC 300 4MATIC Coupé/.test(n)) return 'glc-coupe';
    if (/^GLC /.test(n)) return 'glc';
    if (/^CLE .*Cabriolet/.test(n)) return 'cle-cabriolet';
    if (/^CLE /.test(n)) return 'cle-coupe';
    if (/^E \d/.test(n)) return 'e-class';
    if (/^S 450 /.test(n)) return 's-class';
    if (/^AMG G 63/.test(n)) return 'g-class-amg';
    if (/^AMG S 63/.test(n)) return 's-class-long-amg';
    if (/^AMG GT /.test(n)) return 'gt-coupe';
    if (/^Maybach S /.test(n)) return 'maybach-s-class';
    return '';
  }

  /* 공식 컨피규레이터 이미지 스와치 데이터 (mb-colors.js → window.MB_COLORS)
     매칭된 트림은 공식 색상/시트/휠 목록을 이미지 스와치로 쓰고,
     매칭 없는 트림 또는 공식 목록이 없는 카테고리는 기존 텍스트 칩(STS 옵션표)으로 폴백한다. */
  function mbColorData(t) {
    if (!t || !window.MB_COLORS) return null;
    var d = window.MB_COLORS[t.id];
    return d && (d.paints || d.seats || d.wheels) ? d : null;
  }
  function mbSwatchList(t, key) {
    var d = mbColorData(t);
    var list = d && d[key];
    return (list && list.length) ? list : null;
  }
  function seatOptionsFor(t) {
    var sw = mbSwatchList(t, 'seats');
    if (sw) return sw;
    return seatOptionsLegacyFor(t);
  }

  function seatOptionsLegacyFor(t) {
    if (!t) return [];
    var key = seatKeyFor(t), n = t.name || '', my = t.my || '';
    function basic(name, note) {
      var o = { id: 'std', label: SEAT_BASIC_LABEL(name), name: name, cost: 0 };
      if (note) o.note = note;
      return o;
    }
    switch (key) {
      /* ----- A / CLA / GLA / GLB ----- */
      case 'a-class-hatch':
      case 'a-class-hatch-amg':
        return [
          basic(/AMG/.test(n) ? '아티코/마이크로컷 가죽, 블랙' : '아티코 가죽, 블랙'),
          { id: 'paid', label: '유료 시트 (+21만)', name: '유료 시트 (가죽 컬러 선택)', cost: 210000, codes: ['유료시트'] }
        ];
      case 'cla-sedan':
      case 'cla-electric':
      case 'cla-coupe-amg':
        return [
          basic(/AMG LINE|AMG Line|AMG CLA/.test(n) ? '아티코 가죽, 투톤 681A' : '101A ARTICO 가죽, 블랙',
            my === '26' ? '26MY CLA 옵션가 원문 미기재 · 27MY CLA와 같은 유료 시트(105A · 224A)를 적용했습니다.' : ''),
          { id: '105A', label: '105A 아이보리 베이지/블랙 (+21만)', name: '105A ARTICO 가죽, 아이보리 베이지/블랙', cost: 210000, codes: ['105A'] },
          { id: '224A', label: '224A 가죽 브라운/블랙 (+269만)', name: '224A 가죽, 브라운/블랙', cost: 2690000, codes: ['224A'] }
        ];
      case 'gla':
        return [
          basic('아티코 가죽, 블랙'),
          { id: 'paid', label: '유료 시트 (+21만)', name: '유료 시트 (가죽 컬러 선택)', cost: 210000, codes: ['유료시트'] }
        ];
      case 'glb':
      case 'glb-amg':
        return [
          basic(/GLB 35/.test(n) ? '아티코/마이크로컷 가죽, 블랙' : '아티코 가죽, 블랙'),
          { id: 'paid', label: '유료 시트 (+21만)', name: '유료 시트 (가죽 컬러 선택)', cost: 210000, codes: ['유료시트'] }
        ];
      case 'glb-electric':
        return [
          basic('ARTICO 가죽, 블랙/블랙', 'GLB electric 옵션가 원문에 유료 시트 금액이 없습니다. 브라운/블랙은 유료 옵션이니 금액 확인 후 직접 입력하세요.'),
          { id: 'beige', label: 'ARTICO 마키아토 베이지/블랙 (기본)', name: 'ARTICO 가죽, 마키아토 베이지/블랙', cost: 0 },
          { id: 'brown', label: 'ARTICO 브라운/블랙 (유료·금액 확인)', name: 'ARTICO 가죽, 브라운/블랙', cost: 0, note: '브라운/블랙은 유료 옵션입니다(금액 확인 시 아래 유료 옵션에 입력).' }
        ];
      /* ----- C / GLC ----- */
      case 'c-class':
        return [
          basic('아티코 가죽, 블랙'),
          { id: '204_205', label: '204/205 브라운·베이지 (+31만)', name: '204/205 유료 시트 (브라운/베이지)', cost: 310000, codes: ['204', '205'] },
          { id: '297', label: '297 가죽 (+367만)', name: '297 유료 시트 (가죽)', cost: 3670000, codes: ['297'] }
        ];
      case 'glc':
      case 'glc-coupe':
        return [
          basic('아티코 인조가죽, 블랙'),
          { id: 'paid', label: '유료 시트 브라운/베이지 (+31만)', name: '유료 시트 (브라운/베이지)', cost: 310000, codes: ['유료시트'] }
        ];
      case 'glc-amg':
        return [basic('아티코/마이크로컷 가죽, 블랙', 'AMG GLC 43·53 옵션가 원문에 유료 시트 색상이 없습니다.')];
      case 'glc-electric':
        return [basic('ARTICO/가죽, 블랙', 'GLC electric 27MY 옵션가 원문에 유료 시트가 없습니다 — 금액 확인 시 직접 입력하세요.')];
      /* ----- E / CLE ----- */
      case 'e-class':
      case 'e-class-amg':
        /* E 200 라인은 유료 시트 옵션이 따로 없는 기본 사양 — 2026-12-16 형님 확인 */
        if (/^E\s?200/i.test(n)) {
          return [basic('가죽 시트, 블랙', 'E 200 라인은 유료 시트 추가금이 없는 기본 사양입니다.')];
        }
        return [
          basic('가죽 시트, 블랙', my === '26' ? '26MY E-Class 옵션가 원문 미기재 · E-Class 공통 유료 시트 42만을 적용했습니다.' : ''),
          { id: 'paid', label: '유료 시트 브라운·베이지 등 (+42만)', name: '유료 시트 (브라운/베이지 등)', cost: 420000, codes: ['유료시트'] }
        ];
      case 'cle-coupe':
      case 'cle-cabriolet':
        return [
          basic('가죽 시트, 블랙'),
          { id: '201', label: '201 가죽 블랙 (+275만)', name: '201 유료 시트 (가죽, 블랙)', cost: 2750000, codes: ['201'] },
          { id: '204_5_7', label: '204/205/207 브라운·베이지·레드 (+305만)', name: '204/205/207 유료 시트 (브라운/베이지/레드)', cost: 3050000, codes: ['204', '205', '207'] }
        ];
      case 'cle-coupe-amg':
      case 'cle-cabriolet-amg':
        return [basic('가죽 시트, 블랙', 'AMG CLE 53 옵션가 원문에 유료 시트가 없습니다(유료 컬러만 있음).')];
      /* ----- S / Maybach S ----- */
      case 's-class':
      case 's-class-long':
        if (my === '26') {
          var c26 = /S 350/.test(n) ? '204/205' : '804/805';
          return [
            basic('가죽 시트, 블랙'),
            { id: 'paid', label: c26 + ' 유료 시트 (+73만)', name: c26 + ' 유료 시트', cost: 730000, codes: c26.split('/').concat(['214', '215', '824', '825', '804', '805', '204', '205']) }
          ];
        }
        var isNappa823 = /S 450 4MATIC Long AMG Line|S 500 4MATIC Long/.test(n);
        var c27 = isNappa823 ? '824/825' : '214/215';
        var b27 = isNappa823 ? '823 블랙 나파 가죽' : (/S 580/.test(n) ? '523 블랙 익스클루시브 나파' : '213 블랙 가죽');
        return [
          basic(b27, /S 580/.test(n) ? 'S 580 27MY 옵션가 원문에 유료 시트가 없어 S-Class 공통 73만을 적용했습니다.' : ''),
          { id: 'paid', label: c27 + ' 유료 시트 브라운·베이지 (+73만)', name: c27 + ' 유료 시트 (브라운/베이지)', cost: 730000, codes: c27.split('/').concat(['214', '215', '824', '825', '804', '805', '204', '205']) }
        ];
      case 's-class-long-amg':
        return [basic('나파 가죽, 블랙', 'AMG S 63 옵션가 원문에 유료 시트가 없습니다(885·993 컬러가 무료 옵션).')];
      case 'maybach-s-class':
        if (my === '26') {
          return [
            basic('마이바흐 나파 가죽, 블랙'),
            { id: '224', label: '224 일등석 시트 (+860만)', name: '224 일등석 시트', cost: 8600000, codes: ['224'] }
          ];
        }
        return [basic('마이바흐 나파 가죽, 블랙', 'Maybach S 27MY 옵션가 원문에 유료 시트가 없습니다 — 금액 확인 시 직접 입력하세요.')];
      /* ----- GLS / Maybach GLS ----- */
      case 'gls':
      case 'gls-new':
      case 'gls-amg':
        return [
          basic('가죽/나파, 블랙'),
          { id: 'paid', label: '유료 시트 비치 브라운·마키아토 베이지 (+73만)', name: '유료 시트 (브라운/베이지)', cost: 730000, codes: ['유료시트'] }
        ];
      case 'maybach-gls':
        var mg = [
          basic('511 마이바흐 나파, 블랙'),
          { id: '514', label: '514 유료 내장 (+73만)', name: '514 유료 내장 (브라운/베이지)', cost: 730000, codes: ['514'] },
          { id: '224', label: '224 일등석 시트 (+768만)', name: '224 일등석 시트', cost: 7680000, codes: ['224'] }
        ];
        if (/MANUFAKTUR/.test(n)) mg.push({ id: '519', label: '519 MANUFAKTUR 내장 (+2,763만)', name: '519 MANUFAKTUR 유료 내장', cost: 27630000, codes: ['519'] });
        return mg;
      case 'maybach-eqs-suv':
      case 'maybach-sl':
        return [basic('마이바흐 나파 가죽, 블랙', '옵션가 원문에 유료 시트가 없습니다.')];
      /* ----- GLE ----- */
      case 'gle':
      case 'gle-new':
      case 'gle-amg':
        return [basic('가죽 시트, 블랙', 'GLE는 유료 시트 색상이 없고 3열 시트(847)·나이트 패키지(P55)·트레일러 커플링(550)이 별도 옵션입니다.')];
      case 'gle-coupe':
      case 'gle-coupe-amg':
      case 'gle-coupe-new':
        return [
          basic('가죽 시트, 블랙'),
          { id: 'paid', label: '유료 시트 (+42만)', name: '유료 시트 (가죽 컬러 선택)', cost: 420000, codes: ['유료시트'] }
        ];
      /* ----- EQ ----- */
      case 'eqa':
        return [
          basic('아티코 가죽, 블랙'),
          { id: 'paid', label: '유료 시트 (+30만)', name: '유료 시트 (가죽 컬러 선택)', cost: 300000, codes: ['유료시트'] }
        ];
      case 'eqb':
        return [
          basic('아티코 가죽, 블랙/베이지'),
          { id: '158', label: '158 유료 시트 (+30만)', name: '158 유료 시트', cost: 300000, codes: ['158'] }
        ];
      case 'eqe':
        return [
          basic('가죽 시트, 블랙'),
          { id: 'paid', label: '209/211/219/221 유료 시트 (+42만)', name: '유료 시트 (209/211/219/221)', cost: 420000, codes: ['209', '211', '219', '221'] }
        ];
      case 'eqe-suv':
        return [basic('가죽 시트, 블랙', 'EQE SUV는 유료 시트가 없고 661 유료 센터콘솔(+31만)·H20 유료 트림(+114만)이 별도 옵션입니다.')];
      case 'eqs':
      case 'eqs-suv':
        return [
          basic('가죽 시트, 블랙/스페이스 그레이', my === '27' && key === 'eqs' ? 'EQS 400 27MY 옵션가 원문 미기재 · EQS 공통 73만을 적용했습니다.' : ''),
          { id: 'paid', label: '유료 시트 발라오 브라운·블루 등 (+73만)', name: '유료 시트 (브라운/그레이/블루)', cost: 730000, codes: ['유료시트'] }
        ];
      /* ----- AMG / G / V ----- */
      case 'gt-coupe':
        var gtc = /GT 63/.test(n) ? '701/711/824/825/835' : '824/825/835';
        return [
          basic('가죽/나파, 블랙'),
          { id: 'paid', label: gtc + ' 유료 시트 (+236만)', name: gtc + ' 유료 시트', cost: 2360000, codes: ['701', '711', '824', '825', '835'] }
        ];
      case 'gt-4door':
        return [basic('가죽/나파, 블랙', 'AMG GT 43 4MATIC+ 옵션가 원문에 유료 시트가 없습니다.')];
      case 'sl-roadster':
        return [
          basic('나파 가죽, 블랙'),
          { id: 'paid', label: '유료 시트 (+236만)', name: '유료 시트 (나파 컬러 선택)', cost: 2360000, codes: ['유료시트'] }
        ];
      case 'g-class':
        return [basic('가죽 시트, 블랙', 'G 450 d는 유료 시트가 없고 MANUFAKTUR 시트벨트(+83만)가 별도 옵션입니다.')];
      case 'g-class-amg':
        return [
          basic('나파 가죽, 블랙'),
          { id: 'PK2', label: 'PK2 액티브 멀티컨투어 시트 패키지 플러스 (+665만)', name: 'PK2 액티브 멀티컨투어 시트 패키지 플러스', cost: 6650000, codes: ['PK2'] }
        ];
      case 'g-class-electric':
        return [basic('가죽 시트, 블랙', 'G 580 옵션가 원문에 유료 시트가 없습니다.')];
      case 'v-class':
        return [basic('가죽 시트, 블랙', 'V-Class 옵션가 원문에 유료 시트가 없습니다.')];
    }
    return [basic('기본 시트', '이 트림은 옵션가 원문에 유료 시트가 없습니다 — 필요하면 아래 유료 옵션에 직접 입력하세요.')];
  }

  /* 시트 금액을 포함한 차량가(계산서 금액)는 만원 단위 — 옵션 할인도 만원 단위로 내림 */
  function floorMan(n) { return Math.floor(n / 10000) * 10000; }
  function roundMan(n) { return Math.round(n / 10000) * 10000; }

  /* 직접 입력한 시트명 → 유료 시트 옵션 매칭 (코드 우선) */
  function matchSeatByText(t, text) {
    var q = String(text || '').toUpperCase().replace(/\s+/g, '');
    if (!q) return null;
    var list = seatOptionsFor(t), hits = [], k, o, c;
    for (k = 0; k < list.length; k++) {
      o = list[k];
      if (!o.codes) continue;
      for (c = 0; c < o.codes.length; c++) {
        if (q.indexOf(String(o.codes[c]).toUpperCase()) >= 0) { hits.push(o); break; }
      }
    }
    if (hits.length) {
      hits.sort(function (a, b) { return (b.cost || 0) - (a.cost || 0); });
      return hits[0];
    }
    for (k = 0; k < list.length; k++) {
      o = list[k];
      if (o.cost > 0 && q.indexOf(String(o.name.replace(/\s+/g, '')).toUpperCase()) >= 0) return o;
    }
    return null;
  }

  function extDataFor(t) {
    var ext = (window.MB_PROMO && window.MB_PROMO.ext) || {};
    var key = seatKeyFor(t);
    var block = ext[key];
    if (!block) return null;
    var my = String(t.my || '');
    return block[my] || block['default'] || null;
  }
  function extOptionsFor(t) {
    var sw = mbSwatchList(t, 'paints');
    if (sw) return sw;
    var d = extDataFor(t);
    if (d && d.color && d.color.length) return d.color;
    return [{ id: 'std', label: '기본 외장', name: '기본 외장', cost: 0 }];
  }
  function wheelOptionsFor(t) {
    var sw = mbSwatchList(t, 'wheels');
    if (sw) return sw;
    var d = extDataFor(t);
    if (d && d.wheel && d.wheel.length) return d.wheel;
    return [{ id: 'std', label: '표준 장착 휠', name: '표준 장착 휠', cost: 0 }];
  }
  function findOpt(list, id) {
    for (var k = 0; k < list.length; k++) if (list[k].id === id) return list[k];
    return null;
  }
  function syncExtNames(t) {
    var eo = findOpt(extOptionsFor(t), S.extId), wo = findOpt(wheelOptionsFor(t), S.wheelId);
    if (!eo) { S.extId = 'std'; eo = extOptionsFor(t)[0]; }
    if (!wo) { S.wheelId = 'std'; wo = wheelOptionsFor(t)[0]; }
    S.extCost = eo.cost || 0;
    S.wheelCost = wo.cost || 0;
    S.extName = eo.id === 'std' ? '' : (eo.name || eo.label || '');
    S.wheelName = wo.id === 'std' ? '' : (wo.name || wo.label || '');
  }

  function renderSeatChips() {
    var t = trimById(S.trimId);
    if (!t || !el.seatPickWrap) {
      if (el.seatPickWrap) el.seatPickWrap.hidden = true;
      if (el.selSeat) el.selSeat.hidden = true;
      if (el.colorEmptyNote) el.colorEmptyNote.hidden = false;
      if (el.colorManual) el.colorManual.hidden = true;
      return;
    }
    var opts = seatOptionsFor(t);
    var eopts = extOptionsFor(t), wopts = wheelOptionsFor(t);
    var swExt = !!mbSwatchList(t, 'paints'), swWheel = !!mbSwatchList(t, 'wheels'), swSeat = !!mbSwatchList(t, 'seats');
    el.seatPickWrap.hidden = false;
    if (el.colorEmptyNote) el.colorEmptyNote.hidden = true;
    if (el.colorManual) el.colorManual.hidden = false;
    if (el.extChips) {
      el.extChips.className = swExt ? 'swatches' : 'chips mini';
      el.extChips.innerHTML = swExt ? eopts.map(function (o) { return swatchCard(o, S.extId === o.id, 'ext'); }).join('')
        : eopts.map(function (o) {
          var on = S.extId === o.id ? ' class="on"' : '';
          return '<button type="button"' + on + ' data-ext="' + esc(o.id) + '">' + esc(o.label) + '</button>';
        }).join('');
    }
    if (el.wheelChips) {
      el.wheelChips.className = swWheel ? 'swatches' : 'chips mini';
      el.wheelChips.innerHTML = swWheel ? wopts.map(function (o) { return swatchCard(o, S.wheelId === o.id, 'wheel'); }).join('')
        : wopts.map(function (o) {
          var on = S.wheelId === o.id ? ' class="on"' : '';
          return '<button type="button"' + on + ' data-wheel="' + esc(o.id) + '">' + esc(o.label) + '</button>';
        }).join('');
    }
    el.seatChips.className = swSeat ? 'swatches' : 'chips mini';
    el.seatChips.innerHTML = swSeat ? opts.map(function (o) { return swatchCard(o, S.seatId === o.id, 'seat'); }).join('')
      : opts.map(function (o) {
        var on = S.seatId === o.id ? ' class="on"' : '';
        return '<button type="button"' + on + ' data-seat="' + esc(o.id) + '">' + esc(o.label) + '</button>';
      }).join('');
    var picked = findOpt(opts, S.seatId);
    if (el.extAmt) {
      el.extAmt.textContent = S.extCost > 0 ? '+' + won(S.extCost) + '원' : '+0원';
      el.extAmt.className = 'seat-amt num' + (S.extCost > 0 ? ' on' : '');
    }
    if (el.wheelAmt) {
      el.wheelAmt.textContent = S.wheelCost > 0 ? '+' + won(S.wheelCost) + '원' : '+0원';
      el.wheelAmt.className = 'seat-amt num' + (S.wheelCost > 0 ? ' on' : '');
    }
    if (el.seatAmt) {
      el.seatAmt.textContent = S.seatCost > 0 ? '+' + won(S.seatCost) + '원' : '+0원';
      el.seatAmt.className = 'seat-amt num' + (S.seatCost > 0 ? ' on' : '');
    }
    if (el.selSeat) {
      el.selSeat.hidden = false;
      var bits = [];
      bits.push('외장 · ' + ((S.custColor || '').trim() || '기본'));
      bits.push('휠 · ' + ((S.custWheel || '').trim() || '표준'));
      bits.push('시트 · ' + ((S.custSeat || '').trim() || (picked && picked.cost > 0 ? picked.name : '기본')));
      el.selSeat.textContent = bits.join('  /  ');
    }
    var extraCost = S.extCost + S.wheelCost + S.seatCost;
    if (extraCost > 0) {
      el.seatNote.textContent = '유료 구성 +' + won(extraCost) + '원을 차량가에 더한 뒤 할인·등록비를 다시 계산했습니다.' +
        (picked && picked.note ? ' ' + picked.note : '');
      el.seatNote.style.color = 'var(--gold)';
    } else if (picked && picked.note) {
      el.seatNote.textContent = picked.note;
      el.seatNote.style.color = 'var(--gold)';
    } else if (opts.length > 1 || eopts.length > 1 || wopts.length > 1) {
      el.seatNote.textContent = '외장·휠·시트를 누르면 유료 옵션 금액이 차량가에 바로 합산됩니다.';
      el.seatNote.style.color = '';
    } else {
      var only = opts[0];
      el.seatNote.textContent = (only && only.note) ? only.note : '이 트림은 별도 유료 구성이 없는 기본 사양입니다.';
      el.seatNote.style.color = '';
    }
    if (el.swFoot) {
      var mbd = mbColorData(t);
      if (mbd && mbd.footnote) { el.swFoot.hidden = false; el.swFoot.textContent = mbd.footnote; }
      else if (mbd) { el.swFoot.hidden = false; el.swFoot.textContent = '색상·시트·휠 이미지는 메르세데스-벤츠 코리아 공식 컨피규레이터 기준입니다.'; }
      else { el.swFoot.hidden = true; el.swFoot.textContent = ''; }
    }
  }

  /* 이미지 스와치 카드 버튼 — 기존 data-ext/data-wheel/data-seat 속성을 그대로 써서 클릭 핸들러 재사용 */
  function swatchCard(o, on, attr) {
    var base = window.MB_COLOR_BASE || 'assets/img/colors/';
    var src = o.img || '';
    if (src && src.indexOf('data:') !== 0) src = (window.MB_COLOR_IMG && window.MB_COLOR_IMG[src]) || (base + src);
    var th;
    if (o.img) th = '<span class="swc-th"><img src="' + esc(src) + '" alt="" width="56" height="56" loading="lazy" decoding="async"></span>';
    else th = '<span class="swc-th swc-noimg">+</span>';
    var costTxt;
    if (o.id === 'std') costTxt = '<i class="free">기본</i>';
    else if ((o.cost || 0) > 0) costTxt = '<i class="paid">+' + esc(man(o.cost)) + '만</i>';
    else costTxt = '<i class="free">무료</i>';
    var codeTxt = o.code ? '<b>' + esc(o.code) + '</b>' : '<b class="none"></b>';
    return '<button type="button" class="swc' + (on ? ' on' : '') + '" data-' + attr + '="' + esc(o.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(o.label || o.name || '') + '">' +
      th + '<span class="swc-name">' + esc(o.name || o.label || '') + '</span>' +
      '<span class="swc-meta">' + codeTxt + costTxt + '</span></button>';
  }

  function setFill(input) {
    if (!input) return;
    var min = parseFloat(input.min) || 0;
    var max = parseFloat(input.max) || 100;
    var v = parseFloat(input.value) || 0;
    var p = max > min ? ((v - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--fill', p + '%');
  }

  /* ------- my & class chips ------- */
  function renderChips() {
    var myCounts = { '27': 0, '26': 0, '25': 0 };
    var clsCounts = {};
    DATA.forEach(function (e) {
      if (myCounts[e.my] !== undefined) myCounts[e.my]++;
      if (S.my === 'all' || e.my === S.my) {
        clsCounts[e.cls] = (clsCounts[e.cls] || 0) + 1;
      }
    });

    // 1) 연식 칩 (27년식 · 26년식 · 전체)
    var myHtml = [
      '<button type="button" data-my="all" class="' + (S.my === 'all' ? 'on' : '') + '">전체 연식<b>' + DATA.length + '</b></button>',
      '<button type="button" data-my="27" class="' + (S.my === '27' ? 'on' : '') + '">27년식 (신형)<b>' + (myCounts['27'] || 0) + '</b></button>',
      '<button type="button" data-my="26" class="' + (S.my === '26' ? 'on' : '') + '">26년식<b>' + (myCounts['26'] || 0) + '</b></button>'
    ];
    if (myCounts['25']) {
      myHtml.push('<button type="button" data-my="25" class="' + (S.my === '25' ? 'on' : '') + '">25년식<b>' + myCounts['25'] + '</b></button>');
    }
    if (el.myChips) el.myChips.innerHTML = myHtml.join('');

    // 2) 차종 칩 (선택된 연식 내 차종 건수)
    var totalCls = 0;
    Object.keys(clsCounts).forEach(function (k) { totalCls += clsCounts[k]; });
    var html = ['<button type="button" data-cls="all" class="' + (S.cls === 'all' ? 'on' : '') + '">전체 차종<b>' + totalCls + '</b></button>'];
    CLASS_ORDER.forEach(function (c) {
      if (!clsCounts[c]) return;
      html.push('<button type="button" data-cls="' + c + '" class="' + (S.cls === c ? 'on' : '') + '">' +
        CLS[c].replace('Mercedes-', '') + '<b>' + clsCounts[c] + '</b></button>');
    });
    el.clsChips.innerHTML = html.join('');
  }

  /* ------- trim list ------- */
  function renderList() {
    var q = S.q.trim().toLowerCase();
    var rows = DATA.filter(function (e) {
      if (S.my !== 'all' && e.my !== S.my) return false;
      if (!q && S.cls !== 'all' && e.cls !== S.cls) return false;
      if (!q) return true;
      var hay = (e.name + ' ' + CLS[e.cls] + ' my' + e.my + ' ' + e.fuel).toLowerCase();
      return q.split(/\s+/).every(function (tok) { return hay.indexOf(tok) >= 0; });
    });
    if (!rows.length) {
      el.trimList.innerHTML = '<p class="empty">검색 결과가 없습니다.</p>';
      return;
    }
    if (q) {
      rows = rows.map(function (e, i) {
        var nm = e.name.toLowerCase();
        var s = nm.indexOf(q) === 0 ? 0 : (nm.indexOf(q) >= 0 ? 1 : 2);
        return { e: e, i: i, s: s };
      }).sort(function (a, b) { return a.s - b.s || a.i - b.i; }).map(function (o) { return o.e; });
    }
    var html = [];
    rows.forEach(function (e) {
      var off = e.cash ? '−' + (e.cash.p ? e.cash.p + '%' : man(e.cash.amt) + '만') : (e.mbf && e.mbf.amt ? '금융' : '');
      var real = (e.cash || (e.mbf && e.mbf.amt)) ? won(stsListPreview(e)) : '';
      html.push(
        '<button type="button" class="trim' + (e.id === S.trimId ? ' cur' : '') + '" data-id="' + e.id + '" role="option">' +
          '<span class="t-l">' +
            '<span class="t-name">' + e.name + '</span>' +
            '<span class="t-meta"><b>MY' + e.my + '</b><i>' + fuelTag(e.fuel) + '</i>' +
              (off ? '<em>' + off + '</em>' : '<em class="none">할인 없음</em>') +
              (e.note ? '<span class="t-ntag">' + esc(e.note.tag || '비고') + '</span>' : '') +
            '</span>' +
          '</span>' +
          '<span class="t-r">' +
            '<span class="t-price num">' + won(e.rrp) + '</span>' +
            (real ? '<span class="t-sub num">' + real + '</span>' : '') +
          '</span>' +
        '</button>'
      );
    });
    el.trimList.innerHTML = html.join('');
  }

  /* ------- 비고(특별 캠페인 등) ---- */
  function noteBoxHtml(n) {
    if (!n) return '';
    var h = '<div class="sn-head">' +
      (n.tag ? '<span class="sn-tag">' + esc(n.tag) + '</span>' : '') +
      '<b class="sn-title">' + esc(n.title || '') + '</b></div>';
    if (n.headline) h += '<p class="sn-hl">' + esc(n.headline) + (n.diff ? '<span>' + esc(n.diff) + '</span>' : '') + '</p>';
    if (n.card && !n.headline) h += '<p class="sn-card">' + esc(n.card) + '</p>';
    if (n.sub) h += '<p class="sn-sub">' + esc(n.sub) + '</p>';
    if (n.rows && n.rows.length) {
      h += '<div class="sn-rows">';
      n.rows.forEach(function (r) {
        h += '<div class="sn-row"><p class="sn-rk">' + esc(r.k) + (r.v ? '<span>' + esc(r.v) + '</span>' : '') + '</p>';
        (r.lines || []).forEach(function (ln) { h += '<p class="sn-line">' + esc(ln) + '</p>'; });
        h += '</div>';
      });
      h += '</div>';
    }
    if (n.foot) h += '<p class="sn-foot">' + esc(n.foot) + '</p>';
    return h;
  }

  /* ------- selected card ------- */
  function renderSelected() {
    var t = trimById(S.trimId);
    if (!t) {
      el.selCard.hidden = true;
      el.pickBody.hidden = false;
      el.changeBtn.hidden = true;
      return;
    }
    el.selCard.hidden = false;
    el.selMeta.textContent = CLS[t.cls] + ' · MY' + t.my + ' · ' + fuelTag(t.fuel);
    el.selName.textContent = t.name;
    el.selPrice.textContent = won(t.rrp);
    if (t.cash && t.cash.p) {
      el.selBadge.textContent = '−' + t.cash.p + '%';
      el.selBadge.className = 'badge';
      el.selHint.textContent = '1월 프로모션';
    } else if (t.cash && t.cash.amt) {
      el.selBadge.textContent = '−' + man(t.cash.amt) + '만';
      el.selBadge.className = 'badge';
      el.selHint.textContent = '지원금';
    } else if (t.mbf && t.mbf.amt) {
      el.selBadge.textContent = t.mbf.label;
      el.selBadge.className = 'badge';
      el.selHint.textContent = '금융 조건';
    } else {
      el.selBadge.textContent = '할인 없음';
      el.selBadge.className = 'badge dim';
      el.selHint.textContent = '추가 할인 직접 입력';
    }
    if (el.selNote) {
      if (t.note) { el.selNote.hidden = false; el.selNote.innerHTML = noteBoxHtml(t.note); }
      else { el.selNote.hidden = true; el.selNote.innerHTML = ''; }
    }
    el.pickBody.hidden = true;
    el.changeBtn.hidden = false;
  }

  /* ------- main render ------- */
  function applyRateShow() {
    var on = rateShown();
    if (document.body && document.body.classList) document.body.classList.toggle('hide-rate', !on);
    if (el.rateShowSw) {
      el.rateShowSw.classList.toggle('on', on);
      el.rateShowSw.setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }

  var KB_LABELS = {
    inst: { mbf: 'MBF 할부', kb: 'KB캐피탈 할부', l2: '선수금', l3: '총 납입액', l4: '총 이자', l5m: '취급수수료 1%', l5k: '취급수수료(KB)' },
    defer: { mbf: 'MBF 유예할부', kb: 'KB캐피탈 유예할부', l2: '선수금', l3: '월×기간 합계', l4: '유예금(만기)', l5m: '취급수수료 1%', l5k: '취급수수료' },
    fl: { mbf: 'MBF 금융리스', kb: 'KB캐피탈 금융리스', l2: '선수금', l3: '총 납입액', l4: '총 이자', l5m: '취급수수료 1%', l5k: '취급수수료(KB)' },
    op: { mbf: 'MBF 운용리스', kb: 'KB캐피탈 운용리스', l2: '보증금', l3: '월×기간 합계', l4: '잔가', l5m: '취급수수료 CP', l5k: '취급수수료(리스피 포함)' }
  };
  var kbFeeGridBuilt = false;
  function buildKbFeeGrid() {
    if (!el.kbFeeGrid || kbFeeGridBuilt) return;
    var h = '', i, v;
    for (i = 0; i <= 96; i++) {
      v = (i / 10).toFixed(1);
      h += '<button type="button" data-kbfee="' + v + '">' + v + '%</button>';
    }
    h += '<button type="button" class="max" data-kbfee="max">최대 적용</button>';
    el.kbFeeGrid.innerHTML = h;
    kbFeeGridBuilt = true;
  }
  var KB_FEE_QUICK = [0, 1, 2, 3, 5, 7, 'max'];
  function kbFeeChipsHtml() {
    return KB_FEE_QUICK.map(function (v) {
      if (v === 'max') return '<button type="button" class="max" data-kbfee="max">최대</button>';
      return '<button type="button" data-kbfee="' + v + '">' + v + '%</button>';
    }).join('');
  }
  function syncKbFeeChips(box, maxPct) {
    if (!box) return;
    var cur = Math.round((S.kbLeaseFee || 0) * 10) / 10;
    Array.prototype.forEach.call(box.children, function (b) {
      var v = b.getAttribute('data-kbfee');
      if (v === 'max') b.classList.toggle('on', maxPct > 0 && Math.abs(cur - Math.floor(maxPct * 10) / 10) < 1e-6);
      else b.classList.toggle('on', Math.abs(parseFloat(v) - cur) < 1e-6);
    });
  }
  function applyKbFee(v) {
    var t = trimById(S.trimId);
    if (v === 'max') {
      var maxPct = t ? kbCmMaxPctFor(t, S) : 0;
      S.kbLeaseFee = Math.max(0, Math.min(10, Math.floor(maxPct * 10 + 1e-6) / 10));
    } else S.kbLeaseFee = parseFloat(v) || 0;
    save('kbLeaseFee', S.kbLeaseFee);
    render();
  }
  function kbCmMaxPctFor(t, s) {
    if (!KB || !t) return 0;
    var bp = kbBaseParts(t, s), A = bp.A, P = KB.params, n = s.months;
    var Pre = ceilTo(bp.f * (s.kbPrepayPct || 0) / 100, 1000);
    var agentFee = floorTo(A * P.agentOperRate, 1);
    var amt = Math.max(0, Math.min(floorTo((A - Pre) * (P.cmAgMax[n] || 0.10), 1) - agentFee, floorTo((A - Pre) * (P.cmMax[n] || 0.097), 1)));
    return A > 0 ? amt / A * 100 : 0;
  }
  function renderKbLeasePanel(t) {
    if (!t) return;
    var e = kbEntryFor(t), bp = kbBaseParts(t, S);
    var kjRow = kjRowFor(t);
    var kjMode = (S.kbResidMode === 'kj' && !!kjRow);
    var kjBtn = $('kbKjModeBtn');
    if (kjBtn) { kjBtn.hidden = !kjRow; kjBtn.classList.toggle('on', kjMode); }
    el.kbKmChips.innerHTML = KB_KM.map(function (k) {
      return '<button type="button" data-kbkm="' + k + '" class="' + (S.kbKm === k ? 'on' : '') + '">' + (k / 10000) + '만km</button>';
    }).join('');
    var effMode = kjMode ? 'kj' : ((S.kbResidMode === 'high') ? 'high' : 'normal');
    Array.prototype.forEach.call(el.kbResidModeChips.children, function (b) {
      b.classList.toggle('on', b.getAttribute('data-kbmode') === effMode);
    });
    var kbNow = kjMode ? calcKbLease(t, S) : null;
    if (el.kbResidInfo) {
      if (kjMode) {
        el.kbResidInfo.textContent = 'KB 특별 고잔가 전용 · ' + kjRow.label + ' · KB 현금할인 ' + (kjRow.dr * 100).toFixed(1) + '% · 이손금 ' + (kjRow.ir * 100).toFixed(1) + '%';
      } else {
        el.kbResidInfo.textContent = e ? ('KB 원본: ' + e.name + ' · 잔가군 ' + e.group + (e.fallback ? ' (대체)' : '')) : 'KB 차량DB 매핑 없음';
      }
    }
    var normalCur = kbTableRate(t, S.months, S.kbKm), highCur = kbHighRate(t, S.months, S.kbKm);
    var curRate = kjMode ? (kbNow && kbNow.ok ? kbNow.residRate / 100 : null) :
      ((S.kbResidManual && typeof S.kbResidPct === 'number') ? S.kbResidPct / 100 :
        (effMode === 'high' ? highCur : normalCur));
    if (el.kbResidInput) {
      el.kbResidInput.disabled = !!kjMode;
      if (document.activeElement !== el.kbResidInput) {
        el.kbResidInput.value = curRate == null ? '' : String(Math.round(curRate * 1000) / 10);
      }
    }
    if (document.activeElement !== el.kbPrepayInput) el.kbPrepayInput.value = fmtPct(S.kbPrepayPct || 0);
    if (el.kbPrepayAmtInput) {
      var preBase = kjMode && kbNow && kbNow.car ? kbNow.car : bp.f;
      var preWon = ceilTo(preBase * (S.kbPrepayPct || 0) / 100, 1000);
      if (document.activeElement !== el.kbPrepayAmtInput) el.kbPrepayAmtInput.value = (S.kbPrepayPct ? fmtManInput(preWon) : '');
      if (el.kbPrepayNote) el.kbPrepayNote.textContent = 'KB 차량판매금액 ' + won(preBase) + '원 기준 순수 선납 ' + won(preWon) + '원 (' + fmtPct(S.kbPrepayPct || 0) + '%) · 금액 입력 시 % 자동 환산 · 최대 90%';
    }
    if (document.activeElement !== el.kbFeeInput) el.kbFeeInput.value = String(Math.round((S.kbLeaseFee || 0) * 10) / 10);

    var h;
    if (kjMode) {
      h = '<tr><th>연 주행</th><th>기본 잔가</th><th>특별 고잔가 (기본 적용)</th></tr>';
      var kf = kbNow && kbNow.car ? kbNow.car : bp.f;
      KB_KM.forEach(function (km) {
        var rv = (KB.kj.residual[String(kjRow.group) + String(km)] || {})[String(S.months)];
        var nr = rv == null ? null : rv;
        var hr = nr == null ? null : (nr + (km <= 20000 ? (Number(kjRow.up) || 0) : 0));
        var nTxt = nr == null ? '<b>—</b>' : (Math.round(nr * 100) + '% · <b>' + won(ceilTo(kf * nr, 1000)) + '원</b>');
        var hTxt = hr == null ? '<b>—</b>' : (Math.round(hr * 100) + '% · <b>' + won(ceilTo(kf * hr, 1000)) + '원</b>');
        h += '<tr class="' + (S.kbKm === km ? 'cur' : '') + '"><td>' + (S.kbKm === km ? '▶ ' : '') + (km / 10000) + '만km</td><td>' + nTxt + '</td><td>' + hTxt + '</td></tr>';
      });
      el.kbResidTable.innerHTML = h;
      el.kbResidNote.textContent = 'KB 특별 고잔가 전용 프로그램 12월(ver 26.12.01) · 차량판매금액 ' + won(kf) + '원 기준 · 고잔가 기본(2만km 이하 +' + ((Number(kjRow.up) || 0) * 100).toFixed(0) + '%) · 공채 0원.';
    } else {
      h = '<tr><th>연 주행</th><th>일반 최대</th><th>고잔가 (별도 상품)</th></tr>';
      KB_KM.forEach(function (km) {
        var nr = kbTableRate(t, S.months, km), hr = kbHighRate(t, S.months, km);
        var nTxt = nr == null ? '<b>—</b>' : (Math.round(nr * 100) + '% · <b>' + won(ceilTo(bp.f * nr, 1000)) + '원</b>');
        var hTxt = hr == null ? '<b>—</b>' : (Math.round(hr * 100) + '% · <b>' + won(ceilTo(bp.f * hr, 1000)) + '원</b>');
        h += '<tr class="' + (S.kbKm === km ? 'cur' : '') + '"><td>' + (S.kbKm === km ? '▶ ' : '') + (km / 10000) + '만km</td><td>' + nTxt + '</td><td>' + hTxt + '</td></tr>';
      });
      el.kbResidTable.innerHTML = h;
      el.kbResidNote.textContent = 'KB 견적표 잔가표(할인 후 차량판매금액 ' + won(bp.f) + '원 기준). 고잔가는 연 2만km 이하 · 고잔가 가능 차종만 적용.';
    }

    var feeBaseA = kjMode && kbNow && kbNow.A ? kbNow.A : bp.A;
    var feeAmt = floorTo(feeBaseA * Math.max(0, Number(S.kbLeaseFee) || 0) / 100, 1);
    el.kbFeeVal.textContent = won(feeAmt) + '원';
    var maxPct = kjMode ? (KB.kj.params.cmMax * 100) : kbCmMaxPctFor(t, S);
    el.kbFeeMaxTxt.textContent = maxPct.toFixed(1) + '%';
    if (el.kbFeeQuick) {
      if (!el.kbFeeQuick.children.length) el.kbFeeQuick.innerHTML = kbFeeChipsHtml();
      syncKbFeeChips(el.kbFeeQuick, maxPct);
    }
    syncKbFeeChips(el.kbFeeGrid, maxPct);
    el.kbFeeNote.innerHTML = kjMode
      ? 'KB 특별 고잔가 리스피 — 취득원가 기준 <b>1.0% 또는 3.0%</b> (최대 <span id="kbFeeMaxTxt">' + maxPct.toFixed(1) + '%</span>) · 전용 프로그램 기준'
      : ('0~9.6% · 0.1% 단위 (최대 <span id="kbFeeMaxTxt">' + maxPct.toFixed(1) + '%</span>) — KB 리스피는 MBF 계산에 들어가지 않습니다.');
    el.kbFeeMaxTxt = $('kbFeeMaxTxt');
  }

  var DOWN_QUICK = [1000, 3000, 5000, 7000];
  var MAX_DOWN_PCT = 90;
  var downQuickBuilt = false;
  function buildDownQuick() {
    if (!el.downQuickChips || downQuickBuilt) return;
    el.downQuickChips.innerHTML = DOWN_QUICK.map(function (v) {
      return '<button type="button" data-downman="' + v + '">' + group(v) + '만</button>';
    }).join('') + '<button type="button" data-downman="reset" class="reset">초기화</button>';
    downQuickBuilt = true;
  }
  function renderDownAmount(t, parts, downBase, downWon) {
    if (!el.downAmtInput) return;
    var isOp = S.pay === 'op';
    var what = isOp ? '보증금' : '선수금';
    buildDownQuick();
    el.downAmtInput.disabled = !t;
    if (el.downTaxSw) {
      el.downTaxSw.disabled = !t;
      el.downTaxSw.classList.toggle('on', !!S.downTaxIncl);
      el.downTaxSw.setAttribute('aria-checked', S.downTaxIncl ? 'true' : 'false');
    }
    if (el.downAmtLabel) el.downAmtLabel.textContent = what + ' 금액 직접입력';
    var c = t ? calc(t, S) : null;
    var regNow = c ? c.reg : 0;
    var totalInitWon = downWon + regNow;
    var shownWon = S.downTaxIncl ? totalInitWon : downWon;
    if (document.activeElement !== el.downAmtInput) el.downAmtInput.value = t ? fmtManInput(shownWon) : '';
    if (el.downQuickChips && el.downQuickChips.children.length) {
      Array.prototype.forEach.call(el.downQuickChips.children, function (b) {
        var v = b.getAttribute('data-downman');
        if (v === 'reset') { b.classList.remove('on'); return; }
        b.classList.toggle('on', !!t && Math.abs(parseFloat(v) - shownWon / 10000) < 0.01);
      });
    }
    if (el.downTotalNote) {
      if (!t) {
        el.downTotalNote.textContent = '차종을 선택하면 차량가 기준으로 %가 자동 환산됩니다.';
      } else if (S.downTaxIncl) {
        el.downTotalNote.innerHTML = '세금·공채·부대비용 포함 금액으로 입력 중 — 순수 ' + what + ' ' + won(downWon) + '원 (' + fmtPct(S.downPct) + '%, 등록비 ' + won(regNow) + '원 제외)<br>세금·공채·부대 포함 총 초기비용: <b>' + won(totalInitWon) + '원</b> · 기준 차량가 ' + won(downBase) + '원';
      } else {
        el.downTotalNote.innerHTML = '순수 ' + what + ' 기준 (' + fmtPct(S.downPct) + '%) · 기준 차량가 ' + won(downBase) + '원 (최대 ' + MAX_DOWN_PCT + '%)<br>세금·공채·부대 포함 총 초기비용: <b>' + won(totalInitWon) + '원</b> (등록비 ' + won(regNow) + '원 포함)';
      }
    }
  }
  function applyDownAmount(manwon) {
    var t = trimById(S.trimId);
    if (!t) return;
    var parts = carParts(t, S);
    var basis = S.pay === 'op' ? parts.spec : parts.carMbf;
    if (!(basis > 0)) return;
    var amt = Math.max(0, (Number(manwon) || 0) * 10000);
    if (S.downTaxIncl) {
      var c = calc(t, S);
      amt = Math.max(0, amt - (c ? c.reg : 0));
    }
    var pct = Math.max(0, Math.min(MAX_DOWN_PCT, amt / basis * 100));
    S.downPct = Math.round(pct * 1e6) / 1e6;
    save('down', S.downPct);
    syncMbfRate();
    render();
  }
  function applyKbPrepayAmount(manwon) {
    var t = trimById(S.trimId);
    if (!t) return;
    var bp = kbBaseParts(t, S);
    if (!(bp.f > 0)) return;
    var pct = Math.max(0, Math.min(90, Math.max(0, (Number(manwon) || 0) * 10000 / bp.f * 100)));
    S.kbPrepayPct = Math.round(pct * 1e6) / 1e6;
    save('kbPrepayPct', S.kbPrepayPct);
    render();
  }

  function renderFinance(t) {
    var pay = S.pay, isCash = pay === 'cash', rsF = rateShown();
    el.finCashNote.hidden = !isCash;
    el.finBody.hidden = isCash;
    if (isCash) return;
    var L = KB_LABELS[pay] || KB_LABELS.inst;
    el.instBlock.hidden = false;
    el.leaseBlock.hidden = true;
    el.balloonBlock.hidden = pay !== 'defer';
    el.mbfLeaseBlock.hidden = pay !== 'op';
    el.kbLeaseBlock.hidden = pay !== 'op';
    el.mbfRateBlock.hidden = false;
    el.kbRateBlock.hidden = false;
    /* 금리 표시를 끄고 운용리스도 아니면 조건 박스는 빈 껍데기가 되므로 통째로 숨긴다 */
    if (el.mbfCond) el.mbfCond.hidden = !(rsF || pay === 'op');
    if (el.kbCond) el.kbCond.hidden = !(rsF || pay === 'op');
    el.downLabel.textContent = pay === 'op' ? '보증금' : '선수금(초기 납입)';
    el.downRange.value = String(S.downPct);
    setFill(el.downRange);
    el.downTxt.textContent = fmtPct(S.downPct) + '%';
    Array.prototype.forEach.call(el.monthSeg.children, function (b) {
      b.classList.toggle('on', parseInt(b.getAttribute('data-m'), 10) === S.months);
    });
    var mn = '';
    if (pay === 'op') mn = 'KB 운용리스는 36·48·60개월 기준이며 12·24개월은 잔가표가 있는 차종만 산출됩니다.';
    else if (pay === 'defer') mn = 'KB 유예 조건은 견적표상 36개월 기준입니다(다른 기간은 참고용).';
    el.monthNote.textContent = mn;

    var parts = t ? carParts(t, S) : null;
    if (pay === 'defer') {
      el.balloonRange.value = String(S.balloonPct); setFill(el.balloonRange);
      el.balloonTxt.textContent = S.balloonPct + '%';
      el.balloonAmt.textContent = parts ? (won(Math.round(parts.carMbf * S.balloonPct / 100)) + '원') : '—';
    }
    var downBase = parts ? (pay === 'op' ? parts.spec : parts.carMbf) : 0;
    var downWon = parts ? Math.round(downBase * S.downPct / 100) : 0;
    el.downAmt.textContent = parts ? (won(downWon) + '원') : '—';
    renderDownAmount(t, parts, downBase, downWon);

    el.mbfName.textContent = L.mbf; el.kbName.textContent = L.kb;
    el.mbfTermChip.textContent = S.months; el.kbTermChip.textContent = S.months;
    el.mbfL2.textContent = L.l2; el.kbL2.textContent = L.l2;
    el.mbfL3.textContent = L.l3; el.kbL3.textContent = L.l3;
    el.mbfL4.textContent = L.l4; el.kbL4.textContent = L.l4;
    /* 각 카드의 기준 차량가와 수수료 주체를 카드 안에서 바로 알 수 있게 표기 */
    var mbfDisc = parts ? parts.mbf : 0;
    if (el.mbfBasis) el.mbfBasis.textContent = mbfDisc > 0
      ? 'MBF 금융할인 ' + won(mbfDisc) + ' 포함'
      : 'MBF 금융할인 미적용';
    if (el.kbBasis) el.kbBasis.textContent = mbfDisc > 0
      ? '현금가 기준 · MBF할인 ' + won(mbfDisc) + ' 제외'
      : '현금가 기준 · MBF할인 없음';
    if (el.kbBasis && pay === 'op' && S.kbResidMode === 'kj' && kjRowFor(t)) {
      var kjr = kjRowFor(t);
      el.kbBasis.textContent = 'KB 특별 고잔가 · KB 현금할인 ' + (kjr.dr * 100).toFixed(1) + '% · 이손금 ' + (kjr.ir * 100).toFixed(1) + '%';
    }
    el.mbfL5.textContent = pay === 'op'
      ? 'CP 패키지 ' + (S.mbfPkg || 'B') + ' (' + (MBF_PKG[S.mbfPkg] || 3) + '%)'
      : L.l5m;
    el.kbL5.textContent = pay === 'op'
      ? '리스피 ' + (Math.round((S.kbLeaseFee || 0) * 10) / 10).toFixed(1) + '% 포함'
      : L.l5k;

    var mbf = t ? calcMbfFin(t, S, pay) : null;
    var kb = null;
    if (t) {
      if (pay === 'op') kb = calcKbLease(t, S);
      else if (pay === 'defer') kb = calcKbDefer(t, S);
      else kb = calcKbLoan(t, S, pay);
    }
    var zeros = ['mbfMonthly', 'mbfCar', 'mbfL2v', 'mbfL3v', 'mbfL4v', 'mbfL5v', 'mbfBurden',
      'kbMonthly', 'kbCar', 'kbL2v', 'kbL3v', 'kbL4v', 'kbL5v', 'kbBurden'];
    if (t && mbf && mbf.ok) {
      el.mbfMonthly.textContent = won(Math.round(mbf.monthly));
      el.mbfCar.textContent = won(mbf.car);
      el.mbfRateChip.textContent = (Math.round(mbf.rate * 100) / 100).toFixed(2);
      el.mbfTermChip.textContent = S.months;
      el.mbfL2v.textContent = won(mbf.down);
      el.mbfL3v.textContent = won(Math.round(mbf.payTotal));
      el.mbfL4v.textContent = pay === 'op' ? won(mbf.residual) : (pay === 'defer' ? won(mbf.balloon) : won(Math.round(mbf.finCost)));
      el.mbfL5v.textContent = won(mbf.cp);
      el.mbfBurden.textContent = won(Math.round(mbf.burden));
    } else {
      zeros.filter(function (id) { return id.indexOf('mbf') === 0; }).forEach(function (id) { el[id].textContent = '—'; });
      el.mbfRateChip.textContent = '–';
    }
    if (t && kb && kb.ok) {
      el.kbMonthly.textContent = won(Math.round(kb.monthly));
      el.kbCar.textContent = won(kb.car);
      el.kbRateChip.textContent = (Math.round(kb.rate * 100) / 100).toFixed(2);
      el.kbTermChip.textContent = S.months;
      el.kbL2v.textContent = won(kb.down);
      el.kbL3v.textContent = won(Math.round(kb.payTotal));
      el.kbL4v.textContent = pay === 'op' ? won(kb.residual) : (pay === 'defer' ? won(kb.balloon) : won(Math.round(kb.finCost)));
      el.kbL5v.textContent = won(kb.cp);
      el.kbBurden.textContent = won(Math.round(kb.burden));
    } else {
      zeros.filter(function (id) { return id.indexOf('kb') === 0; }).forEach(function (id) { el[id].textContent = '—'; });
      el.kbRateChip.textContent = '–';
    }

    if (t && mbf && mbf.ok && kb && kb.ok) {
      var dm = kb.monthly - mbf.monthly, db = kb.burden - mbf.burden;
      var mbfBetter = dm >= 0;
      el.mbfWin.hidden = !mbfBetter; el.kbWin.hidden = mbfBetter;
      if (Math.abs(dm) < 500) {
        el.cmpDiff.innerHTML = '두 조건이 거의 같습니다 — 월 차이 <b>' + won(Math.abs(Math.round(dm))) + '원</b>';
      } else {
        el.cmpDiff.innerHTML = (mbfBetter ? 'MBF' : 'KB캐피탈') + '가 월 <b>' + won(Math.abs(Math.round(dm))) + '원</b> 저렴 · ' +
          S.months + '개월 총 <b>' + won(Math.abs(Math.round(db))) + '원</b> 차이';
      }
    } else if (t && kb && !kb.ok) {
      el.mbfWin.hidden = true; el.kbWin.hidden = true;
      el.cmpDiff.innerHTML = 'KB 조건 확인: <b>' + esc(kb.why) + '</b>';
    } else {
      el.mbfWin.hidden = true; el.kbWin.hidden = true;
      el.cmpDiff.textContent = '차종을 선택하면 MBF · KB캐피탈 두 조건으로 계산합니다.';
    }

    if (t && mbf && kb) {
      var gap = kb.car - mbf.car;
      var carLine = '차량가 MBF ' + won(mbf.car) + '원 / KB ' + won(kb.car) + '원' + (gap > 0 ? ' (KB는 MBF 금융할인 ' + won(gap) + '원 제외)' : '');
      if (pay === 'op') el.cmpNote.textContent = carLine + ' · KB는 KB 견적표 2026.12(1)(ver 26.12.04) 잔가표·수식 기준 · 월료 10원 미만 절사 · 취득세·부대비용은 월 리스료(취득원가) 포함 · 공채 매입 면제(부산 기준) 0원';
      else if (pay === 'defer') el.cmpNote.textContent = carLine + ' · 유예금은 만기 일시상환 · 취득세·등록비는 별도';
      else el.cmpNote.textContent = carLine + ' · 취득세·등록비는 양쪽 동일하게 별도 · KB 견적표 수식 기준';
    }

    // KB original / basis note
    if (t && pay === 'op') {
      if (kb && kb.ok) {
        var e = kb.entry;
        el.kbTermsNote.hidden = false;
        el.kbTermsNote.textContent = (kb.isKj ? 'KB 특별 고잔가 전용(12월 ver 26.12.01) · ' : '') + 'KB 원본: ' + e.name + ' [' + e.code + '] · 잔가군 ' + e.group + (e.fallback ? ' (대체)' : '') +
          ' · 취득원가 ' + won(kb.A) + '원 · 초기비용(보증+선납) ' + won(kb.down + kb.prepay) + '원 · 월 리스료 ' + won(kb.monthly) +
          '원' + (rsF ? ' · 고객 금리(TR) ' + kb.rate.toFixed(2) + '%' : '') + (kb.isKj ? ' · KB 현금할인 ' + won(kb.dc) + ' · 이손금 ' + won(kb.iso) + ' · 공채 0원' : '') + (e.note ? ' · ' + e.note : '');
        el.kbTermsNote.className = 'kmsg';
      } else {
        el.kbTermsNote.hidden = false;
        el.kbTermsNote.textContent = 'KB 계산 불가: ' + (kb ? kb.why : '데이터 없음');
        el.kbTermsNote.className = 'kmsg warn';
      }
    } else if (t) {
      el.kbTermsNote.hidden = false;
      el.kbTermsNote.textContent = pay === 'defer'
        ? 'KB 견적표 유예리스 시트 기준' + (rsF ? ' · 유예 IRR 6.20% · 제휴 0.44%+0.15%' : ' · 취득세·등록비 별도') + ' · 에이전트 0.3%' + ' · 인지세 포함' + (rsF && kb && kb.ok ? ' · 고객 금리(TR) ' + kb.rate.toFixed(2) + '%' : '')
        : 'KB 견적표 할부금융리스 시트 기준' + (rsF ? ' · IRR 6.20% · 제휴 0.44%+0.15%' : ' · 취득세·등록비 별도') + (pay === 'inst' ? ' · 인지세 포함' : '') + (rsF && kb && kb.ok ? ' · 고객 금리(TR) ' + kb.rate.toFixed(2) + '%' : '');
      el.kbTermsNote.className = 'kmsg';
    }

    // MBF rate block — 인피니트 정해진 금리 고정(수동 조정 불가)
    var mr = Math.round((S.rateMbf || 0) * 100) / 100;
    el.rateTxt.textContent = '연 ' + mr.toFixed(2) + '%';
    el.rateSrc.textContent = pay === 'inst' ? rateNoteFor(t, S) :
      (pay === 'op' ? (t && mbfOlRec(t, S)
        ? '판매왕 MBF 운용리스 실측 금리 (패키지·기간·km별 자동 적용)'
        : '판매왕 운용리스 실측 없음 — 1월 MBM 금리표 기준(참고)') :
        (pay === 'defer' ? (t && typeof t.msr === 'number'
          ? '1월 MBM 금리표 일반안심보장할부 60개월·선수30% 기준 + 기간·선수금 보정'
          : '1월 MBM 금리표 고정(60개월·선수금 30% 기준 + 기간·선수금 보정) · 안심보장 값 없음') :
          (pay === 'fl' ? '금융리스: 판매왕 데이터 없음 — 할부(IF) 금리 기준' :
            '1월 MBM 금리표 고정(60개월·선수금 30% 기준 + 기간·선수금 보정)')));
    if (el.freeBtn) {
      if (pay === 'inst') {
        var finfo = freeInterestFor(t);
        var needJump = finfo && (S.downPct || 0) < finfo.down;
        el.freeBtn.hidden = !needJump;
        if (needJump) el.freeBtn.textContent = '선수금 ' + finfo.down + '%로 맞추기';
      } else el.freeBtn.hidden = true;
    }

    // KB rate block text
    if (kb && kb.ok) {
      el.kbRateTxt.textContent = 'TR 연 ' + kb.rate.toFixed(2) + '% · IRR ' + kb.irr.toFixed(2) + '%';
    } else el.kbRateTxt.textContent = '—';
    el.kbRateSrc.textContent = pay === 'op'
      ? ((S.kbResidMode === 'kj' && kjRowFor(t)) ? 'KB 특별 고잔가 전용(26.12.01) IRR 6.20% + 기간가산(36 +0.2%p·48 +0.1%p) + 보증/선납 가산 → 고객 금리(TR) 자동 산출' : 'KB 견적표 운영기준 IRR 6.20% + 고잔가·보증/선납 가산 + S클래스 0.20% → 고객 금리(TR) 자동 산출')
      : (pay === 'defer' ? 'KB 유예리스 시트 · 유예 IRR 6.20% · 제휴 0.44% + 지정자 0.15%'
        : 'KB 할부금융리스 시트 · IRR 6.20% · 제휴 0.44% + 지정자 0.15%' + (pay === 'inst' ? ' · 인지세 포함' : ''));

    if (pay === 'op') {
      buildKbFeeGrid();
      if (t) renderKbLeasePanel(t);
      // MBF operating lease panel
      if (t) {
        el.mbfKmChips.innerHTML = MBF_KM.map(function (k) {
          return '<button type="button" data-mbfkm="' + k + '" class="' + (S.mbfKm === k ? 'on' : '') + '">' + (k === 10000 ? '1만km' : (k / 10000) + '만km') + '</button>';
        }).join('');
        el.mbfPkgChips.innerHTML = ['A', 'B', 'C'].map(function (k) {
          return '<button type="button" data-mbfpkg="' + k + '" class="' + (S.mbfPkg === k ? 'on' : '') + '">' + k + ' (CP ' + MBF_PKG[k] + '%)</button>';
        }).join('');
        var maxRp = mbfMaxResidPct(t, S.months, S.mbfKm);
        if (S.mbfResidManual && typeof S.mbfResidPct === 'number' && S.mbfResidPct > maxRp) {
          S.mbfResidPct = maxRp; save('mbfResidPct', S.mbfResidPct);
        } else if (S.mbfResidManual && typeof S.mbfResidPct === 'number' && S.mbfResidPct < 20) {
          S.mbfResidPct = 20; save('mbfResidPct', S.mbfResidPct);
        }
        var rp = mbfResidFor(S, t);
        el.mbfResidTxt.textContent = rp + '%';
        el.mbfResidRange.min = '20';
        el.mbfResidRange.max = String(maxRp);
        el.mbfResidRange.value = String(rp); setFill(el.mbfResidRange);
        el.mbfResidNote.textContent = '최대 ' + maxRp + '% · 할인 전 차량가 기준 · ' + (S.mbfKm / 10000) + '만km · 패키지 ' + S.mbfPkg + ' (CP ' + MBF_PKG[S.mbfPkg] + '%) · 잔가는 ' +
          (t && t.rv ? '12월 인피니트 MBF 운용리스 잔가표 자동 적용' + (t.rvfb ? ' (동일 플랫폼 트림 기준 추정)' : '') + ' · 협상 조건에 따라 조정 가능' : '기본값 · 협상 조건에 따라 조정하세요');
      }
      if (kb && kb.ok) {
        el.kbLeaseMsg.textContent = (rsF ? '적용IRR ' + kb.irr.toFixed(2) + '% · ' : '') + '리스피 ' + kb.leaseFeePct.toFixed(1) + '% (' + won(kb.feeParts.dealer) + '원) · 에이전트 ' +
          won(kb.feeParts.agent) + '원 · 판매처 ' + won(kb.feeParts.seller) + '원 · 최대 리스피 ' + kb.cmMaxPct.toFixed(2) + '%';
        el.kbLeaseMsg.className = 'kmsg';
      } else if (kb) {
        el.kbLeaseMsg.textContent = kb.why;
        el.kbLeaseMsg.className = 'kmsg warn';
      }
    }
  }

  function render() {
    var t = trimById(S.trimId);
    if (t) syncMbfRate();
    applyRateShow();

    // payment seg
    [el.paySeg, el.paySeg2].forEach(function (seg) {
      Array.prototype.forEach.call(seg.children, function (b) {
        b.classList.toggle('on', b.getAttribute('data-pay') === S.pay);
      });
    });
    Array.prototype.forEach.call(el.monthSeg.children, function (b) {
      b.classList.toggle('on', parseInt(b.getAttribute('data-m'), 10) === S.months);
    });

    // discount rows
    var dp = t ? carParts(t, S) : null;
    if (!t) {
      el.cashDesc.textContent = '차종을 선택하세요';
      el.cashAmt.textContent = '—';
      el.mbfDesc.textContent = '—';
      el.mbfAmt.textContent = '—';
      el.cashSw.classList.remove('on');
      el.mbfSw.classList.remove('on');
      el.cashSw.disabled = true;
      el.mbfSw.disabled = true;
    } else {
      if (t.cash) {
        el.cashDesc.textContent = (t.cash.p ? t.cash.p + '% · ' : '지원금 · ') + '1월 프로모션';
        el.cashAmt.textContent = '−' + won(dp.cash);
        el.cashAmt.className = 'amt num ' + (S.cashOn ? 'neg' : 'off');
        el.cashSw.disabled = false;
        el.cashSw.classList.toggle('on', S.cashOn);
      } else {
        el.cashDesc.textContent = '1월 공지 할인 없음 · 직접 입력';
        el.cashAmt.textContent = '—';
        el.cashAmt.className = 'amt num off';
        el.cashSw.disabled = true;
        el.cashSw.classList.remove('on');
      }
      if (t.mbf && t.mbf.amt) {
        el.mbfTag.textContent = t.mbf.label.replace(/\s*[\d.]+%/, '') || 'MBF';
        el.mbfDesc.textContent = t.mbf.label + (t.mbf.amt ? ' · ' + won(dp.mbf) + '원' : '') + ' (MBF 금융 이용 시 · KB 미적용)';
        el.mbfAmt.textContent = '−' + won(dp.mbf);
        el.mbfAmt.className = 'amt num ' + (S.mbfOn ? 'neg' : 'off');
        el.mbfSw.disabled = false;
        el.mbfSw.classList.toggle('on', S.mbfOn);
      } else if (t.mbf) {
        el.mbfTag.textContent = 'MBF';
        el.mbfDesc.textContent = /무이자/.test(t.mbf.label)
          ? t.mbf.label + (rateShown() ? ' · 무이자 조건(24개월·선수금 65~75%)을 채우면 0%' : '')
          : t.mbf.label + ' · 금액 미공지';
        el.mbfAmt.textContent = '—';
        el.mbfAmt.className = 'amt num off';
        el.mbfSw.disabled = true;
        el.mbfSw.classList.remove('on');
      } else {
        el.mbfTag.textContent = 'MBF';
        el.mbfDesc.textContent = '이 트림은 금융 할인 없음';
        el.mbfAmt.textContent = '—';
        el.mbfAmt.className = 'amt num off';
        el.mbfSw.disabled = true;
        el.mbfSw.classList.remove('on');
      }
    }

    // stock classification
    var stPct = stockPctOf(S);
    var stWon = (t && dp) ? dp.stockAmt : 0;
    if (el.stockPctTxt) el.stockPctTxt.textContent = pctText(stPct);
    if (el.stockWonTxt) el.stockWonTxt.textContent = (t && stWon > 0) ? '−' + won(stWon) + '원' : '';
    if (el.stockGrid) Array.prototype.forEach.call(el.stockGrid.children, function (b) {
      b.classList.toggle('on', b.getAttribute('data-stock') === (S.stock || 'normal'));
    });
    if (el.oldShowBtn) {
      el.oldShowBtn.classList.toggle('on', !!S.oldShow);
      el.oldShowBtn.innerHTML = '1달 경과 전시차 <span>+1% · ' + (S.oldShow ? '켬' : '끔') + '</span>';
    }

    // extra discount
    var exPct = t ? extraPctOf(t, S) : 0;
    var exWon = (t && dp) ? dp.extra : 0;
    el.extraPctTxt.textContent = pctText(exPct);
    el.extraWonTxt.textContent = (t && exWon > 0) ? '−' + won(exWon) + '원' : '';
    el.extraRange.value = String(exPct);
    setFill(el.extraRange);
    if (t) {
      var opts = chipsFor(t);
      el.extraChips.innerHTML = opts.map(function (o) {
        return '<button type="button" data-chip="' + o.id + '" class="' + (S.chips.indexOf(o.id) >= 0 ? 'on' : '') + '">' + o.label + '</button>';
      }).join('');
      el.extraChips.hidden = false;
    } else {
      el.extraChips.innerHTML = '';
      el.extraChips.hidden = true;
    }
    if (document.activeElement !== el.extraAmt) {
      el.extraAmt.value = t ? String(Math.round(exWon / 10000)) : '0';
    }

    // options
    var sumOpt = optSum(S);
    var allAuto = t ? autoOptsOf(t) : [];
    var autoList = t ? autoOptsFor(t, S) : [];
    var autoSum = t ? autoCostFor(t, S) : 0;
    var optTotal = sumOpt + autoSum;
    if (optTotal) {
      var optLabel = '+' + won(optTotal) + '원 반영';
      var cfgBits = [];
      autoList.forEach(function (o) { cfgBits.push((o.code || '필수옵션') + ' ' + man(Number(o.cost) || 0) + '만'); });
      if (S.extCost > 0) cfgBits.push('외장 ' + man(S.extCost) + '만');
      if (S.wheelCost > 0) cfgBits.push('휠 ' + man(S.wheelCost) + '만');
      if (S.seatCost > 0) cfgBits.push('시트 ' + man(S.seatCost) + '만');
      if (cfgBits.length) optLabel += ' (' + cfgBits.join(' · ') + ')';
      el.optTxt.textContent = optLabel;
    } else {
      el.optTxt.textContent = '없음';
    }
    el.optTxt.style.color = optTotal ? '' : 'var(--dim-2)';
    if (el.autoOptChips) {
      if (allAuto.length) {
        el.autoOptChips.hidden = false;
        el.autoOptChips.innerHTML = '<button type="button" data-autoopt="1" class="' + (S.autoOptsOff ? '' : 'on') + '" aria-pressed="' + (S.autoOptsOff ? 'false' : 'true') + '">' +
          allAuto.map(function (o) { return (o.code || o.label || '필수옵션'); }).join(' · ') + (S.autoOptsOff ? ' 미포함 (끔)' : ' 포함 · 자동') + '</button>';
      } else {
        el.autoOptChips.hidden = true;
        el.autoOptChips.innerHTML = '';
      }
    }
    if (el.autoOptNote) {
      if (allAuto.length) {
        el.autoOptNote.hidden = false;
        el.autoOptNote.textContent = S.autoOptsOff
          ? '필수옵션 미포함 기준 — ' + allAuto.map(function (o) { return (o.label || o.code) + ' +' + won(Number(o.cost) || 0) + '원 제외'; }).join(' · ')
          : '필수옵션 자동 포함 · ' + autoList.map(function (o) { return (o.label || o.code) + ' +' + won(Number(o.cost) || 0) + '원'; }).join(' · ');
      } else {
        el.autoOptNote.hidden = true;
      }
    }
    renderOpts();

    // tax / credit / registration
    var c = t ? calc(t, S) : null;
    if (c) {
      el.taxDesc.textContent = '차량가 ÷ 1.1(VAT 제외) ' + won(Math.floor(c.base)) + '원';
      el.taxAmt.textContent = won(c.tax) + '원';
    } else {
      el.taxDesc.textContent = '차량가 ÷ 1.1(VAT 제외) —';
      el.taxAmt.textContent = '—';
    }
    var isEV = isEvTax(t);
    var isPHEV = t && t.fuel === 'PHEV';
    if (!t) {
      el.creditDesc.textContent = '차종을 선택하세요';
      el.creditSw.classList.remove('on');
      el.creditSw.disabled = true;
      el.creditWrap.hidden = true;
    } else if (isEV) {
      /* 전기차는 자동 감면(min(취득세, EV_TAX_CREDIT_MAX)) — 스위치를 끄면 0 */
      var evOn = S.evCreditOff !== true;
      el.creditSw.disabled = false;
      el.creditSw.classList.toggle('on', evOn);
      el.creditWrap.hidden = !evOn && !(c && c.credit > 0);
      el.creditDesc.textContent = evOn
        ? ('전기차 취득세 자동 감면 ' + won(c ? c.credit : Math.min(c ? c.taxRaw : EV_TAX_CREDIT_MAX, EV_TAX_CREDIT_MAX)) + '원 — 취득세와 ' + man(EV_TAX_CREDIT_MAX) + '만원 중 작은 금액')
        : ('전기차 취득세 감면 꺼짐 — 스위치를 켜면 자동 ' + won(Math.min(c ? c.taxRaw : EV_TAX_CREDIT_MAX, EV_TAX_CREDIT_MAX)) + '원 적용');
      el.creditInput.value = String(Math.round(EV_TAX_CREDIT_MAX / 10000));
      el.creditInput.disabled = true;
    } else {
      el.creditSw.disabled = false;
      el.creditSw.classList.toggle('on', S.creditOn);
      el.creditWrap.hidden = !S.creditOn;
      if (isPHEV) el.creditDesc.textContent = '플러그인 하이브리드 — 감면액 직접 확인';
      else el.creditDesc.textContent = '해당 없음 — 필요 시 직접 입력';
      el.creditInput.value = String(S.creditMan);
      el.creditInput.disabled = !S.creditOn;
    }
    var opBond = S.pay === 'op';
    if (c) {
      var rule = (t && !opBond) ? bondRuleFor(S.region, t) : null;
      if (opBond) {
        el.bondDesc.textContent = c.bondNote;
      } else if (S.bondAuto === false) {
        el.bondDesc.textContent = S.region + ' · 매입률 직접 입력 ' + c.bondRate + '%' + (rule ? ' (자동 ' + rule.rate + '%)' : '');
      } else {
        el.bondDesc.textContent = c.bondNote;
      }
      el.bondAmt.textContent = won(c.bond) + '원';
      el.regAmt.textContent = won(c.reg) + '원';
    } else {
      el.bondDesc.textContent = opBond ? '운용리스 · 공채 매입 면제(부산 기준) — 0원' : ('차량가 기준 × 매입률 · ' + S.region);
      el.bondAmt.textContent = '—';
      el.regAmt.textContent = '—';
    }
    el.discTxt.textContent = opBond ? '—' : (S.bondDisc + '%');
    if (el.regionSel) { el.regionSel.disabled = opBond; el.regionSel.value = opBond ? '부산' : S.region; }
    if (el.bondRate) el.bondRate.disabled = opBond;
    if (el.discDown) el.discDown.disabled = opBond;
    if (el.discUp) el.discUp.disabled = opBond;
    el.regSw.classList.toggle('on', S.regInclude !== false);
    if (document.activeElement !== el.etcInput) el.etcInput.value = String(Math.round(S.etc || 0));
    if (document.activeElement !== el.bondRate) el.bondRate.value = opBond ? '0' : String(c ? c.bondRate : S.bondRate);

    // total
    if (c) {
      el.totalNum.textContent = won(c.total);
      var regShown = S.regInclude === false ? 0 : c.reg;
      var gCar = c.total ? (c.car / c.total) * 100 : 0;
      var gTax = c.total ? (c.tax / c.total) * 100 : 0;
      var gFee = c.total ? (regShown / c.total) * 100 : 0;
      el.gauge.children[0].style.width = gCar + '%';
      el.gauge.children[1].style.width = gTax + '%';
      el.gauge.children[2].style.width = gFee + '%';
      el.lgCar.textContent = won(c.car);
      el.lgTax.textContent = won(c.tax);
      el.lgFee.textContent = S.regInclude === false ? '별도' : won(c.reg);
      el.discSum.hidden = c.discount <= 0;
      el.discSumVal.textContent = '−' + won(c.discount) + '원';
      el.discSumPct.textContent = pctText(c.discountPct);
      if (el.totalBasis) {
        var cb = carParts(t, S);
        if (cb.mbf > 0) {
          el.totalBasis.hidden = false;
          el.totalBasis.innerHTML = '차량가에 <b>MBF 금융할인 ' + won(cb.mbf) + '원</b>이 들어 있습니다 · KB캐피탈 기준 차량가는 <b>' + won(cb.carKb) + '원</b>(MBF 할인 제외)';
        } else {
          el.totalBasis.hidden = false;
          el.totalBasis.textContent = '차량가 ' + won(cb.carKb) + '원 · MBF 금융할인 미적용 (MBF·KB 같은 기준)';
        }
      }
    } else {
      el.totalNum.textContent = '—';
      el.lgCar.textContent = '—'; el.lgTax.textContent = '—'; el.lgFee.textContent = '—';
      el.discSum.hidden = true;
      if (el.totalBasis) el.totalBasis.hidden = true;
      el.gauge.children[0].style.width = '100%';
      el.gauge.children[1].style.width = '0%';
      el.gauge.children[2].style.width = '0%';
    }

    // finance
    renderFinance(t);

    // bottom bar
    if (c) {
      el.barTotal.textContent = won(c.total) + '원';
      el.barTotal.className = 'num';
      el.copyBtn.disabled = false;
      el.copyBtn2.disabled = false;
      el.docBtn.disabled = false;
    } else {
      el.barTotal.textContent = '차종을 선택하세요';
      el.barTotal.className = 'num idle';
      el.copyBtn.disabled = true;
      el.copyBtn2.disabled = true;
      el.docBtn.disabled = true;
    }
  }

  /* ------- selection ------- */
  function syncMbfRate() {
    var t = trimById(S.trimId);
    if (!t) return;
    S.rateMbf = mbfRateFor(t, S);
    save('rateMbf', S.rateMbf);
  }

  function selectTrim(id, scroll) {
    var t = trimById(id);
    if (!t) return;
    S.trimId = id;
    save('trim', id);

    // defaults that follow the car
    S.chips = [];
    S.extraManual = 0;
    S.autoOptsOff = false; save('autoOptsOff', false);
    S.opts = [];
    /* 시트 — 새 트림에 같은 유료 시트가 있으면 유지, 없으면 기본으로 초기화 */
    var prevSeat = S.seatId, sopts = seatOptionsFor(t), keep = null, si;
    for (si = 0; si < sopts.length; si++) if (prevSeat && sopts[si].id === prevSeat) keep = sopts[si];
    if (keep && (keep.cost || 0) > 0) {
      S.seatId = keep.id;
      S.seatCost = keep.cost || 0;
      S.custSeat = keep.name || '';
    } else {
      S.seatId = sopts.length ? sopts[0].id : '';
      S.seatCost = 0;
      S.custSeat = '';
    }
    el.custSeat.value = S.custSeat;
    /* 외장·휠은 새 트림의 기본값으로 초기화 */
    S.extId = 'std'; S.extCost = 0; S.extName = ''; S.custColor = '';
    S.wheelId = 'std'; S.wheelCost = 0; S.wheelName = ''; S.custWheel = '';
    if (el.custColor) el.custColor.value = '';
    if (el.custWheel) el.custWheel.value = '';
    save('extId', S.extId); save('extCost', 0); save('extName', ''); save('custColor', '');
    save('wheelId', S.wheelId); save('wheelCost', 0); save('wheelName', ''); save('custWheel', '');
    S.kbResidManual = false; S.kbResidPct = null; save('kbResidManual', false); save('kbResidPct', null);
    if (S.kbResidMode === 'kj' && !kjRowFor(t)) { S.kbResidMode = 'normal'; save('kbResidMode', S.kbResidMode); }
    S.mbfResidManual = false; S.mbfResidPct = null; save('mbfResidManual', false); save('mbfResidPct', null);
    save('chips', S.chips);
    save('extra', S.extraManual);
    save('opts', S.opts);
    save('seatId', S.seatId);
    save('seatCost', S.seatCost);
    save('custSeat', S.custSeat);
    if (isEvTax(t)) { S.creditOn = true; S.creditMan = EV_TAX_CREDIT_MAX / 10000; S.evCreditOff = false; }
    else { S.creditOn = false; S.creditMan = 0; S.evCreditOff = false; }
    save('creditOn', S.creditOn);
    save('creditMan', S.creditMan);
    save('evCreditOff', S.evCreditOff);
    S.cashOn = !!(t.cash && t.cash.amt);
    if (S.pay !== 'cash' && t.mbf && t.mbf.amt) S.mbfOn = true;
    else S.mbfOn = false;
    save('cashOn', S.cashOn);
    save('mbfOn', S.mbfOn);

    S.bondAuto = true;   /* 트림이 바뀌면 공채 매입률을 새 차종 기준으로 다시 판정 */
    save('bondAuto', true);
    syncMbfRate();

    renderSelected();
    renderSeatChips();
    render();
    renderList();
    if (scroll) {
      /* 01 차량 선택 카드 + 바로 아래 02 색상 섹션이 한 화면에 이어지도록 */
      var target = document.querySelector('.sec-car');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ------- copy ------- */
  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2200);
  }

  function openSheet(autoCopy) {
    var txt = quoteText();
    if (!txt) return;
    el.quoteText.textContent = txt;
    el.copyStatus.textContent = '';
    el.sheet.hidden = false;
    el.quoteText.scrollTop = 0;
    if (autoCopy) doCopy();
  }
  function closeSheet() { el.sheet.hidden = true; }

  function doCopy() {
    var txt = quoteText();
    if (!txt) return;
    copyText(txt, function (ok) {
      el.copyStatus.textContent = ok ? '복사됨' : '길게 눌러 복사';
      el.copyStatus.style.color = ok ? '' : '#E8A0A0';
      if (ok) toast('복사했습니다');
    });
  }

  function copyText(txt, done) {
    var ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = txt;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.width = '1px';
      ta.style.height = '1px';
      ta.style.padding = '0';
      ta.style.border = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, txt.length); } catch (e) {}
      var ok = false;
      try { ok = document.execCommand && document.execCommand('copy'); } catch (e) { ok = false; }
      if (!ok) {
        // last resort: leave the visible text selected for a press-and-hold copy
        try {
          var r = document.createRange();
          r.selectNodeContents(el.quoteText);
          var sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
        } catch (e2) {}
      }
      done(!!ok);
    } catch (e) {
      done(false);
    } finally {
      if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    }
  }

  /* ------- events ------- */
  function bind() {
    if (el.myChips) {
      el.myChips.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-my]');
        if (!b) return;
        S.my = b.getAttribute('data-my');
        if (S.cls !== 'all') {
          var hasCls = DATA.some(function (e) {
            return (S.my === 'all' || e.my === S.my) && e.cls === S.cls;
          });
          if (!hasCls) S.cls = 'all';
        }
        renderChips();
        renderList();
      });
    }

    el.clsChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-cls]');
      if (!b) return;
      S.cls = b.getAttribute('data-cls');
      try { sessionStorage.setItem('bqc_cls', S.cls); } catch (e) {}
      renderChips();
      renderList();
    });

    el.q.addEventListener('input', function () {
      S.q = el.q.value || '';
      renderList();
    });

    el.trimList.addEventListener('click', function (ev) {
      var b = ev.target.closest('button.trim');
      if (!b) return;
      selectTrim(b.getAttribute('data-id'), true);
    });

    el.changeBtn.addEventListener('click', function () {
      el.pickBody.hidden = false;
      el.changeBtn.hidden = true;
      el.trimList.scrollTop = 0;
      el.q.focus();
    });

    [el.paySeg, el.paySeg2].forEach(function (seg) {
      seg.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-pay]');
        if (!b) return;
        S.pay = b.getAttribute('data-pay');
        var t = trimById(S.trimId);
        S.mbfOn = !!(t && t.mbf && t.mbf.amt && S.pay !== 'cash');
        save('pay', S.pay);
        save('mbfOn', S.mbfOn);
        syncMbfRate();
        render();
      });
    });

    el.cashSw.addEventListener('click', function () {
      if (el.cashSw.disabled) return;
      S.cashOn = !S.cashOn;
      save('cashOn', S.cashOn);
      render();
    });
    el.mbfSw.addEventListener('click', function () {
      if (el.mbfSw.disabled) return;
      S.mbfOn = !S.mbfOn;
      save('mbfOn', S.mbfOn);
      render();
    });

    el.extraChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-chip]');
      if (!b) return;
      var id = b.getAttribute('data-chip');
      var ix = S.chips.indexOf(id);
      if (ix >= 0) {
        S.chips.splice(ix, 1);
      } else {
        // 상호 배타 규칙: Conquest <-> 재구매/트레이드인, S->S 트레이드인 <-> 일반 트레이드인, 협약/임직원/CEO 택1
        var drop = [];
        if (id === 'conq') drop = ['s_ret', 'rep', 'trd', 's_trd', 'tradeup'];
        else if (id === 'tradeup') { drop = ['conq']; }
        else if (id === 's_ret' || id === 'rep' || id === 'trd' || id === 's_trd') {
          drop = ['conq'];
          if (id === 's_trd') drop.push('trd');
          if (id === 'trd') drop.push('s_trd');
        } else if (id === 'gov' || id === 'mou_emp' || id === 'mou_ceo') {
          drop = ['gov', 'mou_emp', 'mou_ceo'].filter(function (x) { return x !== id; });
        }
        if (drop.length) S.chips = S.chips.filter(function (x) { return drop.indexOf(x) < 0; });
        S.chips.push(id);
      }
      if (extraPctOf(trimById(S.trimId), S) >= 35) {
        S.extraManual = Math.max(0, 35 - chipsSum() - stockPctOf(S));
      }
      save('chips', S.chips);
      save('extra', S.extraManual);
      render();
    });

    el.extraRange.addEventListener('input', function () {
      var t = trimById(S.trimId);
      var v = parseFloat(el.extraRange.value) || 0;
      var sum = chipsSum() + stockPctOf(S);
      if (v < sum) {
        S.chips = [];
        save('chips', S.chips);
        sum = stockPctOf(S);
      }
      S.extraManual = round1(Math.max(0, v - sum));
      save('extra', S.extraManual);
      render();
    });

    el.extraAmt.addEventListener('input', function () {
      var t = trimById(S.trimId);
      if (!t) return;
      var manwon = parseFloat(el.extraAmt.value) || 0;
      var pct = (manwon * 10000) / t.rrp * 100;
      var sum = chipsSum() + stockPctOf(S);
      if (pct < sum) { S.chips = []; save('chips', S.chips); sum = stockPctOf(S); }
      S.extraManual = round1(Math.max(0, pct - sum));
      save('extra', S.extraManual);
      el.extraPctTxt.textContent = pctText(extraPctOf(t, S));
      el.extraWonTxt.textContent = '−' + won(Math.round(t.rrp * extraPctOf(t, S) / 100)) + '원';
      el.extraRange.value = String(extraPctOf(t, S));
      setFill(el.extraRange);
      render();
      el.extraAmt.value = String(Math.round(manwon));
    });

    el.creditSw.addEventListener('click', function () {
      if (el.creditSw.disabled) return;
      var tt = trimById(S.trimId);
      if (isEvTax(tt)) {
        S.evCreditOff = S.evCreditOff === true ? false : true;
        S.creditOn = !S.evCreditOff;
        save('evCreditOff', S.evCreditOff);
        save('creditOn', S.creditOn);
      } else {
        S.creditOn = !S.creditOn;
        save('creditOn', S.creditOn);
      }
      render();
    });
    if (el.autoOptChips) el.autoOptChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-autoopt]');
      if (!b) return;
      S.autoOptsOff = !S.autoOptsOff;
      save('autoOptsOff', S.autoOptsOff);
      render();
    });
    el.creditInput.addEventListener('input', function () {
      var v = parseFloat(el.creditInput.value);
      S.creditMan = isNaN(v) ? 0 : Math.max(0, v);
      save('creditMan', S.creditMan);
      render();
    });

    el.downRange.addEventListener('input', function () {
      S.downPct = parseFloat(el.downRange.value) || 0;
      save('down', S.downPct);
      syncMbfRate();
      render();
    });
    if (el.downAmtInput) {
      el.downAmtInput.addEventListener('input', function () {
        var f = formatManInput(el.downAmtInput.value);
        if (f !== el.downAmtInput.value) el.downAmtInput.value = f;
        applyDownAmount(parseManInput(f));
      });
      el.downAmtInput.addEventListener('focus', function () {
        setTimeout(function () { try { el.downAmtInput.select(); } catch (e) {} }, 0);
      });
      el.downAmtInput.addEventListener('blur', function () { render(); });
    }
    if (el.downQuickChips) el.downQuickChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-downman]');
      if (!b) return;
      var v = b.getAttribute('data-downman');
      if (v === 'reset') {
        S.downPct = 0;
        save('down', S.downPct);
        syncMbfRate();
        render();
        toast((S.pay === 'op' ? '보증금' : '선수금') + ' 0%로 초기화했습니다');
        return;
      }
      applyDownAmount(parseFloat(v) || 0);
    });
    if (el.downTaxSw) el.downTaxSw.addEventListener('click', function () {
      if (el.downTaxSw.disabled) return;
      S.downTaxIncl = !S.downTaxIncl;
      save('downTaxIncl', S.downTaxIncl);
      render();
    });
    if (el.downTaxLbl) el.downTaxLbl.addEventListener('click', function () {
      if (el.downTaxSw && !el.downTaxSw.disabled) el.downTaxSw.click();
    });
    if (el.freeBtn) {
      el.freeBtn.addEventListener('click', function () {
        var t = trimById(S.trimId);
        var fi = freeInterestFor(t);
        if (!fi) return;
        S.downPct = fi.down;
        if (fi.terms.indexOf(S.months) < 0) S.months = fi.terms[0];
        save('down', S.downPct);
        save('months', S.months);
        syncMbfRate();
        render();
        toast('선수금 ' + fmtPct(S.downPct) + '% · ' + S.months + '개월로 맞췄습니다');
      });
    }
    el.monthSeg.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-m]');
      if (!b) return;
      S.months = parseInt(b.getAttribute('data-m'), 10);
      save('months', S.months);
      S.kbResidManual = false; save('kbResidManual', false);
      S.mbfResidManual = false; save('mbfResidManual', false);
      syncMbfRate();
      render();
    });
    /* MBF 금리는 인피니트 정해진 값으로 고정 — 수동 조정 UI 없음 */

    /* ---- 재고 구분 · 1달 경과 전시차 ---- */
    if (el.stockGrid) el.stockGrid.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-stock]');
      if (!b) return;
      S.stock = b.getAttribute('data-stock') || 'normal';
      save('stock', S.stock);
      render();
    });
    if (el.oldShowBtn) el.oldShowBtn.addEventListener('click', function () {
      S.oldShow = !S.oldShow;
      save('oldShow', S.oldShow);
      render();
    });

    /* ---- 유예금 ---- */
    if (el.balloonRange) el.balloonRange.addEventListener('input', function () {
      S.balloonPct = parseFloat(el.balloonRange.value) || 0;
      save('balloon', S.balloonPct);
      render();
    });

    /* ---- MBF 운용리스 조건 ---- */
    if (el.mbfKmChips) el.mbfKmChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-mbfkm]');
      if (!b) return;
      S.mbfKm = parseInt(b.getAttribute('data-mbfkm'), 10);
      save('mbfKm', S.mbfKm);
      S.mbfResidManual = false; save('mbfResidManual', false);
      render();
    });
    if (el.mbfPkgChips) el.mbfPkgChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-mbfpkg]');
      if (!b) return;
      S.mbfPkg = b.getAttribute('data-mbfpkg') || 'B';
      save('mbfPkg', S.mbfPkg);
      render();
    });
    if (el.mbfResidRange) el.mbfResidRange.addEventListener('input', function () {
      var t = trimById(S.trimId);
      var maxRp = mbfMaxResidPct(t, S.months, S.mbfKm);
      var v = parseFloat(el.mbfResidRange.value) || 0;
      S.mbfResidPct = Math.min(v, maxRp);
      S.mbfResidManual = true;
      save('mbfResidPct', S.mbfResidPct);
      save('mbfResidManual', true);
      render();
    });

    /* ---- KB 운용리스 조건 ---- */
    if (el.kbKmChips) el.kbKmChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-kbkm]');
      if (!b) return;
      S.kbKm = parseInt(b.getAttribute('data-kbkm'), 10);
      save('kbKm', S.kbKm);
      S.kbResidManual = false; save('kbResidManual', false);
      render();
    });
    if (el.kbResidModeChips) el.kbResidModeChips.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-kbmode]');
      if (!b) return;
      var mode = b.getAttribute('data-kbmode') || 'normal';
      var tt = trimById(S.trimId);
      if (mode === 'kj' && !kjRowFor(tt)) return;
      var wasKj = S.kbResidMode === 'kj';
      S.kbResidMode = mode;
      if (mode === 'kj') {
        if (!wasKj) S.kbKjPrevFee = (typeof S.kbLeaseFee === 'number') ? S.kbLeaseFee : 0;
        if (S.kbLeaseFee !== 1 && S.kbLeaseFee !== 3) {
          S.kbLeaseFee = 1.0; /* 전용 프로그램 기본 리스피 1.0% (1.0% 또는 3.0%) */
          save('kbLeaseFee', S.kbLeaseFee);
        }
      } else if (wasKj && typeof S.kbKjPrevFee === 'number') {
        S.kbLeaseFee = S.kbKjPrevFee;
        save('kbLeaseFee', S.kbLeaseFee);
      }
      save('kbResidMode', S.kbResidMode);
      S.kbResidManual = false; save('kbResidManual', false);
      render();
    });
    if (el.kbResidInput) el.kbResidInput.addEventListener('input', function () {
      var v = parseFloat(el.kbResidInput.value);
      if (isNaN(v)) return;
      S.kbResidPct = Math.max(0, Math.min(90, v));
      S.kbResidManual = true;
      save('kbResidPct', S.kbResidPct);
      save('kbResidManual', true);
      render();
    });
    if (el.kbPrepayInput) el.kbPrepayInput.addEventListener('input', function () {
      var v = parseFloat(el.kbPrepayInput.value);
      S.kbPrepayPct = isNaN(v) ? 0 : Math.max(0, Math.min(90, v));
      save('kbPrepayPct', S.kbPrepayPct);
      render();
    });
    if (el.kbPrepayAmtInput) {
      el.kbPrepayAmtInput.addEventListener('input', function () {
        var f = formatManInput(el.kbPrepayAmtInput.value);
        if (f !== el.kbPrepayAmtInput.value) el.kbPrepayAmtInput.value = f;
        applyKbPrepayAmount(parseManInput(f));
      });
      el.kbPrepayAmtInput.addEventListener('focus', function () {
        setTimeout(function () { try { el.kbPrepayAmtInput.select(); } catch (e) {} }, 0);
      });
      el.kbPrepayAmtInput.addEventListener('blur', function () { render(); });
    }
    if (el.kbFeeInput) el.kbFeeInput.addEventListener('input', function () {
      var v = parseFloat(el.kbFeeInput.value);
      S.kbLeaseFee = isNaN(v) ? 0 : Math.max(0, Math.min(12, Math.round(v * 10) / 10));
      save('kbLeaseFee', S.kbLeaseFee);
      render();
    });
    if (el.kbFeeGrid) el.kbFeeGrid.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-kbfee]');
      if (!b) return;
      applyKbFee(b.getAttribute('data-kbfee'));
    });
    if (el.kbFeeQuick) el.kbFeeQuick.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-kbfee]');
      if (!b) return;
      applyKbFee(b.getAttribute('data-kbfee'));
    });
    if (el.kbFeeToggle) el.kbFeeToggle.addEventListener('click', function () {
      if (!el.kbFeeGrid) return;
      var open = el.kbFeeGrid.hidden;
      el.kbFeeGrid.hidden = !open;
      el.kbFeeToggle.textContent = open ? '0.1% 단위 접기' : '0.1% 단위 전체 보기';
    });

    el.copyBtn.addEventListener('click', function () {
      var txt = quoteText();
      if (!txt) return;
      var opened = false;
      var fail = function () { if (!opened) { opened = true; openSheet(false); el.copyStatus.textContent = '길게 눌러 복사'; el.copyStatus.style.color = '#E8A0A0'; } };
      copyText(txt, function (ok) { if (ok) toast('복사했습니다'); else fail(); });
    });
    el.copyBtn2.addEventListener('click', function () { openSheet(true); });
    el.copyAgain.addEventListener('click', doCopy);
    el.sheet.addEventListener('click', function (ev) {
      if (ev.target.hasAttribute('data-close')) closeSheet();
    });

    /* ---- 고객 · 옵션 · 등록비 ---- */
    el.custName.addEventListener('input', function () {
      S.custName = el.custName.value || '';
      save('custName', S.custName);
    });
    el.custColor.addEventListener('input', function () {
      S.custColor = el.custColor.value || '';
      save('custColor', S.custColor);
      renderSeatChips();
    });
    if (el.custWheel) el.custWheel.addEventListener('input', function () {
      S.custWheel = el.custWheel.value || '';
      save('custWheel', S.custWheel);
      renderSeatChips();
    });
    if (el.extChips) el.extChips.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-ext]');
      if (!btn) return;
      var t = trimById(S.trimId);
      if (!t) return;
      var list = extOptionsFor(t), id = btn.getAttribute('data-ext'), found = null;
      for (var k = 0; k < list.length; k++) if (list[k].id === id) found = list[k];
      if (!found) return;
      if (S.extId === id && (found.cost || 0) > 0) {
        found = list[0];
      }
      S.extId = found.id;
      S.extCost = found.cost || 0;
      S.extName = found.id === 'std' ? '' : (found.name || found.label || '');
      S.custColor = found.id === 'std' ? '' : (found.name || found.label || '');
      el.custColor.value = S.custColor;
      save('extId', S.extId); save('extCost', S.extCost); save('extName', S.extName); save('custColor', S.custColor);
      renderSeatChips();
      render();
      if (S.extCost > 0) toast('외장 +' + man(S.extCost) + '만원을 차량가에 더했습니다');
    });
    if (el.wheelChips) el.wheelChips.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-wheel]');
      if (!btn) return;
      var t = trimById(S.trimId);
      if (!t) return;
      var list = wheelOptionsFor(t), id = btn.getAttribute('data-wheel'), found = null;
      for (var k = 0; k < list.length; k++) if (list[k].id === id) found = list[k];
      if (!found) return;
      if (S.wheelId === id && (found.cost || 0) > 0) {
        found = list[0];
      }
      S.wheelId = found.id;
      S.wheelCost = found.cost || 0;
      S.wheelName = found.id === 'std' ? '' : (found.name || found.label || '');
      S.custWheel = found.id === 'std' ? '' : (found.name || found.label || '');
      if (el.custWheel) el.custWheel.value = S.custWheel;
      save('wheelId', S.wheelId); save('wheelCost', S.wheelCost); save('wheelName', S.wheelName); save('custWheel', S.custWheel);
      renderSeatChips();
      render();
      if (S.wheelCost > 0) toast('휠 +' + man(S.wheelCost) + '만원을 차량가에 더했습니다');
    });
    el.custSeat.addEventListener('input', function () {
      S.custSeat = el.custSeat.value || '';
      save('custSeat', S.custSeat);
      /* 직접 입력한 시트명이 유료 시트 코드(105A · 204/205 · PK2 …)와 맞으면 금액을 자동 적용 */
      var t = trimById(S.trimId);
      if (!t) return;
      var opts = seatOptionsFor(t), hit = matchSeatByText(t, S.custSeat);
      if (!S.custSeat.trim()) {
        S.seatId = opts.length ? opts[0].id : '';
        S.seatCost = 0;
        save('seatId', S.seatId);
        save('seatCost', 0);
        renderSeatChips();
        render();
        return;
      }
      if (hit && S.seatId !== hit.id) {
        S.seatId = hit.id;
        S.seatCost = hit.cost || 0;
        save('seatId', S.seatId);
        save('seatCost', S.seatCost);
        renderSeatChips();
        render();
      }
    });
    if (el.seatChips) {
      el.seatChips.addEventListener('click', function (ev) {
        var btn = ev.target.closest('button[data-seat]');
        if (!btn) return;
        var t = trimById(S.trimId);
        if (!t) return;
        var opts = seatOptionsFor(t), sid = btn.getAttribute('data-seat'), found = null;
        for (var k = 0; k < opts.length; k++) if (opts[k].id === sid) found = opts[k];
        if (!found) return;
        if (S.seatId === sid && (found.cost || 0) > 0) {
          /* 같은 유료 시트를 다시 누르면 기본 시트로 되돌린다 */
          var base = opts[0];
          S.seatId = base.id;
          S.seatCost = 0;
          S.custSeat = base.name || '';
        } else {
          S.seatId = found.id;
          S.seatCost = found.cost || 0;
          S.custSeat = found.name || '';
        }
        el.custSeat.value = S.custSeat;
        save('seatId', S.seatId);
        save('seatCost', S.seatCost);
        save('custSeat', S.custSeat);
        renderSeatChips();
        render();
        if (S.seatCost > 0) toast('시트 +' + man(S.seatCost) + '만원을 차량가에 더했습니다');
      });
    }

    el.optAdd.addEventListener('click', function () {
      S.opts = (S.opts || []).concat([{ n: '', a: 0 }]);
      save('opts', S.opts);
      renderOpts(true);
      render();
      var rows = el.optList.querySelectorAll('.optrow');
      var last = rows[rows.length - 1];
      if (last) last.querySelector('input.n').focus();
    });
    el.optList.addEventListener('input', function (ev) {
      var row = ev.target.closest('.optrow');
      if (!row) return;
      var ix = parseInt(row.getAttribute('data-i'), 10);
      if (!S.opts[ix]) return;
      if (ev.target.classList.contains('n')) S.opts[ix].n = ev.target.value || '';
      else if (ev.target.classList.contains('a')) S.opts[ix].a = Math.max(0, parseFloat(ev.target.value) || 0);
      save('opts', S.opts);
      render();
    });
    el.optList.addEventListener('click', function (ev) {
      var x = ev.target.closest('button.x');
      if (!x) return;
      var row = x.closest('.optrow');
      var ix = parseInt(row.getAttribute('data-i'), 10);
      S.opts.splice(ix, 1);
      save('opts', S.opts);
      renderOpts(true);
      render();
    });

    el.regionSel.addEventListener('change', function () {
      S.region = el.regionSel.value;
      S.bondAuto = true;          /* 지역을 바꾸면 차종 기준 자동 판정으로 돌아간다 */
      save('region', S.region);
      save('bondAuto', S.bondAuto);
      render();
    });
    el.bondRate.addEventListener('input', function () {
      var v = parseFloat(el.bondRate.value);
      S.bondRate = isNaN(v) ? 0 : Math.max(0, Math.min(20, v));
      S.bondAuto = false;         /* 직접 입력하면 그 값이 우선 */
      save('bondRate', S.bondRate);
      save('bondAuto', false);
      render();
    });
    function bumpDisc(d) {
      S.bondDisc = Math.max(0, Math.min(30, Math.round((S.bondDisc + d) * 10) / 10));
      save('bondDisc', S.bondDisc);
      render();
    }
    el.discDown.addEventListener('click', function () { bumpDisc(-1); });
    el.discUp.addEventListener('click', function () { bumpDisc(1); });
    el.etcInput.addEventListener('input', function () {
      var v = parseFloat(el.etcInput.value);
      S.etc = isNaN(v) ? 0 : Math.max(0, v);
      save('etc', S.etc);
      render();
    });
    el.regSw.addEventListener('click', function () {
      S.regInclude = S.regInclude === false;
      save('regInclude', S.regInclude);
      render();
    });
    el.rateShowSw.addEventListener('click', function () {
      S.showRate = !rateShown();
      save('showRate', S.showRate);
      applyRateShow();
      render();
    });

    /* ---- 견적서 (MBF · KB캐피탈 단독 / 현금) ---- */
    el.docBtn.addEventListener('click', openDoc);
    el.qsheet.addEventListener('click', function (ev) {
      var tg = ev.target;
      if (tg && tg.hasAttribute && tg.hasAttribute('data-close')) closeDoc();
      var pv = tg && tg.getAttribute ? tg.getAttribute('data-docprov') : null;
      if (pv) setDocProv(pv);
    });
    el.docCopy.addEventListener('click', function () {
      var m = docModelCache || quoteModel(docProv);
      if (!m) return;
      copyText(docText(m, docProvNow()), function (ok) {
        el.docStatus.textContent = ok ? '복사됨' : '길게 눌러 복사';
        el.docStatus.style.color = ok ? '' : '#E8A0A0';
        if (ok) toast('견적서를 복사했습니다');
      });
    });
    [['docSaveMbf', 'mbf'], ['docSaveKb', 'kb'], ['docSaveCash', 'cash']].forEach(function (pair) {
      var btn = el[pair[0]];
      if (!btn) return;
      btn.addEventListener('click', function (ev) {
        ev.preventDefault();
        saveDocImage(pair[1], btn);
      });
    });
  }

  function chipsSum() {
    var t = trimById(S.trimId);
    if (!t) return 0;
    var sum = 0;
    var opts = chipsFor(t);
    for (var k = 0; k < opts.length; k++) if (S.chips.indexOf(opts[k].id) >= 0) sum += opts[k].pct;
    return sum;
  }

  /* ------- premium options ------- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  }
  function renderOpts(force) {
    var list = S.opts || [];
    if (!force && el.optList.getAttribute('data-n') === String(list.length)) return;
    var html = [];
    list.forEach(function (o, i) {
      html.push('<div class="optrow" data-i="' + i + '">' +
        '<input class="n" type="text" value="' + esc(o.n || '') + '" placeholder="옵션명 (예: 메모리 시트)" autocomplete="off">' +
        '<input class="a num" type="number" inputmode="numeric" min="0" step="10000" value="' + (o.a ? Math.round(o.a) : '') + '" placeholder="0">' +
        '<span class="u">원</span>' +
        '<button class="x" type="button" aria-label="옵션 삭제">✕</button></div>');
    });
    el.optList.innerHTML = html.join('');
    el.optList.setAttribute('data-n', String(list.length));
  }

  /* ================= 고객 견적서 (MBF · KB 단독 / 현금 · KB 노란 테두리 표 형식) ================= */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function kindLabel() {
    if (S.pay === 'cash') return { t: '현금 견적서', s: '현금 결제 · 등록비 포함 기준' };
    if (S.pay === 'inst') return { t: '할부 견적서', s: 'MBF · KB캐피탈 할부 비교' };
    if (S.pay === 'defer') return { t: '유예할부 견적서', s: 'MBF · KB캐피탈 유예할부 비교' };
    if (S.pay === 'op') return { t: '운용리스 견적서', s: 'MBF · KB캐피탈 운용리스 비교' };
    return { t: '금융리스 견적서', s: 'MBF · KB캐피탈 금융리스 비교' };
  }
  var SHOP_PHONE = '010-8792-1080';
  var SHOP_LINE = 'HS효성더클래스 분당 정자';
  var PAY_NAME = { inst: '할부', defer: '유예할부', fl: '금융리스', op: '운용리스' };

  function quoteModel(prov) {
    var t = trimById(S.trimId);
    if (!t) return null;
    var c = calc(t, S);
    var parts = carParts(t, S);
    var d = new Date();
    var pe = promoEnd();
    var kl = kindLabel();
    var rs = rateShown();

    /* ① 차량 · 할인 내역 */
    var optRows = [];
    if (S.seatCost > 0) optRows.push({ l: '유료시트 · ' + ((S.custSeat || '').trim() || '유료 시트'), amt: Math.round(S.seatCost) });
    autoOptsFor(t, S).forEach(function (o) {
      optRows.push({ l: '필수옵션 · ' + (o.label || o.code), amt: Math.round(Number(o.cost) || 0) });
    });
    if (S.extCost > 0) optRows.push({ l: '유료 외장 · ' + ((S.custColor || '').trim() || S.extName || '유료 외장'), amt: Math.round(S.extCost) });
    if (S.wheelCost > 0) optRows.push({ l: '유료 휠 · ' + ((S.custWheel || '').trim() || S.wheelName || '유료 휠'), amt: Math.round(S.wheelCost) });
    optionRows().forEach(function (o) {
      optRows.push({ l: '추가 옵션 · ' + (o.n || '옵션'), amt: Math.round(o.a || 0) });
    });
    var discRows = [];
    if (c.cash > 0) discRows.push({ l: '현금 할인' + (t.cash && t.cash.p ? ' ' + t.cash.p + '%' : '') + ' (부가세 별도)', amt: c.cash, kind: 'cash' });
    if (c.mbf > 0) discRows.push({ l: '금융 할인 · ' + (t.mbf && t.mbf.label ? t.mbf.label : 'MBF') + ' (부가세 별도)', amt: c.mbf, kind: 'mbf' });
    if (c.stockAmt > 0) discRows.push({ l: '재고 구분 할인 · ' + stockLabelOf(S) + (c.stockPct ? ' +' + pctText(c.stockPct) : '') + ' (부가세 별도)', amt: c.stockAmt, kind: 'extra' });
    if (c.extra - c.stockAmt > 0) discRows.push({ l: '추가 할인' + ((c.extraPct - c.stockPct) > 0 ? ' ' + pctText(round1(c.extraPct - c.stockPct)) : '') + ' (부가세 별도)', amt: c.extra - c.stockAmt, kind: 'extra' });
    var discRowsKb = discRows.filter(function (r) { return r.kind !== 'mbf'; });
    discRows.forEach(function (r) { delete r.kind; });
    discRowsKb.forEach(function (r) { delete r.kind; });

    /* ② 세금 · 부대비용 — 운용리스(op)는 공채 매입 면제(부산 기준) 0원이라 공채 줄을 넣지 않는다 */
    var taxRows = S.pay === 'op' ? [
      { l: '취득세 7%', amt: c.tax },
      { l: '부대비용', amt: c.etc }
    ] : [
      { l: '취득세 7%', amt: c.tax },
      { l: '공채 할인 매도 · ' + S.region, amt: c.bondLoss },
      { l: '부대비용', amt: c.etc }
    ];
    var taxNote = (c.credit ? '친환경 감면 ' + won(c.credit) + '원 반영' : '');
    if (S.regInclude === false) taxNote += (taxNote ? ' · ' : '') + '등록비는 차량가와 별도';

    /* ③ 금융 · 월 납입 조건 (기존 2열 비교표 호환) */
    var fin = [];
    var finTable = null;
    var mbf = null, kbx = null, kbOk = false, kbWhy = '';
    if (S.pay !== 'cash') {
      mbf = calcMbfFin(t, S, S.pay);
      kbx = S.pay === 'op' ? calcKbLease(t, S) : (S.pay === 'defer' ? calcKbDefer(t, S) : calcKbLoan(t, S, S.pay));
      kbOk = !!(kbx && kbx.ok);
      kbWhy = kbOk ? '' : ((kbx && kbx.why) || '조건 확인 필요');
      var pName = PAY_NAME[S.pay] || '';
      var cols = ['MBF ' + pName, 'KB캐피탈 ' + pName];
      var frows = [];
      var mRate = rs ? (mbf.rate < 0.005 ? '무이자 0.00%' : '연 ' + mbf.rate.toFixed(2) + '%') : '—';
      var kRate = rs ? (kbOk ? '연 ' + kbx.rate.toFixed(2) + '%' : '—') : '—';
      var downStr = fmtPct(S.downPct) + '% (' + won(mbf.down) + '원)';
      var kbDownStr = kbOk ? fmtPct(S.downPct) + '% (' + won(kbx.down) + '원)' : '—';
      var mMonthly = won(Math.round(mbf.monthly)) + '원';
      var kMonthly = kbOk ? won(Math.round(kbx.monthly)) + '원' : '—';
      if (S.pay === 'inst') {
        frows.push({ label: '기간', v: [S.months + '개월', S.months + '개월'] });
        frows.push({ label: '선수금', v: [downStr, kbDownStr] });
        frows.push({ label: '금리', v: [mRate, kRate] });
        fin.push({ k: 'MBF 할부', t: S.months + '개월 · 선수금 ' + fmtPct(S.downPct) + '%(' + won(mbf.down) + '원)' + (rs ? ' · ' + (mbf.rate < 0.005 ? '무이자 0.00%' : '연 ' + mbf.rate.toFixed(2) + '%') : '') + ' → 월 ' + won(Math.round(mbf.monthly)) + '원' });
        if (kbOk) fin.push({ k: 'KB캐피탈 할부', t: S.months + '개월 · 선수금 ' + fmtPct(S.downPct) + '%' + (rs ? ' · 연 ' + kbx.rate.toFixed(2) + '%' : '') + ' → 월 ' + won(Math.round(kbx.monthly)) + '원' });
        else fin.push({ k: 'KB캐피탈 할부', t: '조건 확인 필요 — ' + kbWhy });
        fin.push({ k: '총 납입액', t: 'MBF ' + won(Math.round(mbf.payTotal)) + '원 / KB ' + (kbOk ? won(Math.round(kbx.payTotal)) + '원' : '—') + ' (취급수수료 별도 · 심사 결과에 따라 달라짐)' });
        finTable = { cols: cols, rows: frows, monthly: { label: '월 납입금', v: [mMonthly, kMonthly] },
          note: '총 납입액 MBF ' + won(Math.round(mbf.payTotal)) + '원 / KB ' + (kbOk ? won(Math.round(kbx.payTotal)) + '원' : '—') + ' · 취급수수료 별도 · 심사 결과에 따라 달라짐' };
      } else if (S.pay === 'defer') {
        frows.push({ label: '기간', v: [S.months + '개월', S.months + '개월'] });
        frows.push({ label: '선수금', v: [downStr, kbDownStr] });
        frows.push({ label: '잔가 (유예금)', v: [S.balloonPct + '% (' + won(mbf.balloon) + '원)', kbOk ? S.balloonPct + '% (' + won(kbx.balloon) + '원)' : '—'] });
        frows.push({ label: '금리', v: [rs ? '연 ' + mbf.rate.toFixed(2) + '%' : '—', kRate] });
        fin.push({ k: 'MBF 유예할부', t: S.months + '개월 · 선수금 ' + fmtPct(S.downPct) + '%(' + won(mbf.down) + '원) · 유예금 ' + S.balloonPct + '%(' + won(mbf.balloon) + '원)' + (rs ? ' · 연 ' + mbf.rate.toFixed(2) + '%' : '') + ' → 월 ' + won(Math.round(mbf.monthly)) + '원' });
        if (kbOk) fin.push({ k: 'KB캐피탈 유예할부', t: S.months + '개월 · 유예금 ' + won(kbx.balloon) + '원' + (rs ? ' · 연 ' + kbx.rate.toFixed(2) + '%' : '') + ' → 월 ' + won(Math.round(kbx.monthly)) + '원' });
        else fin.push({ k: 'KB캐피탈 유예할부', t: '조건 확인 필요 — ' + kbWhy });
        fin.push({ k: '만기 유예금', t: 'MBF ' + won(mbf.balloon) + '원 / KB ' + (kbOk ? won(kbx.balloon) + '원' : '—') + ' (만기 일시상환)' });
        finTable = { cols: cols, rows: frows, monthly: { label: '월 납입금', v: [mMonthly, kMonthly] },
          note: '만기 유예금 MBF ' + won(mbf.balloon) + '원 / KB ' + (kbOk ? won(kbx.balloon) + '원' : '—') + ' (만기 일시상환) · 심사 결과에 따라 달라짐' };
      } else if (S.pay === 'fl') {
        frows.push({ label: '기간', v: [S.months + '개월', S.months + '개월'] });
        frows.push({ label: '선수금', v: [downStr, kbDownStr] });
        frows.push({ label: '금리', v: [rs ? '연 ' + mbf.rate.toFixed(2) + '%' : '—', kRate] });
        fin.push({ k: 'MBF 금융리스', t: S.months + '개월 · 선수금 ' + fmtPct(S.downPct) + '%(' + won(mbf.down) + '원)' + (rs ? ' · 연 ' + mbf.rate.toFixed(2) + '%' : '') + ' → 월 ' + won(Math.round(mbf.monthly)) + '원' });
        if (kbOk) fin.push({ k: 'KB캐피탈 금융리스', t: S.months + '개월 · 선수금 ' + fmtPct(S.downPct) + '%' + (rs ? ' · 연 ' + kbx.rate.toFixed(2) + '%' : '') + ' → 월 ' + won(Math.round(kbx.monthly)) + '원' });
        else fin.push({ k: 'KB캐피탈 금융리스', t: '조건 확인 필요 — ' + kbWhy });
        fin.push({ k: '총 납입액', t: 'MBF ' + won(Math.round(mbf.payTotal)) + '원 / KB ' + (kbOk ? won(Math.round(kbx.payTotal)) + '원' : '—') });
        finTable = { cols: cols, rows: frows, monthly: { label: '월 납입금', v: [mMonthly, kMonthly] },
          note: '총 납입액 MBF ' + won(Math.round(mbf.payTotal)) + '원 / KB ' + (kbOk ? won(Math.round(kbx.payTotal)) + '원' : '—') + ' · 심사 결과에 따라 달라짐' };
      } else if (S.pay === 'op') {
        frows.push({ label: '기간', v: [S.months + '개월 · 연 ' + (S.mbfKm / 10000) + '만km', kbOk ? S.months + '개월 · 연 ' + (S.kbKm / 10000) + '만km' : '—'] });
        frows.push({ label: '보증금', v: [fmtPct(S.downPct) + '% (' + won(mbf.down) + '원)', kbOk ? fmtPct(S.downPct) + '% (' + won(kbx.down) + '원)' : '—'] });
        frows.push({ label: '잔가', v: [mbf.residPct + '% (' + won(mbf.residual) + '원)', kbOk ? (Math.round(kbx.residRate * 100) / 100) + '% (' + won(kbx.residual) + '원)' : '—'] });
        frows.push({ label: '금리', v: [rs ? '연 ' + S.rateMbf.toFixed(2) + '%' : '—', (rs && kbOk) ? '고객금리 ' + kbx.rate.toFixed(2) + '%' : '—'] });
        fin.push({ k: 'MBF 운용리스', t: S.months + '개월 · 연 ' + (S.mbfKm / 10000) + '만km · 보증금 ' + fmtPct(S.downPct) + '%(' + won(mbf.down) + '원) · 잔가 ' + mbf.residPct + '%(' + won(mbf.residual) + '원)' + (rs ? ' · 연 ' + S.rateMbf.toFixed(2) + '%' : '') + ' → 월 ' + won(Math.round(mbf.monthly)) + '원 (CP ' + mbf.pkgPct + '% 별도)' });
        if (kbOk) fin.push({ k: 'KB캐피탈 운용리스', t: S.months + '개월 · 연 ' + (S.kbKm / 10000) + '만km · 보증금 ' + won(kbx.down) + '원 · 잔가 ' + (Math.round(kbx.residRate * 100) / 100) + '%(' + won(kbx.residual) + '원)' + (rs ? ' · 고객금리(TR) ' + kbx.rate.toFixed(2) + '%' : '') + ' → 월 ' + won(Math.round(kbx.monthly)) + '원' });
        else fin.push({ k: 'KB캐피탈 운용리스', t: '조건 확인 필요 — ' + kbWhy });
        fin.push({ k: '총 납입액', t: 'MBF ' + won(Math.round(mbf.payTotal)) + '원 / KB ' + (kbOk ? won(Math.round(kbx.payTotal)) + '원' : '—') + ' (보증금 제외 · 취득세·부대비용 월 리스료 포함)' });
        finTable = { cols: cols, rows: frows, monthly: { label: '월 납입금', v: [mMonthly, kMonthly] },
          note: 'CP ' + (mbf.pkgPct || 3) + '% 별도 · 보증금·총 납입액 제외 · 취득세·부대비용 월 리스료 포함 · 공채 매입 면제(부산 기준) 0원 · 심사 결과에 따라 달라짐' };
      }
    }

    /* KB캐피탈 기준 차량가·세금 (MBF 금융할인 제외 기준) */
    var kbTaxRows = null, kbReg = 0, kbTaxNote = '', kbTotal = 0, kbTotalSub = '';
    if (S.pay !== 'cash') {
      var kbp = kbBaseParts(t, S);
      var kbBondLoss = 0;
      if (S.pay !== 'op') {
        /* KB 할부·금융리스·유예할부 공채 — calcKbLoan/Defer 결과(차량판매금액 carKb 기준)를 그대로 사용 */
        if (kbOk && kbx && typeof kbx.bondLoss === 'number') kbBondLoss = kbx.bondLoss;
        else kbBondLoss = kbBondFor(t, S, c.carKb).bondLoss;
      }
      var kbEtc = Math.max(0, Math.round(S.etc || 0));
      var kbTaxAmt = (kbOk && kbx && typeof kbx.tax === 'number') ? kbx.tax : kbp.tax;
      var kbCredit = (kbOk && kbx && typeof kbx.credit === 'number') ? kbx.credit : kbp.credit;
      kbReg = kbTaxAmt + kbBondLoss + kbEtc;
      kbTaxRows = S.pay === 'op' ? [
        { l: '취득세 7%', amt: kbTaxAmt },
        { l: '부대비용', amt: kbEtc }
      ] : [
        { l: '취득세 7%', amt: kbTaxAmt },
        { l: '공채 할인 매도 · ' + S.region, amt: kbBondLoss },
        { l: '부대비용', amt: kbEtc }
      ];
      kbTaxNote = (kbCredit ? '친환경 감면 ' + won(kbCredit) + '원 반영' : '');
      if (S.regInclude === false) kbTaxNote += (kbTaxNote ? ' · ' : '') + '등록비는 차량가와 별도';
      kbTotal = c.carKb + (S.regInclude === false ? 0 : kbReg);
      kbTotalSub = S.regInclude === false ? '등록비는 별도입니다' : '차량 최종가 ' + won(c.carKb) + '원 + 등록비 ' + won(kbReg) + '원';
    }

    var out = {
      kind: kl.t, kindSub: kl.s,
      qno: d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()),
      date: d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일',
      dateShort: d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()),
      valid: pe ? pe.text + '까지' : '',
      cust: (S.custName || '').trim() ? (S.custName || '').trim() + ' 고객님' : '—',
      custRaw: (S.custName || '').trim(),
      rep: SHOP.rep, team: SHOP.team, hall: SHOP.hall, shop: SHOP.site,
      phone: SHOP_PHONE, shopLine: SHOP_LINE,
      model: familyPrefix(t) + t.name, my: t.my, fuel: fuelTag(t.fuel),
      color: (S.custColor || '').trim() || '—',
      wheel: (S.custWheel || '').trim() || '—',
      seat: (S.custSeat || '').trim() || '—',
      rrp: t.rrp, spec: parts.spec, discount: c.discount, discountIncl: Math.max(0, parts.spec - c.car), car: c.car,
      kbCar: (c.mbf > 0 && S.pay !== 'cash') ? c.carKb : 0,
      optRows: optRows, discRows: discRows, taxRows: taxRows, regSum: c.reg, taxNote: taxNote,
      total: c.total,
      totalLabel: S.regInclude === false ? '차량 최종가' : '총 예상 금액',
      totalSub: S.regInclude === false ? '등록비는 별도입니다' : '차량 최종가 ' + won(c.car) + '원 + 등록비 ' + won(c.reg) + '원',
      fin: fin, finTable: finTable,
      note: '본 견적서는 상담·참고용으로 작성되었으며 확정 견적이 아닙니다. ' + (pe ? pe.y + '년 ' + pe.mo + '월' : '1월') + ' 프로모션 기준으로 재고와 조건에 따라 달라질 수 있으니, 정확한 금액은 담당 영업사원에게 확인해 주세요.'
    };

    /* ---- 단독 견적서 뷰 (MBF / KB캐피탈 / 현금) ---- */
    if (S.pay === 'cash') {
      out.prov = 'cash';
      out.cashView = {
        prov: 'cash', provName: '현금', payName: '현금', ok: true, badge: '현금',
        rrp: out.rrp, optRows: out.optRows, spec: out.spec, discRows: out.discRows, discount: out.discount, discountIncl: out.discountIncl, car: out.car, carCap: '',
        taxRows: out.taxRows, regSum: out.regSum, taxNote: out.taxNote,
        totalLabel: out.totalLabel, total: out.total, totalSub: out.totalSub,
        finRows: [], monthlyNum: '', monthlyText: '', heroSub: '',
        capText: (S.regInclude === false ? '등록비는 차량가와 별도입니다.' : '등록비 ' + won(out.regSum) + '원 포함 (취득세·공채·부대비용)'),
        matText: ''
      };
      out.view = out.cashView;
    } else {
      out.prov = prov === 'kb' ? 'kb' : 'mbf';
      out.views = {
        mbf: buildProvView(out, c, mbf, rs, 'mbf'),
        kb: buildProvView(out, c, kbx, rs, 'kb')
      };
      out.view = out.views[out.prov];
    }
    return out;

    function buildProvView(m, c, F, rsF, pv) {
      var isKb = pv === 'kb';
      var pay = S.pay;
      var pName = PAY_NAME[pay] || '';
      var provName = isKb ? 'KB캐피탈' : 'MBF';
      var ok = isKb ? kbOk : true;
      var isOp = pay === 'op';
      var downLabel = isOp ? '보증금' : '선수금';
      /* KB 인지세(할부·유예할부): 수수료가 아니라 ② 세금·부대비용에 추가 */
      var stampAmt = (F && F.stamp) ? F.stamp : 0;
      var taxRowsV = (isKb ? kbTaxRows : m.taxRows).map(function (r) { return { l: r.l, amt: r.amt }; });
      if (stampAmt > 0) taxRowsV.push({ l: '인지세', amt: stampAmt });
      var regAmt = (isKb ? kbReg : m.regSum) + stampAmt;
      var taxNoteV = isKb ? kbTaxNote : m.taxNote;
      var carAmt = isKb ? c.carKb : c.car;
      var totalV = (S.regInclude === false) ? carAmt : (carAmt + regAmt);
      var totalSubV = (S.regInclude === false) ? '등록비는 별도입니다' : '차량 최종가 ' + won(carAmt) + '원 + 등록비 ' + won(regAmt) + '원';
      var totalLabelV = m.totalLabel;
      var v = {
        prov: pv, provName: provName, payName: pName, ok: ok, why: ok ? '' : kbWhy,
        badge: isKb ? ('KB캐피탈 ' + pName) : ('MBF ' + pName),
        rrp: m.rrp, optRows: m.optRows, spec: m.spec,
        discRows: isKb ? discRowsKb : m.discRows,
        discount: isKb ? Math.max(0, m.discount - c.mbf) : m.discount,
        discountIncl: Math.max(0, m.spec - carAmt),
        car: carAmt,
        carCap: (isKb && c.mbf > 0) ? 'KB캐피탈 기준 차량가' : '',
        taxRows: taxRowsV,
        regSum: regAmt,
        taxNote: taxNoteV,
        totalLabel: totalLabelV,
        total: totalV,
        totalSub: totalSubV,
        finRows: [], monthlyNum: '', monthlyText: '', heroSub: '', capText: '', matText: '', initial: 0, initNote: ''
      };
      if (!ok) return v;

      var n = S.months;
      var downPct = S.downPct || 0;
      var downAmt = F.down || 0;
      var prepay = F.prepay || 0;
      var residPct = null, residAmt = 0;
      if (isOp) {
        residAmt = F.residual || 0;
        residPct = isKb ? (Math.round(F.residRate * 100) / 100) : F.residPct;
      } else if (pay === 'defer') {
        residAmt = F.balloon || 0;
        residPct = S.balloonPct;
      }
      var rateStr;
      if (!rsF) rateStr = '—';
      else if (!isKb && F.rate < 0.005) rateStr = '무이자 0.00%';
      else rateStr = '연 ' + F.rate.toFixed(2) + '%';

      var km = isKb ? S.kbKm : S.mbfKm;
      var periodStr = n + '개월' + (isOp ? ' · 연 ' + (km / 10000) + '만km' : '');
      /* 운용리스: 취득세·부대비용이 취득원가(월 납입금)에 포함 → ② 안내 · 총액은 취득원가(월 납입 기준)로 표시.
         공채는 MBF·KB 모두 매입 면제(부산 기준) 0원 고정 → 초기납입금은 보증금(+선납리스료)만 */
      if (pay === 'op') {
        if (F && F.A) {
          v.totalLabel = '취득원가 (월 납입 기준)';
          v.total = F.A;
          v.totalSub = '차량 최종가 ' + won(carAmt) + '원 + 취득세 ' + won(Math.max(0, F.A - carAmt)) + '원';
        }
        v.taxNote = (taxNoteV ? taxNoteV + ' · ' : '') + '운용리스는 취득세·부대비용이 월 납입금(취득원가)에 포함 · 초기 납부 없음 · 공채 매입 면제(부산 기준) 0원';
      }
      if (pay === 'fl' && !isKb) {
        v.taxNote = (taxNoteV ? taxNoteV + ' · ' : '') + 'MBF 금융리스는 취득세·공채를 대출원금에 포함(Financed) · 초기 납부는 선수금만';
      }
      var initial, initNote;
      if (pay === 'op') {
        initial = downAmt + prepay;
        initNote = downLabel + ' ' + won(downAmt) + '원' + (prepay > 0 ? ' + 선납리스료 ' + won(prepay) + '원' : '') + ' (취득세·부대비용 월 납입금 포함)';
      } else if (pay === 'fl' && !isKb) {
        /* MBF 금융리스(인피니트): 취득세·공채를 대출원금에 포함 → 초기 납부는 선수금만 */
        initial = downAmt + prepay;
        initNote = downLabel + ' ' + won(downAmt) + '원' + (prepay > 0 ? ' + 선납리스료 ' + won(prepay) + '원' : '') + ' (취득세·공채는 대출원금 포함)';
      } else {
        initial = downAmt + prepay + regAmt;
        initNote = downLabel + ' ' + won(downAmt) + '원' + (prepay > 0 ? ' + 선납리스료 ' + won(prepay) + '원' : '') + ' + 등록비 ' + won(regAmt) + '원';
      }
      v.initial = initial;
      v.initNote = initNote;

      v.finRows.push({ l: '기간', v: periodStr });
      v.finRows.push({ l: downLabel, v: fmtPct(downPct) + '% (' + won(downAmt) + '원)' });
      if (prepay > 0) v.finRows.push({ l: '선납리스료', v: won(prepay) + '원' });
      v.finRows.push({ l: '잔존가치', v: (residPct != null ? residPct + '% (' + won(residAmt) + '원)' : '0% (0원)') });
      var showRate = (pay === 'inst' || pay === 'defer'); /* 할부만 이율 표시, 리스는 숨김 */
      if (showRate) v.finRows.push({ l: '적용금리', v: rateStr });
      v.finRows.push({ l: '초기납입금 합계', v: won(initial) + '원', bold: true, sub: initNote });

      v.monthlyNum = won(Math.round(F.monthly));
      v.monthlyText = v.monthlyNum + '원';
      v.heroSub = periodStr + (showRate && rsF ? ' · ' + rateStr : '');

      var cap;
      if (pay === 'defer') cap = '총 납입액 ' + won(Math.round(F.payTotal)) + '원 + 만기 유예금 ' + won(F.balloon) + '원';
      else if (isOp) cap = '총 납입액 ' + won(Math.round(F.payTotal)) + '원 (보증금 제외)';
      else cap = '총 납입액 ' + won(Math.round(F.payTotal)) + '원 (이자 ' + won(Math.round(F.finCost || 0)) + '원)';
      if (isKb) cap += ' · 취급수수료 ' + won(Math.round(F.fees || 0)) + '원 별도';
      else if (isOp) cap += ' · CP 패키지 ' + (F.pkgPct || 3) + '% ' + won(Math.round(F.cp || 0)) + '원 별도';
      else cap += ' · 취급수수료 1% ' + won(Math.round(F.cp || 0)) + '원 별도';
      cap += ' · 심사 결과에 따라 달라짐';
      if (isKb && F.irr != null && rsF) cap = 'KB 고객금리(TR) 기준 · IRR ' + F.irr.toFixed(2) + '% · ' + cap;
      v.capText = cap;

      if (pay === 'inst') v.matText = '만기 시 차량 소유권이 이전됩니다 (별도 잔존가치·유예금 없음).';
      else if (pay === 'defer') v.matText = '만기 시 유예금 ' + won(F.balloon) + '원 일시상환(또는 재금융) 후 차량 소유권이 이전됩니다.';
      else if (pay === 'fl') v.matText = '만기 시 차량을 인수합니다 (소유권 이전 · 별도 잔존가치 없음).';
      else v.matText = '만기 시 차량 반납 · 잔가 인수 · 계약 연장 중 선택할 수 있습니다 (주행거리 연 ' + (km / 10000) + '만km 기준).';
      return v;
    }
  }

  function docViewOf(m, prov) {
    if (!m) return null;
    if (m.prov === 'cash') return m.cashView || m.view || null;
    var p = prov === 'kb' ? 'kb' : (prov === 'mbf' ? 'mbf' : (m.prov === 'kb' ? 'kb' : 'mbf'));
    return (m.views && m.views[p]) || m.view || null;
  }

  function docHTML(m, prov) {
    if (typeof m === 'string' || m == null) { prov = m; m = quoteModel(prov); }
    if (!m) return '';
    var v = docViewOf(m, prov);
    if (!v) return '';
    var h = ['<div class="doc doc-single">'];
    h.push('<div class="doc-head"><div class="doc-hl"><div class="doc-title">견적서<span class="doc-kind">' + esc(v.badge) + '</span></div>' +
      '<div class="doc-model">' + esc(m.model) + ' <em>MY' + esc(m.my) + '</em></div>' +
      '<div class="doc-sub2">고객 <b>' + esc(m.cust) + '</b> · ' + esc(m.fuel) + (m.color !== '—' ? ' · 외장 ' + esc(m.color) : '') + (m.seat !== '—' ? ' · 시트 ' + esc(m.seat) : '') + '</div></div>' +
      '<div class="doc-meta"><div><span>작성일</span><b>' + esc(m.dateShort) + '</b></div>' +
      '<div><span>유효기간</span><b>' + esc(m.valid) + '</b></div>' +
      '<div><span>견적번호</span><b>' + esc(m.qno) + '</b></div></div></div>');

    /* ① 차량 · 할인 내역 */
    h.push('<div class="doc-sect">① 차량 · 할인 내역</div>');
    h.push('<table class="doc-tbl doc-single-t"><colgroup><col style="width:64%"><col style="width:36%"></colgroup>');
    h.push('<tr><td>기본 차량가</td><td class="n">' + won(v.rrp) + ' 원</td></tr>');
    v.optRows.forEach(function (r) { h.push('<tr><td>' + esc(r.l) + '</td><td class="n">+' + won(r.amt) + ' 원</td></tr>'); });
    h.push('<tr class="sub"><td>총 차량가</td><td class="n">' + won(v.spec) + ' 원</td></tr>');
    v.discRows.forEach(function (r) { h.push('<tr><td>' + esc(r.l) + '</td><td class="n neg">−' + won(r.amt) + ' 원</td></tr>'); });
    h.push('<tr class="sub"><td>총 할인(부가세 별도)</td><td class="n neg">−' + won(v.discount) + ' 원</td></tr>');
    h.push('<tr><td>총 할인(VAT 포함)</td><td class="n neg">−' + won(v.discountIncl != null ? v.discountIncl : Math.max(0, v.spec - v.car)) + ' 원</td></tr>');
    h.push('<tr class="final"><td>최종 차량가</td><td class="n">' + won(v.car) + ' 원</td></tr>');
    h.push('</table>');
    if (v.carCap) h.push('<p class="doc-cap">' + esc(v.carCap) + '</p>');

    /* ② 세금 · 부대비용 */
    h.push('<div class="doc-sect">② 세금 · 부대비용</div>');
    h.push('<table class="doc-tbl doc-single-t"><colgroup><col style="width:64%"><col style="width:36%"></colgroup>');
    v.taxRows.forEach(function (r) { h.push('<tr><td>' + esc(r.l) + '</td><td class="n">' + won(r.amt) + ' 원</td></tr>'); });
    h.push('<tr class="final"><td>합계</td><td class="n">' + won(v.regSum) + ' 원</td></tr>');
    h.push('</table>');
    if (v.taxNote) h.push('<p class="doc-cap">' + esc(v.taxNote) + '</p>');
    if (v.prov !== 'cash') {
      h.push('<div class="doc-total"><span>' + esc(v.totalLabel) + '</span><b>' + won(v.total) + ' 원</b></div>');
      if (v.totalSub && S.regInclude !== false) h.push('<p class="doc-cap">' + esc(v.totalSub) + '</p>');
    }

    /* ③ 금융 · 결제 */
    if (v.prov === 'cash') {
      h.push('<div class="doc-sect">③ 결제 조건</div>');
      h.push('<table class="doc-tbl doc-single-t"><colgroup><col style="width:64%"><col style="width:36%"></colgroup>');
      h.push('<tr><td>결제 방법</td><td class="n">현금 일시불</td></tr>');
      h.push('</table>');
      h.push('<div class="doc-hero"><span>' + esc(v.totalLabel) + '</span><b>' + won(v.total) + '<i>원</i></b></div>');
      h.push('<p class="doc-cap">' + esc(v.capText) + '</p>');
    } else {
      h.push('<div class="doc-sect">③ ' + esc(v.provName) + ' 금융 · 월 납입 조건</div>');
      if (!v.ok) {
        h.push('<div class="doc-warn">' + esc(v.provName) + ' 조건 확인 필요 — ' + esc(v.why) + '</div>');
      } else {
        h.push('<table class="doc-tbl doc-single-t"><colgroup><col style="width:64%"><col style="width:36%"></colgroup>');
        v.finRows.forEach(function (r) {
          h.push('<tr' + (r.bold ? ' class="sub"' : '') + '><td>' + esc(r.l) + (r.sub ? '<span class="doc-rowsub">' + esc(r.sub) + '</span>' : '') + '</td><td class="n">' + esc(r.v) + '</td></tr>');
        });
        h.push('</table>');
        h.push('<div class="doc-hero"><span>월 납입금</span><b>' + esc(v.monthlyText) + '</b></div>');
      }
    }

    h.push('<p class="doc-note">' + esc(m.note) + '</p>');
    h.push('<div class="doc-foot"><span>위와 같이 견적합니다.</span><span>' + esc(m.rep) + ' · ' + esc(m.shopLine) + ' · ' + esc(m.phone) + '</span></div>');
    h.push('</div>');
    return h.join('');
  }

  function docText(m, prov) {
    if (typeof m === 'string' || m == null) { prov = m; m = quoteModel(prov); }
    if (!m) return '';
    var v = docViewOf(m, prov);
    if (!v) return '';
    var L = [];
    L.push('[견적서] ' + m.model + ' · MY' + m.my + ' · ' + v.badge);
    L.push('작성일 ' + m.date + (m.valid ? ' · 유효기간 ' + m.valid : ''));
    L.push('고객 ' + m.cust + ' · 견적번호 ' + m.qno);
    L.push('');
    L.push('[① 차량 · 할인 내역]');
    L.push('· 기본 차량가 ' + won(v.rrp) + '원');
    v.optRows.forEach(function (r) { L.push('· ' + r.l + ' +' + won(r.amt) + '원'); });
    L.push('· 총 차량가 ' + won(v.spec) + '원');
    v.discRows.forEach(function (r) { L.push('· ' + r.l + ' −' + won(r.amt) + '원'); });
    L.push('· 총 할인(부가세 별도) −' + won(v.discount) + '원');
    L.push('· 총 할인(VAT 포함) −' + won(v.discountIncl != null ? v.discountIncl : Math.max(0, v.spec - v.car)) + '원');
    L.push('· 최종 차량가 ' + won(v.car) + '원' + (v.carCap ? '  (' + v.carCap + ')' : ''));
    L.push('');
    L.push('[② 세금 · 부대비용]');
    v.taxRows.forEach(function (r) { L.push('· ' + r.l + ' ' + won(r.amt) + '원'); });
    L.push('· 합계 ' + won(v.regSum) + '원');
    if (v.taxNote) L.push('  (' + v.taxNote + ')');
    L.push('· ' + v.totalLabel + ' ' + won(v.total) + '원' + (S.regInclude === false ? '' : ' (' + v.totalSub + ')'));
    L.push('');
    if (v.prov === 'cash') {
      L.push('[③ 결제 조건]');
      L.push('· 결제 방법: 현금 일시불');
      L.push('· ' + v.totalLabel + ': ' + won(v.total) + '원');
      L.push('  (' + v.capText + ')');
    } else {
      L.push('[③ ' + v.provName + ' 금융 · 월 납입 조건]');
      if (!v.ok) {
        L.push('· ' + v.provName + ' 조건 확인 필요 — ' + v.why);
      } else {
        v.finRows.forEach(function (r) { L.push('· ' + r.l + ': ' + r.v + (r.sub ? '  (' + r.sub + ')' : '')); });
        L.push('· 월 납입금: ' + v.monthlyText);
      }
    }
    L.push('');
    L.push(m.note);
    L.push(m.rep + ' · ' + m.shopLine + ' · ' + m.phone);
    return L.join('\n');
  }

  /* ---- canvas ---- */
  function wrapText(g, text, maxW) {
    var out = [], cur = '';
    var words = String(text).split(' ');
    for (var i = 0; i < words.length; i++) {
      var trial = cur ? cur + ' ' + words[i] : words[i];
      if (g.measureText(trial).width > maxW && cur) { out.push(cur); cur = words[i]; }
      else cur = trial;
    }
    if (cur) out.push(cur);
    return out;
  }
  function clipText(g, text, maxW) {
    var s = String(text);
    if (g.measureText(s).width <= maxW) return s;
    while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }
  function roundRectPath(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function roundRect(g, x, y, w, h, r, fill) {
    roundRectPath(g, x, y, w, h, r);
    g.fillStyle = fill; g.fill();
  }

  /* 단독 꽉찬 견적서 (A4 세로 · 내용에 맞춰 높이 자동 · MBF / KB캐피탈 / 현금) */
  function drawDoc(m, prov) {
    if (typeof m === 'string' || m == null) { prov = m; m = quoteModel(prov); }
    if (!m) return null;
    var v = docViewOf(m, prov);
    if (!v) return null;
    var W = 1240, M = 44, P = 84, CW = W - P * 2;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = 4600;
    var g = cv.getContext('2d');
    function F(w, s) { return w + ' ' + s + 'px Pretendard, -apple-system, system-ui, sans-serif'; }
    function FM(w, s) { return w + ' ' + s + 'px "JetBrains Mono", ui-monospace, monospace'; }
    function line(x1, yy, x2, color, lw) {
      g.strokeStyle = color; g.lineWidth = lw || 1;
      g.beginPath(); g.moveTo(x1, yy); g.lineTo(x2, yy); g.stroke();
    }
    g.fillStyle = '#FFFEFA'; g.fillRect(0, 0, W, cv.height);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';

    /* ---- header ---- */
    var y = M + 56;
    g.fillStyle = '#17181A'; g.font = F(900, 56);
    g.fillText('견적서', P, y + 52);
    var titleW = g.measureText('견적서').width;
    g.font = F(800, 24);
    var kw = g.measureText(v.badge).width + 36;
    roundRect(g, P + titleW + 20, y + 10, kw, 44, 22, '#FFF3BF');
    g.strokeStyle = '#E3C55B'; g.lineWidth = 2;
    roundRectPath(g, P + titleW + 20, y + 10, kw, 44, 22); g.stroke();
    g.fillStyle = '#8A6D00'; g.fillText(v.badge, P + titleW + 20 + 18, y + 41);
    g.textAlign = 'right';
    g.fillStyle = '#4E5155'; g.font = F(500, 22);
    g.fillText('작성일 ' + m.dateShort + (m.valid ? '  ·  유효기간 ' + m.valid : ''), W - P, y + 26);
    g.fillStyle = '#8A8C90'; g.font = F(500, 20);
    g.fillText('견적번호 ' + m.qno, W - P, y + 56);
    g.textAlign = 'left';

    g.fillStyle = '#17181A'; g.font = F(800, 32);
    g.fillText(m.model + '  ·  MY' + m.my + '  ·  ' + m.fuel, P, y + 102);
    g.fillStyle = '#6E7075'; g.font = F(400, 21);
    var subBits = ['고객 ' + m.cust];
    if (m.color && m.color !== '—') subBits.push('외장 ' + m.color);
    if (m.seat && m.seat !== '—') subBits.push('시트 ' + m.seat);
    g.fillText(clipText(g, subBits.join('   ·   '), CW), P, y + 134);
    y += 154;
    line(P, y, W - P, '#1B1C1D', 2.5);
    y += 20;

    function secHead(yy, label) {
      g.fillStyle = '#FBF3D9'; g.fillRect(P, yy, CW, 50);
      line(P, yy, W - P, '#E3C55B', 2);
      line(P, yy + 50, W - P, '#E3C55B', 2);
      g.fillStyle = '#1B1C1D'; g.font = F(800, 27);
      g.fillText(label, P + 18, yy + 34);
      return yy + 50;
    }
    function row(yy, label, value, o) {
      o = o || {};
      var h = o.h || 48;
      if (o.bg) { g.fillStyle = o.bg; g.fillRect(P, yy, CW, h); }
      if (o.top) line(P, yy, W - P, '#1B1C1D', o.top);
      var base = yy + h - (o.h ? Math.round(h * 0.30) : 14);
      g.textAlign = 'left';
      g.fillStyle = o.fg || '#3C3E41';
      g.font = F(o.bold ? 800 : 400, o.fs || 25);
      g.fillText(clipText(g, label, CW - 420), P + 18, base);
      g.textAlign = 'right';
      g.fillStyle = o.vfg || '#232426';
      g.font = FM(o.bold ? 800 : 500, o.vfs || (o.fs || 25));
      g.fillText(value, W - P - 18, base);
      g.textAlign = 'left';
      if (o.bottom) line(P, yy + h, W - P, '#1B1C1D', o.bottom);
      else if (!o.noline) line(P, yy + h, W - P, '#ECE7D8', 1.5);
      return yy + h;
    }

    /* ---- ① 차량 · 할인 내역 ---- */
    y = secHead(y, '①  차량 · 할인 내역');
    y = row(y, '기본 차량가', won(v.rrp) + ' 원', {});
    v.optRows.forEach(function (r) { y = row(y, r.l, '+' + won(r.amt) + ' 원', {}); });
    y = row(y, '총 차량가', won(v.spec) + ' 원', { bold: true, bg: '#FAF7EC', h: 52 });
    v.discRows.forEach(function (r) { y = row(y, r.l, '−' + won(r.amt) + ' 원', { vfg: '#B03A2E' }); });
    y = row(y, '총 할인(부가세 별도)', '−' + won(v.discount) + ' 원', { bold: true, bg: '#FAF7EC', h: 52, vfg: '#B03A2E' });
    y = row(y, '총 할인(VAT 포함)', '−' + won(v.discountIncl != null ? v.discountIncl : Math.max(0, v.spec - v.car)) + ' 원', { bg: '#FAF7EC', h: 48, vfg: '#B03A2E' });
    y = row(y, '최종 차량가', won(v.car) + ' 원', { bold: true, bg: '#FBF3D9', h: 80, fs: 30, vfs: 40, vfg: '#B03A2E', top: 2.5, bottom: 2.5 });
    if (v.carCap) {
      y += 32;
      g.fillStyle = '#8A8C90'; g.font = F(400, 20);
      g.fillText(clipText(g, v.carCap, CW), P + 6, y);
      y += 4;
    }

    /* ---- ② 세금 · 부대비용 ---- */
    y += 18;
    y = secHead(y, '②  세금 · 부대비용');
    v.taxRows.forEach(function (r) { y = row(y, r.l, won(r.amt) + ' 원', {}); });
    y = row(y, '합계', won(v.regSum) + ' 원', { bold: true, bg: '#FBF3D9', h: 72, fs: 28, vfs: 34, vfg: '#B03A2E', top: 2.5, bottom: 2.5 });
    if (v.taxNote) {
      y += 30;
      g.fillStyle = '#8A8C90'; g.font = F(400, 20);
      wrapText(g, v.taxNote, CW).forEach(function (ln) { g.fillText(ln, P + 6, y); y += 28; });
      y += 4;
    }
    if (v.prov !== 'cash') {
      var th = 72;
      g.fillStyle = '#FFF7D6'; g.fillRect(P, y, CW, th);
      line(P, y, W - P, '#1B1C1D', 2.5);
      line(P, y + th, W - P, '#1B1C1D', 2.5);
      g.textAlign = 'left'; g.fillStyle = '#1B1C1D'; g.font = F(800, 30);
      g.fillText(v.totalLabel, P + 18, y + 47);
      g.textAlign = 'right'; g.fillStyle = '#17181A'; g.font = FM(800, 40);
      g.fillText(won(v.total) + ' 원', W - P - 18, y + 49);
      g.textAlign = 'left';
      y += th;
      if (v.totalSub && S.regInclude !== false) {
        y += 28;
        g.fillStyle = '#8A8C90'; g.font = F(400, 20);
        g.fillText(clipText(g, v.totalSub, CW), P + 6, y);
        y += 2;
      }
    }

    /* ---- ③ 금융 · 월 납입 조건 / 결제 조건 ---- */
    y += 18;
    if (v.prov === 'cash') {
      y = secHead(y, '③  결제 조건');
      y = row(y, '결제 방법', '현금 일시불', {});
      y += 20;
      var ch = 132;
      g.fillStyle = '#FBF3D9'; g.fillRect(P, y, CW, ch);
      line(P, y, W - P, '#1B1C1D', 2.5);
      line(P, y + ch, W - P, '#1B1C1D', 2.5);
      g.textAlign = 'left'; g.fillStyle = '#1B1C1D'; g.font = F(800, 36);
      g.fillText(v.totalLabel, P + 18, y + ch / 2 + 12);
      g.textAlign = 'right'; g.fillStyle = '#B03A2E'; g.font = FM(900, 64);
      g.fillText(won(v.total) + ' 원', W - P - 18, y + ch / 2 + 22);
      g.textAlign = 'left';
      y += ch + 30;
      g.fillStyle = '#8A8C90'; g.font = F(400, 20);
      wrapText(g, v.capText, CW).forEach(function (ln) { g.fillText(ln, P + 6, y); y += 28; });
    } else {
      y = secHead(y, '③  ' + v.provName + ' 금융 · 월 납입 조건');
      if (!v.ok) {
        g.fillStyle = '#B03A2E'; g.font = F(700, 26);
        y += 44;
        wrapText(g, v.provName + ' 조건 확인 필요 — ' + v.why, CW - 36).forEach(function (ln) { g.fillText(ln, P + 18, y); y += 38; });
      } else {
        v.finRows.forEach(function (r) {
          if (r.sub) {
            y = row(y, r.l, r.v, r.bold ? { bold: true, bg: '#FAF7EC', h: 52, fs: 27, vfs: 28, noline: true } : { h: 44, noline: true });
            g.fillStyle = '#8A8C90'; g.font = F(400, 19);
            wrapText(g, r.sub, CW - 36).forEach(function (ln) { y += 25; g.fillText(ln, P + 18, y); });
            line(P, y + 10, W - P, '#ECE7D8', 1.5);
            y += 12;
          } else {
            y = row(y, r.l, r.v, r.bold ? { bold: true, bg: '#FAF7EC', h: 56, fs: 27, vfs: 28 } : {});
          }
        });
        y += 20;
        var hh = 132;
        g.fillStyle = '#FBF3D9'; g.fillRect(P, y, CW, hh);
        line(P, y, W - P, '#1B1C1D', 2.5);
        line(P, y + hh, W - P, '#1B1C1D', 2.5);
        g.textAlign = 'left'; g.fillStyle = '#1B1C1D'; g.font = F(800, 36);
        g.fillText('월 납입금', P + 18, y + 62);
        if (v.heroSub) { g.fillStyle = '#6E7075'; g.font = F(500, 21); g.fillText(clipText(g, v.heroSub, CW - 480), P + 18, y + 98); }
        g.textAlign = 'right'; g.fillStyle = '#B03A2E'; g.font = FM(900, 68);
        g.fillText(v.monthlyText, W - P - 18, y + 86);
        g.textAlign = 'left';
        y += hh;
      }
    }

    /* ---- note ---- */
    y += 24;
    line(P, y, W - P, '#E2DFD8', 1.5);
    y += 30;
    g.fillStyle = '#8A8C90'; g.font = F(400, 20);
    wrapText(g, m.note, CW).forEach(function (ln) { g.fillText(ln, P, y); y += 28; });

    /* ---- footer (한 줄) ---- */
    y += 14;
    line(P, y, W - P, '#E2DFD8', 1.5);
    y += 36;
    g.fillStyle = '#3C3E41'; g.font = F(600, 21);
    g.fillText('위와 같이 견적합니다.', P, y);
    g.textAlign = 'right'; g.fillStyle = '#232426'; g.font = F(700, 21);
    g.fillText(m.rep + ' · ' + m.shopLine + ' · ' + m.phone, W - P, y);
    g.textAlign = 'left';
    y += 22;

    var H2 = Math.ceil(y + M);
    var out = document.createElement('canvas');
    out.width = W; out.height = H2;
    var og = out.getContext('2d');
    og.fillStyle = '#FFFEFA'; og.fillRect(0, 0, W, H2);
    og.drawImage(cv, 0, 0, W, H2, 0, 0, W, H2);
    og.strokeStyle = '#F2C200'; og.lineWidth = 6;
    roundRectPath(og, M, M, W - M * 2, H2 - M * 2, 26);
    og.stroke();
    return out;
  }

  var docModelCache = null;
  var docProv = 'mbf';
  function docProvNow() { return S.pay === 'cash' ? 'cash' : (docProv === 'kb' ? 'kb' : 'mbf'); }
  function renderDoc() {
    var m = docModelCache;
    if (!m) return;
    var isCash = S.pay === 'cash';
    var p = docProvNow();
    el.docWrap.innerHTML = docHTML(m, p);
    el.docWrap.scrollTop = 0;
    if (el.docTabs) {
      el.docTabs.hidden = isCash;
      Array.prototype.forEach.call(el.docTabs.children, function (b) {
        b.classList.toggle('on', b.getAttribute('data-docprov') === p);
      });
    }
    if (el.docSaveCash) el.docSaveCash.hidden = !isCash;
    if (el.docSaveMbf) el.docSaveMbf.hidden = isCash;
    if (el.docSaveKb) el.docSaveKb.hidden = isCash;
  }
  function setDocProv(p) {
    if (S.pay === 'cash') return;
    docProv = p === 'kb' ? 'kb' : 'mbf';
    el.docStatus.textContent = docProv === 'kb' ? 'KB캐피탈 견적서' : 'MBF 견적서';
    el.docStatus.style.color = '';
    renderDoc();
  }
  function saveDocImage(prov, btn) {
    var m = docModelCache || quoteModel(prov);
    if (!m) return;
    var p = (m.prov === 'cash') ? 'cash' : (prov === 'kb' ? 'kb' : 'mbf');
    var tag = p === 'cash' ? '현금' : (p === 'kb' ? 'KB캐피탈' : 'MBF');
    var name = '견적서_' + tag + '_' + (m.custRaw || '고객') + '_' + m.qno + '.png';
    var url;
    try {
      url = drawDoc(m, p).toDataURL('image/png');
    } catch (e) {
      el.docStatus.textContent = '이미지 생성 실패';
      return;
    }
    if (btn) { btn.href = url; btn.download = name; }
    try {
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e2) {}
    el.docStatus.textContent = tag + ' 이미지 저장';
    el.docStatus.style.color = '';
    toast(tag + ' 견적서 이미지를 저장합니다');
  }
  function openDoc() {
    docProv = S.pay === 'cash' ? 'cash' : 'mbf';
    var m = quoteModel(docProv);
    if (!m) return;
    docModelCache = m;
    el.docStatus.textContent = S.pay === 'cash' ? '' : 'MBF 견적서';
    el.docStatus.style.color = '';
    el.qsheet.hidden = false;
    renderDoc();
  }
  function closeDoc() { el.qsheet.hidden = true; }

  /* ------- boot ------- */
  function boot() {
    cacheEls();
    if (!DATA.length) {
      el.trimList.innerHTML = '<p class="empty">가격 데이터를 불러오지 못했습니다.</p>';
      return;
    }
    S.pay = load('pay', 'cash');
    if (['cash', 'inst', 'defer', 'fl', 'op'].indexOf(S.pay) < 0) S.pay = 'cash';
    S.cashOn = load('cashOn', true);
    S.mbfOn = load('mbfOn', false);
    S.chips = load('chips', []);
    S.extraManual = load('extra', 0);
    S.creditOn = load('creditOn', false);
    S.creditMan = load('creditMan', 0);
    S.evCreditOff = load('evCreditOff', false) === true;
    S.autoOptsOff = load('autoOptsOff', false) === true;
    S.stock = load('stock', 'normal');
    if (!STOCK_OPTS[S.stock]) S.stock = 'normal';
    S.oldShow = load('oldShow', false);
    S.custName = load('custName', '');
    S.custColor = load('custColor', '');
    S.custWheel = load('custWheel', '');
    S.custSeat = load('custSeat', '');
    S.seatId = load('seatId', '');
    S.seatCost = load('seatCost', 0);
    S.extId = load('extId', load('extIdv', 'std')) || 'std';
    S.extCost = load('extCost', 0);
    S.extName = load('extName', '');
    S.wheelId = load('wheelId', 'std') || 'std';
    S.wheelCost = load('wheelCost', 0);
    S.wheelName = load('wheelName', '');
    S.opts = load('opts', []);
    if (!Array.isArray(S.opts)) S.opts = [];
    S.region = load('region', '경기');
    var regOk = false;
    for (var ri = 0; ri < BOND_REGIONS.length; ri++) if (BOND_REGIONS[ri].n === S.region) regOk = true;
    if (!regOk) S.region = '경기';
    S.bondRate = load('bondRate', 8);
    S.bondAuto = load('bondAuto', true);
    S.bondDisc = load('bondDisc', 13);
    S.etc = load('etc', 80000);
    S.regInclude = load('regInclude', true);
    S.downPct = load('down', 20);
    S.downTaxIncl = load('downTaxIncl', false) === true;
    S.months = load('months', 36);
    if ([12, 24, 36, 48, 60].indexOf(Number(S.months)) < 0) S.months = 36;
    S.months = Number(S.months);
    S.balloonPct = load('balloon', 30);
    S.rate = load('rate', 5.5);
    S.rateMbf = load('rateMbf', 5.58);
    S.rateKb = load('rateKb', KB_RATE);
    S.showRate = load('showRate', true) !== false;
    S.resid = load('resid', 45);
    S.kbKm = Number(load('kbKm', 20000)); if (KB_KM.indexOf(S.kbKm) < 0) S.kbKm = 20000;
    S.kbResidMode = load('kbResidMode', 'normal');
    if (['normal', 'high', 'kj'].indexOf(S.kbResidMode) < 0) S.kbResidMode = 'normal';
    S.kbResidPct = load('kbResidPct', null);
    S.kbResidManual = load('kbResidManual', false) === true && typeof S.kbResidPct === 'number';
    S.kbPrepayPct = Number(load('kbPrepayPct', 0)) || 0;
    S.kbLeaseFee = Number(load('kbLeaseFee', 0)) || 0;
    S.kbUserTitle = load('kbUserTitle', false) === true;
    S.mbfKm = Number(load('mbfKm', 20000)); if (MBF_KM.indexOf(S.mbfKm) < 0) S.mbfKm = 20000;
    S.mbfPkg = load('mbfPkg', 'B'); if (!MBF_PKG[S.mbfPkg]) S.mbfPkg = 'B';
    S.mbfResidPct = load('mbfResidPct', null);
    S.mbfResidManual = load('mbfResidManual', false) === true && typeof S.mbfResidPct === 'number';
    S.trimId = load('trim', null);
    try { S.cls = sessionStorage.getItem('bqc_cls') || 'all'; } catch (e) {}

    renderChips();
    renderList();

    el.regionSel.innerHTML = BOND_REGIONS.map(function (r) {
      var tag = r.k === 'free' ? ' (면제)' : (r.k === 'strict' ? ' (2.0 세단만 5%)' : '');
      return '<option value="' + r.n + '">' + r.n + tag + '</option>';
    }).join('');
    el.regionSel.value = S.region;
    el.bondRate.value = String(S.bondRate);
    el.etcInput.value = String(Math.round(S.etc || 0));
    el.custName.value = S.custName || '';
    el.custColor.value = S.custColor || '';
    if (el.custWheel) el.custWheel.value = S.custWheel || '';
    el.custSeat.value = S.custSeat || '';
    var pe = promoEnd();
    if (pe) el.validChip.textContent = '유효기간 ' + pe.mo + '/' + pe.last;

    renderOpts(true);
    renderSelected();
    renderSeatChips();
    render();
    bind();

    // restore last quote without jumping the page
    if (S.trimId && !trimById(S.trimId)) { S.trimId = null; save('trim', null); }
    if (S.trimId) {
      var t = trimById(S.trimId);
      if (isEvTax(t) && S.creditMan === 0) { S.creditOn = true; S.creditMan = EV_TAX_CREDIT_MAX / 10000; }
      /* 복원한 시트 선택이 이 트림에 없으면 기본으로 되돌리고 금액을 다시 맞춘다 */
      var sopts = seatOptionsFor(t), found = null, sk;
      for (sk = 0; sk < sopts.length; sk++) if (sopts[sk].id === S.seatId) found = sopts[sk];
      if (!found) {
        S.seatId = sopts.length ? sopts[0].id : '';
        S.seatCost = 0;
        save('seatId', S.seatId);
        save('seatCost', 0);
      } else if ((found.cost || 0) !== (S.seatCost || 0)) {
        S.seatCost = found.cost || 0;
        save('seatCost', S.seatCost);
      }
      /* 복원한 외장·휠 선택 검증 */
      var exFound = findOpt(extOptionsFor(t), S.extId);
      if (!exFound) { S.extId = 'std'; S.extCost = 0; S.extName = ''; save('extId', 'std'); save('extCost', 0); save('extName', ''); }
      else { S.extCost = exFound.cost || 0; S.extName = exFound.id === 'std' ? '' : (exFound.name || exFound.label || ''); save('extCost', S.extCost); save('extName', S.extName); }
      var whFound = findOpt(wheelOptionsFor(t), S.wheelId);
      if (!whFound) { S.wheelId = 'std'; S.wheelCost = 0; S.wheelName = ''; save('wheelId', 'std'); save('wheelCost', 0); save('wheelName', ''); }
      else { S.wheelCost = whFound.cost || 0; S.wheelName = whFound.id === 'std' ? '' : (whFound.name || whFound.label || ''); save('wheelCost', S.wheelCost); save('wheelName', S.wheelName); }
      el.pickBody.hidden = true;
      el.changeBtn.hidden = false;
      syncMbfRate();
      renderSelected();
      renderSeatChips();
      render();
    }
    [el.extraRange, el.downRange, el.balloonRange, el.mbfResidRange].forEach(setFill);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // test hook
  window.__QC = { calc: calc, calcKb: calcKb, calcMbfFin: calcMbfFin, calcKbLoan: calcKbLoan, calcKbDefer: calcKbDefer, calcKbLease: calcKbLease,
    kbEntryFor: kbEntryFor, kbTableRate: kbTableRate, kbHighRate: kbHighRate, kbBaseParts: kbBaseParts, kbCmMaxPctFor: kbCmMaxPctFor,
    applyDownAmount: applyDownAmount, applyKbPrepayAmount: applyKbPrepayAmount, parseManInput: parseManInput, formatManInput: formatManInput, fmtPct: fmtPct, fmtManInput: fmtManInput,
    quoteText: quoteText, quoteModel: quoteModel, docHTML: docHTML, docText: docText, drawDoc: drawDoc, state: S, govEligible: govEligible,
    chipsFor: chipsFor, annuity: annuity, mbfRateFor: mbfRateFor, freeInterestFor: freeInterestFor, rateNoteFor: rateNoteFor, data: DATA,
    seatOptionsFor: seatOptionsFor, seatKeyFor: seatKeyFor, matchSeatByText: matchSeatByText, extOptionsFor: extOptionsFor, wheelOptionsFor: wheelOptionsFor,
    stockPctOf: stockPctOf, stockLabelOf: stockLabelOf, floorMan: floorMan, renderSeatChips: renderSeatChips, render: render, selectTrim: selectTrim,
    bondRuleFor: bondRuleFor, BOND_REGIONS: BOND_REGIONS, pmtR: pmtR, solveAnnual: solveAnnual };
})();
