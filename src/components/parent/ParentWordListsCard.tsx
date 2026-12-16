import React from 'react';
import { ClipboardList, Send } from 'lucide-react';
import { APP_NAME } from '../../config/appInfo';

interface ParentWordListsCardProps {
  childName: string;
  activeListsCount?: number;
  isHighlighted?: boolean;
  cardRef?: React.Ref<HTMLElement>;
  onShareLink: () => void;
}

/** Builds the ready-to-forward message with a direct deep link to the Word List importer. */
export function buildWordListsShareMessage(childName: string, origin: string): string {
  return [
    `${childName}, הנה קישור ישיר לתרגול רשימת המילים של ההכתבה ב-${APP_NAME}:`,
    `${origin}/?open=word-lists`,
  ].join('\n');
}

/** Warm Nordic card on the parent dashboard highlighting the school dictation word list importer. */
export const ParentWordListsCard: React.FC<ParentWordListsCardProps> = ({
  childName,
  activeListsCount,
  isHighlighted = false,
  cardRef,
  onShareLink,
}) => (
  <section
    ref={cardRef}
    aria-label="תרגול מילים להכתבה"
    className={`bg-white rounded-[24px] border border-[#E7E2D8] p-4 space-y-3 shadow-[0_2px_10px_rgba(28,25,23,0.04)] ${
      isHighlighted ? 'ring-2 ring-[#1E3A5F] ring-offset-2' : ''
    }`}
  >
    <div className="flex items-start gap-3">
      <div className="w-10 h-10 rounded-full bg-[#F6F3EE] border border-[#E7E2D8] flex items-center justify-center shrink-0 text-[#1E3A5F]">
        <ClipboardList className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 space-y-1">
        <h3 className="font-extrabold text-sm text-[#1C1917]">יש הכתבה או מבחן השבוע? 📋</h3>
        <p className="text-xs text-[#57534E] leading-relaxed">
          אפשר להדביק באפליקציה את רשימת המילים שהמורה שלחה בווטסאפ (תחת ״📝 רשימות מילים״) — ומתרגלים אותה ב-3 שלבים: משמעות, איות והגייה.
        </p>
        {activeListsCount !== undefined && activeListsCount > 0 && (
          <p className="text-xs font-bold text-[#1E3A5F]">
            יש כרגע {activeListsCount === 1 ? 'רשימה פעילה אחת' : `${activeListsCount} רשימות פעילות`} של {childName}
          </p>
        )}
      </div>
    </div>
    <button
      type="button"
      onClick={onShareLink}
      className="w-full min-h-11 px-3.5 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] hover:bg-[#F3EFE6] text-xs font-extrabold text-[#1E3A5F] flex items-center justify-center gap-1.5 transition"
    >
      <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>שליחת קישור מהיר לתרגול מילים להכתבה</span>
    </button>
  </section>
);
