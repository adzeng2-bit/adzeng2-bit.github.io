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
  var PAY_LABEL = { cash: '현금', inst: '할부', op: '운용리스', fl: '금융리스' };
  var TAX_RATE = 0.07;
  var SHOP = { site: 'HS효성더클래스 분당정자 전시장', team: '영업2팀', hall: '분당정자 전시장', rep: '임정빈 차장' };
  /* ---------------- 지방 공채(지역개발채권) 매입률 · 2026년 비사업용 승용 신규등록 기준 ----------------
     · 부산·경남·제주: 비사업용 매입 면제 → 0원
     · 전기차: 배기량 기준 지역은 매입 대상 아님 → 0원, 서울만 12% 적용 후 250만원 감면(초과분만)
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

  /* 지역 + 트림(전기·SUV·세단·배기량·인승)으로 공채 매입률을 판정한다 */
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
      if (g.n === '서울') return { rate: 12, credit: 2500000, note: '서울 · 전기차 12% 적용 후 250만원 감면(초과분만)' };
      return { rate: 0, exempt: true, note: g.n + ' · 전기차는 배기량 기준 공채 대상 아님 — 0원' };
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

  /* ---------------- state ---------------- */
  var S = {
    trimId: null, my: 'all', cls: 'all', q: '',
    pay: 'cash', cashOn: true, mbfOn: false,
    chips: [], extraManual: 0,
    creditOn: false, creditMan: 0,
    custName: '', custColor: '', custSeat: '', seatId: '', seatCost: 0, opts: [],
    region: '경기', bondRate: 8, bondAuto: true, bondDisc: 13, etc: 80000, regInclude: true,
    downPct: 20, months: 36, rate: 5.5, resid: 45,
    rateMbf: 5.58, rateKb: 6.95, rateManual: false, showRate: true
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
    /* 24개월 · 선수금 75% */
    { re: /^E 200 (EXCLUSIVE|AMG LINE)/i, my: ['26', '27'], terms: [24], down: 75 },
    { re: /^E 300 4MATIC (EXCLUSIVE|AMG LINE)/i, my: ['27'], terms: [24], down: 75 },
    /* 24개월 · 선수금 65% — 26MY */
    { re: /^E 300 4MATIC (EXCLUSIVE|AMG LINE)/i, my: ['26'], terms: [24], down: 65 },
    { re: /^S 450 4MATIC(?!.*LONG)/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLC 300 4MATIC/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLE 350 4MATIC/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLE 450 4MATIC COUP/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLE 450 d 4MATIC COUP/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLS 450 4MATIC/i, my: ['26'], terms: [24], down: 65 },
    { re: /^GLS 580 4MATIC/i, my: ['26'], terms: [24], down: 65 },
    { re: /^MAYBACH GLS 600/i, my: ['26'], terms: [24], down: 65 },
    /* 24개월 · 선수금 65% — 27MY */
    { re: /^GLC 300 4MATIC COUP/i, my: ['27'], terms: [24], down: 65 },
    { re: /^V 300 d 4MATIC/i, my: ['27'], terms: [24], down: 65 },
    /* AMG 특별할부 24·36·48개월 · 선수금 65% */
    { re: /^(MERCEDES-)?AMG GLB 35/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    { re: /^(MERCEDES-)?AMG E 53/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    { re: /^(MERCEDES-)?AMG S 63/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    { re: /^(MERCEDES-)?AMG GLE 53/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    { re: /^(MERCEDES-)?AMG GLS 63/i, my: ['26'], terms: [24, 36, 48], down: 65 },
    { re: /^(MERCEDES-)?AMG G 63/i, my: ['26', '27'], terms: [24, 36, 48], down: 65 }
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
  function mbfRateFor(t, s) {
    var fi = freeInterestFor(t);
    if (fi && fi.terms.indexOf(s.months) >= 0 && (s.downPct || 0) >= fi.down) return 0;
    var base = (t && typeof t.r === 'number') ? t.r : STANDARD_RATE;
    var adj = (TERM_ADJ[String(s.months)] || 0) + downAdj(s.downPct || 0);
    return Math.max(0, round2(base + adj));
  }
  function rateNoteFor(t, s) {
    if (!t) return '차종을 선택하면 12월 금리표가 들어갑니다';
    s = s || S;
    var months = s.months, down = s.downPct || 0;
    var fi = freeInterestFor(t);
    if (fi) {
      var cond = freeDownWord(fi);
      var okTerm = fi.terms.indexOf(months) >= 0;
      var okDown = down >= fi.down;
      if (okTerm && okDown) {
        if (s.rateManual) return '무이자 조건 충족(' + cond + ') · 금리를 수동으로 조정 중';
        return '무이자 0.00% 자동 적용 (' + cond + ')';
      }
      if (!okTerm) return cond + ' 선택 시 무이자 0.00% · 지금 ' + months + '개월';
      return cond + ' 선택 시 무이자 0.00% · 지금 선수금 ' + down + '%';
    }
    var base = typeof t.r === 'number' ? t.r : STANDARD_RATE;
    var note = '12월 금리표 ' + base.toFixed(2) + '% (60개월·선수금 30%) + 기간·선수금 보정';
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
    return sum;
  }
  function floor10(n) { return Math.floor(n / 10) * 10; }
  function floor5k(n) { return Math.floor(n / 5000) * 5000; }

  function calc(t, s) {
    var opts = optSum(s);
    var spec = t.rrp + opts;
    var cash = 0, mbf = 0;
    if (s.cashOn && t.cash) {
      cash = t.cash.amt || 0;
      if (opts && t.cash.p != null) cash += floor10(opts * t.cash.p / 100);
    }
    if (s.mbfOn && t.mbf && t.mbf.amt) {
      mbf = t.mbf.amt;
      if (opts && t.mbf.p != null) mbf += floor10(opts * t.mbf.p / 100);
    }
    var extraPct = extraPctOf(t, s);
    var extra = Math.round(spec * extraPct / 100);
    /* 계산서 금액(할인 후 최종 차량가)은 만원 단위 — 천원 이하 버림, 이후 취득세·선수금·할부·월납입금이 이 금액 기준 */
    var car = floorMan(Math.max(0, spec - cash - mbf - extra));

    /* 등록비 — 취득세 과세표준은 차량가 ÷ 1.1 (VAT 제외) */
    var base = car / 1.1;
    var taxRaw = floor10(base * TAX_RATE);
    var credit = s.creditOn ? Math.min(Math.round((s.creditMan || 0) * 10000), taxRaw) : 0;
    var tax = Math.max(0, taxRaw - credit);
    var rule = bondRuleFor(s.region, t);
    var bondAuto = s.bondAuto !== false;
    var bondRate = bondAuto ? rule.rate : (typeof s.bondRate === 'number' ? s.bondRate : rule.rate);
    var bond = (bondAuto && rule.fixed) ? rule.fixed : floor5k(base * bondRate / 100);
    if (bondAuto && rule.credit) bond = Math.max(0, bond - rule.credit);
    var bondLoss = Math.round(bond * (s.bondDisc || 0) / 100);
    var etc = Math.max(0, Math.round(s.etc || 0));
    var reg = tax + bondLoss + etc;
    var total = car + (s.regInclude === false ? 0 : reg);
    var discount = cash + mbf + extra;

    var out = {
      rrp: t.rrp, opts: opts, spec: spec, cash: cash, mbf: mbf, extra: extra, extraPct: extraPct,
      car: car, base: base, taxRaw: taxRaw, credit: credit, tax: tax,
      bond: bond, bondRate: bondRate, bondLoss: bondLoss, etc: etc, reg: reg, bondNote: rule.note, bondAuto: bondAuto,
      total: total, fee: reg,
      discount: discount, discountPct: spec ? discount / spec * 100 : 0,
      down: Math.round(car * s.downPct / 100), principal: 0,
      monthly: 0, payTotal: 0, finCost: 0, residual: 0, cp: 0, burden: 0,
      rate: s.pay === 'inst' ? (s.rateMbf || 0) : s.rate
    };

    var i = out.rate / 1200;
    var n = s.months;
    if (s.pay === 'inst') {
      out.principal = Math.max(0, car - out.down);
      out.monthly = annuity(out.principal, i, n);
      out.payTotal = out.monthly * n;
      out.finCost = Math.max(0, out.payTotal - out.principal);
      out.cp = Math.round(out.principal * CP_PCT / 100);
      out.burden = car + out.finCost + out.cp;
    } else if (s.pay === 'op' || s.pay === 'fl') {
      out.principal = Math.max(0, car - out.down);
      out.residual = Math.min(Math.round(car * s.resid / 100), out.principal);
      var dep = Math.max(0, out.principal - out.residual);
      out.monthly = annuity(dep, i, n) + out.residual * i;
      out.payTotal = out.monthly * n;
      out.finCost = Math.max(0, out.payTotal - dep);
      out.burden = out.down + out.payTotal;
    }
    return out;
  }

  /* KB캐피탈 할부 — MBF 금융할인 미적용, KB 금리 */
  function calcKb(t, s) {
    var rrp = t.rrp + optSum(s);
    var cash = (s.cashOn && t.cash && t.cash.amt) ? t.cash.amt + (optSum(s) && t.cash.p != null ? floor10(optSum(s) * t.cash.p / 100) : 0) : 0;
    var extraPct = extraPctOf(t, s);
    var extra = Math.round(rrp * extraPct / 100);
    var car = floorMan(Math.max(0, rrp - cash - extra));
    var down = Math.round(car * s.downPct / 100);
    var principal = Math.max(0, car - down);
    var i = (s.rateKb || 0) / 1200;
    var n = s.months;
    var monthly = annuity(principal, i, n);
    var payTotal = monthly * n;
    var finCost = Math.max(0, payTotal - principal);
    var cp = Math.round(principal * CP_PCT / 100);
    return {
      car: car, cash: cash, extra: extra, down: down, principal: principal,
      monthly: monthly, payTotal: payTotal, finCost: finCost, cp: cp,
      burden: car + finCost + cp, rate: s.rateKb || 0
    };
  }

  function isMy27S(t) {
    return t.my === '27' && (t.cls === 'S' || /^Maybach S /.test(t.name));
  }
  function isTevPlus(t) {
    return t.cls === 'S' || t.cls === 'Maybach' || t.cls === 'AMG' || t.cls === 'G' ||
      /^GLS /.test(t.name) || /^EQS /.test(t.name);
  }
  function conquestPct(t) {
    if (t.my === '26' && /Maybach S 680|Maybach GLS 600|Maybach EQS 680/.test(t.name)) return 7;
    if (isMy27S(t)) return 2;
    if (t.my === '27' && /^V 300 d/.test(t.name)) return 2;
    if ((t.cls === 'GLC' || /^AMG GLC /.test(t.name)) && t.fuel !== '전기') return 1;
    if (t.cls === 'GLE' || /^AMG GLE /.test(t.name)) return 1;
    return 0;
  }
  function chipsFor(t) {
    var list = [];
    if (isMy27S(t)) list.push({ id: 's_ret', label: 'S→S 재구매 +4%', pct: 4 });
    var rep = (t.my === '26' && /Maybach S 680|Maybach GLS 600|Maybach EQS 680/.test(t.name)) ? 9 : (isTevPlus(t) ? 2 : 1);
    list.push({ id: 'rep', label: '재구매 +' + rep + '%', pct: rep });
    if (isMy27S(t)) {
      list.push({ id: 's_trd', label: 'S→S 트레이드인 +3%', pct: 3 });
      list.push({ id: 'trd', label: '트레이드인 +1%', pct: 1 });
    } else if (t.cls !== 'V') {
      list.push({ id: 'trd', label: '트레이드인 +1%', pct: 1 });
    }
    var cq = conquestPct(t);
    if (cq > 0) {
      list.push({ id: 'conq', label: '타브랜드 +' + cq + '%' + (isMy27S(t) ? '(+EW)' : ''), pct: cq });
    }
    if (govEligible(t)) list.push({ id: 'gov', label: '협약기업 +7%', pct: 7 });
    list.push({ id: 'mou_emp', label: '제휴 임직원 +2%', pct: 2 });
    list.push({ id: 'mou_ceo', label: '제휴 CEO +5%', pct: 5 });
    if (isTevPlus(t) && t.cls !== 'G') {
      var smePct = (t.my === '26' && /^Maybach S /.test(t.name)) ? 4 : 2;
      list.push({ id: 'sme', label: '중소법인 +' + smePct + '%', pct: smePct });
    }
    list.push({ id: 'show', label: '전시차 +1%', pct: 1 });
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
    var sum = 0;
    var opts = chipsFor(t);
    for (var k = 0; k < opts.length; k++) if (s.chips.indexOf(opts[k].id) >= 0) sum += opts[k].pct;
    return Math.min(25, round1(sum + (s.extraManual || 0)));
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
    if (S.seatCost > 0) L.push('· 옵션 시트 ' + ((S.custSeat || '').trim() || '유료 시트') + ' +' + won(Math.round(S.seatCost)) + '원');
    optionRows().forEach(function (o) {
      L.push('· 옵션 ' + (o.n || '추가 옵션') + ' +' + won(Math.round(o.a || 0)) + '원');
    });
    if (c.cash) L.push('· 프로모션 할인 -' + won(c.cash) + '원' + (t.cash && t.cash.p ? ' (' + t.cash.p + '%)' : ''));
    if (c.mbf) L.push('· 금융 할인 -' + won(c.mbf) + '원 (' + (t.mbf ? t.mbf.label : '금융') + ')');
    if (c.extra) L.push('· 추가 할인 -' + won(c.extra) + '원 (' + pctText(c.extraPct) + ')');
    L.push('· 최종 차량가 ' + won(c.car) + '원');
    L.push('· 취득세 ' + won(c.tax) + '원' + (c.credit ? ' (감면 ' + won(c.credit) + '원 반영)' : ''));
    L.push('· 공채 할인 매도 (' + S.region + ') ' + won(c.bondLoss) + '원');
    L.push('· 부대비용 ' + won(c.etc) + '원');
    L.push('· 등록비 합계 ' + won(c.reg) + '원');
    L.push((S.regInclude === false ? '· 차량 최종가 ' : '· 예상 총 구매비용 ') + won(c.total) + '원');
    if (S.pay !== 'cash') {
      L.push('');
      if (S.pay === 'inst') {
        var kb = calcKb(t, S);
        var rs = rateShown();
        L.push('· 할부 ' + S.months + '개월 / 선수금 ' + S.downPct + '% (' + won(c.down) + '원) 기준');
        L.push('· [MBF] ' + (rs ? (c.rate === 0 ? '무이자 0%' : '연 ' + (Math.round(c.rate * 100) / 100) + '%') + ' → ' : '') + '월 약 ' + won(Math.round(c.monthly / 1000) * 1000) + '원 / 총 납입 ' + won(c.payTotal) + '원');
        L.push('· [KB캐피탈] ' + (rs ? '연 ' + (Math.round(kb.rate * 100) / 100) + '% → ' : '') + '월 약 ' + won(Math.round(kb.monthly / 1000) * 1000) + '원 / 총 납입 ' + won(kb.payTotal) + '원');
      } else {
        L.push('· ' + PAY_LABEL[S.pay] + ' ' + S.months + '개월 / 보증금 ' + S.downPct + '% (' + won(c.down) + '원) / 잔존가치 ' + S.resid + '% (' + won(c.residual) + '원)' + (rateShown() ? ' / 연 ' + S.rate + '% 기준' : ''));
        L.push('· 예상 월 리스료 약 ' + won(Math.round(c.monthly / 1000) * 1000) + '원');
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
      'custName', 'custColor', 'custSeat', 'seatPickWrap', 'seatChips', 'seatNote', 'seatAmt', 'selSeat', 'validChip', 'optList', 'optAdd', 'optTxt',
      'regionSel', 'bondRate', 'bondDesc', 'bondAmt', 'discDown', 'discUp', 'discTxt', 'etcInput',
      'regAmt', 'regSw', 'docBtn', 'qsheet', 'docWrap', 'docStatus', 'docSave', 'docCopy',
      'totalNum', 'gauge', 'lgCar', 'lgTax', 'lgFee', 'discSum', 'discSumVal', 'discSumPct',
      'paySeg2', 'finCashNote', 'finBody', 'monthlyLabel', 'monthlyNum', 'downLabel', 'downTxt',
      'downAmt', 'downRange', 'monthSeg', 'rateRange', 'rateTxt', 'residBlock', 'residRange', 'residTxt',
      'finTotal', 'finCost', 'finExtraLabel', 'finExtra', 'barTotal', 'copyBtn', 'copyBtn2', 'sheet',
      'quoteText', 'copyStatus', 'copyAgain', 'toast',
      'instBlock', 'leaseBlock', 'mbfMonthly', 'mbfRateChip', 'mbfTermChip', 'mbfCar', 'mbfDown',
      'mbfPay', 'mbfCost', 'mbfCp', 'mbfBurden', 'mbfWin', 'kbMonthly', 'kbRateChip', 'kbTermChip',
      'kbCar', 'kbDown', 'kbPay', 'kbCost', 'kbCp', 'kbBurden', 'kbWin', 'cmpDiff', 'cmpNote',
      'mbfRateRange', 'kbRateRange', 'kbRateTxt', 'rateAutoBtn', 'rateSrc', 'rateLeaseTxt', 'rateShowSw', 'cardMbf', 'cardKb',
      'freeBtn'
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

  function seatOptionsFor(t) {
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

  function renderSeatChips() {
    var t = trimById(S.trimId);
    if (!t || !el.seatPickWrap) {
      if (el.seatPickWrap) el.seatPickWrap.hidden = true;
      return;
    }
    var opts = seatOptionsFor(t);
    el.seatPickWrap.hidden = false;
    el.seatChips.innerHTML = opts.map(function (o) {
      var on = S.seatId === o.id ? ' class="on"' : '';
      return '<button type="button"' + on + ' data-seat="' + o.id + '">' + esc(o.label) + '</button>';
    }).join('');
    var picked = null;
    for (var k = 0; k < opts.length; k++) if (opts[k].id === S.seatId) picked = opts[k];
    if (el.selSeat) {
      el.selSeat.textContent = S.seatCost > 0
        ? '시트 · ' + ((S.custSeat || '').trim() || '유료 시트') + ' +' + man(S.seatCost) + '만'
        : '시트 · ' + ((S.custSeat || '').trim() || '기본');
    }
    if (el.seatAmt) {
      el.seatAmt.textContent = S.seatCost > 0 ? '+' + won(S.seatCost) + '원' : '+0원';
      el.seatAmt.className = 'seat-amt num' + (S.seatCost > 0 ? ' on' : '');
    }
    if (S.seatCost > 0) {
      el.seatNote.textContent = '시트 +' + won(S.seatCost) + '원을 차량가에 더한 뒤 할인·등록비를 다시 계산했습니다.' +
        (picked && picked.note ? ' ' + picked.note : '');
      el.seatNote.style.color = 'var(--gold)';
    } else if (picked && picked.note) {
      el.seatNote.textContent = picked.note;
      el.seatNote.style.color = 'var(--gold)';
    } else if (opts.length > 1) {
      el.seatNote.textContent = '유료 시트를 누르면 차량가·월 납입금에 바로 합산됩니다.';
      el.seatNote.style.color = '';
    } else {
      var only = opts[0];
      el.seatNote.textContent = (only && only.note) ? only.note : '이 트림은 별도 시트 유료 옵션이 없는 기본 사양입니다.';
      el.seatNote.style.color = '';
    }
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
      var real = (e.cash || (e.mbf && e.mbf.amt)) ? won(e.rrp - (e.cash ? e.cash.amt : 0) - (e.mbf && e.mbf.amt ? e.mbf.amt : 0)) : '';
      html.push(
        '<button type="button" class="trim' + (e.id === S.trimId ? ' cur' : '') + '" data-id="' + e.id + '" role="option">' +
          '<span class="t-l">' +
            '<span class="t-name">' + e.name + '</span>' +
            '<span class="t-meta"><b>MY' + e.my + '</b><i>' + fuelTag(e.fuel) + '</i>' +
              (off ? '<em>' + off + '</em>' : '<em class="none">할인 없음</em>') +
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
      el.selHint.textContent = '12월 프로모션';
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

  function render() {
    var t = trimById(S.trimId);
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
        el.cashDesc.textContent = (t.cash.p ? t.cash.p + '% · ' : '지원금 · ') + '12월 프로모션';
        el.cashAmt.textContent = '−' + won(t.cash.amt);
        el.cashAmt.className = 'amt num ' + (S.cashOn ? 'neg' : 'off');
        el.cashSw.disabled = false;
        el.cashSw.classList.toggle('on', S.cashOn);
      } else {
        el.cashDesc.textContent = '12월 공지 할인 없음 · 직접 입력';
        el.cashAmt.textContent = '—';
        el.cashAmt.className = 'amt num off';
        el.cashSw.disabled = true;
        el.cashSw.classList.remove('on');
      }
      if (t.mbf && t.mbf.amt) {
        el.mbfTag.textContent = t.mbf.label.replace(/\s*[\d.]+%/, '') || 'MBF';
        el.mbfDesc.textContent = t.mbf.label + (t.mbf.amt ? ' · ' + won(t.mbf.amt) + '원' : '') + ' (금융 이용 시)';
        el.mbfAmt.textContent = '−' + won(t.mbf.amt);
        el.mbfAmt.className = 'amt num ' + (S.mbfOn ? 'neg' : 'off');
        el.mbfSw.disabled = false;
        el.mbfSw.classList.toggle('on', S.mbfOn);
      } else if (t.mbf) {
        el.mbfTag.textContent = 'MBF';
        el.mbfDesc.textContent = /무이자/.test(t.mbf.label)
          ? t.mbf.label + (rateShown() ? ' · 금리 0%로 보려면 금리 슬라이더를 0%로' : '')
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

    // extra discount
    var exPct = t ? extraPctOf(t, S) : 0;
    var exWon = t ? Math.round((t.rrp + optSum(S)) * exPct / 100) : 0;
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
    if (sumOpt) {
      var optLabel = '+' + won(sumOpt) + '원 반영';
      if (S.seatCost > 0 && optionRows().length > 0) optLabel += ' (시트 ' + man(S.seatCost) + '만 포함)';
      else if (S.seatCost > 0) optLabel += ' (유료 시트)';
      el.optTxt.textContent = optLabel;
    } else {
      el.optTxt.textContent = '없음';
    }
    el.optTxt.style.color = sumOpt ? '' : 'var(--dim-2)';
    renderOpts();

    // tax / credit / registration
    var c = t ? calc(t, S) : null;
    if (c) {
      el.taxDesc.textContent = '과세표준(차량가 ÷ 1.1) ' + won(Math.floor(c.base)) + '원';
      el.taxAmt.textContent = won(c.tax) + '원';
    } else {
      el.taxDesc.textContent = '과세표준(차량가 ÷ 1.1) —';
      el.taxAmt.textContent = '—';
    }
    var isEV = t && t.fuel === '전기';
    var isPHEV = t && t.fuel === 'PHEV';
    if (!t) {
      el.creditDesc.textContent = '차종을 선택하세요';
      el.creditSw.classList.remove('on');
      el.creditSw.disabled = true;
      el.creditWrap.hidden = true;
    } else {
      el.creditSw.disabled = false;
      el.creditSw.classList.toggle('on', S.creditOn);
      el.creditWrap.hidden = !S.creditOn;
      if (isEV) el.creditDesc.textContent = '전기차 취득세 140만원 감면 (GLB electric은 등재 예정)';
      else if (isPHEV) el.creditDesc.textContent = '플러그인 하이브리드 — 감면액 직접 확인';
      else el.creditDesc.textContent = '해당 없음 — 필요 시 직접 입력';
      el.creditInput.value = String(S.creditMan);
      el.creditInput.disabled = !S.creditOn;
    }
    if (c) {
      var rule = t ? bondRuleFor(S.region, t) : null;
      if (S.bondAuto === false) {
        el.bondDesc.textContent = S.region + ' · 매입률 직접 입력 ' + c.bondRate + '%' + (rule ? ' (자동 ' + rule.rate + '%)' : '');
      } else {
        el.bondDesc.textContent = c.bondNote;
      }
      el.bondAmt.textContent = won(c.bond) + '원';
      el.regAmt.textContent = won(c.reg) + '원';
    } else {
      el.bondDesc.textContent = '과세표준 × 매입률 · ' + S.region;
      el.bondAmt.textContent = '—';
      el.regAmt.textContent = '—';
    }
    el.discTxt.textContent = S.bondDisc + '%';
    el.regSw.classList.toggle('on', S.regInclude !== false);
    if (document.activeElement !== el.etcInput) el.etcInput.value = String(Math.round(S.etc || 0));
    if (document.activeElement !== el.bondRate) el.bondRate.value = String(c ? c.bondRate : S.bondRate);
    if (el.regionSel.value !== S.region) el.regionSel.value = S.region;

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
    } else {
      el.totalNum.textContent = '—';
      el.lgCar.textContent = '—'; el.lgTax.textContent = '—'; el.lgFee.textContent = '—';
      el.discSum.hidden = true;
      el.gauge.children[0].style.width = '100%';
      el.gauge.children[1].style.width = '0%';
      el.gauge.children[2].style.width = '0%';
    }

    // finance
    var isCash = S.pay === 'cash';
    var isInst = S.pay === 'inst';
    var isLease = (S.pay === 'op' || S.pay === 'fl');
    el.finCashNote.hidden = !isCash;
    el.finBody.hidden = isCash;
    el.instBlock.hidden = !isInst;
    el.leaseBlock.hidden = !isLease;
    el.downLabel.textContent = isInst ? '선수금' : '보증금';
    el.finExtraLabel.textContent = '잔존가치';
    el.downRange.value = String(S.downPct);
    setFill(el.downRange);
    el.downTxt.textContent = S.downPct + '%';

    if (isInst) {
      el.downAmt.textContent = c ? won(c.down) + '원' : '—';
      var kb = t ? calcKb(t, S) : null;
      var mr = Math.round(S.rateMbf * 100) / 100;
      var kr = Math.round(S.rateKb * 100) / 100;
      el.mbfRateChip.textContent = mr.toFixed(2);
      el.kbRateChip.textContent = kr.toFixed(2);
      el.mbfTermChip.textContent = S.months;
      el.kbTermChip.textContent = S.months;
      el.mbfRateRange.value = String(S.rateMbf); setFill(el.mbfRateRange);
      el.kbRateRange.value = String(S.rateKb); setFill(el.kbRateRange);
      el.rateTxt.textContent = '연 ' + mr.toFixed(2) + '%';
      el.kbRateTxt.textContent = '연 ' + kr.toFixed(2) + '%';
      el.rateSrc.textContent = rateNoteFor(t, S);
      el.rateAutoBtn.textContent = S.rateManual ? '수동' : '자동';
      el.rateAutoBtn.classList.toggle('manual', !!S.rateManual);
      if (el.freeBtn) {
        var finfo = freeInterestFor(t);
        var needJump = finfo && (S.downPct || 0) < finfo.down;
        el.freeBtn.hidden = !needJump;
        if (needJump) el.freeBtn.textContent = '선수금 ' + finfo.down + '%로 맞추기';
      }
      el.cardMbf.classList.toggle('on', true);

      if (c && kb) {
        el.mbfMonthly.textContent = won(c.monthly);
        el.mbfCar.textContent = won(c.car);
        el.mbfDown.textContent = won(c.down);
        el.mbfPay.textContent = won(c.payTotal);
        el.mbfCost.textContent = won(c.finCost);
        el.mbfCp.textContent = won(c.cp);
        el.mbfBurden.textContent = won(c.burden);

        el.kbMonthly.textContent = won(kb.monthly);
        el.kbCar.textContent = won(kb.car);
        el.kbDown.textContent = won(kb.down);
        el.kbPay.textContent = won(kb.payTotal);
        el.kbCost.textContent = won(kb.finCost);
        el.kbCp.textContent = won(kb.cp);
        el.kbBurden.textContent = won(kb.burden);

        var dMonth = kb.monthly - c.monthly;
        var dTotal = kb.burden - c.burden;
        var mbfBetter = dMonth >= 0;
        el.mbfWin.hidden = !mbfBetter;
        el.kbWin.hidden = mbfBetter;
        if (Math.abs(dMonth) < 500) {
          el.cmpDiff.innerHTML = '두 조건이 거의 같습니다 — 월 차이 <b>' + won(Math.abs(dMonth)) + '원</b>';
        } else {
          el.cmpDiff.innerHTML = (mbfBetter ? 'MBF' : 'KB캐피탈') + '가 월 <b>' + won(Math.abs(dMonth)) + '원</b> 저렴 · ' +
            S.months + '개월 총 <b>' + won(Math.abs(dTotal)) + '원</b> 차이';
        }
        var gap = kb.car - c.car;
        el.cmpNote.textContent = (gap > 0 ? 'KB는 MBF 금융할인 ' + won(gap) + '원 미적용(현금할인만) · ' : '') +
          '취급수수료 1% 추정 · 취득세·등록비는 양쪽 동일하게 별도';
      } else {
        ['mbfMonthly', 'mbfCar', 'mbfDown', 'mbfPay', 'mbfCost', 'mbfCp', 'mbfBurden',
          'kbMonthly', 'kbCar', 'kbDown', 'kbPay', 'kbCost', 'kbCp', 'kbBurden'].forEach(function (id) { el[id].textContent = '—'; });
        el.mbfWin.hidden = true; el.kbWin.hidden = true;
        el.cmpDiff.textContent = '차종을 선택하면 MBF · KB캐피탈 두 조건으로 계산합니다.';
        el.cmpNote.textContent = 'KB는 MBF 금융할인 미적용 · 취급수수료 CP 1% 반영';
      }
    } else if (isLease) {
      el.downAmt.textContent = c ? won(c.down) + '원' : '—';
      el.rateRange.value = String(S.rate);
      setFill(el.rateRange);
      el.residRange.value = String(S.resid);
      setFill(el.residRange);
      el.rateLeaseTxt.textContent = '연 ' + (Math.round(S.rate * 10) / 10) + '%';
      el.residTxt.textContent = S.resid + '%';
      if (c) {
        el.monthlyNum.textContent = won(c.monthly);
        el.finTotal.textContent = won(c.payTotal) + '원';
        el.finCost.textContent = won(c.finCost) + '원';
        el.finExtra.textContent = won(c.residual) + '원';
      } else {
        el.monthlyNum.textContent = '0';
        el.finTotal.textContent = '—';
        el.finCost.textContent = '—';
        el.finExtra.textContent = '—';
      }
    }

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
    if (!t || S.rateManual) return;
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
    save('chips', S.chips);
    save('extra', S.extraManual);
    save('opts', S.opts);
    save('seatId', S.seatId);
    save('seatCost', S.seatCost);
    save('custSeat', S.custSeat);
    if (t.fuel === '전기') { S.creditOn = true; S.creditMan = 140; }
    else { S.creditOn = false; S.creditMan = 0; }
    save('creditOn', S.creditOn);
    save('creditMan', S.creditMan);
    S.cashOn = !!(t.cash && t.cash.amt);
    if (S.pay !== 'cash' && t.mbf && t.mbf.amt) S.mbfOn = true;
    else S.mbfOn = false;
    save('cashOn', S.cashOn);
    save('mbfOn', S.mbfOn);

    S.rateManual = false;
    save('rateManual', false);
    S.bondAuto = true;   /* 트림이 바뀌면 공채 매입률을 새 차종 기준으로 다시 판정 */
    save('bondAuto', true);
    syncMbfRate();

    renderSelected();
    renderSeatChips();
    render();
    renderList();
    if (scroll) {
      var target = document.querySelector('.sec-total');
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
        if (id === 'conq') drop = ['s_ret', 'rep', 'trd', 's_trd'];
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
      if (extraPctOf(trimById(S.trimId), S) >= 25) {
        S.extraManual = Math.max(0, 25 - chipsSum());
      }
      save('chips', S.chips);
      save('extra', S.extraManual);
      render();
    });

    el.extraRange.addEventListener('input', function () {
      var t = trimById(S.trimId);
      var v = parseFloat(el.extraRange.value) || 0;
      var sum = chipsSum();
      if (v < sum) {
        S.chips = [];
        save('chips', S.chips);
        sum = 0;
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
      var sum = chipsSum();
      if (pct < sum) { S.chips = []; save('chips', S.chips); sum = 0; }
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
      S.creditOn = !S.creditOn;
      save('creditOn', S.creditOn);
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
    if (el.freeBtn) {
      el.freeBtn.addEventListener('click', function () {
        var t = trimById(S.trimId);
        var fi = freeInterestFor(t);
        if (!fi) return;
        S.downPct = fi.down;
        if (fi.terms.indexOf(S.months) < 0) S.months = fi.terms[0];
        save('down', S.downPct);
        save('months', S.months);
        S.rateManual = false;
        save('rateManual', false);
        syncMbfRate();
        render();
        toast('선수금 ' + S.downPct + '% · ' + S.months + '개월로 맞췄습니다');
      });
    }
    el.monthSeg.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-m]');
      if (!b) return;
      S.months = parseInt(b.getAttribute('data-m'), 10);
      save('months', S.months);
      syncMbfRate();
      render();
    });
    el.mbfRateRange.addEventListener('input', function () {
      S.rateMbf = Math.round((parseFloat(el.mbfRateRange.value) || 0) * 100) / 100;
      S.rateManual = true;
      save('rateMbf', S.rateMbf);
      save('rateManual', true);
      render();
    });
    el.kbRateRange.addEventListener('input', function () {
      S.rateKb = Math.round((parseFloat(el.kbRateRange.value) || 0) * 100) / 100;
      save('rateKb', S.rateKb);
      render();
    });
    el.rateAutoBtn.addEventListener('click', function () {
      S.rateManual = false;
      save('rateManual', false);
      syncMbfRate();
      render();
      toast('12월 금리표로 다시 맞췄습니다');
    });
    el.rateRange.addEventListener('input', function () {
      S.rate = parseFloat(el.rateRange.value) || 0;
      save('rate', S.rate);
      render();
    });
    el.residRange.addEventListener('input', function () {
      S.resid = parseFloat(el.residRange.value) || 0;
      save('resid', S.resid);
      render();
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

    /* ---- 견적서 ---- */
    el.docBtn.addEventListener('click', openDoc);
    el.qsheet.addEventListener('click', function (ev) {
      if (ev.target.hasAttribute('data-close')) closeDoc();
    });
    el.docCopy.addEventListener('click', function () {
      var m = docModelCache || quoteModel();
      if (!m) return;
      copyText(docText(m), function (ok) {
        el.docStatus.textContent = ok ? '복사됨' : '길게 눌러 복사';
        el.docStatus.style.color = ok ? '' : '#E8A0A0';
        if (ok) toast('견적서를 복사했습니다');
      });
    });
    el.docSave.addEventListener('click', function (ev) {
      ev.preventDefault();
      var m = docModelCache || quoteModel();
      if (!m) return;
      var name = '견적서_' + (m.custRaw || '고객') + '_' + m.qno + '.png';
      var url;
      try {
        url = drawDoc(m).toDataURL('image/png');
      } catch (e) {
        el.docStatus.textContent = '이미지 생성 실패';
        return;
      }
      el.docSave.href = url;
      el.docSave.download = name;
      try {
        var a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch (e2) {}
      el.docStatus.textContent = '이미지 저장';
      toast('이미지를 저장합니다');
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

  /* ================= 고객 견적서 ================= */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function kindLabel() {
    if (S.pay === 'cash') return { t: '현금 견적서', s: '현금 결제 · 등록비 포함 기준' };
    if (S.pay === 'inst') return { t: '할부 견적서', s: 'MBF · KB캐피탈 할부 비교' };
    if (S.pay === 'op') return { t: '운용리스 견적서', s: '운용리스 조건 기준' };
    return { t: '금융리스 견적서', s: '금융리스 조건 기준' };
  }
  function quoteModel() {
    var t = trimById(S.trimId);
    if (!t) return null;
    var c = calc(t, S);
    var d = new Date();
    var pe = promoEnd();
    var kl = kindLabel();
    var price = [{ l: '차량 가격 (소비자가)', v: won(t.rrp), k: '' }];
    if (S.seatCost > 0) {
      price.push({ l: '옵션 · 시트 (' + ((S.custSeat || '').trim() || '유료 시트') + ')', v: '+' + won(Math.round(S.seatCost)), k: '' });
    }
    optionRows().forEach(function (o) {
      price.push({ l: '옵션 · ' + (o.n || '추가 옵션'), v: '+' + won(Math.round(o.a || 0)), k: '' });
    });
    if (c.cash) price.push({ l: '프로모션 할인' + (t.cash && t.cash.p ? ' ' + t.cash.p + '%' : ''), v: '−' + won(c.cash), k: 'neg' });
    if (c.mbf) price.push({ l: '금융 할인 · ' + (t.mbf ? t.mbf.label : 'MBF'), v: '−' + won(c.mbf), k: 'neg' });
    if (c.extra) price.push({ l: '추가 할인 ' + pctText(c.extraPct), v: '−' + won(c.extra), k: 'neg' });
    if (c.discount) price.push({ l: '총 할인', v: '−' + won(c.discount), k: 'sum' });
    price.push({ l: '차량 최종가', v: won(c.car), k: 'sum' });

    var reg = [
      { l: '취득세 7%', v: won(c.tax) },
      { l: '공채 할인 매도 · ' + S.region, v: won(c.bondLoss) },
      { l: '부대비용', v: won(c.etc) }
    ];
    var taxBase = '과세표준 ' + won(Math.floor(c.base)) + '원 · 차량가 ÷ 1.1(VAT 제외)'
      + (c.credit ? ' · 친환경 감면 ' + won(c.credit) + '원 반영' : '');

    var fin = [];
    if (S.pay === 'inst') {
      var kb = calcKb(t, S);
      var rs = rateShown();
      fin.push({ k: 'MBF 할부', t: S.months + '개월 · 선수금 ' + S.downPct + '%(' + won(c.down) + '원)' + (rs ? ' · ' + (c.rate === 0 ? '무이자 0.00%' : '연 ' + (Math.round(c.rate * 100) / 100).toFixed(2) + '%') : '') + ' → 월 ' + won(Math.round(c.monthly)) + '원' });
      fin.push({ k: 'KB캐피탈', t: S.months + '개월 · 선수금 ' + S.downPct + '%' + (rs ? ' · 연 ' + (Math.round(kb.rate * 100) / 100).toFixed(2) + '%' : '') + ' → 월 ' + won(Math.round(kb.monthly)) + '원' });
      fin.push({ k: '총 납입액', t: 'MBF ' + won(Math.round(c.payTotal)) + '원 / KB ' + won(Math.round(kb.payTotal)) + '원 (취급수수료 1% 별도 · 심사 결과에 따라 달라짐)' });
    } else if (S.pay !== 'cash') {
      fin.push({ k: PAY_LABEL[S.pay], t: S.months + '개월 · 보증금 ' + S.downPct + '%(' + won(c.down) + '원) · 잔존가치 ' + S.resid + '%(' + won(c.residual) + '원)' + (rateShown() ? ' · 연 ' + S.rate + '%' : '') + ' → 월 ' + won(Math.round(c.monthly)) + '원' });
      fin.push({ k: '총 납입액', t: won(Math.round(c.payTotal)) + '원 · 자동차세·보험 별도' });
    }

    return {
      kind: kl.t, kindSub: kl.s,
      qno: d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()),
      date: d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일',
      valid: pe ? pe.text + '까지' : '',
      cust: (S.custName || '').trim() ? (S.custName || '').trim() + ' 고객님' : '—',
      custRaw: (S.custName || '').trim(),
      rep: SHOP.rep, team: SHOP.team, hall: SHOP.hall, shop: SHOP.site,
      model: familyPrefix(t) + t.name, my: t.my, fuel: fuelTag(t.fuel),
      color: (S.custColor || '').trim() || '—',
      seat: (S.custSeat || '').trim() || '—',
      price: price, reg: reg, regSum: c.reg, car: c.car, taxBase: taxBase,
      total: c.total,
      totalLabel: S.regInclude === false ? '차량 최종가' : '총 예상 금액',
      totalSub: S.regInclude === false ? '등록비는 별도입니다' : '차량 최종가 ' + won(c.car) + '원 + 등록비 ' + won(c.reg) + '원',
      fin: fin,
      note: '본 견적서는 상담·참고용으로 작성되었으며 확정 견적이 아닙니다. ' + (pe ? pe.y + '년 ' + pe.mo + '월' : '12월') + ' 프로모션 기준으로 재고와 조건에 따라 달라질 수 있으니, 정확한 금액은 담당 영업사원에게 확인해 주세요.'
    };
  }

  function docLine(l, v, k) {
    return '<div class="doc-line' + (k === 'sum' ? ' sum' : '') + '"><span>' + l + '</span><b>' + v + '</b></div>';
  }

  function docHTML(m) {
    var h = ['<div class="doc">'];
    h.push('<div class="doc-top"><div class="doc-shop"><b>' + m.shop + '</b>' + m.rep + ' · ' + m.team + ' · ' + m.hall + '</div>' +
      '<div><p class="doc-title">견 적 서</p><p class="doc-kind">' + m.kind + '</p></div></div>');
    h.push('<div class="doc-grid">');
    [['견적번호', m.qno], ['작성일', m.date], ['유효기간', m.valid], ['견적 종류', m.kind],
      ['고객명', m.cust], ['담당자', m.rep], ['소속', m.team], ['전시장', m.hall]].forEach(function (r) {
      h.push('<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>');
    });
    h.push('</div>');
    h.push('<p class="doc-sec">차량 정보</p>');
    h.push(docLine('모델', m.model + ' (MY' + m.my + ')', ''));
    h.push(docLine('연료', m.fuel, ''));
    h.push(docLine('외장 색상', m.color, ''));
    h.push(docLine('시트', m.seat, ''));
    h.push('<p class="doc-sec">가격 내역</p><div class="doc-cols"><div>');
    m.price.forEach(function (r) { h.push(docLine(r.l, r.v, r.k)); });
    h.push('</div><div>');
    h.push(docLine('등록비(예상)', won(m.regSum), 'sum'));
    m.reg.forEach(function (r) { h.push(docLine(r.l, r.v, '')); });
    h.push('</div></div>');
    h.push('<p class="doc-cap">' + m.taxBase + '</p>');
    h.push('<div class="doc-tot"><span>' + m.totalLabel + '</span><b>' + won(m.total) + ' 원</b><i>' + m.totalSub + '</i></div>');
    if (m.fin.length) {
      h.push('<div class="doc-fin">');
      m.fin.forEach(function (f) { h.push('<p><b>' + f.k + '</b> ' + f.t + '</p>'); });
      h.push('</div>');
    }
    h.push('<p class="doc-note">' + m.note + (m.valid ? ' 유효기간: ' + m.valid + '.' : '') + '</p>');
    h.push('<div class="doc-foot"><span>위와 같이 견적합니다.</span><span>' + m.date + ' · ' + m.shop + '</span></div>');
    h.push('</div>');
    return h.join('');
  }

  function docText(m) {
    var L = [];
    L.push('[견 적 서] ' + m.shop);
    L.push(m.rep + ' · ' + m.team + ' · ' + m.hall);
    L.push('');
    L.push('견적번호 ' + m.qno + ' · 작성일 ' + m.date + (m.valid ? ' · 유효기간 ' + m.valid : ''));
    L.push('견적 종류 ' + m.kind);
    L.push('고객명 ' + m.cust + ' · 담당 ' + m.rep);
    L.push('');
    L.push('[차량 정보]');
    L.push('· 모델 ' + m.model + ' (MY' + m.my + ')');
    L.push('· 연료 ' + m.fuel + ' · 외장 ' + m.color + ' · 시트 ' + m.seat);
    L.push('');
    L.push('[가격 내역]');
    m.price.forEach(function (r) { L.push('· ' + r.l + ' ' + r.v + '원'); });
    L.push('· 등록비(예상) ' + won(m.regSum) + '원');
    m.reg.forEach(function (r) { L.push('   - ' + r.l + ' ' + r.v + '원'); });
    L.push('   (' + m.taxBase + ')');
    L.push('');
    L.push('[' + m.totalLabel + '] ' + won(m.total) + '원');
    L.push(m.totalSub);
    if (m.fin.length) {
      L.push('');
      L.push('[금융 조건]');
      m.fin.forEach(function (f) { L.push('· ' + f.k + ' ' + f.t); });
    }
    L.push('');
    L.push(m.note);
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
  function roundRect(g, x, y, w, h, r, fill) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
    g.fillStyle = fill; g.fill();
  }

  function drawDoc(m) {
    var W = 1240, P = 74;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = 2050;
    var g = cv.getContext('2d');
    function F(w, s) { return w + ' ' + s + 'px Pretendard, -apple-system, system-ui, sans-serif'; }
    function FM(w, s) { return w + ' ' + s + 'px "JetBrains Mono", ui-monospace, monospace'; }
    g.fillStyle = '#FBFAF7'; g.fillRect(0, 0, W, cv.height);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    var y = 96;

    g.fillStyle = '#2A2C2E'; g.font = F(700, 27);
    g.fillText(m.shop, P, y);
    g.fillStyle = '#6E7075'; g.font = F(400, 19);
    g.fillText(m.rep + ' · ' + m.team + ' · ' + m.hall, P, y + 32);
    g.textAlign = 'right';
    g.fillStyle = '#17181A'; g.font = F(700, 54);
    g.fillText('견 적 서', W - P, y + 6);
    g.fillStyle = '#8A7A55'; g.font = F(600, 18);
    g.fillText(m.kind, W - P, y + 40);
    g.textAlign = 'left';
    y += 74;
    g.strokeStyle = '#C9B181'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.stroke();
    y += 28;

    var rows = [['견적번호', m.qno], ['작성일', m.date], ['유효기간', m.valid], ['견적 종류', m.kind],
                ['고객명', m.cust], ['담당자', m.rep], ['소속', m.team], ['전시장', m.hall]];
    var cw = (W - P * 2) / 4, chh = 80;
    g.lineWidth = 1; g.strokeStyle = '#E2DFD8';
    for (var r = 0; r < 2; r++) {
      for (var ci = 0; ci < 4; ci++) {
        var cx = P + ci * cw, cy = y + r * chh;
        g.strokeRect(cx, cy, cw, chh);
        g.fillStyle = '#95979B'; g.font = F(400, 15); g.fillText(rows[r * 4 + ci][0], cx + 13, cy + 27);
        g.fillStyle = '#232426'; g.font = F(600, 21);
        g.fillText(clipText(g, rows[r * 4 + ci][1], cw - 26), cx + 13, cy + 57);
      }
    }
    y += chh * 2 + 36;

    function sec(label) {
      g.textAlign = 'left';
      g.fillStyle = '#8A7A55'; g.font = F(700, 18);
      g.fillText(label, P, y);
      y += 14;
      g.strokeStyle = '#EFEDE7'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.stroke();
      y += 34;
    }
    function trow(label, value, lx, rx, kind) {
      if (kind === 'sum') {
        roundRect(g, lx - 8, y - 26, (rx - lx) + 16, 40, 5, '#F3EFE5');
      }
      g.textAlign = 'left';
      g.fillStyle = kind === 'sum' ? '#2A2C2E' : '#4E5155';
      g.font = F(kind === 'sum' ? 700 : 400, 22);
      g.fillText(clipText(g, label, rx - lx - 130), lx, y);
      g.textAlign = 'right';
      g.fillStyle = '#232426'; g.font = FM(kind === 'sum' ? 700 : 500, 22);
      g.fillText(value, rx, y);
      g.textAlign = 'left';
      if (kind !== 'sum') {
        g.strokeStyle = '#EFEDE7'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(lx, y + 12); g.lineTo(rx, y + 12); g.stroke();
      }
      y += 38;
    }

    sec('차량 정보');
    trow('모델', m.model + ' (MY' + m.my + ')', P, W - P, '');
    trow('연료', m.fuel, P, W - P, '');
    trow('외장 색상 / 시트', m.color + ' / ' + m.seat, P, W - P, '');
    y += 14;

    sec('가격 내역');
    var colW = (W - P * 2 - 40) / 2;
    var lx = P, lr = P + colW, rx2 = P + colW + 40, rr = W - P;
    var yStart = y;
    m.price.forEach(function (row) { trow(row.l, row.v + '원', lx, lr, row.k); });
    var yLeft = y;
    y = yStart;
    trow('등록비(예상)', won(m.regSum) + '원', rx2, rr, 'sum');
    m.reg.forEach(function (row) { trow(row.l, row.v + '원', rx2, rr, ''); });
    y = Math.max(yLeft, y) + 4;
    g.fillStyle = '#8A8C90'; g.font = F(400, 15);
    g.fillText(clipText(g, m.taxBase, W - P * 2), P, y);
    y += 30;

    var bh = 128;
    roundRect(g, P, y, W - P * 2, bh, 9, '#17181A');
    g.fillStyle = '#B9B29F'; g.font = F(600, 15); g.textAlign = 'left';
    g.fillText(m.totalLabel, P + 24, y + 33);
    g.fillStyle = '#F4F2EC'; g.font = FM(600, 46);
    g.fillText(won(m.total) + ' 원', P + 24, y + 88);
    g.fillStyle = '#9A9589'; g.font = F(400, 15);
    g.fillText(m.totalSub, P + 24, y + 112);
    y += bh + 30;

    if (m.fin.length) {
      var body = [];
      g.font = F(400, 19);
      m.fin.forEach(function (f) { body = body.concat(wrapText(g, f.k + ' · ' + f.t, W - P * 2 - 38)); });
      var boxH = 52 + body.length * 30;
      roundRect(g, P, y, W - P * 2, boxH, 7, '#FCFBF8');
      g.strokeStyle = '#E2DFD8'; g.lineWidth = 1.4;
      g.strokeRect(P, y, W - P * 2, boxH);
      g.fillStyle = '#8A7A55'; g.font = F(700, 15);
      g.fillText('금융 조건', P + 18, y + 28);
      g.fillStyle = '#3C3E41'; g.font = F(400, 19);
      body.forEach(function (ln, i) { g.fillText(ln, P + 18, y + 60 + i * 30); });
      y += boxH + 26;
    }

    g.strokeStyle = '#E2DFD8'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.stroke();
    y += 28;
    g.fillStyle = '#8A8C90'; g.font = F(400, 16);
    var noteLines = wrapText(g, m.note + (m.valid ? ' 유효기간: ' + m.valid + '.' : ''), W - P * 2);
    noteLines.forEach(function (ln) { g.fillText(ln, P, y); y += 26; });

    /* A4 비율(1240×1754)로 마무리 — 아래에 견적 문구 */
    var H2 = 1754;
    var footY = Math.max(y + 70, 1560);
    if (footY > 1660) H2 = Math.round(footY + 110);
    g.strokeStyle = '#E2DFD8'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(P, footY); g.lineTo(W - P, footY); g.stroke();
    g.fillStyle = '#3C3E41'; g.font = F(600, 20);
    g.fillText('위와 같이 견적합니다.', P, footY + 44);
    g.textAlign = 'right';
    g.fillStyle = '#6E7075'; g.font = F(400, 17);
    g.fillText(m.date, W - P, footY + 26);
    g.fillText(m.shop + ' · ' + m.rep, W - P, footY + 50);
    g.textAlign = 'left';

    var out = document.createElement('canvas');
    out.width = W; out.height = H2;
    out.getContext('2d').drawImage(cv, 0, 0);
    return out;
  }

  var docModelCache = null;
  function openDoc() {
    var m = quoteModel();
    if (!m) return;
    docModelCache = m;
    el.docWrap.innerHTML = docHTML(m);
    el.docStatus.textContent = '';
    el.qsheet.hidden = false;
    el.docWrap.scrollTop = 0;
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
    S.cashOn = load('cashOn', true);
    S.mbfOn = load('mbfOn', false);
    S.chips = load('chips', []);
    S.extraManual = load('extra', 0);
    S.creditOn = load('creditOn', false);
    S.creditMan = load('creditMan', 0);
    S.custName = load('custName', '');
    S.custColor = load('custColor', '');
    S.custSeat = load('custSeat', '');
    S.seatId = load('seatId', '');
    S.seatCost = load('seatCost', 0);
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
    S.months = load('months', 36);
    S.rate = load('rate', 5.5);
    S.rateMbf = load('rateMbf', 5.58);
    S.rateKb = load('rateKb', KB_RATE);
    S.rateManual = load('rateManual', false);
    S.showRate = load('showRate', true) !== false;
    S.resid = load('resid', 45);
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
      if (t.fuel === '전기' && S.creditMan === 0) { S.creditOn = true; S.creditMan = 140; }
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
      el.pickBody.hidden = true;
      el.changeBtn.hidden = false;
      syncMbfRate();
      renderSelected();
      renderSeatChips();
      render();
    }
    [el.extraRange, el.downRange, el.mbfRateRange, el.kbRateRange, el.rateRange, el.residRange].forEach(setFill);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // test hook
  window.__QC = { calc: calc, calcKb: calcKb, quoteText: quoteText, quoteModel: quoteModel, docHTML: docHTML, docText: docText, drawDoc: drawDoc, state: S, govEligible: govEligible, chipsFor: chipsFor, annuity: annuity, mbfRateFor: mbfRateFor, freeInterestFor: freeInterestFor, rateNoteFor: rateNoteFor, data: DATA, seatOptionsFor: seatOptionsFor, seatKeyFor: seatKeyFor, matchSeatByText: matchSeatByText, floorMan: floorMan, renderSeatChips: renderSeatChips, render: render, selectTrim: selectTrim, bondRuleFor: bondRuleFor, BOND_REGIONS: BOND_REGIONS };
})();
