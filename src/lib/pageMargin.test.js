import { describe, it, expect } from 'vitest';
import { tsuPageMarginWrap, tsuDocClean } from './pageMargin.js';
describe('tsuPageMarginWrap(どのページにも余白)', () => {
  const doc = '<!DOCTYPE html><html><head><title>t</title><style>td{padding:4px}</style></head><body class="x"><h1>題</h1><table><tr><td>a</td></tr></table></body></html>';
  it('中身を 1 つの表でくるみ、見出しと足に余白の行を置く', () => {
    const r = tsuPageMarginWrap(doc, 12);
    expect(r).toContain('<body class="x">'); expect(r).toContain('<table class="tsu-pgm"><thead><tr><td style="height:12mm'); expect(r).toContain('<tfoot><tr><td style="height:12mm');
    expect(r).toContain('padding:0 12mm !important'); expect(r).toContain('<h1>題</h1><table><tr><td>a</td></tr></table></td></tr></tbody></table></body></html>');
    expect(r.match(/<h1>/g).length).toBe(1);
  });
  it('余白 0・body の無い文字はそのまま', () => { expect(tsuPageMarginWrap(doc, 0)).toBe(doc); expect(tsuPageMarginWrap('<div>x</div>', 10)).toBe('<div>x</div>'); });
});
describe('tsuDocClean', () => {
  it('印刷ボタンとスクリプトを外す', () => {
    const r = tsuDocClean('<body><p>a</p><button onclick="window.print()" style="x">印刷する</button><script>alert(1)</script><button onclick="go()">残す</button></body>');
    expect(r).toBe('<body><p>a</p><button onclick="go()">残す</button></body>');
  });
});
