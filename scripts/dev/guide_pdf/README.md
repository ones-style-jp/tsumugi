# 職員向けの案内(Claude Docs)を改ページつきの PDF にする(2026-12-16)

Claude Docs の PDF 書き出しには改ページが無いため、Word で書き出して組み直す。

1. Docs を docx で書き出し(pictures: fit)、`doc.docx` として作業フォルダに置く
2. `python3 -X utf8 conv.py` … 段落・箇条書き・表・写真(img/)を blocks.json に
3. `python3 -X utf8 build.py` … guide.html(章 h2 は新しいページから。項目 h3 は 1 つのかたまりで、今のページの残りに丸ごと入れば続けて、入らなければ次のページから(12/17 本部の希望)。写真は 150×68mm まで、「1 週間の送迎表」だけ大きめ)
4. `node guide_pdf.mjs <guide.html の絶対パス> <出力.pdf>` … playwright の入った場所(buildenv2 など)で動かす。A4・ページ番号つき。1 ページ(本文 263mm)に入りきらない項目は測って新しいページから始める(tall)

## 12/17 版(Docs を通さず直に組んだ)
- 本文は `1217/make_blocks.py`(blocks.json を直に書く)→ build.py → guide_pdf.mjs。写真は scripts/staff_shots_1217.mjs(試験版の見本・`--fixtures scripts/fixtures`)。
- build.py: 表紙の下の「2026年…本部」の行をそのまま出す・番号の続き(`ol(..., start=2)`)・縦に長い写真は「読み取った内容」の見出しで大きめ(tallimg)。

## 12/24 版(12月のまとめ・PIN の登録のお願い入り・15 ページ)
- 本文は `1224/make_blocks.py`。写真は 安定版の候補(:4173)で撮ったもの(manual_shots_1218kk.mjs / manual_shots_1223st.mjs --only roster)と public/manual/img の写し。
- 目で確かめる: `swift pdf2jpg.swift <pdf> <出力フォルダ>` で 各ページを jpg に(pdftoppm が無いので)。すき間の多いページは 写真を減らす・表の行をまとめる。

## 12/16 版の改訂(12/24・26 ページ)
- 本部「今回の PDF は直近のもの。その前の分(カレンダーの写真・端末のカレンダー・全員 / 管理者だけ など)も送ってほしい」→ 12/16 の冊子を いまの画面に合わせて直した。
- Docs(KJSqZcoPSgezuYDjVpCTzG)を docx で書き出し → conv.py → blocks.json を直した(`1216r/blocks.json` = 直したあとの本文。写真 img/ は docx から出し直す)→ build.py(表紙の日付の行を「2026年12月16日（12月24日 改訂）」に)→ guide_pdf.mjs。
- 12/24 2 回目(30 ページ): 本部「計画書の写真を新しい画面に・担当者会議の『会議の準備』も」→ 写真 scripts/staff_shots_1224r.mjs(安定版 4173・--only keikaku,meet・buildenv_st2 で node --import ./shot_fictional.mjs)を切り出して img/r_*.jpg に(切り出しの大きさは 写真の高さを詰めて 1 ページに 2 項目入るように)。計画書の章は 入口 / 作成の流れ から書き直し、「電波が無いお宅での担当者会議（会議の準備）」「会議の場所で」「気をつけること」の 3 項目を足した。
- 直した所: 招待と PIN を決める 2 項目 → 「12月のご案内（まとめ）」への案内に・予定に写真の 1 行・計画書の章の頭に 新しい入口の案内・目次の 2 行。

## 12/24 3 回目: 写真を全部 今の画面で撮り直し(本部「スタッフ切替に『編集』が写っている。昔の画面の写真は全部撮り直して」)
- 12/16 改訂版(30 ページ): docx から出した古い写真 21 枚(03〜23・28)を全部やめ、安定版 1224b(:4173)で撮り直した `img/n_*.jpg` に。
  - 撮影 `scripts/staff_shots_1224s.mjs`(buildenv_st2 で `node --import ./shot_fictional.mjs staff_shots_1224s.mjs --base http://localhost:4173 --out <dir>`・土台は manual_shots_1218all.mjs と同じ)。番号の印(オレンジの枠と丸数字)は 撮るときに画面へ重ねる(`mark(loc, n, {side})`)。
  - 個人ファイルの計画書だけは `staff_shots_1216.mjs --only pf`(つむぎで作った計画書の行が出る見本)。
  - 切り出しと スマホの 2 枚並び(矢印・「右端から左へ」などの札)は `1216r/compose_1224s.py <撮影のフォルダ> <pf のフォルダ> <img>`。
  - 見本の作り方の要点: スタッフ切替の PIN は e2eFlags(handoverTest・pinMembers)と 店舗のログインの印 / 送迎表の赤い枠は 今日の午前に `_base`(配ったときの控え)を置いて 1 人の時間を変える / 休みは 欠席の記録を 1 件。
  - build.py: スマホの 2 枚並び(n_ph_free・n_ph_record)は `class="phone"`(高さ 96mm まで)。
- 12/17 版(11 ページ): 写真 15 枚を `scripts/staff_shots_1217.mjs`(:4173・`--fixtures scripts/fixtures`)で撮り直し(計画書の画面が 左の並びの古い形だった)。
- 12/21 版(10 ページ): 写真は今のまま。「各種設定の担当職員」を「従業員名簿」に(2 か所)。
- 12/24 のまとめ(15 ページ)は 写真 12 枚とも今の画面 → 直していない。
- ページの画像を作り直すとき、古いフォルダを `rm -rf $変数` で消さない(安全確認で止まる)→ 新しい名前のフォルダに出す。
