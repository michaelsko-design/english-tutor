import React from 'react';
import { X } from 'lucide-react';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { HebrewSpeakButton } from '../drills/HebrewSpeakButton';

type BubbleSide = 'above' | 'below';
type BubbleAlign = 'start' | 'center' | 'end';

interface PointerBubbleProps {
  textHe: string;
  /** Where the bubble sits next to what it points at (its parent must be `relative`) */
  side: BubbleSide;
  /** Which edge of the target it lines up with (start = right in RTL), so it stays on screen */
  align?: BubbleAlign;
  theme: ThemeDefinition;
  onClose: () => void;
}

const SIDE_CLASS: Record<BubbleSide, string> = { above: 'bottom-full mb-2.5', below: 'top-full mt-2.5' };
const ALIGN_CLASS: Record<BubbleAlign, string> = { start: 'start-0', center: 'left-1/2 -translate-x-1/2', end: 'end-0' };
const TAIL_ALIGN_CLASS: Record<BubbleAlign, string> = { start: 'start-6', center: 'left-1/2 -translate-x-1/2', end: 'end-6' };
const TAIL_SIDE_CLASS: Record<BubbleSide, string> = { above: '-bottom-1.5 border-b-2 border-e-2', below: '-top-1.5 border-t-2 border-s-2' };

/**
 * Onboarding audit step 7: a small speech bubble with a bouncing finger on a real button (Play, the shop,
 * the room), shown once (hooks/usePointerHint.ts). Only the bubble takes taps, never the area around it.
 */
export const PointerBubble: React.FC<PointerBubbleProps> = ({ textHe, side, align = 'center', theme, onClose }) => (
  <div
    role="status"
    data-points={side === 'above' ? 'down' : 'up'}
    className={`absolute z-30 w-max max-w-[15rem] ${SIDE_CLASS[side]} ${ALIGN_CLASS[align]} `}
  >
    <div
      className={`relative flex items-center gap-1.5 ps-3 pe-1 py-1 rounded-2xl shadow-xl ring-2 ring-sky-400 ${theme.cardBgClass} ${theme.pageBgClass}`}
    >
      <span className="text-sm font-extrabold leading-snug">{textHe}</span>
      <span className="text-xl leading-none animate-bounce motion-reduce:animate-none" aria-hidden="true">
        {side === 'above' ? '👇' : '👆'}
      </span>
      <HebrewSpeakButton text={textHe} className="!min-w-9 !min-h-9" />
      <button
        type="button"
        onClick={onClose}
        aria-label="סגירת הרמז"
        className="min-w-9 min-h-9 inline-flex items-center justify-center rounded-xl shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
      <span
        className={`absolute w-3 h-3 rotate-45 border-sky-400 ${theme.pageBgClass} ${TAIL_SIDE_CLASS[side]} ${TAIL_ALIGN_CLASS[align]}`}
        aria-hidden="true"
      />
    </div>
  </div>
);
