// ★ 2026-12-12 trial735: カレンダーを iPhone・Google のカレンダーに出す文(api/_ics.js)。名前はすべて見本
import { describe, it, expect } from 'vitest';
import { buildIcs, calItems, icsFold, icsEsc, calDescOf, calUrlOf, calMeetOf, CAL_DESC_MAX, CAL_PAST_DAYS, CAL_AHEAD_DAYS } from '../../api/_ics.js';

const NOW = Date.UTC(2026, 11, 14, 1, 0, 0); // 日本時間 2026-12-14(月) 10:00
const base = (events, more) => ({ events, colorLabels: [], closedDays: [0], holidays: [], names: { 7: '見本 花子' }, storeName: '見本デイ', ...(more || {}) });
const vevents = (ics) => ics.split('BEGIN:VEVENT').slice(1).map(x => x.split('END:VEVENT')[0].replace(/\r\n /g, ''));

describe('カレンダーを外に出す文(ICS)', () => {
  it('時刻のある予定は UTC にして出す(日本時間 14:00 → 05:00Z)・題名と名前が入る', () => {
    const ics = buildIcs(base([{ id: 'e1', date: '2026-12-15', start: '14:00', end: '15:30', title: 'ご自宅で', color: '#3b82f6', patientId: 7 }]), NOW);
    const v = vevents(ics); expect(v.length).toBe(1);
    expect(v[0]).toContain('DTSTART:20261215T050000Z'); expect(v[0]).toContain('DTEND:20261215T063000Z');
    expect(v[0]).toContain('SUMMARY:担当者会議：ご自宅で（見本 花子様）');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true); expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('X-WR-CALNAME:つむぎ（見本デイ）');
  });
  it('時刻の無い予定は終日(終わりは次の日)・終わりの時刻が無ければ 1 時間', () => {
    const v = vevents(buildIcs(base([{ id: 'a', date: '2026-12-16', title: '行事' }, { id: 'b', date: '2026-12-16', start: '09:30', title: '見学' }]), NOW));
    const a = v.find(x => x.includes('tsu-a-')), b = v.find(x => x.includes('tsu-b-'));
    expect(a).toContain('DTSTART;VALUE=DATE:20261216'); expect(a).toContain('DTEND;VALUE=DATE:20261217');
    expect(b).toContain('DTSTART:20261216T003000Z'); expect(b).toContain('DTEND:20261216T013000Z');
  });
  it('何日かにまたがる予定は終わりの日まで', () => {
    const v = vevents(buildIcs(base([{ id: 'm', date: '2026-12-20', endDate: '2026-12-22', title: '研修' }]), NOW));
    expect(v[0]).toContain('DTSTART;VALUE=DATE:20261220'); expect(v[0]).toContain('DTEND;VALUE=DATE:20261223');
  });
  it('申し送りと「管理者だけ」は出さない・済みのタスクは出さない', () => {
    const ev = [
      { id: 'memo', kind: 'memo', date: '2026-12-15', title: '申し送りの見本' },
      { id: 'adm', date: '2026-12-15', title: '面談', adminOnly: true },
      { id: 't1', kind: 'task', date: '2026-12-15', title: '実績の確認' },
      { id: 't2', kind: 'task', date: '2026-12-15', title: '発注', done: { '2026-12-15': { by: '職員A' } } },
    ];
    const ics = buildIcs(base(ev), NOW); const v = vevents(ics);
    expect(v.length).toBe(1); expect(v[0]).toContain('SUMMARY:タスク：実績の確認');
    expect(ics).not.toContain('申し送りの見本'); expect(ics).not.toContain('面談'); expect(ics).not.toContain('発注');
  });
  it('繰り返しは 1 回ずつ・「この日だけ消す」の日は出さない・期間の外は出さない', () => {
    const ev = [{ id: 'w', date: '2026-12-01', repeat: 'weekly', title: '会議', start: '10:00', skipDates: ['2026-12-22'] }, { id: 'old', date: '2026-10-01', title: '昔の予定' }, { id: 'far', date: '2027-06-01', title: '先の予定' }];
    const it2 = calItems(base(ev), NOW); const days = it2.filter(x => x.e.id === 'w').map(x => x.day);
    expect(days).toContain('2026-12-15'); expect(days).not.toContain('2026-12-22'); expect(days).toContain('2026-12-29');
    expect(days[0] >= '2026-11-13').toBe(true); // 31 日前より前は出さない
    expect(it2.some(x => x.e.id === 'old' || x.e.id === 'far')).toBe(false);
    expect(new Set(vevents(buildIcs(base(ev), NOW)).map(x => (x.match(/UID:[^\r]+/) || [''])[0])).size).toBe(days.length); // UID は 1 回ごとに別
    expect(CAL_PAST_DAYS).toBe(31); expect(CAL_AHEAD_DAYS).toBe(92);
  });
  it('伏せるとき(masked)は ラベルだけ・題名も名前も出ない', () => {
    const ics = buildIcs(base([{ id: 'e1', date: '2026-12-15', start: '14:00', title: 'ご自宅で', color: '#3b82f6', patientId: 7 }, { id: 't', kind: 'task', date: '2026-12-15', title: '実績の確認' }]), NOW, { masked: true });
    const v = vevents(ics);
    expect(v.some(x => /SUMMARY:担当者会議\r?$/m.test(x))).toBe(true); expect(v.some(x => /SUMMARY:タスク\r?$/m.test(x))).toBe(true);
    expect(ics).not.toContain('見本 花子'); expect(ics).not.toContain('ご自宅で'); expect(ics).not.toContain('実績の確認');
  });
  it('管理者用(admin)は「管理者だけ」も出す・全員用には出ない', () => {
    const ev = [{ id: 'adm', date: '2026-12-15', title: '面談', adminOnly: true }, { id: 'at', kind: 'task', date: '2026-12-15', title: '給与の確認', adminOnly: true }, { id: 'e', date: '2026-12-15', title: '行事' }];
    const a = buildIcs(base(ev), NOW, { admin: true }), s = buildIcs(base(ev), NOW);
    expect(a).toContain('面談'); expect(a).toContain('給与の確認'); expect(a).toContain('X-WR-CALNAME:つむぎ 管理者（見本デイ）'); expect(vevents(a).length).toBe(3);
    expect(s).not.toContain('面談'); expect(s).not.toContain('給与の確認'); expect(vevents(s).length).toBe(1);
  });
  it('色分け用(only): そのラベルの予定だけ・タスクだけ・ラベルに無い色だけ。合わせると全部になる(重なりなし)', () => {
    const ev = [{ id: 'a', date: '2026-12-15', title: 'A', color: '#3b82f6' }, { id: 'b', date: '2026-12-15', title: 'B', color: '#EF4444' }, { id: 't', kind: 'task', date: '2026-12-15', title: 'T', color: '#3b82f6' }, { id: 'x', date: '2026-12-15', title: 'X', color: '#123456' }, { id: 'n', date: '2026-12-15', title: 'N' }];
    const ids = (only) => vevents(buildIcs(base(ev), NOW, { only })).map(v => (v.match(/UID:tsu-([a-z]+)-/) || [])[1]).sort().join('');
    expect(ids('#3b82f6')).toBe('a'); expect(ids('#ef4444')).toBe('b'); expect(ids('task')).toBe('t'); expect(ids('rest')).toBe('nx'); expect(ids('')).toBe('abntx');
    const blue = buildIcs(base(ev), NOW, { only: '#3b82f6' });
    expect(blue).toContain('X-WR-CALNAME:つむぎ 担当者会議（見本デイ）'); expect(blue).toContain('X-APPLE-CALENDAR-COLOR:#3B82F6');
    expect(buildIcs(base(ev), NOW, { only: 'task' })).toContain('X-WR-CALNAME:つむぎ タスク（見本デイ）');
    // 店舗で決めたラベルがあれば、その名前と色で
    const own = buildIcs(base(ev, { colorLabels: [{ color: '#123456', label: '研修' }] }), NOW, { only: '#123456' });
    expect(own).toContain('X-WR-CALNAME:つむぎ 研修（見本デイ）'); expect(vevents(own).length).toBe(1);
    expect(vevents(buildIcs(base(ev, { colorLabels: [{ color: '#123456', label: '研修' }] }), NOW, { only: 'rest' })).length).toBe(3); // a・b・n(店舗のラベルに無い色)
  });
  it('記号は決まりどおりに直す・長い行は 75 バイトで折る(日本語を途中で切らない)', () => {
    expect(icsEsc('a,b;c\\d\ne')).toBe('a\\,b\;c\\\\d\\ne');
    const f = icsFold('SUMMARY:' + 'あ'.repeat(60)); const lines = f.split('\r\n');
    expect(lines.length).toBeGreaterThan(1);
    lines.forEach(l => expect(Buffer.byteLength(l, 'utf8')).toBeLessThanOrEqual(75));
    expect(lines.slice(1).every(l => l.startsWith(' '))).toBe(true);
    expect(lines.map((l, i) => i ? l.slice(1) : l).join('')).toBe('SUMMARY:' + 'あ'.repeat(60));
  });
});

