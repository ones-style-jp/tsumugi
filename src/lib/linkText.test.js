// ★ 2026-12-13 trial744: 文の中の URL を押せるようにする(分け方)
import { describe, it, expect } from 'vitest';
import { linkParts, hasLink } from './linkText.js';

describe('文の中の URL を見つける', () => {
  it('URL が無い文は そのまま 1 つ', () => {
    expect(linkParts('持ち物: 上ばき')).toEqual([{ t: '持ち物: 上ばき' }]); expect(hasLink('持ち物')).toBe(false); expect(linkParts('')).toEqual([]); expect(linkParts(null)).toEqual([]);
  });
  it('文の途中の URL を分ける(前と後ろの文は残る)', () => {
    expect(linkParts('入室は https://example.com/j/123?pwd=abc から')).toEqual([{ t: '入室は ' }, { t: 'https://example.com/j/123?pwd=abc', url: 'https://example.com/j/123?pwd=abc' }, { t: ' から' }]);
  });
  it('うしろの句読点・かっこ・全角の「。」は URL に入れない', () => {
    expect(linkParts('資料(https://example.com/a.pdf).')[1]).toEqual({ t: 'https://example.com/a.pdf', url: 'https://example.com/a.pdf' });
    expect(linkParts('https://example.com/x。次の文')[0].url).toBe('https://example.com/x');
    expect(linkParts('https://example.com/x、https://example.com/y').filter(p => p.url).map(p => p.url)).toEqual(['https://example.com/x', 'https://example.com/y']);
  });
  it('改行をはさんだ 2 つの URL', () => {
    const ps = linkParts('http://example.com/1\nhttps://example.com/2'); expect(ps.map(p => p.t).join('')).toBe('http://example.com/1\nhttps://example.com/2'); expect(ps.filter(p => p.url).length).toBe(2);
  });
  it('http / https でないものは対象外', () => {
    expect(hasLink('javascript:alert(1)')).toBe(false); expect(hasLink('ftp://example.com/a')).toBe(false); expect(hasLink('http://')).toBe(false); expect(hasLink('www.example.com')).toBe(false);
  });
  it('分けたものをつなぐと 元の文に戻る', () => {
    const s = 'A https://example.com/a?b=1&c=2#d B（https://example.com/日本語）C'; expect(linkParts(s).map(p => p.t).join('')).toBe(s);
  });
});
