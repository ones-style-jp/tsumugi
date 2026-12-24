# 2026-12-24 撮り直した写真(shots_1224s)を ご案内用に切り出し・並べる(スマホは 2 枚を矢印でつなぐ)
import sys, os
from PIL import Image, ImageDraw, ImageFont
SRC, SRC2, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
OR = (249, 115, 22)
FONT = None
for f in ['/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc', '/System/Library/Fonts/Hiragino Sans GB.ttc']:
    if os.path.exists(f): FONT = f; break
def op(n, d=SRC): return Image.open(os.path.join(d, n + '.jpg')).convert('RGB')
def sv(im, n): im.save(os.path.join(OUT, n + '.jpg'), quality=88); print(n, im.size)
def arrow(d, a, b, w=9, head=26):
    import math
    d.line([a, b], fill=OR, width=w); ang = math.atan2(b[1] - a[1], b[0] - a[0])
    p1 = (b[0] - head * math.cos(ang - 0.5), b[1] - head * math.sin(ang - 0.5)); p2 = (b[0] - head * math.cos(ang + 0.5), b[1] - head * math.sin(ang + 0.5))
    tip = (b[0] + 10 * math.cos(ang), b[1] + 10 * math.sin(ang)); d.polygon([tip, p1, p2], fill=OR)
def gesture(im, a, b, label, lpos):
    im = im.copy(); d = ImageDraw.Draw(im); r = 20
    d.ellipse([a[0] - r, a[1] - r, a[0] + r, a[1] + r], fill=(255, 237, 213), outline=OR, width=5); arrow(d, a, b)
    ft = ImageFont.truetype(FONT, 26); tw = d.textlength(label, font=ft); x, y = lpos
    d.rounded_rectangle([x, y, x + tw + 28, y + 44], radius=10, fill=OR); d.text((x + 14, y + 7), label, font=ft, fill='white'); return im
def frame(im, h=1000):
    im = im.resize((int(im.width * h / im.height), h), Image.LANCZOS); f = Image.new('RGB', (im.width + 4, im.height + 4), (203, 213, 225)); f.paste(im, (2, 2)); return f
def pairs(a, b, n, gap=150, ch=None):
    a, b = frame(a), frame(b)
    if ch: a, b = a.crop((0, 0, a.width, ch)), b.crop((0, 0, b.width, ch))
    W = a.width + gap + b.width; sh = Image.new('RGB', (W, a.height), 'white'); sh.paste(a, (0, 0)); sh.paste(b, (a.width + gap, 0))
    d = ImageDraw.Draw(sh); y = a.height // 2; arrow(d, (a.width + 28, y), (a.width + gap - 40, y), w=14, head=38); sv(sh, n)
def crop(im, box): return im.crop(box)
# パソコンの画面
sw = op('switch_side'); sv(crop(sw, (0, 0, sw.width, 665)), 'n_switch'); sv(op('switch_pin'), 'n_pin'); sv(op('absent_from'), 'n_absent')
t = op('tokki_row'); sv(crop(t, (0, 0, 1900, t.height)), 'n_tokki_row'); t = op('tokki_paper'); sv(crop(t, (20, 0, 1225, t.height)), 'n_tokki_paper')
sv(op('bp_row'), 'n_bp_row'); sv(op('bp_pop'), 'n_bp_pop'); sv(op('unsaved_guard'), 'n_unsaved'); sv(op('ticket_batch'), 'n_ticket')
sv(op('home'), 'n_home'); sv(op('memo_detail'), 'n_memo'); sv(op('cal_list'), 'n_cal_list'); sv(op('meet_event'), 'n_meet_event')
sv(op('tp_week'), 'n_tp_week'); sv(op('tp_other'), 'n_tp_other')
p = op('pf_plan3', SRC2); sv(crop(p, (0, 0, p.width, 960)), 'n_pf')
# スマホ
pairs(op('ph_record'), op('ph_record_open'), 'n_ph_record')
home = op('ph_home'); rec = op('ph_record'); W, H = home.size
pairs(op('ph_home_slot'), op('ph_free'), 'n_ph_free')
pairs(gesture(home, (W - 22, 620), (W - 190, 620), '右端から左へ', (W - 215, 660)), op('ph_side'), 'n_ph_right', ch=650)
pairs(gesture(rec, (22, 620), (190, 620), '左端から右へ', (14, 660)), home, 'n_ph_left', ch=650)
pairs(gesture(home, (W // 2, 34), (W // 2, 210), '上の帯を下へ', (W // 2 + 34, 120)), op('ph_today'), 'n_ph_top', ch=650)
