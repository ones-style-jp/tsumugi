import { describe, it, expect } from 'vitest';
import { xlsxToText, excelSerialToIso, unzipIndex, isXlsxName, isXlsName } from './xlsxText.js';

// 検査用の小さな zip(圧縮あり / なし)を作る。crc は読む側で見ないので 0
const enc = new TextEncoder();
async function deflate(bytes) { const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); }
async function makeZip(files, { store = false } = {}) {
  const parts = []; const cds = []; let off = 0;
  for (const [name, str] of Object.entries(files)) {
    const raw = enc.encode(str); const data = store ? raw : await deflate(raw); const nm = enc.encode(name); const m = store ? 0 : 8;
    const lh = new Uint8Array(30 + nm.length); const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(8, m, true); dv.setUint32(18, data.length, true); dv.setUint32(22, raw.length, true); dv.setUint16(26, nm.length, true); lh.set(nm, 30);
    const cd = new Uint8Array(46 + nm.length); const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(10, m, true); cv.setUint32(20, data.length, true); cv.setUint32(24, raw.length, true); cv.setUint16(28, nm.length, true); cv.setUint32(42, off, true); cd.set(nm, 46);
    parts.push(lh, data); cds.push(cd); off += lh.length + data.length;
  }
  const cdLen = cds.reduce((n, x) => n + x.length, 0);
  const eo = new Uint8Array(22); const ev = new DataView(eo.buffer); ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, cds.length, true); ev.setUint16(10, cds.length, true); ev.setUint32(12, cdLen, true); ev.setUint32(16, off, true);
  const all = [...parts, ...cds, eo]; const out = new Uint8Array(all.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; } return out;
}
const BOOK = {
  'xl/workbook.xml': '<workbook><sheets><sheet name="計画書" sheetId="1" r:id="rId1"/><sheet name="かくし" sheetId="2" state="hidden" r:id="rId2"/><sheet name="評価" sheetId="3" r:id="rId3"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Target="/xl/worksheets/sheet3.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>長期目標</t></si><si><r><t>転ばずに</t></r><r><t>歩ける</t></r><rPh><t>ころばずに</t></rPh></si><si><t>作成日</t></si><si><t xml:space="preserve">A&amp;B &lt;見本&gt;</t></si></sst>',
  'xl/styles.xml': '<styleSheet><numFmts count="1"><numFmt numFmtId="176" formatCode="[$-ja-JP-x-gannen]ggge&quot;年&quot;m&quot;月&quot;d&quot;日&quot;"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="176" applyNumberFormat="1"/><xf numFmtId="2"/></cellXfs></styleSheet>',
  'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>2</v></c><c r="C1" s="1"><v>46006</v></c></row><row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c></row><row r="4"><c r="A4" t="inlineStr"><is><t>メモ</t></is></c><c r="B4" s="2"><v>12.5</v></c><c r="C4" t="s"><v>3</v></c><c r="D4"/></row></sheetData></worksheet>',
  'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>出さない</t></is></c></row></sheetData></worksheet>',
  'xl/worksheets/sheet3.xml': '<worksheet><sheetData><row r="2"><c r="B2" t="str"><f>A1</f><v>達成</v></c></row></sheetData></worksheet>',
};

describe('Excel の中の文字を読む', () => {
  it('圧縮ありの .xlsx: シート・行・列の名前つき・日付は YYYY-MM-DD・ふりがなは入れない・隠したシートは出さない', async () => {
    const r = await xlsxToText(await makeZip(BOOK));
    expect(r.text).toContain('【シート「計画書」】');
    expect(r.text).toContain('1行: A=作成日 | C=2025-12-15');
    expect(r.text).toContain('3行: A=長期目標 | B=転ばずに歩ける');
    expect(r.text).toContain('4行: A=メモ | B=12.5 | C=A&B <見本>');
    expect(r.text).toContain('【シート「評価」】\n2行: B=達成');
    expect(r.text).not.toContain('出さない'); expect(r.text).not.toContain('ころばずに');
  });
  it('圧縮なしの zip も読める', async () => {
    const r = await xlsxToText(await makeZip(BOOK, { store: true }));
    expect(r.sheets.map((s) => s.name)).toEqual(['計画書', '評価']);
  });
  it('長すぎるときは切って印を付ける', async () => {
    const r = await xlsxToText(await makeZip(BOOK), { maxChars: 30 });
    expect(r.truncated).toBe(true); expect(r.text.length).toBeLessThanOrEqual(30);
  });
  it('zip でないものは分かる言葉で断る', async () => {
    await expect(xlsxToText(enc.encode('これは Excel ではない'))).rejects.toThrow(/Excel のファイルとして読めません/);
    expect(() => unzipIndex(new Uint8Array(10))).toThrow();
  });
  it('日付の通し番号・ファイル名の見分け', () => {
    expect(excelSerialToIso(46006)).toBe('2025-12-15'); expect(excelSerialToIso(45658)).toBe('2025-01-01'); expect(excelSerialToIso('x')).toBe('');
    expect(isXlsxName('計画書.XLSX')).toBe(true); expect(isXlsxName('a.xls')).toBe(false); expect(isXlsName('a.xls')).toBe(true);
  });
});
