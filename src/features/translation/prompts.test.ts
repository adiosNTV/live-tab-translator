import { describe, expect, it } from 'vitest';
import { buildSystemInstruction, buildTranslateInstruction } from './prompts';

const empty = { source: [], translations: [] };

describe('buildSystemInstruction', () => {
  it('names the target language and works with no context at all', () => {
    const p = buildSystemInstruction({ targetLang: 'vi', page: null, glossary: '', memory: empty });
    expect(p).toContain('Vietnamese subtitles');
    expect(p).not.toContain('What is playing');
    expect(p).not.toContain('Glossary');
    expect(p).not.toContain('earlier part');
  });

  it('includes page metadata, glossary and carried-over memory', () => {
    const p = buildSystemInstruction({
      targetLang: 'en',
      page: { title: 'Tập 5', channel: 'VTV', siteName: 'YouTube', description: '' },
      glossary: 'Hà Nội = Hanoi',
      memory: { source: ['xin chào'], translations: ['hello'] },
    });
    expect(p).toContain('Title: Tập 5');
    expect(p).toContain('Channel/author: VTV');
    expect(p).not.toContain('Description:');
    expect(p).toContain('Hà Nội = Hanoi');
    expect(p).toContain('Recently said:\nxin chào');
    expect(p).toContain('Your recent subtitles:\nhello');
  });
});

describe('buildTranslateInstruction', () => {
  it('is empty without context, and short with it', () => {
    expect(buildTranslateInstruction(null, '  ')).toBe('');
    const p = buildTranslateInstruction({ title: 'Tập 5', channel: 'VTV', siteName: 'YouTube', description: 'long' }, 'A = B');
    expect(p).toContain('Video title: Tập 5');
    expect(p).toContain('Channel: VTV');
    expect(p).toContain('Glossary:\nA = B');
    expect(p).not.toContain('long');
  });
});
