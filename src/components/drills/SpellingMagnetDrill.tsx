import React from 'react';
import { DndContext } from '@dnd-kit/core';
import { RotateCcw } from 'lucide-react';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { isEverySlotFilled, placeLetter, splitIntoBalancedRows, takeBackLetter, toSlots } from '../../utils/letterSlots';
import { playSfx } from '../../utils/sfx';
import { useSpeechToggle } from '../../hooks/useSpeech';
import { getLetterNameSpeech } from '../../data/alphabet';
import { SpeakIcon, STOP_SPEECH_TEXT } from '../SpeakIcon';
import { LetterSlot, useLetterSlotDrag } from './letterSlotDrag';
import { DraggableMagnet, MAGNET_BANK_ID, MagnetDragOverlay, MagnetDropZone } from './magnetDrag';
import { Button } from '../ui/Button';
import { StickyActionBar } from './StickyActionBar';

interface SpellingMagnetDrillProps {
  /** The word or phrase to spell; spaces, hyphens and apostrophes are shown, not spelled */
  targetEn: string;
  /** The word's letters in shuffled order, one tile each, plus any decoy letters */
  letterTiles: string[];
  translationHe?: string;
  /** The tile in each letter slot of the word, null for an open slot (an empty list means all open) */
  slots: (number | null)[];
  isCompleted: boolean;
  /** A letter was placed, moved, swapped or taken back */
  onChangeSlots: (next: (number | null)[]) => void;
  onReset: () => void;
  onCheck: () => void;
  /** What the listen button reads, and how fast */
  listenEn: string;
  listenRate: number;
  onSpeakEnglish: (text: string, rate?: number) => void;
  /** Grade 1 blending: tapping a tile also says the letter's name (a clip), for learners who can't read it yet */
  speaksLetters?: boolean;
  /** False when the question card already has the 🔊 that reads the word */
  hasListenButton?: boolean;
  theme: ThemeDefinition;
}

const SPELLED_CHAR = /[A-Za-z0-9]/;
/** Six w-11 tiles with their gaps fit a 360px phone; more are split into even rows */
const MAX_TILES_PER_ROW = 6;
/** A single word up to this many slots stays on one line; longer ones split into even rows */
const MAX_ONE_LINE_SLOTS = 9;
/** Phrases wrap on their word gaps, so their slots keep a fixed size */
const SLOT_CLASS = 'w-9 h-11 rounded-xl flex transition-shadow';
/** Single-word slots share the row and shrink (never below min-w-0) instead of wrapping */
const FLEX_SLOT_CLASS = 'flex-1 basis-0 min-w-0 max-w-9 h-11 rounded-xl flex transition-shadow';
const OPEN_SLOT_CLASS = 'border-2 border-dashed border-purple-400/50 bg-black/5 dark:bg-white/5';
const SLOT_OVER_CLASS = 'ring-2 ring-purple-400/80';
const ZONE_OVER_CLASS = 'ring-2 ring-purple-400/70';

