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
