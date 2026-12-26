import { describe, expect, it } from 'vitest';
import { isOwnerRoute } from './ownerRoute';

describe('isOwnerRoute', () => {
  it.each([['/owner', ''], ['/owner/', ''], ['/', '?owner']])('accepts %s%s', (path, search) => {
    expect(isOwnerRoute(path, search)).toBe(true);
  });

  it.each([['/', ''], ['/', '?parent'], ['/ownership', '']])('rejects %s%s', (path, search) => {
    expect(isOwnerRoute(path, search)).toBe(false);
  });
});
