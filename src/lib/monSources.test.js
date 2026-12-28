import { describe, it, expect } from 'vitest';
import { MON_SOURCES, monSourceLocks, monSourcesOf, monSourcesText } from './monSources';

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
  it('trial846: 前に外していたお店の設定が残っていても 見ない(全部使う)', () => {
    const on = monSourcesOf({ ...withPlan, monAiSources: { tokki: false, plan: false, vital: false } });
    MON_SOURCES.forEach(d => expect(on[d.key]).toBe(true));
  });
});

describe('monSourcesText(画面に出す名前)', () => {
  it('使う / 対象外 に分ける(対象外は 機能を使っていないお店の分だけ)', () => {
    const t = monSourcesText({ monAiSources: { vital: false } });
    expect(t.skip).toEqual(['計画書の目標']); expect(t.use).toContain('特記'); expect(t.use).toContain('血圧・脈拍・体温'); expect(t.use).not.toContain('計画書の目標');
    expect(monSourcesText({ addons: { tsusho_keikaku: true }, fitnessCycle: { disabled: true } }).skip).toEqual(['体力測定']);
    expect(monSourcesText({ addons: { tsusho_keikaku: true } }).skip).toEqual([]);
  });
});
