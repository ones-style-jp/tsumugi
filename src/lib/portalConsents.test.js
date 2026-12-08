import { describe, it, expect } from 'vitest';
import { portalCleanConsents } from './portalLogic.js';

describe('同意の控え(family_accounts.consents)に入れる形', () => {
  it('版と時刻だけを残す(ほかのものは落とす)', () => {
    expect(portalCleanConsents({ version: '3', acceptedAt: '2026-12-08T01:02:03.000Z', evil: 'x' }))
      .toEqual({ version: '3', termsVersion: '3', privacyVersion: '3', acceptedAt: '2026-12-08T01:02:03.000Z' });
  });
  it('版が無い・形がちがうものは書かない', () => {
    [null, undefined, {}, '3', [1], { acceptedAt: '2026-12-08T01:02:03.000Z' }].forEach(x => expect(portalCleanConsents(x)).toBe(null));
  });
  it('時刻の形がおかしければ今の時刻にする・版は文字にそろえる', () => {
    const c = portalCleanConsents({ version: 2, acceptedAt: '<script>' });
    expect(c.version).toBe('2'); expect(c.acceptedAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d/);
  });
  it('端末の控えからあとで送ったものは src: device だけ通す', () => {
    expect(portalCleanConsents({ version: '3', src: 'device' }).src).toBe('device');
    expect('src' in portalCleanConsents({ version: '3', src: 'other' })).toBe(false);
  });
});
