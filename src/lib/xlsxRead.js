// ★ 2026-12-18 trial776(本部「まるっとLIFE の Excel をそのまま選んで、最後のシート(CSV のところ)だけ読みたい」):
//   外の部品は使わず、ブラウザの DecompressionStream('deflate-raw') と DOMParser で .xlsx を読む。
//   xlsx は zip の中に XML: xl/workbook.xml(シートの並び) → xl/_rels/workbook.xml.rels(ファイルの場所) → xl/worksheets/sheetN.xml(セル)・xl/sharedStrings.xml(文字)
//   古い .xls(Excel 97-2003)は形式が違うので読めない(そのときは知らせる)

export const isZip = (buf) => { const u = new Uint8Array(buf, 0, Math.min(4, buf.byteLength)); return u.length >= 4 && u[0] === 0x50 && u[1] === 0x4b && u[2] === 0x03 && u[3] === 0x04; };
export const isOldXls = (buf) => { const u = new Uint8Array(buf, 0, Math.min(8, buf.byteLength)); return u.length >= 8 && u[0] === 0xd0 && u[1] === 0xcf && u[2] === 0x11 && u[3] === 0xe0; };

// zip の中のファイルの一覧 { 名前: { method, size, off } }
export function zipEntries(buf) {
  const dv = new DataView(buf); const n = buf.byteLength; let eocd = -1;
  for (let i = n - 22; i >= Math.max(0, n - 22 - 65535); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('zip の終わりが見つかりません');
  const cnt = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = {}; const dec = new TextDecoder('utf-8');
  for (let k = 0; k < cnt; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true); const csize = dv.getUint32(p + 20, true); const nlen = dv.getUint16(p + 28, true); const xlen = dv.getUint16(p + 30, true); const clen = dv.getUint16(p + 32, true); const lho = dv.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nlen));
    const lnlen = dv.getUint16(lho + 26, true); const lxlen = dv.getUint16(lho + 28, true);
    out[name] = { method, size: csize, off: lho + 30 + lnlen + lxlen };
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('この端末のブラウザでは Excel を読めません(CSV で保存して読み込んでください)');
  const ds = new DecompressionStream('deflate-raw'); const w = ds.writable.getWriter(); w.write(bytes); w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}

export async function zipText(buf, entries, name) {
  const e = entries[name] || entries[Object.keys(entries).find(k => k.toLowerCase() === String(name).toLowerCase())]; if (!e) return null;
  const raw = new Uint8Array(buf, e.off, e.size);
  const data = e.method === 0 ? raw : e.method === 8 ? await inflateRaw(raw) : null;
  if (!data) throw new Error(`zip の圧縮の形(${e.method})に対応していません`);
  return new TextDecoder('utf-8').decode(data);
}

const colIdx = (ref) => { const m = String(ref || '').match(/^([A-Z]+)/); if (!m) return -1; let n = 0; for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
// 数の文字(0.1+0.2 のような端数のずれ)を人が打った形に戻す
const numText = (v) => { const s = String(v ?? ''); if (!/^-?\d+(\.\d+)?(E[+-]?\d+)?$/i.test(s)) return s; const n = Number(s); if (!isFinite(n)) return s; if (Number.isInteger(n) && Math.abs(n) < 1e16) return String(n); return String(Number(n.toPrecision(15))); };

const elsByLocal = (node, local) => [...node.getElementsByTagName('*')].filter(x => x.localName === local);
const textOf = (node) => elsByLocal(node, 't').map(t => t.textContent || '').join('');

// シートの名前の一覧と、最後のシート(または指定のシート)を 2 次元の配列で返す
export async function xlsxSheetRows(buf, which = 'last') {
  const entries = zipEntries(buf); const P = new DOMParser();
  const wbXml = await zipText(buf, entries, 'xl/workbook.xml'); if (!wbXml) throw new Error('Excel のファイルではありません(xl/workbook.xml がありません)');
  const wb = P.parseFromString(wbXml, 'application/xml');
  const sheets = elsByLocal(wb, 'sheet').map(s => ({ name: s.getAttribute('name') || '', rid: s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || '', state: s.getAttribute('state') || '' }));
  if (!sheets.length) throw new Error('シートがありません');
  const relsXml = await zipText(buf, entries, 'xl/_rels/workbook.xml.rels'); const rels = {};
  if (relsXml) elsByLocal(P.parseFromString(relsXml, 'application/xml'), 'Relationship').forEach(r => { rels[r.getAttribute('Id')] = r.getAttribute('Target') || ''; });
  const visible = sheets.filter(s => s.state !== 'hidden' && s.state !== 'veryHidden');
  const pick = which === 'last' ? (visible[visible.length - 1] || sheets[sheets.length - 1]) : (sheets.find(s => s.name === which) || sheets[Number(which) || 0]);
  let target = rels[pick.rid] || `worksheets/sheet${sheets.indexOf(pick) + 1}.xml`;
  target = target.replace(/^\//, ''); if (!/^xl\//.test(target)) target = 'xl/' + target.replace(/^\.\//, '');
  const shXml = await zipText(buf, entries, target); if (!shXml) throw new Error(`シート「${pick.name}」が読めません`);
  const ssXml = await zipText(buf, entries, 'xl/sharedStrings.xml'); const ss = ssXml ? elsByLocal(P.parseFromString(ssXml, 'application/xml'), 'si').map(textOf) : [];
  const sh = P.parseFromString(shXml, 'application/xml'); const rows = [];
  elsByLocal(sh, 'row').forEach(row => { const ri = Number(row.getAttribute('r') || rows.length + 1) - 1; const arr = [];
    elsByLocal(row, 'c').forEach((c, k) => { const ci = c.getAttribute('r') ? colIdx(c.getAttribute('r')) : k; const t = c.getAttribute('t') || ''; const vEl = elsByLocal(c, 'v')[0]; const v = vEl ? vEl.textContent : '';
      let val = ''; if (t === 's') val = ss[Number(v)] ?? ''; else if (t === 'inlineStr') val = textOf(c); else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE'; else if (t === 'str' || t === 'e') val = v || ''; else val = numText(v);
      arr[ci] = val; });
    for (let i = 0; i < arr.length; i++) if (arr[i] == null) arr[i] = '';
    rows[ri] = arr; });
  for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
  // 右端の空の列を落とす
  const out = rows.map(r => { let e = r.length; while (e > 0 && String(r[e - 1] ?? '') === '') e--; return r.slice(0, e); });
  return { sheet: pick.name, sheets: sheets.map(s => s.name), rows: out };
}

// 1 列目だけに「a,b,c」と CSV の行が入っている形(シートに CSV の文字をそのまま貼った形)なら、つないで CSV の文字にする
export function rowsLookLikeCsvText(rows) {
  const used = rows.filter(r => r.some(x => String(x).trim() !== ''));
  return used.length > 0 && used.every(r => r.filter(x => String(x).trim() !== '').length <= 1) && used.filter(r => String(r[0] || '').includes(',')).length >= Math.max(1, Math.floor(used.length * 0.6));
}
