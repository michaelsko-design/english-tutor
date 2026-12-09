import type { LearnerProfile } from '../types/learner';
import { mergeLearnerProfiles } from './cloudSync';
import { parseStoredProfile } from './localProfile';

/**
 * This device's latest change, kept until the cloud has it. A cloud save is a short wait plus a
 * network write, so a page reloaded or closed right after a change (a mission's victory screen)
 * can lose it; the next sign-in on this device merges it back in (docs/architecture.md, profile sync).
 */
export const UNSYNCED_PROFILE_KEY = 'english_tutor_unsynced_profile_v1';

interface UnsyncedProfileRecord {
  uid: string;
  profile: unknown;
}

/** Keeps the profile about to be saved for this account; storage errors only cost the safety net. */
export function rememberUnsyncedProfile(storage: Storage, uid: string, profile: LearnerProfile): void {
  try {
    const record: UnsyncedProfileRecord = { uid, profile };
    storage.setItem(UNSYNCED_PROFILE_KEY, JSON.stringify(record));
  } catch {
    // Full or blocked storage: the cloud save still goes out as usual
  }
}

/** The kept profile, only when it belongs to this account. */
export function readUnsyncedProfile(storage: Storage, uid: string): LearnerProfile | null {
  try {
    const raw = storage.getItem(UNSYNCED_PROFILE_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw) as Partial<UnsyncedProfileRecord>;
    if (record?.uid !== uid || !record.profile || typeof record.profile !== 'object') return null;
    return parseStoredProfile(JSON.stringify(record.profile));
  } catch {
    return null;
  }
}

export function forgetUnsyncedProfile(storage: Storage): void {
  try {
    storage.removeItem(UNSYNCED_PROFILE_KEY);
  } catch {
    // ignore storage errors
  }
}

const timeOf = (iso: string | undefined): number => {
  const time = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(time) ? 0 : time;
};

/**
 * The profile to open after sign-in. A kept device change newer than the cloud copy never reached
 * it (a save stamps the cloud copy later than the change), so it is merged in and must be saved.
 */
export function resolveLoginProfile(
  cloud: LearnerProfile,
  device: LearnerProfile | null
): { profile: LearnerProfile; hasDeviceChanges: boolean } {
  if (!device || timeOf(device.updatedAt) <= timeOf(cloud.updatedAt)) {
    return { profile: cloud, hasDeviceChanges: false };
  }
  return { profile: mergeLearnerProfiles(device, cloud), hasDeviceChanges: true };
}
