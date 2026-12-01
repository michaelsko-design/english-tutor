import { useCallback, useEffect, useState } from 'react';
import { LearnerProfile } from '../types/learner';
import {
  PointerHintId,
  getActivePointerHint,
  getPointerHintText,
  isPointerHintSeen,
  markPointerHintSeen,
} from '../data/pointerHints';
import { useAutoSpeakHebrew } from './useAutoSpeakHebrew';

/** How long a pointer must be on screen before it counts as seen (not used up under a mission or a sheet) */
export const POINTER_HINT_SEEN_AFTER_MS = 1200;

interface UsePointerHintInput {
  profile: LearnerProfile;
  /** The signed-in learner a seen pointer is remembered for on this device; none without one */
  uid: string | null;
  /** Nothing covers the home screen (no mission, sheet, screen, dialog or toast) */
  isHomeInFront: boolean;
  /** Changes on each home visit (the dashboard's `homeVisit`) */
  visitKey: number;
}

interface PointerHintState {
  visitKey: number;
  /** The pointer that was seen this visit; it stays until home is left or it is closed */
  seenId: PointerHintId | null;
  isDone: boolean;
}

export interface PointerHintView {
  /** The pointer to draw now, or null */
  hintId: PointerHintId | null;
  close: () => void;
}

/**
 * Onboarding audit step 7: at most one pointer per home visit (data/pointerHints.ts). It shows only while
 * home is in front, counts as seen after `POINTER_HINT_SEEN_AFTER_MS` on screen, then lasts until home is
 * left (a tap on Play, the shop or the room) or it is closed. Grades 1–2 hear it read aloud.
 */
export function usePointerHint({ profile, uid, isHomeInFront, visitKey }: UsePointerHintInput): PointerHintView {
  const [state, setState] = useState<PointerHintState>({ visitKey, seenId: null, isDone: false });
  // A new visit starts fresh (adjusting state during render, so no stale pointer is drawn first)
  const current = state.visitKey === visitKey ? state : { visitKey, seenId: null, isDone: false };
  if (current !== state) setState(current);

  const candidate =
    current.isDone || !uid ? null : current.seenId ?? getActivePointerHint(profile, (id) => isPointerHintSeen(uid, id));
  const hintId = isHomeInFront ? candidate : null;

  useEffect(() => {
    if (!hintId || !uid || current.seenId === hintId) return undefined;
    const timer = window.setTimeout(() => {
      markPointerHintSeen(uid, hintId);
      setState((prev) => ({ ...prev, seenId: hintId }));
    }, POINTER_HINT_SEEN_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [hintId, uid, current.seenId]);

  // Leaving home after the pointer was seen (most often by tapping what it points at) ends it
  useEffect(() => {
    if (current.seenId && !isHomeInFront && !current.isDone) setState((prev) => ({ ...prev, isDone: true }));
  }, [current.seenId, current.isDone, isHomeInFront]);

  useAutoSpeakHebrew(hintId ? getPointerHintText(hintId) : '', hintId !== null);

  const close = useCallback(() => {
    if (hintId && uid) markPointerHintSeen(uid, hintId);
    setState((prev) => ({ ...prev, isDone: true }));
  }, [hintId, uid]);

  return { hintId, close };
}
