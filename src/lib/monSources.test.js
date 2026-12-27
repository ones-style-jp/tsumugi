import { describe, it, expect } from 'vitest';
import { MON_SOURCES, monSourceLocks, monSourcesOf, monSourcesSet, monSourcesText } from './monSources';

const withPlan = { addons: { tsusho_keikaku: true } };

describe('monSourcesOf(モニタリングの AI に渡す材料・店舗ごと・trial837)', () => {
  it('何も決めていなければ 全部使う(計画書の機能がある店舗)', () => {
    const on = monSourcesOf(withPlan); MON_SOURCES.forEach(d => expect(on[d.key]).toBe(true));
  });
  it('計画書の機能が無い店舗は 計画書の目標が 自動で対象外(チェックを入れていても)', () => {
    expect(monSourcesOf({}).plan).toBe(false);
    expect(monSourcesOf({ addons: { kinou_keikaku: false }, monAiSources: {} }).plan).toBe(false);
    expect(monSourceLocks({}).plan).toBeTruthy();
    expect(monSourcesOf({ addons: { kinou_keikaku: true } }).plan).toBe(true);
    expect(monSourcesOf({ addons: { kasan_kinou2: true } }).plan).toBe(true);
  });
  it('体力測定を 実施しない にしている店舗は 体力測定が対象外', () => {
    expect(monSourcesOf({ ...withPlan, fitnessCycle: { disabled: true } }).fitness).toBe(false);
    expect(monSourcesOf({ ...withPlan, fitnessCycle: { disabled: false } }).fitness).toBe(true);
  });
  it('外した材料だけ false', () => {
    const on = monSourcesOf({ ...withPlan, monAiSources: { tokki: false, plan: false } });
    expect(on.tokki).toBe(false); expect(on.plan).toBe(false); expect(on.sp).toBe(true); expect(on.vital).toBe(true);
  });
});

describe('monSourcesSet(保存する形)', () => {
  it('外すと false を足し、戻すと消える(全部使うなら 空)', () => {
    const a = monSourcesSet(withPlan, 'sp', false); expect(a).toEqual({ sp: false });
    const b = monSourcesSet({ ...withPlan, monAiSources: a }, 'tokki', false); expect(b).toEqual({ sp: false, tokki: false });
    const c = monSourcesSet({ ...withPlan, monAiSources: b }, 'sp', true); expect(c).toEqual({ tokki: false });
    expect(monSourcesSet({ ...withPlan, monAiSources: c }, 'tokki', true)).toEqual({});
  });
  it('知らない鍵・余計な値は 保存しない', () => {
    expect(monSourcesSet({ monAiSources: { zzz: false, tokki: false } }, 'zzz', false)).toEqual({ tokki: false });
  });
});

describe('monSourcesText(画面に出す名前)', () => {
  it('使う / 使わない に分ける', () => {
    const t = monSourcesText({ monAiSources: { vital: false } });
    expect(t.skip).toEqual(['計画書の目標', '血圧・脈拍・体温']); expect(t.use).toContain('特記'); expect(t.use).not.toContain('計画書の目標');
  });
});
