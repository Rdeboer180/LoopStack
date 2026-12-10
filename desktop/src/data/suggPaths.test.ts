import { describe, expect, it } from 'vitest';
import { parse, toSearch } from '../nav';
import { defaultPath, differs } from './suggPaths';
import type { Suggestion } from './suggestions';

const base = { unit: '', evidence: '', note: '' };
const setting: Suggestion = { ...base, id: 'carbRatio', kind: 'setting', target: 'carbRatio', label: 'Carb ratio', current: 10, reading: 9, confidence: 'good' };
const food: Suggestion = { ...base, id: 'food-pad-thai', kind: 'food', target: 'absorption', label: 'Pad thai', current: 180, reading: 210, confidence: 'good' };

describe('suggestion paths', () => {
  it('round-trips the path in the link, only on Suggestions', () => {
    expect(parse('?view=suggestions&path=meals').route.path).toBe('meals');
    expect(parse('?view=suggestions&path=nope').route.path).toBeUndefined();
    expect(parse('?view=dashboard&path=meals').route.path).toBeUndefined();
    expect(toSearch({ ...parse('?view=suggestions').route, path: 'profiles' })).toContain('path=profiles');
  });
  it('opens on ready settings first, then ready foods, then Settings', () => {
    expect(defaultPath([food, setting], {})).toBe('settings');
    expect(defaultPath([food, { ...setting, confidence: 'limited' }], {})).toBe('meals');
    expect(defaultPath([], {})).toBe('settings');
    expect(defaultPath([food], { 'food-pad-thai': { state: 'dismissed' } as never })).toBe('settings');
  });
  it('counts a setting as differing only when the reading moves', () => {
    expect(differs(setting)).toBe(true);
    expect(differs({ ...setting, reading: 10 })).toBe(false);
    expect(differs({ ...setting, reading: null })).toBe(false);
  });
});
