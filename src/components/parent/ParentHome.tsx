import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ChildGlance,
  ParentInvite,
  ParentLink,
  buildChildGlance,
  maskParentEmail,
  normalizeParentCode,
  snapshotToProfile,
} from '../../data/parentLink';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import {
  claimParentCode,
  listChildrenOfParent,
  loadReportSnapshot,
  previewParentCode,
  unlinkParent,
} from '../../services/parentService';
import { getTtsService } from '../../services/tts';
import { deleteParentAccount, getAccountKind } from '../../services/accountService';
import { toLocalDateStr } from '../../utils/dates';
import { lazyNamed } from '../../utils/lazyNamed';
import { ScreenLoading } from '../ScreenLoading';
import { isProPlanVisibleFor } from '../../config/proTier';
import { AddChildPanel, type NewChildAccount } from './AddChildPanel';
import { ChildCard } from './ChildCard';
import { ChildHandover } from './ChildHandover';
import { DeleteParentAccount } from './DeleteParentAccount';
import { ResetPinForm } from './ResetPinForm';
import { useParentPro } from './useParentPro';

const WeeklyReportScreen = lazyNamed(() => import('../progressReport/WeeklyReportScreen'), 'WeeklyReportScreen');

interface ParentHomeProps {
  user: User;
  theme: ThemeDefinition;
  initialCode: string | null;
  onSignOut: () => void;
}

interface OpenReport {
  link: ParentLink;
  profile: LearnerProfile | null;
}

interface PinFormTarget {
  childUid: string;
  purpose: 'reset' | 'share';
}

const sectionClass = 'p-4 rounded-3xl space-y-3';
const buttonClass = 'min-h-11 px-4 rounded-2xl text-sm font-extrabold';

/** Removes the code from the address so a refresh doesn't offer it again. */
function clearCodeFromAddress(): void {
  window.history.replaceState(null, '', `${window.location.pathname}?parent`);
}

/**
 * The signed-in parent: open a child's account (linked at once) or join a learner with a code, see
 * the paired learners, open a weekly report.
 */
