#!/usr/bin/env python3
# つむぎ 変更管理台帳に記事を足す(2026-12-08・作業用フォルダが消えても作り直さずに済むよう、ここに置く)
#   使い方: python3 -X utf8 scripts/dev/ledger_add.py <記事.json> html <台帳.html> [--rev "1208a / trial703"]
#           python3 -X utf8 scripts/dev/ledger_add.py <記事.json> api  <api/changelog.js> [--rev ...]
#   記事.json = [{ "k": "bug|feat|imp", "crit": 0, "area": "カレンダー", "date": "2026-12-08", "title": "...", "text": "検索用の語", "bg": "背景", "fix": "対処", "cid": "コミット" }, ...]
#     ・先に書いたものが上(新しい順の先頭)に入る。同じ題名の記事がすでにあれば足さない(何度流しても同じ)
#     ・area は台帳にあるもの(絞り込みのボタンがあるもの)だけ。文に生の " を書かない(書いても &quot; に直す)
#   直す所: 記事・種類ごとの数・領域ごとの数・総件数・表示の数(どれも記事から数え直す)・記録期間の終わり・版
#     ・area に絞り込みのボタンが無いもの(カレンダー など)も書ける(ボタンの数は変わらない)。なるべくボタンのある領域を使う
import sys, json, re, html as H
KLBL = {'bug': 'バグ修正', 'feat': '機能追加', 'imp': '改善・調整'}
def esc(s): return H.escape(str(s or ''), quote=True)
SEARCH = 'つむぎ(通所介護の管理アプリ)の変更管理台帳です。いつ・どこを・なぜ直したかを 1 件ずつ記録した一覧で、種類(バグ修正・機能追加・改善)や領域のボタンと検索で絞り込めます。件数のカードの下に、新しい順の記事が並びます。変更履歴・チェンジログとも呼びます。'
def art(e):
    k = e['k']; assert k in KLBL, k
    return ('<article class="row k-%s" data-kind="%s" data-crit="%d" data-area="%s" data-text="%s">\n'
            '      <div class="row-top"><span class="tag k-%s">%s</span><span class="area">%s</span><span class="date tnum">%s</span></div>\n'
            '      <p class="title">%s</p>\n'
            '      <div class="cf"><span class="lb">背景</span><span class="tx">%s</span><span class="lb">対処</span><span class="tx">%s</span><span class="lb">記録</span><span class="tx"><span class="cid">%s</span></span></div>\n'
            '    </article>') % (k, k, 1 if e.get('crit') else 0, esc(e['area']), esc(e.get('text', '')), k, KLBL[k], esc(e['area']), esc(e['date']), esc(e['title']), esc(e.get('bg', '')), esc(e.get('fix', '')), esc(e.get('cid', '—')))
def setnum(html, pat, n):
    m = re.search(pat, html)
    return html if not m else html[:m.start(1)] + str(n) + html[m.end(1):]
def recount(html):
    # 数は記事から数え直す(足し忘れでずれない)。古い書き方 improve は imp にそろえる(絞り込みのボタンが同じものとして数える)
    html = html.replace('<article class="row k-improve" data-kind="improve"', '<article class="row k-imp" data-kind="imp"').replace('<span class="tag k-improve">', '<span class="tag k-imp">')
    heads = re.findall(r'<article class="[^"]*" data-kind="([^"]*)" data-crit="([^"]*)" data-area="([^"]*)"', html)
    total = html.count('<article'); assert len(heads) == total, (len(heads), total)
    for k in ('bug', 'feat', 'imp'):
        html = setnum(html, r'<button class="stat" data-mode="%s"[^>]*><div class="k">[^<]*</div><div class="v tnum">(\d+)</div>' % k, sum(1 for h in heads if h[0] == k))
    html = setnum(html, r'<button class="stat" data-mode="crit"[^>]*><div class="k">[^<]*</div><div class="v tnum">(\d+)</div>', sum(1 for h in heads if h[1] == '1'))
    for area in set(h[2] for h in heads):
        html = setnum(html, r'<button class="chip" data-area="%s"[^>]*>[^<]*<span class="tnum"[^>]*>(\d+)</span>' % re.escape(area), sum(1 for h in heads if h[2] == area))
    html = setnum(html, r'id="m-total">(\d+)<', total)
    m = re.search(r'(<p class="count-line" id="count-line">)表示 (\d+) 件 ／ 全 (\d+) 件', html)
    if m: html = html[:m.start()] + '%s表示 %d 件 ／ 全 %d 件' % (m.group(1), total, total) + html[m.end():]
    b, f, i2 = (sum(1 for h in heads if h[0] == k) for k in ('bug', 'feat', 'imp')); c = sum(1 for h in heads if h[1] == '1')
    html = re.sub(r'<b>バグ修正 \d+ ＋ 機能追加 \d+ ＋ 改善・調整 \d+ ＝ \d+ 件（総件数）</b>', '<b>バグ修正 %d ＋ 機能追加 %d ＋ 改善・調整 %d ＝ %d 件（総件数）</b>' % (b, f, i2, total), html, count=1)
    html = re.sub(r'「重大な不具合 \d+」', '「重大な不具合 %d」' % c, html, count=1)
    return html
def add(html, entries, rev):
    new = [e for e in entries if ('<p class="title">%s</p>' % esc(e['title'])) not in html]
    if new:
        i = html.index('<article'); html = html[:i] + '\n    '.join(art(e) for e in new) + '\n    ' + html[i:]
        last = max(e['date'] for e in new)
        html = re.sub(r'(記録期間 <b class="tnum">2026-07-16 〜 )[^<]*(</b>)', lambda mm: mm.group(1) + last[5:] + mm.group(2), html, count=1)
    if rev: html = re.sub(r'(<span>版 <b>)rev\.[^<]*(</b>)', lambda mm: mm.group(1) + 'rev. ' + esc(rev) + mm.group(2), html, count=1)
    # 公開の決まり: <title> のすぐ後ろに、ページの説明(検索用)を 1 つ置く(無ければ足す)
    if '<meta name="claude:search"' not in html:
        html = html.replace('</title>', '</title>\n<meta name="claude:search" content="%s">' % esc(SEARCH), 1)
    return recount(html), len(new)
def main():
    a = sys.argv[1:]; rev = None
    if '--rev' in a: i = a.index('--rev'); rev = a[i + 1]; del a[i:i + 2]
    ent = json.load(open(a[0], encoding='utf-8')); mode, path = a[1], a[2]
    if mode == 'html':
        s = open(path, encoding='utf-8').read(); out, n = add(s, ent, rev); open(path, 'w', encoding='utf-8').write(out)
        print('html: +%d 件 → 全 %d 件' % (n, out.count('<article')))
    elif mode == 'api':
        s = open(path, encoding='utf-8').read(); i = s.index('const HTML = ') + len('const HTML = ')
        cur, end = json.JSONDecoder().raw_decode(s[i:]); out, n = add(cur, ent, rev)
        open(path, 'w', encoding='utf-8').write(s[:i] + json.dumps(out, ensure_ascii=False) + s[i + end:])
        print('api: +%d 件 → 全 %d 件' % (n, out.count('<article')))
    else: raise SystemExit('mode は html か api')
if __name__ == '__main__': main()
