import { describe, it, expect } from 'vitest';
import { tsuRecHalfOf, tsuShiftHalf } from './recHalf.js';
describe('recHalf', () => {
  it('臨時は月間スケジュールのセルで決める(基本利用日でない日)', () => {
    expect(tsuRecHalfOf({ status: '臨時' }, { '25_PM': '臨時' }, 25, '')).toBe('PM');
    expect(tsuRecHalfOf({ status: '臨時' }, { '25_AM': '臨時' }, 25, '')).toBe('AM');
    expect(tsuRecHalfOf({ status: '臨時' }, { '25_AM': '臨時', '25_PM': '臨時' }, 25, '')).toBe('1日');
    // 古い記録に時間帯が残っていても、臨時はセルが先
    expect(tsuRecHalfOf({ status: '臨時', furikaeAmpm: 'AM' }, { '25_PM': '臨時' }, 25, '')).toBe('PM');
  });
  it('基本利用日の午前 + 午後に臨時 = 1日・午前を欠席にして午後に臨時 = 午後', () => {
    expect(tsuRecHalfOf({ status: '臨時' }, { '25_PM': '臨時' }, 25, 'AM')).toBe('1日');
    expect(tsuRecHalfOf({ status: '臨時' }, { '25_AM': '欠席', '25_PM': '臨時' }, 25, 'AM')).toBe('PM');
  });
  it('振替は記録の時間帯 → 特記 → セルの順', () => {
    expect(tsuRecHalfOf({ status: '振替', furikaeAmpm: 'PM' }, { '25_AM': '振(12/20)' }, 25, '')).toBe('PM');
    expect(tsuRecHalfOf({ status: '振替', tokki: '12月20日AM分振替' }, {}, 25, '')).toBe('AM');
    expect(tsuRecHalfOf({ status: '振替' }, { '25_PM': '振(12/20)' }, 25, '')).toBe('PM');
    expect(tsuRecHalfOf({ status: '振替', tokki: '午後から' }, {}, 25, '')).toBe('PM');
    expect(tsuRecHalfOf({ status: '振替' }, {}, 25, '')).toBe('');
  });
  it('セルの空・空欄', () => {
    expect(tsuShiftHalf({ '25_AM': '空欄' }, 25, 'AM')).toBe('');
    expect(tsuShiftHalf({ '25_AM': '' }, 25, 'AM')).toBe('AM');
    expect(tsuShiftHalf(null, 25, '1日')).toBe('1日');
  });
});
