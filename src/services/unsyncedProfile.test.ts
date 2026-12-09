import { beforeEach, describe, expect, it } from 'vitest';
import { makeProfile } from '../test/fixtures';
import {
  UNSYNCED_PROFILE_KEY,
  forgetUnsyncedProfile,
  readUnsyncedProfile,
  rememberUnsyncedProfile,
  resolveLoginProfile,
} from './unsyncedProfile';

const at = (iso: string) => ({ updatedAt: iso });

/** A plain in-memory Storage (unit tests run without a browser) */
function memoryStorage(): Storage {
  let items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => {
      items = new Map();
    },
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => {
      items.delete(key);
    },
    setItem: (key, value) => {
      items.set(key, String(value));
    },
  };
}
let localStorage: Storage;

describe('unsyncedProfile', () => {
  beforeEach(() => {
    localStorage = memoryStorage();
  });

  it('keeps a change for its account and reads it back only for that account', () => {
    rememberUnsyncedProfile(localStorage, 'u1', makeProfile({ name: 'נועה', missionProgress: { m1: 3 } }));
    expect(readUnsyncedProfile(localStorage, 'u1')?.missionProgress).toEqual({ m1: 3 });
    expect(readUnsyncedProfile(localStorage, 'u2')).toBeNull();
  });

  it('reads nothing from missing or broken storage, and forgets on request', () => {
    expect(readUnsyncedProfile(localStorage, 'u1')).toBeNull();
    localStorage.setItem(UNSYNCED_PROFILE_KEY, '{not json');
    expect(readUnsyncedProfile(localStorage, 'u1')).toBeNull();
    rememberUnsyncedProfile(localStorage, 'u1', makeProfile({}));
    forgetUnsyncedProfile(localStorage);
    expect(localStorage.getItem(UNSYNCED_PROFILE_KEY)).toBeNull();
  });

  it('opens the cloud copy when there is no newer device change', () => {
    const cloud = makeProfile({ ...at('2026-12-09T10:00:05.000Z'), missionProgress: { m1: 2 } });
    expect(resolveLoginProfile(cloud, null)).toEqual({ profile: cloud, hasDeviceChanges: false });
    const saved = makeProfile({ ...at('2026-12-09T10:00:00.000Z'), missionProgress: { m1: 1 } });
    expect(resolveLoginProfile(cloud, saved)).toEqual({ profile: cloud, hasDeviceChanges: false });
  });

  it('merges a newer device change the cloud never got: the finished mission comes back', () => {
    const cloud = makeProfile({ ...at('2026-12-09T10:00:00.000Z'), missionProgress: { m1: 2 } });
    const device = makeProfile({ ...at('2026-12-09T10:00:05.000Z'), missionProgress: { m1: 2, m2: 3 } });
    const { profile, hasDeviceChanges } = resolveLoginProfile(cloud, device);
    expect(hasDeviceChanges).toBe(true);
    expect(profile.missionProgress).toEqual({ m1: 2, m2: 3 });
  });
});
