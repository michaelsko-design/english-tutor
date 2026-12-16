import React, { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { getActiveLists } from '../../data/customWordLists';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { LearnerProfile } from '../../types/learner';
import { Button } from '../ui/Button';
import { useHomeCardTurn } from './HomeCardSlot';

interface WordListsDiscoveryCardProps {
  profile: LearnerProfile;
  /** Signed-in learner uid (dismissal is remembered per account on this device) */
  uid: string | null;
  missionsCompletedCount: number;
  theme: ThemeDefinition;
  onOpenImport: () => void;
}

const DISMISS_KEY_PREFIX = 'english_tutor_word_lists_discovery_dismissed_';

function isDiscoveryDismissed(uid: string): boolean {
  try {
    return localStorage.getItem(`${DISMISS_KEY_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

function writeDiscoveryDismissed(uid: string): void {
  try {
    localStorage.setItem(`${DISMISS_KEY_PREFIX}${uid}`, '1');
  } catch {
    // Storage blocked (private mode): harmless, card may show again next visit
  }
}

/**
 * Post-Mission-1 discovery card in HomeCardSlot: highlights the school dictation word list importer
 * for learners who have finished at least one mission and have no active lists yet.
 */
export const WordListsDiscoveryCard: React.FC<WordListsDiscoveryCardProps> = ({
  profile,
  uid,
  missionsCompletedCount,
  theme,
  onOpenImport,
}) => {
  const [isDismissed, setIsDismissed] = useState(() => (uid ? isDiscoveryDismissed(uid) : false));
  const wantsToShow = Boolean(uid) && missionsCompletedCount >= 1 && getActiveLists(profile).length === 0 && !isDismissed;
  const isMyTurn = useHomeCardTurn('word-lists-discovery', wantsToShow);

  if (!uid || !isMyTurn) return null;

  const dismiss = () => {
    writeDiscoveryDismissed(uid);
    setIsDismissed(true);
  };

  return (
    <section
      aria-label="תרגול מילים להכתבה"
      className={`relative rounded-2xl px-3.5 py-3.5 space-y-2.5 ring-2 ring-indigo-300/60 ${theme.cardBgClass}`}
    >
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${theme.primaryBtnClass}`}>
          <ClipboardList className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0 space-y-0.5">
          <h2 className="font-extrabold text-sm">יש לך הכתבה באנגלית השבוע? 📋</h2>
          <p className={`text-xs font-bold ${theme.mutedTextClass}`}>
            אפשר להדביק כאן את רשימת המילים מהמורה ונתרגל אותה במשחקים, איות והגייה.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button
          theme={theme}
          size="sm"
          variant="primary"
          onClick={() => {
            dismiss();
            onOpenImport();
          }}
        >
          תרגול מילים להכתבה
        </Button>
        <Button theme={theme} size="sm" variant="secondary" onClick={dismiss}>
          אחר כך
        </Button>
      </div>
    </section>
  );
};
