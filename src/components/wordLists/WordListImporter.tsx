import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_ITEMS_PER_LIST,
  MAX_TITLE_LENGTH,
  MIN_ITEMS_PER_LIST,
  createWordList,
  defaultListTitle,
  parseWordListText,
} from '../../data/customWordLists';
import { CustomWordList, LearnerGender, SUPPORTED_GRADES } from '../../types/learner';
import { useGradeCurricula } from '../../hooks/useGradeCurricula';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { ExamModalShell } from '../examPrep/ExamModalShell';
import { Button } from '../ui/Button';

interface WordListImporterProps {
  gender: LearnerGender;
  theme: ThemeDefinition;
  onSave: (list: CustomWordList) => void;
  onClose: () => void;
}

const ALL_GRADE_IDS = SUPPORTED_GRADES.map((grade) => grade.id);

const PLACEHOLDER = ['1. window - חלון', '2. blanket - שמיכה', '3. pillow', 'I sleep in my bed every night.'].join('\n');

/**
 * The preview's fixed height. The window is centred, so anything that grew with the text would move the
 * box the learner is typing in; the words, the note and the left-out lines scroll inside it instead.
 */
const PREVIEW_HEIGHT_CLASS = 'h-[clamp(5.5rem,22dvh,12rem)]';

/** Paste a school worksheet word list, preview how it was read, and save it. */
export const WordListImporter: React.FC<WordListImporterProps> = ({ gender, theme, onSave, onClose }) => {
  const isGirl = gender === 'girl';
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  // Translations come from the curriculum's vocabulary; the preview re-reads the text once it has loaded
  const { status: curriculumStatus } = useGradeCurricula(ALL_GRADE_IDS);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const parsed = useMemo(() => parseWordListText(text), [text, curriculumStatus]);
  const wordCount = parsed.items.filter((i) => i.kind === 'word').length;
  const sentenceCount = parsed.items.length - wordCount;
  const canSave = parsed.items.length >= MIN_ITEMS_PER_LIST;

  const previewRef = useRef<HTMLDivElement>(null);
  const itemCount = parsed.items.length;
  const hasSkippedLines = parsed.skipped.length > 0;
  // Keep the newest word in view; the left-out lines open the preview, so they win while there are any
  useEffect(() => {
    const preview = previewRef.current;
    if (preview) preview.scrollTop = hasSkippedLines ? 0 : preview.scrollHeight;
  }, [itemCount, hasSkippedLines]);

  const handleSave = () => {
    if (!canSave) return;
    onSave(createWordList(title, parsed.items, new Date()));
  };

  return (
    <ExamModalShell theme={theme} labelHe="ייבוא רשימת מילים" onClose={onClose} maxWidthClass="max-w-2xl">
      <div className="p-5 sm:p-7 space-y-4">
        <div className="space-y-1">
          <h2 className="text-xl font-extrabold">📋 ייבוא רשימת מילים מבית הספר</h2>
          <p className={`text-xs sm:text-sm ${theme.mutedTextClass}`}>
            {isGirl
              ? 'העתיקי את הרשימה מהדף של המורה: מילה או משפט בכל שורה. אפשר להוסיף תרגום אחרי מקף.'
              : 'העתק את הרשימה מהדף של המורה: מילה או משפט בכל שורה. אפשר להוסיף תרגום אחרי מקף.'}
          </p>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-extrabold">שם הרשימה</span>
          <input
            type="text"
            value={title}
            maxLength={MAX_TITLE_LENGTH}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={defaultListTitle(new Date())}
            className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-bold bg-black/5 dark:bg-white/10 border border-current/15 outline-none focus:border-purple-400`}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-extrabold">המילים מהדף</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={PLACEHOLDER}
            rows={7}
            dir="auto"
            className="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold [unicode-bidi:plaintext] bg-black/5 dark:bg-white/10 border border-current/15 outline-none focus:border-purple-400 resize-y"
          />
        </label>

        <div className="space-y-2">
          <p className="text-xs font-extrabold">
            נמצאו {parsed.items.length} פריטים ({wordCount} מילים, {sentenceCount} משפטים) · עד {MAX_ITEMS_PER_LIST}
          </p>
          <div
            ref={previewRef}
            role="region"
            aria-label="המילים שזוהו"
            tabIndex={0}
            className={`${PREVIEW_HEIGHT_CLASS} overflow-y-auto overscroll-contain rounded-xl space-y-2 outline-none focus-visible:ring-2 focus-visible:ring-purple-400`}
          >
            {hasSkippedLines && (
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/40 space-y-1">
                <p className="text-xs font-extrabold">שורות שלא נכנסו לרשימה:</p>
                <ul className="space-y-0.5 text-xs">
                  {parsed.skipped.map((s, idx) => (
                    <li key={`${s.line}-${idx}`}>
                      <span dir="auto" className="font-bold">
                        {s.line}
                      </span>{' '}
                      — {s.reasonHe}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ul className="flex flex-wrap gap-2" aria-label="תצוגה מקדימה">
              {parsed.items.map((item) => (
                <li
                  key={item.textEn}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${theme.cardBgClass}`}
                >
                  <span aria-hidden="true">{item.kind === 'word' ? '🔤' : '🧩'}</span>
                  <span dir="ltr" lang="en">{item.textEn}</span>
                  {item.translationHe && (
                    <span className="opacity-75">
                      · {item.translationHe}
                      {item.isTranslationFromBank && (
                        <span title="התרגום נלקח ממאגר המילים לפי רשימות משרד החינוך"> 📚</span>
                      )}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {parsed.items.some((i) => i.isTranslationFromBank) && (
              <p className={`text-xs ${theme.mutedTextClass}`}>📚 = תרגום ממאגר המילים לפי רשימות משרד החינוך</p>
            )}
          </div>
        </div>

        <Button theme={theme} size="lg" className="w-full" disabled={!canSave} onClick={handleSave}>
          {canSave ? 'שמירת הרשימה ✓' : `צריך לפחות ${MIN_ITEMS_PER_LIST} מילים או משפטים`}
        </Button>
      </div>
    </ExamModalShell>
  );
};
