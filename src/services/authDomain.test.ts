import { describe, expect, it } from 'vitest';
import { resolveAuthDomain } from './authDomain';

const base = {
  configuredDomain: 'englishvibe.co.il',
  projectId: 'english-tutor-il-7',
  isOwnerPage: false,
  isInstalledApp: false,
};

describe('resolveAuthDomain', () => {
  it("uses Firebase's own domain for the owner page in a browser tab, outside the learner app's scope", () => {
    expect(resolveAuthDomain({ ...base, isOwnerPage: true })).toBe('english-tutor-il-7.firebaseapp.com');
  });

  it('follows the project, so staging uses its own domain', () => {
    expect(resolveAuthDomain({ ...base, projectId: 'english-tutor-staging', isOwnerPage: true })).toBe(
      'english-tutor-staging.firebaseapp.com',
    );
  });

  it('keeps our domain in the installed owner app, whose redirect needs the same origin', () => {
    expect(resolveAuthDomain({ ...base, isOwnerPage: true, isInstalledApp: true })).toBe('englishvibe.co.il');
  });

  it.each([false, true])('keeps our domain for learners and parents (installed: %s)', (isInstalledApp) => {
    expect(resolveAuthDomain({ ...base, isInstalledApp })).toBe('englishvibe.co.il');
  });
});