/** Letter magnets: tap the letter tiles, or drag them into any slot, to spell the word you hear. */
export const SpellingMagnetDrill: React.FC<SpellingMagnetDrillProps> = ({
  targetEn,
  letterTiles,
  translationHe,
  slots,
  isCompleted,
  onChangeSlots,
  onReset,
  onCheck,
  listenEn,
  listenRate,
  onSpeakEnglish,
  speaksLetters = false,
  hasListenButton = true,
  theme,
}) => {
  const listenSpeech = useSpeechToggle(onSpeakEnglish, listenEn, listenRate);
  const speakLetter = (letter: string) => {
    if (speaksLetters && SPELLED_CHAR.test(letter)) onSpeakEnglish(getLetterNameSpeech(letter));
  };
  // Counted from the word, not the tiles: Master's bank also holds decoy letters that stay unused.
  const slotCount = targetEn.split('').filter((ch) => SPELLED_CHAR.test(ch)).length;
  const filledSlots = toSlots(slots, slotCount);
  const tileRows = splitIntoBalancedRows(
    letterTiles.map((letter, idx) => ({ letter, idx })),
    MAX_TILES_PER_ROW
  );
  const drag = useLetterSlotDrag({
    slots: filledSlots,
    slotCount,
    isDisabled: isCompleted,
    getLabel: (idx) => letterTiles[idx] ?? '',
    bankLabelHe: 'האותיות',
    onChangeSlots,
  });

  const handleTapBank = (tileIdx: number) => {
    if (drag.shouldIgnoreClick()) return;
    playSfx('tap');
    speakLetter(letterTiles[tileIdx] ?? '');
    onChangeSlots(placeLetter(filledSlots, slotCount, tileIdx));
  };

  const handleTapPlaced = (tileIdx: number) => {
    if (drag.shouldIgnoreClick()) return;
    playSfx('tap');
    speakLetter(letterTiles[tileIdx] ?? '');
    onChangeSlots(takeBackLetter(filledSlots, slotCount, tileIdx));
  };

  // Lay out the word's letter slots, keeping spaces and punctuation fixed.
  const isSingleWord = !targetEn.includes(' ');
  const slotClass = isSingleWord ? FLEX_SLOT_CLASS : SLOT_CLASS;
  let letterPos = 0;
  const slotElements = targetEn.split('').map((ch, charIdx) => {
    if (!SPELLED_CHAR.test(ch)) {
      return ch === ' ' ? (
        <span key={`gap-${charIdx}`} className="w-3" aria-hidden="true" />
      ) : (
        <span key={`fixed-${charIdx}`} className="text-lg font-extrabold opacity-70">
          {ch}
        </span>
      );
    }
    const pos = letterPos;
    letterPos += 1;
    const tileIdx = filledSlots[pos];
    return (
      <LetterSlot
        key={`slot-${pos}`}
        pos={pos}
        className={`${slotClass} ${tileIdx === null || tileIdx === undefined ? OPEN_SLOT_CLASS : ''}`}
        overClassName={SLOT_OVER_CLASS}
      >
        {tileIdx !== null && tileIdx !== undefined && (
          <DraggableMagnet
            idx={tileIdx}
            isDragDisabled={isCompleted}
            isKeyboardDraggable
            disabled={isCompleted}
            onClick={() => handleTapPlaced(tileIdx)}
            aria-label={`letter ${letterTiles[tileIdx]}`}
            className={`w-full h-full rounded-xl text-lg font-extrabold ${theme.primaryBtnClass}`}
          >
            {letterTiles[tileIdx]}
          </DraggableMagnet>
        )}
      </LetterSlot>
    );
  });

  return (
    <DndContext {...drag.contextProps}>
      <div className="space-y-3 sm:space-y-4">
        {(hasListenButton || translationHe) && (
          <div className="flex flex-wrap items-center gap-3">
            {hasListenButton && (
              <Button theme={theme} variant="secondary" onClick={listenSpeech.toggle}>
                <SpeakIcon isSpeaking={listenSpeech.isSpeaking} />
                <span>{listenSpeech.isSpeaking ? STOP_SPEECH_TEXT : '🔊 האזנה למילה'}</span>
              </Button>
            )}
            {translationHe && (
              <span className="text-sm font-bold opacity-85">
                פירוש: &ldquo;{translationHe}&rdquo;
              </span>
            )}
          </div>
        )}

        {/* Letter slots */}
        <div
          aria-label="המילה"
          className={`min-h-[56px] sm:min-h-[68px] p-3 rounded-2xl bg-black/5 dark:bg-white/5 flex items-center justify-center ${
            isSingleWord ? 'flex-col gap-1.5' : 'flex-wrap gap-1.5'
          }`}
          dir="ltr"
          lang="en"
        >
          {isSingleWord
            ? splitIntoBalancedRows(slotElements, MAX_ONE_LINE_SLOTS).map((row, rowIdx) => (
                <div key={`slot-row-${rowIdx}`} className="flex w-full flex-nowrap items-center justify-center gap-1">
                  {row}
                </div>
              ))
            : slotElements}
        </div>

        {/* Letter tiles */}
        <MagnetDropZone
          id={MAGNET_BANK_ID}
          aria-label="האותיות"
          className="flex flex-col items-center gap-2 rounded-2xl transition-shadow"
          overClassName={ZONE_OVER_CLASS}
          dir="ltr"
          lang="en"
        >
          {tileRows.map((row, rowIdx) => (
            <div key={`row-${rowIdx}`} className="flex items-center justify-center gap-2">
              {row.map(({ letter, idx }) =>
                filledSlots.includes(idx) ? (
                  <button
                    key={`tile-${idx}-${letter}`}
                    type="button"
                    disabled
                    aria-label={`letter ${letter}`}
                    className="w-11 h-11 rounded-xl text-lg font-extrabold transition-all opacity-30 scale-95 cursor-not-allowed bg-slate-400/20"
                  >
                    {letter}
                  </button>
                ) : (
                  <DraggableMagnet
                    key={`tile-${idx}-${letter}`}
                    idx={idx}
                    isDragDisabled={isCompleted}
                    disabled={isCompleted}
                    onClick={() => handleTapBank(idx)}
                    aria-label={`letter ${letter}`}
                    className={`w-11 h-11 rounded-xl text-lg font-extrabold transition-all ${theme.secondaryBtnClass}`}
                  >
                    {letter}
                  </DraggableMagnet>
                )
              )}
            </div>
          ))}
        </MagnetDropZone>

        <MagnetDragOverlay>
          {drag.activeIdx !== null && (
            <span
              className={`w-11 h-11 rounded-xl text-lg font-extrabold flex items-center justify-center ${theme.primaryBtnClass}`}
            >
              {letterTiles[drag.activeIdx]}
            </span>
          )}
        </MagnetDragOverlay>

        {!isCompleted && (
          <StickyActionBar theme={theme}>
            <Button theme={theme} variant="secondary" onClick={onReset}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>איפוס אותיות</span>
            </Button>
            <Button theme={theme} disabled={!isEverySlotFilled(filledSlots, slotCount)} onClick={onCheck}>
              בדיקת איות ✓
            </Button>
          </StickyActionBar>
        )}
      </div>
    </DndContext>
  );
};
