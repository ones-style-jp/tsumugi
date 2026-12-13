// ★ 2026-12-13 trial744(本部「カレンダーで URL を設定したら、そのままクリックできるように」):
//   文の中の URL(http / https だけ)を見つけて、文と URL に分ける。画面は URL のところだけ押せる文字にする(App.jsx TsuLinkText)。
//   うしろに付いた句読点・かっこは URL に入れない。javascript: などは対象外(http / https で始まるものだけ)
const SRC = 'https?:/' + '/[^\\s<>"\'\\u3000、。」）]+';
const TAIL = /[.,;:!?)\]]+$/;
export function linkParts(text) {
  const s = String(text == null ? '' : text); const re = new RegExp(SRC, 'g'); const out = []; let last = 0, m;
  while ((m = re.exec(s))) {
    const u = m[0].replace(TAIL, '');
    if (!u.split('/')[2]) continue; // 「http://」だけ
    if (m.index > last) out.push({ t: s.slice(last, m.index) });
    out.push({ t: u, url: u }); last = m.index + u.length; re.lastIndex = last;
  }
  if (last < s.length) out.push({ t: s.slice(last) });
  return out;
}
export const hasLink = (text) => linkParts(text).some(p => p.url);
