import { describe, expect, it } from 'vitest';
import { CaptionAssembler, lastSentence } from './caption-assembler';

describe('lastSentence', () => {
  it('returns the text after the last sentence end that has words after it', () => {
    expect(lastSentence('Xin chào. Hôm nay trời đẹp')).toBe('Hôm nay trời đẹp');
    expect(lastSentence('Hi! How are you? Fine')).toBe('Fine');
    expect(lastSentence('She said "go." Then left')).toBe('Then left');
  });

  it('keeps a finished sentence whole while nothing follows it', () => {
    expect(lastSentence('Xin chào. Hôm nay trời đẹp. ')).toBe('Hôm nay trời đẹp.');
  });

  it('does not split decimals and splits CJK punctuation without spaces', () => {
    expect(lastSentence('It costs 3.5 dollars')).toBe('It costs 3.5 dollars');
    expect(lastSentence('今日は晴れ。明日は雨')).toBe('明日は雨');
  });
});

describe('CaptionAssembler', () => {
  it('removes the previous sentence as soon as a new one starts within a turn', () => {
    const c = new CaptionAssembler();
    c.append('Xin chào. ');
    expect(c.text()).toBe('Xin chào.');
    c.append('Hôm nay');
    expect(c.text()).toBe('Hôm nay');
  });

  it('keeps the finished turn on screen until the next turn starts, then replaces it', () => {
    const c = new CaptionAssembler();
    c.append('Xin chào mọi người');
    expect(c.commit()).toBe('Xin chào mọi người');
    expect(c.text()).toBe('Xin chào mọi người');
    c.append('Tiếp theo');
    expect(c.text()).toBe('Tiếp theo');
  });

  it('commit returns the full turn (all sentences) for context memory', () => {
    const c = new CaptionAssembler();
    c.append('One. Two.');
    expect(c.commit()).toBe('One. Two.');
    expect(c.commit()).toBe('');
  });

  it('trims a very long sentence from the front at a word boundary', () => {
    const c = new CaptionAssembler(12);
    c.append('alpha beta gamma delta');
    expect(c.text()).toBe('gamma delta');
  });

  it('keeps a raw tail for long text without spaces (CJK)', () => {
    const c = new CaptionAssembler(4);
    c.append('今日はいい天気');
    expect(c.text()).toBe('いい天気');
  });
});
