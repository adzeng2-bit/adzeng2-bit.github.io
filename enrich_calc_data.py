#!/usr/bin/env python3
"""calc-data.js(견적 계산기 데이터)에 공채 판정용 필드를 채운다.

추가 필드
  cc    배기량(cc) — downloads/벤츠옵션표_원본_2026-12-14.xlsx '모델DB'의 엔진 열
  body  '세단' | 'SUV' | '승합' — assets/js/models-data.js 의 차종 분류(cat)
  seats 좌석수 — 6-seater → 6, V-Class → 9, GLS → 7, Maybach GLS → 4, 그 외 5

지방 공채(지역개발채권) 매입률을 차종·배기량·전기 여부로 판정하는 데 쓰고,
계산기 화면에는 근거 문구로도 노출된다. 트림/가격이 바뀌어 데이터를 다시 만들면
이 스크립트를 다시 돌린다.

  python3 work/benz-pages/enrich_calc_data.py
"""
import json
import re
from collections import Counter
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent.parent
XLSX = ROOT / 'downloads' / '벤츠옵션표_원본_2026-12-14.xlsx'
MODELS = BASE / 'assets' / 'js' / 'models-data.js'
OUTS = [BASE / 'assets' / 'js' / 'calc-data.js', ROOT / 'miniapps' / 'benz-quote-calc' / 'data.js']

# 엑셀 표에 없거나 트림이 갈리는 배기량 (S-Class · AMG)
CC_OVERRIDE = {
    'S 350': 2925, 'S 450': 2999, 'S 500': 2999, 'S 580': 3982, 'S 63': 3982,
    'GLE 53': 2999, 'GT 43': 1991,
}
CC_NAME_OVERRIDE = {
    'AMG GT 43|26': 2999,
}


def base_name(n: str) -> str:
    n = n.replace('Mercedes-AMG', '').replace('Mercedes-Maybach', '').replace('Mercedes-Benz', '')
    n = re.sub(r'^\s*Maybach\s+', '', n)
    n = re.sub(r'^\s*AMG\s+', '', n)
    return n.strip()


def token(n: str) -> str:
    return ' '.join(base_name(n).replace('+', ' PLUS').split()[:2])


def body_of(mid: str | None, name: str) -> str:
    if mid == 'v-class':
        return '승합'
    if mid and mid in CAT:
        c = CAT[mid]
        return 'SUV' if c == 'suv' else ('승합' if c == 'mpv' else '세단')
    n = name
    if re.search(r'\bGLE\b|\bGLS\b|\bGLC\b|\bGLA\b|\bGLB\b|\bG \d|\bEQA\b|\bEQB\b|\bEQE.*SUV\b|\bEQS.*SUV\b', n):
        return 'SUV'
    if re.search(r'V ?300', n):
        return '승합'
    return '세단'


def seats_of(mid: str | None, name: str) -> int:
    if mid == 'v-class':
        return 9
    if mid == 'maybach-gls':
        return 4
    if re.search(r'6-seater', name):
        return 6
    if mid and mid.startswith('gls'):
        return 7
    return 5


def load_cc():
    import openpyxl
    wb = openpyxl.load_workbook(XLSX, data_only=True)
    ws = wb['모델DB']
    exact, bytok = {}, {}
    for r in list(ws.iter_rows(values_only=True))[1:]:
        eng = str(r[9] or '')
        m = re.search(r'([\d,]{3,6})\s*cc', eng, re.I)
        if not m:
            continue
        cc = int(m.group(1).replace(',', ''))
        exact[(r[4], r[5])] = cc
        bytok.setdefault(token(r[4]), Counter())[cc] += 1
    return exact, {k: v.most_common(1)[0][0] for k, v in bytok.items()}


def load_cat():
    s = MODELS.read_text(encoding='utf-8')
    d = json.loads(s[s.index('{'):s.rindex('}') + 1])
    return {m['id']: m.get('cat') for m in d['models']}


def main():
    global CAT
    CAT = load_cat()
    exact, bytok = load_cc()
    src = OUTS[0].read_text(encoding='utf-8')
    head, payload = src[:src.index('{')], src[src.index('{'):].rstrip().rstrip(';')
    data = json.loads(payload)
    miss = []
    for e in data['entries']:
        key = (e['name'], e['my'] + 'MY')
        cc = exact.get(key)
        if cc is None:
            cc = CC_NAME_OVERRIDE.get(e['name'] + '|' + e['my'])
        if cc is None:
            cc = bytok.get(token(e['name']))
        if cc is None:
            cc = CC_OVERRIDE.get(token(e['name']))
        if cc is None and e['fuel'] == '전기':
            cc = 0
        if cc is None:
            miss.append(e['name'])
        e['cc'] = cc or 0
        e['body'] = body_of(e.get('mid'), e['name'])
        e['seats'] = seats_of(e.get('mid'), e['name'])
    out = head + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n'
    for p in OUTS:
        p.write_text(out, encoding='utf-8')
    print('entries:', len(data['entries']), 'cc 없음:', len(miss))
    if miss:
        print('  ', miss[:20])
    print('body:', dict(Counter(e['body'] for e in data['entries'])),
          'seats:', dict(Counter(e['seats'] for e in data['entries'])))


if __name__ == '__main__':
    main()
