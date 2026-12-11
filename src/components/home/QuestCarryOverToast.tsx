import React from 'react';
import { X } from 'lucide-react';
import { QUEST_CARRY_OVER_SPOKEN_HE, QUEST_CARRY_OVER_TITLE_HE } from '../../data/questCarryOver';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import { useAutoSpeakHebrew } from '../../hooks/useAutoSpeakHebrew';
import { HebrewSpeakButton } from '../drills/HebrewSpeakButton';

interface QuestCarryOverToastProps {
  /** Diamonds just paid for yesterday's uncollected quests; nothing shows at 0 */
  diamonds: number;
  theme: ThemeDefinition;
  onClose: () => void;
}

/** Home: says that yesterday's uncollected daily-quest diamonds were added (data/questCarryOver.ts). */
export const QuestCarryOverToast: React.FC<QuestCarryOverToastProps> = ({ diamonds, theme, onClose }) => {
  // Grades 1–2 hear it (Feature 47); the line has no number, so one clip serves every amount
  useAutoSpeakHebrew(QUEST_CARRY_OVER_SPOKEN_HE, diamonds > 0);
  if (diamonds <= 0) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 md:inset-x-auto md:start-6 md:max-w-sm z-40"
    >
      <div className={`rounded-2xl px-3.5 py-3 shadow-lg ring-2 ring-emerald-400/60 flex items-center gap-2.5 ${theme.cardBgClass}`}>
        <div className="flex-1 min-w-0 space-y-0.5">
          <p className="font-extrabold text-sm">
            {QUEST_CARRY_OVER_TITLE_HE}{' '}
            <bdi dir="ltr" lang="en">
              +{diamonds} 💎
            </bdi>
          </p>
          <p className="text-xs font-bold">{QUEST_CARRY_OVER_SPOKEN_HE}</p>
        </div>
        <HebrewSpeakButton text={QUEST_CARRY_OVER_SPOKEN_HE} label="הקשבה" />
        <button
          type="button"
          onClick={onClose}
          aria-label="סגירה"
          className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
