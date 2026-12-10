import { cleanAuthor, groupLabel, normalizeBreed, normalizeGroup, readRange, toListItem } from '@/domain/normalize';
import samples from './fixtures/breeds.sample.json';
import groupsFixture from './fixtures/groups.json';
import { rawBreed } from './helpers/factories';

const byName = (name: string) => {
  const raw = samples.find((s) => s.attributes.name === name);
  if (!raw) throw new Error(`fixture ${name} missing`);
  return raw;
};

function ok(raw: unknown) {
  const r = normalizeBreed(raw);
  if (!r.ok) throw new Error(r.reason);
  return r.value;
}

describe('normalizeBreed (real API fixtures)', () => {
  it('maps a complete record', () => {
    const b = ok(byName('Affenpinscher'));
    expect(b.name).toBe('Affenpinscher');
    expect(b.groupId).toBe('f56dc4b1-ba1a-4454-8ce2-bd5d41404a0c');
    expect(b.life).toEqual({ min: 14, max: 16 });
    expect(b.sizeBand).toBe('small');
    expect(b.coatBucket).toBe('wire');
    expect(b.traits.good_with_children).toBe(3);
    expect(b.traits.exercise_minutes).toBe(30);
    expect(b.temperament).toContain('Confident');
    expect(b.otherNames).toContain('Monkey Terrier');
    expect(b.images[0]?.attribution.license).toBe('CC0');
  });

  it('survives a breed whose traits, coat and heights are empty objects', () => {
    const b = ok(byName('Bavarian Mountain Scent Hound'));
    expect(Object.values(b.traits).every((v) => v === null)).toBe(true);
    expect(b.temperament).toEqual([]);
    expect(b.coat).toEqual({ type: null, length: null, colors: [] });
    expect(b.height).toEqual({ male: null, female: null });
    expect(b.coatBucket).toBe('unknown');
    expect(b.sizeBand).not.toBe('unknown');
  });

  it('keeps one-sided height data', () => {
    const b = ok(byName('Glen of Imaal Terrier'));
    expect(b.height.male).toEqual({ min: 32, max: 36 });
    expect(b.height.female).toBeNull();
  });

  it('normalizes temperament casing and de-duplicates', () => {
    const b = ok(rawBreed('x', 'X', { traits: { temperament: ['Alert', 'alert', ' loyal '] } }));
    expect(b.temperament).toEqual(['Alert', 'Loyal']);
  });

  it('rejects records without id or name, accepts everything else', () => {
    expect(normalizeBreed(null).ok).toBe(false);
    expect(normalizeBreed({ attributes: { name: 'A' } }).ok).toBe(false);
    expect(normalizeBreed({ id: '1', attributes: {} }).ok).toBe(false);
    expect(normalizeBreed({ id: '1', attributes: { name: 'Bare' } }).ok).toBe(true);
  });

  it('treats out-of-range trait scores as unknown', () => {
    const b = ok(rawBreed('x', 'X', { traits: { energy: 9, barking: 0, shedding: '3' } }));
    expect(b.traits.energy).toBeNull();
    expect(b.traits.barking).toBeNull();
    expect(b.traits.shedding).toBe(3);
  });

  it('fills missing image variants and drops images with no URL at all', () => {
    const b = ok(
      rawBreed('x', 'X', {
        images: [{ id: 'a', medium: 'https://img/m.webp', attribution: { author: null } }, { id: 'b' }],
      }),
    );
    expect(b.images).toHaveLength(1);
    expect(b.images[0]).toMatchObject({ thumb: 'https://img/m.webp', large: 'https://img/m.webp' });
    expect(b.images[0]?.attribution.author).toBeNull();
  });

  it('removes a self-referencing other_name and builds an accent-insensitive search key', () => {
    const b = ok(rawBreed('x', 'Fíla Brasileiro', { other_names: ['Fíla Brasileiro', 'Brazilian Mastiff'] }));
    expect(b.otherNames).toEqual(['Brazilian Mastiff']);
    expect(b.searchKey).toContain('fila brasileiro');
    expect(b.searchKey).toContain('brazilian mastiff');
  });
});

describe('readRange', () => {
  it('handles swapped, one-sided, zero and missing values', () => {
    expect(readRange({ r: { min: 10, max: 5 } }, 'r')).toEqual({ min: 5, max: 10 });
    expect(readRange({ r: { max: 7 } }, 'r')).toEqual({ min: 7, max: 7 });
    expect(readRange({ r: { min: 0, max: 0 } }, 'r')).toBeNull();
    expect(readRange({ r: {} }, 'r')).toBeNull();
    expect(readRange({}, 'r')).toBeNull();
  });
});

describe('cleanAuthor', () => {
  it('rewrites the "no machine-readable author" boilerplate', () => {
    expect(cleanAuthor('No machine-readable author provided. Pleple2000 assumed (based on copyright claims).')).toBe(
      'Pleple2000 (assumed)',
    );
  });
  it('truncates paragraph-length authors at a word boundary', () => {
    const out = cleanAuthor(`Kolforn (Kolforn) I'd appreciate if you could mail me ${'x '.repeat(200)}`);
    expect(out?.length).toBeLessThanOrEqual(81);
    expect(out?.endsWith('…')).toBe(true);
  });
  it('returns null for empty input', () => {
    expect(cleanAuthor(null)).toBeNull();
    expect(cleanAuthor('   ')).toBeNull();
  });
});

describe('groups', () => {
  it('strips the "Group"/"Class" suffix and orders like the brief', () => {
    expect(groupLabel('Herding Group')).toBe('Herding');
    expect(groupLabel('Miscellaneous Class')).toBe('Miscellaneous');
    const groups = groupsFixture.data.map((g) => {
      const r = normalizeGroup(g);
      if (!r.ok) throw new Error(r.reason);
      return r.value;
    });
    expect(groups).toHaveLength(9);
    const sorted = [...groups].sort((a, b) => a.order - b.order).map((g) => g.label);
    expect(sorted).toEqual([
      'Herding',
      'Hound',
      'Sporting',
      'Terrier',
      'Toy',
      'Working',
      'Non-Sporting',
      'Miscellaneous',
      'Foundation Stock Service',
    ]);
  });
});

describe('toListItem', () => {
  it('produces a flat, primitive-only projection', () => {
    const item = toListItem(ok(byName('Affenpinscher')));
    expect(item.subtitle).toBe('Small · 4–6 kg · 14–16 yrs');
    expect(item.thumb).toMatch(/^https:\/\//);
    for (const v of Object.values(item)) expect(typeof v === 'object' && v !== null).toBe(false);
  });
});