// ★ 2026-12-13 trial744: メモ・場所・チェック項目・URL も出す(伏せているときは出さない)
describe('カレンダーを外に出す文: メモ・場所・URL(trial744)', () => {
  const one = (e, opt) => vevents(buildIcs(base([{ id: 'x', date: '2026-12-15', ...e }]), NOW, opt))[0];
  it('メモは説明の欄に入る(改行は \\n・, と ; は逃がす)', () => {
    const v = one({ title: '見学', note: '持ち物: 上ばき, タオル; 飲み物\n玄関で待ち合わせ' });
    expect(v).toContain('DESCRIPTION:持ち物: 上ばき\\, タオル\; 飲み物\\n玄関で待ち合わせ');
  });
  it('メモが無ければ 説明の欄そのものを出さない', () => {
    const v = one({ title: '見学' }); expect(v).not.toContain('DESCRIPTION:'); expect(v).not.toContain('URL:'); expect(v).not.toContain('LOCATION:');
  });
  it('メモの中の URL は URL の欄にも入る(うしろの句読点は付けない)', () => {
    const v = one({ title: 'オンライン研修', note: '入室はこちら https://example.com/j/123?pwd=abc。5 分前に' });
    expect(v).toContain('URL:https://example.com/j/123?pwd=abc'); expect(v).toContain('DESCRIPTION:入室はこちら https://example.com/j/123?pwd=abc。5 分前に');
    expect(calUrlOf({ note: 'なし' })).toBe(''); expect(calUrlOf({ title: '資料 https://example.com/a.pdf)' })).toBe('https://example.com/a.pdf');
    expect(calUrlOf({ note: 'javascript:alert(1) http://' })).toBe('');
  });
  it('担当者会議は 場所と開催理由が入る(場所は LOCATION にも)・メモはそのあと', () => {
    const v = one({ title: '担当者会議', color: '#3b82f6', patientId: 7, start: '14:00', meet: { locationType: '自宅', reasonType: '区分変更（介護度の変更）', careBefore: '要介護1', careAfter: '要介護2', reasonNote: '見本の補足' }, note: 'ケアマネさんも同席' });
    expect(v).toContain('LOCATION:自宅');
    expect(v).toContain('DESCRIPTION:場所：自宅\\n開催理由：区分変更（介護度の変更）（要介護1→要介護2） 見本の補足\\n\\nケアマネさんも同席');
    expect(calMeetOf({ title: '契約', meetWith: true, meet: { locationType: 'その他', locationOther: '見本の集会所' } })).toEqual({ loc: '見本の集会所', reason: '', also: true });
    expect(calMeetOf({ title: '行事', meet: { locationType: '自宅' } }).loc).toBe(''); // 担当者会議でない予定は 場所を出さない
  });
  it('タスクはチェック項目が 1 行ずつ入る', () => {
    const v = one({ kind: 'task', title: '月末の締め', checklist: [{ id: 'a', text: '請求の確認' }, { id: 'b', text: '  ' }, { id: 'c', text: '実績の送付' }], note: '見本のメモ' });
    expect(v).toContain('DESCRIPTION:・請求の確認\\n・実績の送付\\n\\n見本のメモ');
  });
  it('長いメモは CAL_DESC_MAX で切る', () => {
    const d = calDescOf({ note: 'あ'.repeat(5000) }); expect(d.length).toBe(CAL_DESC_MAX); expect(d.endsWith('…')).toBe(true);
  });
  it('伏せているときは メモ・場所・URL を出さない', () => {
    const v = one({ title: '担当者会議', color: '#3b82f6', meet: { locationType: '自宅' }, note: '見本のメモ https://example.com/x' }, { masked: true });
    expect(v).not.toContain('DESCRIPTION:'); expect(v).not.toContain('LOCATION:'); expect(v).not.toContain('URL:'); expect(v).not.toContain('見本のメモ');
  });
  it('「管理者だけ」の予定のメモは 管理者用にだけ出る', () => {
    const d = base([{ id: 'adm', date: '2026-12-15', title: '面談', adminOnly: true, note: '管理者のメモ' }]);
    expect(buildIcs(d, NOW)).not.toContain('管理者のメモ'); expect(buildIcs(d, NOW, { admin: true })).toContain('DESCRIPTION:管理者のメモ');
  });
  it('; は \; に逃がす', () => { expect(icsEsc('a;b,c')).toBe('a\;b\\,c'); });
});
