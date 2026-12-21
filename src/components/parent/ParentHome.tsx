import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link2, Mail } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  ChildGlance,
  ParentInvite,
  ParentLink,
  ReportSnapshot,
  buildChildGlance,
  maskParentEmail,
  normalizeParentCode,
  snapshotToProfile,
} from '../../data/parentLink';
import { getReportGradeIds } from '../../data/progressReport';
import type { ChildProStatus } from '../../data/proPlanStatus';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import {
  claimParentCode,
  getParentWeeklyEmailPref,
  listChildrenOfParent,
  loadReportSnapshot,
  previewParentCode,
  setParentWeeklyEmailPref,
  unlinkParent,
} from '../../services/parentService';
import { getTtsService } from '../../services/tts';
import { deleteParentAccount, getAccountKind } from '../../services/accountService';
import { trackFunnel } from '../../services/analytics/funnel';
import { useGradeCurricula } from '../../hooks/useGradeCurricula';
import { toLocalDateStr } from '../../utils/dates';
import { lazyNamed } from '../../utils/lazyNamed';
import { ScreenLoading } from '../ScreenLoading';
import { APP_NAME } from '../../config/appInfo';
import { isProPlanVisibleFor } from '../../config/proTier';
import { AddChildPanel, type NewChildAccount } from './AddChildPanel';
import { ChildCard } from './ChildCard';
import { buildHandoverMessage, buildSignInLinkMessage, ChildHandover } from './ChildHandover';
import { DeleteParentAccount } from './DeleteParentAccount';
import { buildWordListsShareMessage, ParentWordListsCard } from './ParentWordListsCard';
import { ResetPinForm } from './ResetPinForm';
import { useParentPro } from './useParentPro';

const WeeklyReportScreen = lazyNamed(() => import('../progressReport/WeeklyReportScreen'), 'WeeklyReportScreen');

interface ParentHomeProps {
  user: User;
  theme: ThemeDefinition;
  initialCode: string | null;
  isSettingsOpen?: boolean;
  onCloseSettings?: () => void;
  onSignOut?: () => void;
}

interface OpenReport {
  link: ParentLink;
  profile: LearnerProfile | null;
}

const sectionClass = 'p-4 rounded-3xl space-y-3';
const buttonClass = 'min-h-11 px-4 rounded-2xl text-sm font-extrabold';

/** Removes the code from the address so a refresh doesn't offer it again. */
function clearCodeFromAddress(): void {
  window.history.replaceState(null, '', `${window.location.pathname}?parent`);
}

function planLabelFor(status: ChildProStatus | undefined): string | undefined {
  if (!status) return undefined;
  if (status.kind === 'free') return 'חשבון חינמי';
  if (status.kind === 'trial') return status.hasEnded ? 'חשבון חינמי' : 'שבוע Pro חינם';
  if (status.kind === 'comp') return 'Pro פעיל (מתנה)';
  return 'Pro פעיל';
}

/**
 * The signed-in parent: open a child's account (linked at once) or join a learner with a code, see
 * the paired learners, open a weekly report.
 */
