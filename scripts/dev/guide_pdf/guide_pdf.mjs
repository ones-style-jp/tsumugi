import { chromium } from 'playwright';
const [,, htmlPath, outPath] = process.argv;
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file://' + htmlPath, { waitUntil: 'load' }); await p.waitForTimeout(500);
await p.pdf({ path: outPath, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<div></div>',
  footerTemplate: '<div style="width:100%;font-size:8pt;color:#6b7a70;text-align:center;font-family:sans-serif"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  margin: { top: '16mm', bottom: '18mm', left: '18mm', right: '18mm' } });
await b.close();