export const ParentHome: React.FC<ParentHomeProps> = ({ user, theme, initialCode, onSignOut }) => {
  const [children, setChildren] = useState<ParentLink[] | null>(null);
  const [pendingCode, setPendingCode] = useState<string | null>(initialCode);
  const [preview, setPreview] = useState<ParentInvite | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [openReport, setOpenReport] = useState<OpenReport | null>(null);
  // The PIN form under a child's card: a plain reset, or a new PIN to send the sign-in details (2026-12-13)
  const [pinForm, setPinForm] = useState<PinFormTarget | null>(null);
  const [resentChild, setResentChild] = useState<NewChildAccount | null>(null);
  const [glances, setGlances] = useState<Record<string, ChildGlance | null>>({});
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorHe, setErrorHe] = useState<string | null>(null);
  const [noticeHe, setNoticeHe] = useState<string | null>(null);
  // Opening a child's account (step 3): open by itself while there is no child yet
  const [isAddChildOpen, setIsAddChildOpen] = useState(false);
  const [newChild, setNewChild] = useState<NewChildAccount | null>(null);

  const togglePinForm = (childUid: string, purpose: PinFormTarget['purpose']) => {
    setResentChild(null);
    setPinForm(pinForm?.childUid === childUid && pinForm.purpose === purpose ? null : { childUid, purpose });
  };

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

  // Each learner's one-line summary comes from the same report snapshot as the weekly report
  useEffect(() => {
    if (!children?.length) return undefined;
    let isCancelled = false;
    const today = toLocalDateStr(new Date());
    void Promise.all(
      children.map(async (link): Promise<[string, ChildGlance | null]> => {
        try {
          const snapshot = await loadReportSnapshot(link.childUid);
          return [link.childUid, snapshot ? buildChildGlance(snapshot, today) : null];
        } catch {
          return [link.childUid, null];
        }
      })
    ).then((entries) => {
      if (!isCancelled) setGlances(Object.fromEntries(entries));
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

  return (
    <>
      {pro.topArea}
      {noticeHe && (
        <p role="status" className={`${sectionClass} ${theme.cardBgClass} text-sm font-bold`}>
          {noticeHe}
        </p>
      )}
      {errorHe && (
        <p role="alert" className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
          {errorHe}
        </p>
      )}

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
            void refresh();
          }}
          onCancel={children.length > 0 ? () => setIsAddChildOpen(false) : undefined}
        />
      )}

      <section className={`${sectionClass} ${theme.cardBgClass}`} aria-label="הילדים שלי">
        <h2 className="text-base font-extrabold">הלומדים המחוברים</h2>
        {!!children?.length && !isAddChildOpen && !newChild && (
          <button
            type="button"
            onClick={() => {
              // One panel at a time: a resent PIN does not stay on screen under the new form
              setResentChild(null);
              setPinForm(null);
              setIsAddChildOpen(true);
            }}
            className={`${buttonClass} w-full ${theme.primaryBtnClass}`}
          >
            <span aria-hidden="true">➕ </span>
            פתיחת חשבון לילד או ילדה נוספים
          </button>
        )}
        {children === null && <p role="status">טוענים…</p>}
        {children?.length === 0 && (
          <p className={`text-sm font-bold ${theme.mutedTextClass}`}>
            עוד לא חובר אף לומד. אפשר לפתוח כאן חשבון לילד או לילדה, או לחבר חשבון שכבר קיים עם קוד ההורים מההגדרות של
            האפליקציה (״הורים״).
          </p>
        )}
        {children?.map((link) => (
          <ChildCard
            key={link.childUid}
            link={link}
            glance={glances[link.childUid]}
            theme={theme}
            isBusy={isBusy}
            isResetOpen={pinForm?.childUid === link.childUid && pinForm.purpose === 'reset'}
            isShareOpen={pinForm?.childUid === link.childUid && pinForm.purpose === 'share'}
            onOpenReport={() => void handleOpenReport(link)}
            onToggleReset={() => togglePinForm(link.childUid, 'reset')}
            onToggleShare={() => togglePinForm(link.childUid, 'share')}
            onUnlink={() => void handleUnlink(link)}
            proSection={pro.renderChildSection(link)}
          >
            {pinForm?.childUid === link.childUid && (
              <ResetPinForm
                childUid={link.childUid}
                childName={link.childName}
                theme={theme}
                purpose={pinForm.purpose}
                onDone={(message, { pin, username }) => {
                  setPinForm(null);
                  setErrorHe(null);
                  setNoticeHe(message);
                  // With the username back, the new details can go to the child at once
                  if (username) setResentChild({ childUid: link.childUid, name: link.childName, username, pin });
                }}
                onCancel={() => setPinForm(null)}
              />
            )}
            {resentChild?.childUid === link.childUid && (
              <ChildHandover child={resentChild} theme={theme} variant="resend" onDone={() => setResentChild(null)} />
            )}
          </ChildCard>
        ))}
      </section>

      {pro.plansArea}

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
        <button
          type="submit"
          disabled={isBusy || codeInput.trim().length === 0}
          className={`${buttonClass} w-full ${theme.secondaryBtnClass} disabled:opacity-50`}
        >
          בדיקת הקוד
        </button>
      </form>

      <button type="button" onClick={onSignOut} className={`${buttonClass} w-full ${theme.secondaryBtnClass}`}>
        התנתקות
      </button>

      <DeleteParentAccount
        theme={theme}
        hasRenewingPlan={pro.hasRenewingPlan}
        isPasswordAccount={getAccountKind(user) === 'password'}
        onDelete={deleteParentAccount}
      />

      {openReport?.profile && (
        <Suspense fallback={<ScreenLoading />}>
          <WeeklyReportScreen
            profile={openReport.profile}
            theme={theme}
            todayStr={toLocalDateStr(new Date())}
            onSpeakEnglish={speakEnglish}
            onClose={() => setOpenReport(null)}
          />
        </Suspense>
      )}
    </>
  );
};
