// ★ 2026-12-11 trial729(本部「初回報告の『印刷・PDF保存』を、日誌などと同じダウンロードに。ほかの同じ所も」):
//   PDF を作る側(/api/pdf)は用紙の余白を 0 にして作る。何ページにもなる書類は、2 ページ目からの上下に余白が無くなる。
//   書類の中身を 1 つの表でくるみ、表の見出し(thead)と足(tfoot)に余白の高さの行を置く(印刷では見出しと足がどのページにも繰り返される)。
//   左右の余白は中身のマスの padding で取る。html / body の余白は 0 にする(二重に取らない)
export const tsuPageMarginWrap = (html, mm) => {
  const n = Number(mm); if (!(n > 0)) return String(html);
  const m = String(html).match(/^([\s\S]*?<body[^>]*>)([\s\S]*)(<\/body>[\s\S]*)$/i); if (!m) return String(html);
  const sp = `<tr><td style="height:${n}mm !important;padding:0 !important;border:0 !important;line-height:0;font-size:0"></td></tr>`;
  const css = '<style>html,body{margin:0 !important;padding:0 !important;}table.tsu-pgm{width:100%;border-collapse:collapse;border:0;}table.tsu-pgm>thead{display:table-header-group;}table.tsu-pgm>tfoot{display:table-footer-group;}table.tsu-pgm>tbody>tr{page-break-inside:auto !important;break-inside:auto !important;}</style>';
  return `${m[1]}${css}<table class="tsu-pgm"><thead>${sp}</thead><tfoot>${sp}</tfoot><tbody><tr><td style="padding:0 ${n}mm !important;border:0 !important;vertical-align:top;text-align:left">${m[2]}</td></tr></tbody></table>${m[3]}`;
};
// 別画面用の部品(印刷ボタン・スクリプト)を外す
export const tsuDocClean = (html) => String(html).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<button[^>]*onclick="[^"]*print[^"]*"[^>]*>[\s\S]*?<\/button>/gi, '');