export const ParentHome: React.FC<ParentHomeProps> = ({
  user,
  theme,
  initialCode,
  isSettingsOpen = false,
  onCloseSettings,
}) => {
  const [children, setChildren] = useState<ParentLink[] | null>(null);
  const [selectedChildUid, setSelectedChildUid] = useState<string | null>(null);
  const [pendingCode, setPendingCode] = useState<string | null>(initialCode);
  const [preview, setPreview] = useState<ParentInvite | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [isCodeFormOpen, setIsCodeFormOpen] = useState(false);
  const [openReport, setOpenReport] = useState<OpenReport | null>(null);
  const [resetChildUid, setResetChildUid] = useState<string | null>(null);
  const [resentChild, setResentChild] = useState<NewChildAccount | null>(null);
  const [sessionCredentials, setSessionCredentials] = useState<Record<string, NewChildAccount>>({});
  const [snapshots, setSnapshots] = useState<Record<string, ReportSnapshot | null>>({});
  // Children whose snapshot could not be read: unknown, so never shown as "not signed in yet"
  const [failedSnapshotUids, setFailedSnapshotUids] = useState<ReadonlySet<string>>(() => new Set());
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorHe, setErrorHe] = useState<string | null>(null);
  const [noticeHe, setNoticeHe] = useState<string | null>(null);
  // Opening a child's account (step 3): open by itself while there is no child yet
  const [isAddChildOpen, setIsAddChildOpen] = useState(false);
  const [newChild, setNewChild] = useState<NewChildAccount | null>(null);
  const [weeklyEmailEnabled, setWeeklyEmailEnabled] = useState(true);
  const [isEmailPrefBusy, setIsEmailPrefBusy] = useState(false);
  const wordListsCardRef = useRef<HTMLElement | null>(null);
  const [isWordListsHighlighted, setIsWordListsHighlighted] = useState(false);

  const toggleResetForm = (childUid: string) => {
    setResentChild(null);
    setResetChildUid((prev) => (prev === childUid ? null : childUid));
  };

  // Load grade curricula for the snapshots so newWordsThisWeek counts 3-star mission words accurately
  const snapshotGradeIds = useMemo(() => {
    const ids = new Set<ReturnType<typeof getReportGradeIds>[number]>();
    for (const snap of Object.values(snapshots)) {
      if (!snap) continue;
      for (const id of getReportGradeIds(snapshotToProfile(snap))) ids.add(id);
    }
    return Array.from(ids);
  }, [snapshots]);
  const { packs: loadedCurricula } = useGradeCurricula(snapshotGradeIds);

  const today = toLocalDateStr(new Date());
  const glances = useMemo<Record<string, ChildGlance | null>>(() => {
    void loadedCurricula;
    const entries: Array<[string, ChildGlance | null]> = [];
    for (const [uid, snap] of Object.entries(snapshots)) {
      entries.push([uid, snap ? buildChildGlance(snap, today) : null]);
    }
    return Object.fromEntries(entries);
  }, [snapshots, today, loadedCurricula]);

  // No snapshot, and it did load: the child hasn't opened the app since the link. Not shown while a
  // hand-over or the PIN form for that child is already on screen.
  const isWaitingForChild = (childUid: string): boolean =>
    glances[childUid] === null &&
    !failedSnapshotUids.has(childUid) &&
    newChild?.childUid !== childUid &&
    resentChild?.childUid !== childUid &&
    resetChildUid !== childUid;

  const pro = useParentPro({
    user,
    theme,
    links: children,
    isEnabled: isProPlanVisibleFor(user.uid),
    examByChild: Object.fromEntries(Object.entries(glances).map(([childUid, glance]) => [childUid, glance?.exam ?? null])),
    onNotice: (message) => {
      setErrorHe(null);
      setNoticeHe(message);
    },
    onError: setErrorHe,
  });

  const refresh = useCallback(async () => {
    try {
      setChildren(await listChildrenOfParent(user.uid));
    } catch {
      setChildren([]);
      setErrorHe('לא הצלחנו לטעון את הרשימה. בדקו את החיבור ונסו שוב.');
    }
  }, [user.uid]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Keep selectedChildUid pointing at an existing linked child
  useEffect(() => {
    if (!children?.length) {
      setSelectedChildUid(null);
      return;
    }
    if (!selectedChildUid || !children.some((link) => link.childUid === selectedChildUid)) {
      setSelectedChildUid(children[0].childUid);
    }
  }, [children, selectedChildUid]);

  // Each learner's weekly summary comes from the same report snapshot as the weekly report
  useEffect(() => {
    if (!children?.length) return undefined;
    let isCancelled = false;
    void Promise.all(
      children.map(async (link): Promise<[string, ReportSnapshot | null, boolean]> => {
        try {
          return [link.childUid, await loadReportSnapshot(link.childUid), false];
        } catch {
          return [link.childUid, null, true];
        }
      })
    ).then((entries) => {
      if (isCancelled) return;
      setSnapshots(Object.fromEntries(entries.map(([uid, snap]) => [uid, snap])));
      setFailedSnapshotUids(new Set(entries.filter(([, , isFailed]) => isFailed).map(([uid]) => uid)));
    });
    return () => {
      isCancelled = true;
    };
  }, [children]);

  // A code from the link or the input is looked up first, so the parent sees whose it is
  useEffect(() => {
    if (!pendingCode) {
      setPreview(null);
      return;
    }
    let isCancelled = false;
    void previewParentCode(pendingCode).then((result) => {
      if (isCancelled) return;
      if (result.ok) {
        setPreview(result.value);
      } else {
        setPreview(null);
        setPendingCode(null);
        setErrorHe(result.errorHe);
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [pendingCode]);

  const handleLookup = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorHe(null);
    setNoticeHe(null);
    setPendingCode(normalizeParentCode(codeInput));
  };

  const handleConfirm = async () => {
    if (!pendingCode) return;
    setIsBusy(true);
    setErrorHe(null);
    const result = await claimParentCode(user.uid, pendingCode, new Date(), maskParentEmail(user.email));
    setIsBusy(false);
    setIsAdultConfirmed(false);
    if (result.ok) {
      setNoticeHe(`${result.value.childName} מחובר/ת. הדוח יופיע אחרי שייכנסו לאפליקציה.`);
      setPendingCode(null);
      setCodeInput('');
      setIsCodeFormOpen(false);
      setSelectedChildUid(result.value.childUid);
      clearCodeFromAddress();
      await refresh();
    } else {
      setErrorHe(result.errorHe);
      setPendingCode(null);
    }
  };

  const handleOpenReport = async (link: ParentLink) => {
    setIsBusy(true);
    setErrorHe(null);
    try {
      const snapshot = await loadReportSnapshot(link.childUid);
      if (snapshot) setOpenReport({ link, profile: snapshotToProfile(snapshot) });
      else setNoticeHe(`עדיין אין דוח של ${link.childName}. הוא נוצר כשנכנסים לאפליקציה כשההורה מחובר.`);
    } catch {
      setErrorHe('לא הצלחנו לטעון את הדוח. בדקו את החיבור ונסו שוב.');
    }
    setIsBusy(false);
  };

  const handleUnlink = async (link: ParentLink) => {
    setIsBusy(true);
    const result = await unlinkParent(link);
    if (!result.ok) setErrorHe(result.errorHe);
    await refresh();
    setIsBusy(false);
  };

  const speakEnglish = (text: string, rate?: number) => {
    void getTtsService().speak(text, { rate });
  };

  const shareTextWithFallback = async (text: string, copyNoticeHe: string) => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: APP_NAME, text });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setErrorHe(null);
      setNoticeHe(copyNoticeHe);
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    }
  };

  const handleShareSignIn = async (link: ParentLink) => {
    const creds = sessionCredentials[link.childUid];
    const origin = window.location.origin;
    const text = creds ? buildHandoverMessage(creds, origin, 'resend') : buildSignInLinkMessage(link.childName, origin);
    trackFunnel('parent_handover_share');
    await shareTextWithFallback(text, 'פרטי הכניסה הועתקו. אפשר להדביק ולשלוח לילד/ה.');
  };

  const handleShareWordLists = async (link: ParentLink) => {
    const text = buildWordListsShareMessage(link.childName, window.location.origin);
    await shareTextWithFallback(text, 'הקישור הועתק. אפשר להדביק ולשלוח לילד/ה.');
  };

  // Close the settings popover on Escape, and load Google parent's weekly email preference
  useEffect(() => {
    if (!isSettingsOpen) return undefined;
    let isCancelled = false;
    if (getAccountKind(user) === 'google') {
      void getParentWeeklyEmailPref().then((enabled) => {
        if (!isCancelled) setWeeklyEmailEnabled(enabled);
      });
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseSettings?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      isCancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSettingsOpen, onCloseSettings, user]);

  const handleToggleWeeklyEmail = async () => {
    const next = !weeklyEmailEnabled;
    setIsEmailPrefBusy(true);
    setWeeklyEmailEnabled(next);
    const result = await setParentWeeklyEmailPref(next);
    setIsEmailPrefBusy(false);
    if (!result.ok) {
      setWeeklyEmailEnabled(!next);
      setErrorHe(result.errorHe);
    }
  };

  const selectedLink = children?.find((link) => link.childUid === selectedChildUid) ?? children?.[0] ?? null;

  useEffect(() => {
    if (!selectedLink) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('open') !== 'word-lists') return;
    setIsWordListsHighlighted(true);
    wordListsCardRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    params.delete('open');
    const search = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
  }, [selectedLink]);

  const codeLookupForm = (
    <form onSubmit={handleLookup} className={`${sectionClass} ${theme.cardBgClass}`}>
      <label className="block text-sm font-bold">
        חיבור לומד חדש: קוד ההורים
        <input
          type="text"
          dir="ltr"
          lang="en"
          autoCapitalize="characters"
          autoComplete="off"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value)}
          className={`mt-1 w-full px-3 py-2.5 rounded-xl text-base font-bold tracking-widest outline-none ${theme.inputBgClass}`}
        />
      </label>
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isBusy || codeInput.trim().length === 0}
          className={`${buttonClass} flex-1 ${theme.secondaryBtnClass} disabled:opacity-50`}
        >
          בדיקת הקוד
        </button>
        {isCodeFormOpen && !!children?.length && (
          <button
            type="button"
            onClick={() => setIsCodeFormOpen(false)}
            className={`${buttonClass} ${theme.secondaryBtnClass}`}
          >
            סגירה
          </button>
        )}
      </div>
    </form>
  );

  return (
    <>
      {isSettingsOpen && (
        <>
          <div className="fixed inset-0 z-20" aria-hidden="true" onClick={() => onCloseSettings?.()} />
          <div className="fixed top-[66px] inset-x-0 z-30 px-4 pointer-events-none">
            <div className="max-w-xl mx-auto flex justify-end">
              <section
                role="region"
                aria-label="הגדרות חשבון ההורה"
                className="pointer-events-auto w-full max-w-xs max-h-[calc(100vh-84px)] overflow-y-auto p-2.5 rounded-2xl bg-white border border-[#E7E2D8] shadow-xl text-xs space-y-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsCodeFormOpen(true);
                    onCloseSettings?.();
                    window.scrollTo?.({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full min-h-11 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#FAF8F4] font-bold text-[#44403C] text-right"
                >
                  <Link2 className="w-4 h-4 text-[#78716C] shrink-0" aria-hidden="true" />
                  <span>חיבור לומד קיים עם קוד הורים</span>
                </button>
                {getAccountKind(user) === 'google' && (
                  <>
                    <div className="border-t border-[#F0ECE4]" />
                    <label className="w-full min-h-11 flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-[#FAF8F4] font-bold text-[#44403C] cursor-pointer">
                      <span className="flex items-center gap-2.5">
                        <Mail className="w-4 h-4 text-[#78716C] shrink-0" aria-hidden="true" />
                        <span>סיכום שבועי במייל (ימי רביעי)</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={weeklyEmailEnabled}
                        disabled={isEmailPrefBusy}
                        onChange={() => void handleToggleWeeklyEmail()}
                        className="w-4 h-4 shrink-0 accent-[#1E3A5F]"
                      />
                    </label>
                  </>
                )}
                <div className="border-t border-[#F0ECE4]" />
                <DeleteParentAccount
                  theme={theme}
                  hasRenewingPlan={pro.hasRenewingPlan}
                  isPasswordAccount={getAccountKind(user) === 'password'}
                  onDelete={deleteParentAccount}
                />
              </section>
            </div>
          </div>
        </>
      )}

      {pro.topArea}
      {noticeHe && (
        <p role="status" className={`${sectionClass} ${theme.cardBgClass} text-sm font-bold`}>
          {noticeHe}
        </p>
      )}
      {errorHe && (
        <p role="alert" className="text-sm font-extrabold text-rose-700">
          {errorHe}
        </p>
      )}
      {isCodeFormOpen && codeLookupForm}

      {preview && pendingCode && (
        <section className={`${sectionClass} ${theme.cardBgClass}`}>
          <p className="text-sm font-bold">
            לחבר את <span className="font-black">{preview.childName}</span> {preview.childAvatar} לחשבון ההורה שלך? תראו את
            הדוח השבועי של ההתקדמות בלבד.
          </p>
          <label className="flex items-start gap-2 text-xs sm:text-sm font-bold">
            <input
              type="checkbox"
              checked={isAdultConfirmed}
              onChange={(e) => setIsAdultConfirmed(e.target.checked)}
              className="mt-0.5 w-5 h-5 shrink-0"
            />
            אני ההורה או האפוטרופוס של {preview.childName}, בן/בת 18 ומעלה. הקוד נמסר לי על ידי {preview.childName}.
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={isBusy || !isAdultConfirmed}
              onClick={() => void handleConfirm()}
              className={`${buttonClass} flex-1 ${theme.primaryBtnClass}`}
            >
              אישור החיבור
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingCode(null);
                clearCodeFromAddress();
              }}
              className={`${buttonClass} ${theme.secondaryBtnClass}`}
            >
              ביטול
            </button>
          </div>
        </section>
      )}

      {newChild && (
        <ChildHandover
          child={newChild}
          theme={theme}
          onDone={() => {
            setNewChild(null);
            setIsAddChildOpen(false);
          }}
        />
      )}
      {!newChild && !pendingCode && children !== null && (isAddChildOpen || children.length === 0) && (
        <AddChildPanel
          parentUid={user.uid}
          theme={theme}
          onCreated={(child) => {
            setNewChild(child);
            setSessionCredentials((prev) => ({ ...prev, [child.childUid]: child }));
            setSelectedChildUid(child.childUid);
            void refresh();
          }}
          onCancel={children.length > 0 ? () => setIsAddChildOpen(false) : undefined}
        />
      )}

      <section className="space-y-3" aria-label="הילדים שלי">
        <h2 className="text-xs font-bold text-[#78716C]">הלומדים המחוברים</h2>
        {children === null && <p role="status">טוענים…</p>}
        {children?.length === 0 && (
          <p className={`p-4 rounded-3xl ${theme.cardBgClass} text-sm font-bold ${theme.mutedTextClass}`}>
            עוד לא חובר אף לומד. אפשר לפתוח כאן חשבון לילד או לילדה, או לחבר חשבון שכבר קיים עם קוד ההורים מההגדרות של
            האפליקציה (״הורים״).
          </p>
        )}

        {!!children?.length && (
          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {children.map((link) => {
              const isSelected = link.childUid === selectedLink?.childUid;
              return (
                <button
                  key={link.childUid}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedChildUid(link.childUid);
                    setResetChildUid(null);
                    setResentChild(null);
                  }}
                  className={`shrink-0 min-h-11 px-3.5 py-2 rounded-full border text-xs font-extrabold transition flex items-center gap-2 ${
                    isSelected
                      ? 'bg-[#1E3A5F] text-white border-[#1E3A5F] shadow-sm'
                      : 'bg-white text-[#44403C] border-[#E7E2D8] hover:border-[#D6CFC2]'
                  }`}
                >
                  <span aria-hidden="true" className="text-base leading-none">
                    {link.childAvatar}
                  </span>
                  <span>{link.childName}</span>
                </button>
              );
            })}
            {!isAddChildOpen && !newChild && (
              <button
                type="button"
                onClick={() => {
                  // One panel at a time: a resent PIN does not stay on screen under the new form
                  setResentChild(null);
                  setResetChildUid(null);
                  setIsAddChildOpen(true);
                }}
                className="shrink-0 min-h-11 px-3.5 py-2 rounded-full border border-dashed border-[#A8A29E] text-[#57534E] hover:border-[#1E3A5F] hover:text-[#1E3A5F] text-xs font-bold flex items-center gap-1 bg-transparent transition"
              >
                + הוספת ילד/ה
              </button>
            )}
          </div>
        )}

        {selectedLink && (
          <ChildCard
            key={selectedLink.childUid}
            link={selectedLink}
            glance={glances[selectedLink.childUid]}
            isWaitingForChild={isWaitingForChild(selectedLink.childUid)}
            isSnapshotFailed={failedSnapshotUids.has(selectedLink.childUid)}
            planLabelHe={planLabelFor(pro.statuses[selectedLink.childUid])}
            theme={theme}
            isBusy={isBusy}
            isResetOpen={resetChildUid === selectedLink.childUid}
            onOpenReport={() => void handleOpenReport(selectedLink)}
            onToggleReset={() => toggleResetForm(selectedLink.childUid)}
            onShareSignIn={() => void handleShareSignIn(selectedLink)}
            onUnlink={() => void handleUnlink(selectedLink)}
            hasSessionCredentials={Boolean(sessionCredentials[selectedLink.childUid])}
            onStartHandover={() => {
              const creds = sessionCredentials[selectedLink.childUid];
              if (creds) {
                setResetChildUid(null);
                setResentChild(creds);
              } else {
                toggleResetForm(selectedLink.childUid);
              }
            }}
            proSection={pro.renderChildSection(selectedLink)}
          >
            {resetChildUid === selectedLink.childUid && (
              <ResetPinForm
                childUid={selectedLink.childUid}
                childName={selectedLink.childName}
                theme={theme}
                purpose="reset"
                onDone={(message, { pin, username }) => {
                  setResetChildUid(null);
                  setErrorHe(null);
                  setNoticeHe(message);
                  // With the username back, the new details can go to the child at once
                  if (username) {
                    const creds: NewChildAccount = {
                      childUid: selectedLink.childUid,
                      name: selectedLink.childName,
                      username,
                      pin,
                      gradeId: snapshots[selectedLink.childUid]?.gradeId,
                    };
                    setSessionCredentials((prev) => ({ ...prev, [selectedLink.childUid]: creds }));
                    setResentChild(creds);
                  }
                }}
                onCancel={() => setResetChildUid(null)}
              />
            )}
            {resentChild?.childUid === selectedLink.childUid && (
              <ChildHandover child={resentChild} theme={theme} variant="resend" onDone={() => setResentChild(null)} />
            )}
          </ChildCard>
        )}
        {selectedLink && (
          <ParentWordListsCard
            cardRef={wordListsCardRef}
            isHighlighted={isWordListsHighlighted}
            childName={selectedLink.childName}
            activeListsCount={snapshots[selectedLink.childUid]?.exam?.listCount}
            onShareLink={() => void handleShareWordLists(selectedLink)}
          />
        )}
      </section>

      {pro.plansArea}

      {!isCodeFormOpen && children?.length === 0 && codeLookupForm}

      {openReport?.profile && (
        <Suspense fallback={<ScreenLoading />}>
          <WeeklyReportScreen
            profile={openReport.profile}
            theme={theme}
            todayStr={today}
            onSpeakEnglish={speakEnglish}
            onClose={() => setOpenReport(null)}
          />
        </Suspense>
      )}
    </>
  );
};
