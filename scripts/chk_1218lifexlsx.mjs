// 2026-12-18 本部「LIFE の取り込みで、まるっとLIFE の Excel をそのまま選んで、最後のシートの CSV のところだけ読み取りたい」trial776
//   ① .xlsx の最後のシート(列に分かれた形・共有文字と inline 文字・日付が Excel の通し番号)を読める
//   ② 最後のシートの 1 列目に「a,b,c」の CSV の文字が並んだ形も読める ③ 隠したシートは数えない
//   ④ 古い .xls は「読めない・保存し直して」と知らせる ⑤ 今までの CSV もそのまま読める
//   実行: node scripts/chk_1218lifexlsx.mjs [port]
import { chromium } from 'playwright'; import zlib from 'node:zlib';
const PORT = process.argv[2] && /^\d+$/.test(process.argv[2]) ? process.argv[2] : '4175';
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return (b) => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
const zip = (files) => { const parts = []; const cen = []; let off = 0;
  for (const [name, text] of files) { const raw = Buffer.from(text, 'utf8'); const def = zlib.deflateRawSync(raw); const nm = Buffer.from(name, 'utf8'); const crc = CRC(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nm, def);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    cen.push(ch, nm); off += 30 + nm.length + def.length; }
  const cb = Buffer.concat(cen); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cb.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cb, end]); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const sheetXml = (rows, ssIdx) => `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => { const ref = String.fromCharCode(65 + (j % 26)).repeat(1); const R = (j >= 26 ? String.fromCharCode(64 + Math.floor(j / 26)) : '') + String.fromCharCode(65 + (j % 26)) + (i + 1);
  if (v === '' || v == null) return ''; if (typeof v === 'number') return `<c r="${R}"><v>${v}</v></c>`; if (ssIdx && ssIdx[v] != null) return `<c r="${R}" t="s"><v>${ssIdx[v]}</v></c>`; return `<c r="${R}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`; }).join('')}</row>`).join('')}</sheetData></worksheet>`;
const xlsx = (sheets, hidden = []) => { const ssList = ['care_facility_id', 'insured_no', 'evaluate_date']; const ssIdx = Object.fromEntries(ssList.map((s, i) => [s, i]));
  const files = [['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'],
    ['xl/workbook.xml', `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s[0])}" sheetId="${i + 1}" r:id="rId${i + 1}"${hidden.includes(i) ? ' state="hidden"' : ''}/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`],
    ['xl/sharedStrings.xml', `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${ssList.map(s => `<si><t>${s}</t></si>`).join('')}</sst>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s[1], ssIdx)])];
  return zip(files); };
const b = await chromium.launch(); const r = {}; const errs = [];
const page = await (await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' })).newPage();
page.on('dialog', d => d.accept()); page.on('pageerror', e => { errs.push(e.message.slice(0, 200)); console.log('PAGEERROR', e.message.slice(0, 200)); });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
if (await page.getByText('担当者を選択', { exact: false }).count()) { await page.locator('button', { hasText: /見本|例示|架空/ }).first().click().catch(() => {}); await page.waitForTimeout(800); }
await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('daycareAppData_v3')); d.systemSettings = d.systemSettings || {}; d.systemSettings.addons = { ...(d.systemSettings.addons || {}), kasan_adl: true, kasan_kagaku: true, kasan_kinou2: true };
  const ps = d.patients.filter(x => x.status === '利用中'); ps[0].insuranceNo = '1000000001'; ps[0].careLevel = '要介護2'; ps[1].insuranceNo = '1000000002'; ps[1].careLevel = '要介護1'; d.adlRecords = [];
  localStorage.setItem('daycareAppData_v3', JSON.stringify(d)); sessionStorage.setItem('tsumugi_resume_view', JSON.stringify({ view: 'life_submit', t: Date.now() })); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(2000); await page.locator('button:visible', { hasText: /^あとで$/ }).first().click({ timeout: 400 }).catch(() => {});
const H = ['care_facility_id', 'service_code', 'insured_no', 'evaluate_date', 'first_month', 'barthel_index_meal'];
// ① 列に分かれた形・最後のシート・評価日は Excel の通し番号(46357 = 2026-12-01)・被保険者番号は数
const f1 = xlsx([['入力', [['これは入力のシート'], ['見本', '値']]], ['CSV', [H, ['1300000001', '78', 1000000001, 46357, '', '10']]]]);
// ② 1 列目に CSV の文字 ③ 最後に隠したシート
const f2 = xlsx([['入力', [['見本']]], ['CSV', [[H.join(',')], ['1300000001,78,1000000002,20261202,,5']]], ['控え', [['隠したシート']]]], [2]);
const f3 = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(600)]);
const f4 = Buffer.from([H.join(','), '1300000001,78,1000000001,20261203,,10'].join('\r\n'), 'utf8');
const inp = page.getByTestId('life-import-file');
r.accept_xlsx = /\.xlsx/.test(await inp.getAttribute('accept'));
await inp.setInputFiles([{ name: 'まるっと_ADL.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: f1 }, { name: 'まるっと_ADL2.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: f2 }, { name: '古い.xls', mimeType: 'application/vnd.ms-excel', buffer: f3 }, { name: 'adl.csv', mimeType: 'text/csv', buffer: f4 }]);
await page.waitForTimeout(3000);
const txt = await page.locator('body').innerText();
r.preview = /LIFEデータ取込\(移行\)/.test(txt);
r.xlsx_cols = /評価日 2026-12-01/.test(txt);
r.xlsx_csvtext_hidden = /評価日 2026-12-02/.test(txt);
r.old_xls = /古い形式の Excel\(\.xls\)は読めません/.test(txt);
r.csv_still = /評価日 2026-12-03/.test(txt);
r.matched = (txt.match(/被保険者番号 100000000[12]/g) || []).length >= 3 && !/利用者が見つかりません/.test(txt);
r.no_pageerror = errs.length === 0;
if (!Object.values(r).every(Boolean)) console.log(txt.split('\n').filter(l => /評価日|読め|Excel|見つかり|被保険者/.test(l)).slice(0, 12).join('\n'));
console.log(r, Object.values(r).every(Boolean) ? 'ALL PASS' : 'FAIL'); await b.close();
