#!/usr/bin/env python3
# つむぎ 覚え書き(Claude Code のメモリ)の写しを、合言葉と個人の情報を伏せて Google ドライブに置く(2026-12-14 本部の指示)
#   使い方: python3 -X utf8 scripts/dev/memory_export.py [--check]
#   置き場所: マイドライブ/つむぎ_引き継ぎ/覚え書き/(店舗と共有しないフォルダ・リポジトリの外 = GitHub に載らない)
#     00_はじめに.md / 覚え書き_まとめ.md(一覧+全部) / 個別/<名前>.md
#   伏せるもの: 試験用のログイン ID・合言葉の形の語 / メールアドレス / 電話番号 / API の鍵の形 / 「〇〇さん」などのお名前
#   ※ この台本に合言葉そのものを書かない(形の決まりだけで伏せる)
#   作業の締めくくりのたびに流す(Obsidian の写しと同じ)
import os, re, sys, glob, datetime
MEM = os.path.expanduser('~/.claude/projects/-Users-masabou/memory')
OUT = os.path.expanduser('~/Library/CloudStorage/GoogleDrive-honbu@ones-style.co.jp/マイドライブ/つむぎ_引き継ぎ/覚え書き')
OUT = os.environ.get('TSU_MEM_OUT', OUT)  # 試すときだけ別の場所へ
MASK = '＊＊＊'
NOT_NAME = {'利用者', '職員', '店長', '本部', '皆', '皆さん', 'お客', '管理者', '家族', 'ご家族', '相談員', 'ケアマネ'}
rules = [
  (re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'), '（メールアドレスは伏せています）'),
  (re.compile(r'(?<![A-Za-z0-9_])(?:test|Test|TEST)[A-Za-z_]*[0-9][A-Za-z0-9_]*'), MASK),        # 数字の入った試験用の語
  (re.compile(r'(?<![A-Za-z0-9_])tsumugi[a-z_]*[0-9][A-Za-z0-9_]*'), MASK),
  (re.compile(r'(?<![A-Za-z0-9])(?:test|tsumugi)[a-z]{3,}(?![A-Za-z0-9_])'), MASK),            # 小文字だけの続き語(ID・合言葉の形。部品の名前は大文字が入る)
  (re.compile(r'sk-ant-[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_.-]+|AKIA[0-9A-Z]{12,}'), MASK),
  (re.compile(r'(?<![0-9])0[0-9]{1,4}-[0-9]{2,4}-[0-9]{3,4}(?![0-9])'), '（電話番号は伏せています）'),
  (re.compile(r'(PW|パスワード|合言葉|PIN)([ :：は=]+)([A-Za-z0-9!#$%&*+._-]{4,})'), r'\1\2' + MASK),
]
name_re = re.compile(r'([一-龥々]{1,3})(さん|様|氏)')
WORDS_KEEP = re.compile(r'(仕|同|別紙|各|参考|過去|計画書|自治体|既存|実物|固定|号|区|連携仕|必須仕|急連絡先|模|多)$')
def scrub(t):
  for rx, rep in rules: t = rx.sub(rep, t)
  def nm(m):
    w, h = m.group(1), m.group(2)
    if w in NOT_NAME or WORDS_KEEP.search(w): return m.group(0)
    if w in ('髙橋', '高橋'): return '本部'
    return '（お名前は伏せています）' + h
  return name_re.sub(nm, t)
def main():
  check = '--check' in sys.argv
  files = sorted(f for f in glob.glob(MEM + '/*.md') if os.path.basename(f) != 'MEMORY.md')
  idx = scrub(open(MEM + '/MEMORY.md', encoding='utf-8').read().replace('](', '](個別/'))
  now = datetime.datetime.now().strftime('%Y-%m-%d %H:%M')
  docs = [(os.path.basename(f), scrub(open(f, encoding='utf-8').read())) for f in files]
  if check:
    print('files', len(docs)); return
  os.makedirs(OUT + '/個別', exist_ok=True)
  keep = set()
  for n, t in docs:
    keep.add(n); open(OUT + '/個別/' + n, 'w', encoding='utf-8').write(t)
  for f in glob.glob(OUT + '/個別/*.md'):
    if os.path.basename(f) not in keep: os.remove(f)   # 覚え書きから消えたものは写しからも消す(このフォルダの中だけ)
  head = f"""# つむぎ 覚え書き(Claude Code の作業メモの写し)

最終更新: {now}　/　{len(docs)} 件

## これは何か
- 本部の Mac の Claude Code が、つむぎの開発で覚えておくために書いてきたメモの写しです。決まりごと・事故の教訓・作り方の要点・本部が決めたことが入っています。
- Claude Duet や、引き継いだ方が「なぜこうなっているか」「何に気をつけるか」を調べるためのものです。
- 作業の締めくくりのたびに、自動で写し直します。ここを直しても元のメモには戻りません(直したいことは Claude Code に伝えてください)。

## 伏せてあるもの
- 試験用のログイン ID・合言葉・メールアドレス・電話番号・鍵は「{MASK}」などに置き換えてあります。本物はアカウントの表(引き継ぎの手引き)と本部が持っています。
- 実在の方のお名前は「（お名前は伏せています）」にしてあります。

## 読むときの注意
- 書いた時点のことです。今のプログラムと違うことがあります。いちばん正しいのはプログラムそのもの(マイドライブ/Claude)です。
- 「承認待ち」などの状態は古くなっていることがあります。今の配信の様子は「配信の今と手順」の覚え書きと変更管理台帳で確かめてください。
- 引き継ぎの手引き: マイドライブ/Claude/docs/引き継ぎ/

## ファイル
- 覚え書き_まとめ.md … 一覧と全部の中身を 1 つにまとめたもの(Duet にはこれを読ませると早い)
- 個別/ … 1 件ずつのファイル
"""
  open(OUT + '/00_はじめに.md', 'w', encoding='utf-8').write(head)
  body = ['# つむぎ 覚え書き まとめ', '', f'最終更新: {now}　/　{len(docs)} 件(合言葉・個人の情報は伏せています)', '', '## 一覧', '', idx, '']
  for n, t in docs:
    body += ['', '---', '', f'## {n}', '', t]
  open(OUT + '/覚え書き_まとめ.md', 'w', encoding='utf-8').write('\n'.join(body))
  print(f'ok: {OUT} ({len(docs)} 件)')
if __name__ == '__main__': main()
