import { describe, expect, it } from 'vitest';
import { DICTS, interpolate, LANGS, translateList, translator } from './index';

function flatten(node: unknown, prefix = ''): Map<string, unknown> {
  const out = new Map<string, unknown>();
  if (node && typeof node === 'object' && !Array.isArray(node)) {
    for (const [k, v] of Object.entries(node)) {
      for (const [key, value] of flatten(v, prefix ? `${prefix}.${k}` : k)) out.set(key, value);
    }
  } else {
    out.set(prefix, node);
  }
  return out;
}

const flat = Object.fromEntries(LANGS.map((lang) => [lang, flatten(DICTS[lang])]));

describe('translations', () => {
  it('have exactly the same keys in every language', () => {
    const reference = [...flat.en.keys()].sort();
    for (const lang of LANGS) expect([...flat[lang].keys()].sort()).toEqual(reference);
  });

  it('use the same {placeholders} in every language', () => {
    const placeholders = (v: unknown) => JSON.stringify(v).match(/\{\w+\}/g)?.sort() ?? [];
    for (const [key, value] of flat.en) {
      for (const lang of LANGS) expect(placeholders(flat[lang].get(key)), `${lang}:${key}`).toEqual(placeholders(value));
    }
  });

  it('contain no long dashes (site rule)', () => {
    for (const lang of LANGS) {
      for (const [key, value] of flat[lang]) expect(JSON.stringify(value), `${lang}:${key}`).not.toMatch(/[–—]/);
    }
  });

  it('never use accusatory wording', () => {
    const banned = /\b(pirate|criminal|criminelle|fraude|fraud)\b/i;
    for (const lang of LANGS) {
      for (const [key, value] of flat[lang]) expect(JSON.stringify(value), `${lang}:${key}`).not.toMatch(banned);
    }
  });
});

describe('translator', () => {
  it('interpolates parameters and leaves unknown ones', () => {
    expect(interpolate('{a} and {b}', { a: 1 })).toBe('1 and {b}');
  });

  it('fails loudly on a missing key', () => {
    expect(() => translator('fr')('does.not.exist')).toThrow('Missing translation');
  });

  it('reads lists', () => {
    expect(translateList('fr', 'donate.uses').length).toBeGreaterThan(0);
  });
});
