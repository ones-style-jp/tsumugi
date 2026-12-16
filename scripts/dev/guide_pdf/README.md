# 職員向けの案内(Claude Docs)を改ページつきの PDF にする(2026-12-16)

Claude Docs の PDF 書き出しには改ページが無いため、Word で書き出して組み直す。

1. Docs を docx で書き出し(pictures: fit)、`doc.docx` として作業フォルダに置く
2. `python3 -X utf8 conv.py` … 段落・箇条書き・表・写真(img/)を blocks.json に
3. `python3 -X utf8 build.py` … guide.html(章 h2 と項目 h3 は新しいページから。写真の無い短い項目が続くときは区切り線で同じページ。写真は 150×68mm まで、「1 週間の送迎表」だけ大きめ)
4. `node guide_pdf.mjs <guide.html の絶対パス> <出力.pdf>` … playwright の入った場所(buildenv2 など)で動かす。A4・ページ番号つき
