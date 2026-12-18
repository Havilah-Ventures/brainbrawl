import { describe, expect, it } from 'vitest';
import { commandErrorFrom } from './db-errors';

describe('commandErrorFrom', () => {
  it('passes copy keys through', () => {
    expect(commandErrorFrom('join.error.full')).toBe('join.error.full');
    expect(commandErrorFrom('state.removed.title')).toBe('state.removed.title');
  });

  it('turns state mismatches into stale, so the phone refreshes', () => {
    expect(commandErrorFrom('not_host')).toBe('stale');
    expect(commandErrorFrom('already_answered')).toBe('stale');
  });

  it('knows nothing else', () => {
    expect(commandErrorFrom('duplicate key value violates unique constraint')).toBeNull();
  });
});
