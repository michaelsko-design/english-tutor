import React from 'react';
import { ArrowLeft, KeyRound, Send } from 'lucide-react';
import { ChildGlance, ParentLink } from '../../data/parentLink';
import { ThemeDefinition } from '../../themes/themeRegistry';

interface ChildCardProps {
  link: ParentLink;
  /** undefined while loading, null when the learner has no report yet */
  glance: ChildGlance | null | undefined;
  /** The child hasn't opened the app since the link (no snapshot, loaded fine); defaults to `glance === null` */
  isWaitingForChild?: boolean;
  /** The snapshot could not be read: the card says so instead of "not signed in yet" */
  isSnapshotFailed?: boolean;
  /** Short plan label shown under the child's name in the card header */
  planLabelHe?: string;
  theme: ThemeDefinition;
  isBusy: boolean;
  isResetOpen: boolean;
  onOpenReport: () => void;
  onToggleReset: () => void;
  /** Opens the native share sheet (or fallback) to send sign-in details to the child */
  onShareSignIn: () => void;
  onUnlink: () => void;
  /** Direct CTA when the child has never logged in (`glance === null`) */
  onStartHandover?: () => void;
  hasSessionCredentials?: boolean;
  /** The child's Pro line (parent portal Pro), under the stats */
  proSection?: React.ReactNode;
  /** The PIN form, shown under the card while it is open */
  children?: React.ReactNode;
}

const utilityBtnClass =
  'min-h-11 px-2.5 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAF8F4] text-xs font-bold text-[#44403C] flex items-center justify-center gap-1.5 transition disabled:opacity-50';

/** Option D Warm Nordic child card: header with full-report pill, unified 3-stat strip, Pro & actions. */
export const ChildCard: React.FC<ChildCardProps> = ({
  link,
  glance,
  isWaitingForChild = glance === null,
  isSnapshotFailed = false,
  planLabelHe,
  theme,
  isBusy,
  isResetOpen,
  onOpenReport,
  onToggleReset,
  onShareSignIn,
  onUnlink,
  onStartHandover,
  hasSessionCredentials = false,
  proSection,
  children,
}) => (
  <div className="space-y-3">
    <div className="bg-white rounded-[24px] border border-[#E7E2D8] p-4 space-y-4 shadow-[0_2px_10px_rgba(28,25,23,0.04)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-10 h-10 rounded-full bg-[#F6F3EE] border border-[#E7E2D8] flex items-center justify-center text-xl shrink-0"
          >
            {link.childAvatar}
          </span>
          <div className="min-w-0">
            <h3 className="font-extrabold text-base text-[#1C1917] truncate">{link.childName}</h3>
            {planLabelHe && <p className={`text-xs font-semibold ${theme.mutedTextClass}`}>{planLabelHe}</p>}
          </div>
        </div>
        <button
          type="button"
          disabled={isBusy}
          onClick={onOpenReport}
          className="shrink-0 min-h-11 px-3.5 rounded-full bg-[#F6F3EE] hover:bg-[#EFEAE0] border border-[#E7E2D8] text-[#1E3A5F] text-xs font-extrabold flex items-center gap-1 transition disabled:opacity-50"
        >
          <span>לדוח המלא</span>
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="rounded-2xl bg-[#FAF8F4] border border-[#EAE4D9] p-3">
        <div className="text-xs font-bold text-[#78716C] mb-2.5">השבוע בלמידה</div>
        {glance === undefined ? (
          <p role="status" className={`text-xs font-bold ${theme.mutedTextClass}`}>
            טוענים…
          </p>
        ) : (
          <ul
            className="grid grid-cols-3 divide-x divide-x-reverse divide-[#E7E2D8] text-center"
            aria-label="תמצית"
          >
            <li className="px-1">
              <div className="text-xl font-extrabold text-[#1E3A5F]">{glance?.activeDaysThisWeek ?? 0}</div>
              <div className="text-xs text-[#57534E] font-semibold mt-0.5">ימי למידה</div>
            </li>
            <li className="px-1">
              <div className="text-xl font-extrabold text-[#1E3A5F]">{glance?.newWordsThisWeek ?? 0}</div>
              <div className="text-xs text-[#57534E] font-semibold mt-0.5">מילים חדשות</div>
            </li>
            <li className="px-1">
              <div className="text-xl font-extrabold text-[#1E3A5F]">
                {glance?.activeMinutesThisWeek ?? 0} <span className="text-xs font-bold">דק׳</span>
              </div>
              <div className="text-xs text-[#57534E] font-semibold mt-0.5">זמן למידה</div>
            </li>
          </ul>
        )}
      </div>

      {glance === null && isSnapshotFailed && (
        <p role="status" className="text-xs font-bold text-[#57534E] bg-[#FAF8F4] px-3 py-2.5 rounded-xl border border-[#EAE4D9]">
          לא הצלחנו לטעון את הנתונים של {link.childName}. בדקו את החיבור ונסו לרענן.
        </p>
      )}

      {isWaitingForChild && (
        <div className="bg-[#FAF8F4] px-3 py-3 rounded-xl border border-[#EAE4D9] space-y-2.5">
          <p className="text-xs font-bold text-[#57534E] leading-relaxed">
            {link.childName} עוד לא התחבר/ה לאפליקציה. אפשר להתחיל יחד עכשיו או לשלוח פרטי כניסה.
          </p>
          {onStartHandover && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onStartHandover}
              className="w-full min-h-11 px-3.5 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-extrabold transition disabled:opacity-50"
            >
              {hasSessionCredentials ? 'פתיחת פרטי כניסה והתחלה' : 'יצירת קוד סודי ושליחה לילד/ה'}
            </button>
          )}
        </div>
      )}

      {proSection}

      <div className="space-y-1.5 pt-2 border-t border-[#F0ECE4]">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={onToggleReset}
            aria-expanded={isResetOpen}
            className={utilityBtnClass}
          >
            <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>החלפת קוד סודי</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onShareSignIn}
            className={utilityBtnClass}
          >
            <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>שלח פרטי כניסה לילד</span>
          </button>
        </div>
        <div className="text-center pt-1">
          <button
            type="button"
            disabled={isBusy}
            onClick={onUnlink}
            className="min-h-11 px-3 text-xs font-semibold text-[#9F1239]/80 hover:text-[#9F1239] disabled:opacity-50"
          >
            ניתוק הילד/ה מהחשבון
          </button>
        </div>
      </div>
    </div>
    {children}
  </div>
);
