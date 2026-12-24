import json, html, re
B = json.load(open('blocks.json', encoding='utf-8'))
out = []; i = 0; prev = None
def esc_keep(t): return t  # 文はすでに escape 済み
lst = None  # (kind, numId)
def close_list():
    global lst
    if lst: out.append(f'</{lst[0]}>'); lst = None
first_h3_after_h2 = False
sec_id = 0
in_item = False
def close_item():
    global in_item
    if in_item: out.append('</section>'); in_item = False
while i < len(B):
    b = B[i]; k = b[0]
    if k != 'li': close_list()
    if k == 'h1':
        out.append(f'<header class="cover"><h1>{b[1]}</h1>'); i += 1
        if i < len(B) and B[i][0] == 'p' and '@' in B[i][1]:
            out.append('<p class="byline">2026年12月16日（12月24日 改訂）　ワンズスタイル本部</p>'); i += 1  # ★ 12/24: 1216r(改訂版)の表紙
        elif i < len(B) and B[i][0] == 'p' and B[i][1].startswith('20') and '本部' in B[i][1]:  # ★ 12/17: 日付と本部の行をそのまま
            out.append(f'<p class="byline">{B[i][1]}</p>'); i += 1
        out.append('</header>'); continue
    if k in ('h1', 'h2'): close_list(); close_item()
    if k == 'h2':
        sec_id += 1
        cls = 'h2 nobreak' if b[1] == '目次' else 'h2'
        out.append(f'<h2 class="{cls}" id="s{sec_id}">{b[1]}</h2>'); first_h3_after_h2 = True; i += 1; continue
    if k == 'h3':
        close_list(); close_item()
        icls = 'item first' if first_h3_after_h2 else 'item'
        first_h3_after_h2 = False
        out.append(f'<section class="{icls}"><h3>{b[1]}</h3>'); in_item = True; i += 1; continue
    if k == 'table':
        rows = b[1]
        h = '<table class="toc"><thead><tr>' + ''.join(f'<th>{c}</th>' for c in rows[0]) + '</tr></thead><tbody>'
        for r in rows[1:]: h += '<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>'
        out.append(h + '</tbody></table>'); i += 1; continue
    if k == 'li':
        kind, nid = b[1], b[2]
        if not lst or lst != (kind, nid): close_list(); out.append(f'<{kind} start="{b[5]}">' if len(b) > 5 and kind == 'ol' else f'<{kind}>'); lst = (kind, nid)
        out.append(f'<li>{b[4]}</li>'); i += 1; continue
    if k == 'p' and i + 1 < len(B) and B[i + 1][0] == 'img':
        cap = b[1]; cls = 'cap' if cap.startswith('写真：') else 'lead'
        big = ' class="big"' if '1 週間の送迎表' in cap else (' class="tallimg"' if '読み取った内容' in cap else (' class="phone"' if '/n_ph_free' in B[i+1][1] or '/n_ph_record' in B[i+1][1] else ''))  # ★ 12/24: スマホの 2 枚並び(縦長)は少し大きく
        out.append(f'<figure><p class="{cls}">{cap}</p><img{big} src="{B[i+1][1]}"></figure>'); i += 2; continue
    if k == 'img':
        out.append(f'<figure><img src="{b[1]}"></figure>'); i += 1; continue
    if k == 'p':
        out.append(f'<p>{b[1]}</p>'); i += 1; continue
    i += 1
close_list(); close_item()
# 目次の章名に章へのリンク
doc = '\n'.join(out)
titles = re.findall(r'<h2 class="h2" id="(s\d+)">([^<]+)</h2>', doc)
for sid, t in titles:
    doc = doc.replace(f'<td>{t}</td>', f'<td><a href="#{sid}">{t}</a></td>', 1)
CSS = '''
@page { size: A4; margin: 16mm 18mm 18mm 18mm; }
:root { --g:#166534; --g2:#15803d; --gl:#ecfdf3; --gb:#bbe5c8; --o:#c2410c; --ink:#1f2a24; --mut:#55635a; }
* { box-sizing: border-box; }
body { font-family: "Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",sans-serif; color: var(--ink); font-size: 10.5pt; line-height: 1.75; margin: 0; }
.cover h1 { font-size: 22pt; color: var(--g); margin: 0 0 4mm; padding-bottom: 3mm; border-bottom: 2.5pt solid var(--g2); letter-spacing: .02em; }
.byline { color: var(--mut); margin: 0 0 8mm; font-size: 10pt; }
h2 { font-size: 16pt; color: #fff; background: var(--g); padding: 2.5mm 5mm; border-radius: 2mm; margin: 0 0 5mm; break-before: page; break-after: avoid; }
h2.nobreak { break-before: auto; }
h3 { font-size: 13pt; color: var(--g); border-left: 2mm solid var(--g2); padding: .5mm 0 .5mm 3mm; margin: 0 0 3mm; break-after: avoid; }
/* 項目は 1 つのかたまり: 今のページの残りに丸ごと入れば続けて、入らなければ次のページから */
section.item { break-inside: avoid; margin-top: 11mm; }
section.item.first { margin-top: 6mm; }
/* 1 ページに入りきらない項目(写真 3 枚など)は新しいページから始めて 2 ページに */
section.item.tall { break-inside: auto; break-before: page; margin-top: 0; }
section.item.first.tall { break-before: auto; margin-top: 6mm; }
p { margin: 0 0 2.5mm; }
ul, ol { margin: 0 0 3mm; padding-left: 7mm; }
li { margin: 0 0 1.2mm; break-inside: avoid; }
li::marker { color: var(--g2); font-weight: 700; }
b { color: #14532d; }
figure { margin: 2.5mm 0 3.5mm; break-inside: avoid; text-align: center; }
figure p.cap { text-align: left; font-size: 9.5pt; color: var(--mut); margin-bottom: 1.5mm; }
figure p.cap::before { content: ""; display: inline-block; width: 2.2mm; height: 2.2mm; background: var(--o); border-radius: 50%; margin-right: 1.8mm; vertical-align: .3mm; }
figure p.lead { text-align: left; }
figure img { max-width: 150mm; max-height: 68mm; width: auto; height: auto; border: .4pt solid #c9d3cc; border-radius: 1.2mm; display: inline-block; }
figure img.big { max-width: 174mm; max-height: 140mm; }
figure img.tallimg { max-width: 130mm; max-height: 150mm; }
figure img.phone { max-width: 150mm; max-height: 96mm; }
table.toc { width: 100%; border-collapse: collapse; font-size: 9.5pt; line-height: 1.6; }
table.toc th { background: var(--gl); color: var(--g); text-align: left; padding: 2mm 3mm; border-bottom: 1pt solid var(--gb); }
table.toc td { padding: 2mm 3mm; border-bottom: .4pt solid #dfe7e1; vertical-align: top; }
table.toc td:first-child { width: 38mm; font-weight: 700; white-space: nowrap; }
table.toc a { color: var(--g); text-decoration: none; }
'''
open('guide.html', 'w', encoding='utf-8').write(f'<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>つむぎ 新しい機能のご案内（職員向け）</title><style>{CSS}</style></head><body>{doc}</body></html>')
print('ok', len(titles))
