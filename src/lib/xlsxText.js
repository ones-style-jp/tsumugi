// ★ 2026-12-17(本部「前から Excel で作っている計画書も AI に読み込んでもらいたい」):
//   Excel(.xlsx)の中の文字を、AI に渡せる文(シートごと・行ごと・セルの列の名前つき)にする。ライブラリは使わない
//   - .xlsx は zip の中に XML が入った形。zip はブラウザの DecompressionStream('deflate-raw') でほどく(Safari 16.4 / Chrome 80 から)
//   - 日付のセル(数字 + 日付の表示形式)は YYYY-MM-DD に直す。式は計算済みの値を使う
//   - 古い .xls(Excel 97-2003)は形が違うので読めない(呼ぶ側で「.xlsx か PDF に」と知らせる)
const td = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

export const XLSX_MAX_CHARS = 60000;
export const isXlsxName = (n) => /\.xlsx$|\.xlsm$/i.test(String(n || ''));
export const isXlsName = (n) => /\.xls$/i.test(String(n || ''));

function u16(b, o) { return b[o] | (b[o + 1] << 8); }
function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('この端末のブラウザでは Excel を読めません。Excel で PDF にしてから選んでください。');
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// zip の中のファイル名 → 中身を読む関数
export function unzipIndex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) { if (u32(b, i) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('Excel のファイルとして読めませんでした（.xlsx か確かめてください）。');
  const n = u16(b, eocd + 10); let p = u32(b, eocd + 16);
  const out = new Map();
  for (let k = 0; k < n; k++) {
    if (u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10), csize = u32(b, p + 20), nlen = u16(b, p + 28), elen = u16(b, p + 30), clen = u16(b, p + 32), lho = u32(b, p + 42);
    const name = td ? td.decode(b.subarray(p + 46, p + 46 + nlen)) : '';
    const lnlen = u16(b, lho + 26), lelen = u16(b, lho + 28); const start = lho + 30 + lnlen + lelen;
    const data = b.subarray(start, start + csize);
    out.set(name, async () => (method === 0 ? data : method === 8 ? inflateRaw(data) : Promise.reject(new Error('この Excel の圧縮の形は読めません。PDF にしてから選んでください。'))));
    p += 46 + nlen + elen + clen;
  }
  return out;
}

const unesc = (s) => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  const l = e.toLowerCase();
  if (l === 'amp') return '&'; if (l === 'lt') return '<'; if (l === 'gt') return '>'; if (l === 'quot') return '"'; if (l === 'apos') return "'";
  const cp = l.startsWith('#x') ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10);
  return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
});
const attr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? unesc(m[1]) : ''; };
// <t>…</t> をつなぐ(ふりがな <rPh> の中は入れない)
const tText = (xml) => { const s = String(xml || '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, ''); let o = ''; const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g; let m; while ((m = re.exec(s))) o += unesc(m[1]); return o; };

// Excel の日付の通し番号 → YYYY-MM-DD(1900 年の決まり)
export function excelSerialToIso(n) {
  const v = Number(n); if (!Number.isFinite(v) || v < 1 || v > 80000) return '';
  const ms = Math.round((v - 25569) * 86400000); const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
const BUILTIN_DATE = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const isDateFmt = (code) => { const c = String(code || '').replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, ''); return /[ymd]|年|月|日|ge|ee/i.test(c) && !/^[#0.,%\s]*$/.test(c); };

export const colName = (ref) => (/^([A-Z]+)/.exec(String(ref || '')) || [])[1] || '';

// 表示形式から、日付のスタイルの番号を集める
function dateStyles(stylesXml) {
  const custom = new Map(); const re = /<numFmt\b[^>]*>/g; let m;
  while ((m = re.exec(stylesXml || ''))) custom.set(Number(attr(m[0], 'numFmtId')), attr(m[0], 'formatCode'));
  const cx = /<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(stylesXml || ''); const set = new Set();
  if (cx) { const xr = /<xf\b[^>]*?(?:\/>|>)/g; let i = 0; let x; while ((x = xr.exec(cx[0]))) { const id = Number(attr(x[0], 'numFmtId')); if (BUILTIN_DATE.has(id) || (custom.has(id) && isDateFmt(custom.get(id)))) set.add(i); i++; } }
  return set;
}

// .xlsx の中身(ArrayBuffer / Uint8Array)→ { text, sheets:[{ name, rows }], truncated }
export async function xlsxToText(buf, { maxChars = XLSX_MAX_CHARS } = {}) {
  const z = unzipIndex(buf);
  const read = async (name) => { const f = z.get(name); return f ? td.decode(await f()) : ''; };
  const wb = await read('xl/workbook.xml');
  if (!wb) throw new Error('Excel のファイルとして読めませんでした（.xlsx か確かめてください）。');
  const rels = await read('xl/_rels/workbook.xml.rels');
  const relMap = new Map(); { const re = /<Relationship\b[^>]*>/g; let m; while ((m = re.exec(rels))) relMap.set(attr(m[0], 'Id'), attr(m[0], 'Target')); }
  const ssXml = await read('xl/sharedStrings.xml'); const ss = []; { const re = /<si\b[^>]*>([\s\S]*?)<\/si>/g; let m; while ((m = re.exec(ssXml))) ss.push(tText(m[1])); }
  const ds = dateStyles(await read('xl/styles.xml'));
  const sheets = []; const sre = /<sheet\b[^>]*>/g; let sm;
  while ((sm = sre.exec(wb))) {
    const name = attr(sm[0], 'name'); const state = attr(sm[0], 'state'); if (state === 'hidden' || state === 'veryHidden') continue;
    const rid = attr(sm[0], 'r:id'); let target = relMap.get(rid) || ''; if (!target) continue;
    target = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    const xml = await read(target); if (!xml) continue;
    const rows = []; const rre = /<row\b([^>]*)>([\s\S]*?)<\/row>/g; let rm;
    while ((rm = rre.exec(xml))) {
      const rn = attr(`<r ${rm[1]}>`, 'r'); const cells = []; const cre = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let cm;
      while ((cm = cre.exec(rm[2]))) {
        const head = `<c ${cm[1]}>`; const body = cm[2] || ''; const t = attr(head, 't'); const s = Number(attr(head, 's') || -1);
        const vm = /<v>([\s\S]*?)<\/v>/.exec(body); const v = vm ? unesc(vm[1]) : '';
        let val = '';
        if (t === 's') val = ss[Number(v)] || '';
        else if (t === 'inlineStr') val = tText(body);
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (t === 'str' || t === 'e') val = v;
        else if (v !== '') val = ds.has(s) ? (excelSerialToIso(v) || v) : v;
        val = String(val).replace(/\r\n?/g, '\n').trim();
        if (val) cells.push({ col: colName(attr(head, 'r')), val });
      }
      if (cells.length) rows.push({ r: rn, cells });
    }
    sheets.push({ name, rows });
  }
  let text = ''; let truncated = false;
  for (const sh of sheets) {
    if (!sh.rows.length) continue;
    const part = [`【シート「${sh.name}」】`, ...sh.rows.map((r) => `${r.r}行: ${r.cells.map((c) => `${c.col}=${c.val.replace(/\n/g, '⏎')}`).join(' | ')}`)].join('\n') + '\n\n';
    if (text.length + part.length > maxChars) { text += part.slice(0, Math.max(0, maxChars - text.length)); truncated = true; break; }
    text += part;
  }
  return { text: text.trim(), sheets, truncated };
}
