// ★ 2026-12-12 trial735: カレンダーを iPhone・Google のカレンダーに出す文(api/_ics.js)。名前はすべて見本
import { describe, it, expect } from 'vitest';
import { buildIcs, calItems, icsFold, icsEsc, CAL_PAST_DAYS, CAL_AHEAD_DAYS } from '../../api/_ics.js';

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
  it('記号は決まりどおりに直す・長い行は 75 バイトで折る(日本語を途中で切らない)', () => {
    expect(icsEsc('a,b;c\\d\ne')).toBe('a\\,b\;c\\\\d\\ne');
    const f = icsFold('SUMMARY:' + 'あ'.repeat(60)); const lines = f.split('\r\n');
    expect(lines.length).toBeGreaterThan(1);
    lines.forEach(l => expect(Buffer.byteLength(l, 'utf8')).toBeLessThanOrEqual(75));
    expect(lines.slice(1).every(l => l.startsWith(' '))).toBe(true);
    expect(lines.map((l, i) => i ? l.slice(1) : l).join('')).toBe('SUMMARY:' + 'あ'.repeat(60));
  });
});
