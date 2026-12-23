import { describe, expect, it } from 'vitest';
import { ContextMemory } from './context-memory';

describe('ContextMemory', () => {
  it('keeps the newest N non-empty lines', () => {
    const m = new ContextMemory(2);
    ['a', '  ', 'b', 'c'].forEach((l) => m.addTranslation(l));
    m.addSource(' x ');
    expect(m.snapshot()).toEqual({ source: ['x'], translations: ['b', 'c'] });
  });
});
