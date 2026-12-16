import { chromium } from 'playwright';
const [,, htmlPath, outPath] = process.argv;
const b = await chromium.launch();
// 本文の幅(A4 210mm − 左右 18mm)で並べて、各項目の高さを測る
const mm = 96 / 25.4;
const p = await b.newPage({ viewport: { width: Math.round(174 * mm), height: 1000 } });
await p.emulateMedia({ media: 'print' });
await p.goto('file://' + htmlPath, { waitUntil: 'load' }); await p.waitForTimeout(500);
// 1 ページの本文の高さ(297 − 上 16 − 下 18 = 263mm)に入らない項目は新しいページから
const tall = await p.evaluate((pageH) => {
  const out = [];
  for (const s of document.querySelectorAll('section.item')) {
    const h = s.getBoundingClientRect().height;
    if (h > pageH - 4) { s.classList.add('tall'); out.push(s.querySelector('h3')?.textContent + ' ' + Math.round(h / (96 / 25.4)) + 'mm'); }
  }
  return out;
}, 263 * mm);
console.log('tall:', tall.join(' / ') || 'なし');
await p.pdf({ path: outPath, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<div></div>',
  footerTemplate: '<div style="width:100%;font-size:8pt;color:#6b7a70;text-align:center;font-family:sans-serif"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  margin: { top: '16mm', bottom: '18mm', left: '18mm', right: '18mm' } });
await b.close();
