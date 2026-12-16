import React, { useState } from 'react';
import type { ThemeDefinition } from '../../themes/themeRegistry';
import { Button } from '../ui/Button';
import { CredentialsForm } from './CredentialsForm';
import type { CredentialMode } from './credentialValidation';
import { EMPTY_LEARNER_BASICS, LearnerBasicsForm } from '../LearnerBasicsForm';
import { clearSignupDraft, setSignupDraft, type SignupDraft } from '../../data/signupDraft';
import { suggestUsername } from '../../utils/username';
import { trackFunnel } from '../../services/analytics/funnel';
import { SCREEN_PICTURE_IDS } from '../art/mapPictureIds';
import { EmojiIcon } from '../art/EmojiIcon';

const NEW_ACCOUNT_PICTURE = <EmojiIcon emoji="🆕" pictureId={SCREEN_PICTURE_IDS['ui-new-account']} size="1.5em" isInline />;

const PARENT_AREA_URL = '/?parent';

interface SignInPanelProps {
  theme: ThemeDefinition;
  isBusy: boolean;
  /** The sign-in gate links parents to the parent area; the cloud panel (already in the learner app) doesn't */
  showParentLink: boolean;
  /** Opening a new account failed because the name is taken: offers signing in with it */
  isUsernameTaken: boolean;
  /** The error or success line, shown under the form it is about */
  messages: React.ReactNode;
  onGoogle: () => void;
  onSubmitCredentials: (mode: CredentialMode, username: string, password: string) => void;
  onClearMessages: () => void;
}

const GOOGLE_NOTE_ID = 'sign-in-google-note';
const MAX_PREFILLED_USERNAME_LENGTH = 30;

/** Reads an optional `?u=<username>` handover link parameter (never a PIN/password). */
function readPrefilledUsername(): string {
  if (typeof window === 'undefined') return '';
  const raw = new URLSearchParams(window.location.search).get('u');
  if (!raw) return '';
  return raw.replace(/[\s\u0000-\u001F\u007F]/g, '').slice(0, MAX_PREFILLED_USERNAME_LENGTH);
}

/**
 * Google is for a learner's own Google account only, so it sits behind a small link with a note: a
 * parent's Gmail that becomes a learner can't open the parent area any more. Older learners with
 * their own account (and learners who signed up with Google before) still use it.
 */
function GoogleOption({ theme, isBusy, onGoogle }: Pick<SignInPanelProps, 'theme' | 'isBusy' | 'onGoogle'>) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="space-y-2 text-center">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
        className="min-h-[44px] px-2 text-xs font-bold underline opacity-80 hover:opacity-100"
      >
        יש לך חשבון <bdi>Google</bdi> משלך?
      </button>
      {isOpen && (
        <div className={`p-3 rounded-2xl space-y-3 ${theme.cardBgClass}`}>
          <p id={GOOGLE_NOTE_ID} className="text-xs font-bold text-start">
            רק חשבון <bdi>Google</bdi> של הלומד או הלומדת עצמם. חשבון של הורה? פותחים לילד או לילדה שם משתמש, וההורה
            נכנס עם ה־<bdi>Google</bdi> שלו לאזור ההורים.
          </p>
          <Button theme={theme} size="lg" className="w-full" disabled={isBusy} onClick={onGoogle} aria-describedby={GOOGLE_NOTE_ID}>
            <span aria-hidden="true" className="w-6 h-6 rounded-full bg-white text-blue-600 font-black flex items-center justify-center">
              G
            </span>
            <span>כניסה עם Google</span>
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The way to the parent area. Most people on this screen are children, but a parent who opened the
 * children's link lands here too, so it is easy to find (owner, 2026-12-13); the parent area's sign-in
 * screen offers "חדשים כאן? הרשמה להורים".
 */
function ParentLink() {
  return (
    <a href={PARENT_AREA_URL} className="block min-h-[44px] py-3 text-center text-sm font-extrabold underline">
      הורים? לאזור ההורים
    </a>
  );
}

/**
 * The signed-out part of the sign-in screen, for a child: it opens on the username + PIN sign-in form,
 * with "חדש/ה כאן?" under its button for a new account, Google
 * behind a small link for a learner's own Google account, and on the sign-in gate a small link to the
 * parent area (parents sign in there with their own Google account, never here).
 */
export function SignInPanel({
  theme,
  isBusy,
  showParentLink,
  isUsernameTaken,
  messages,
  onGoogle,
  onSubmitCredentials,
  onClearMessages,
}: SignInPanelProps) {
  // The screen opens on the sign-in form; "חדש/ה כאן?" under it starts a new account
  const [form, setForm] = useState<CredentialMode>('existing');
  const [username, setUsername] = useState(readPrefilledUsername);
  const [password, setPassword] = useState('');
  // A new learner first says who they are (before the account exists); the answer waits in memory
  const [basics, setBasics] = useState<SignupDraft | null>(null);

  const openForm = (next: CredentialMode) => {
    onClearMessages();
    if (next !== 'new') {
      setBasics(null);
      clearSignupDraft();
    }
    if (next === 'new') trackFunnel('signup_started');
    setForm(next);
  };

  const finishBasics = (answered: SignupDraft) => {
    trackFunnel('signup_basics_done');
    if (answered.hasParentConsent) trackFunnel('consent_ticked');
    setSignupDraft(answered);
    setBasics(answered);
    setUsername(suggestUsername(answered.name));
  };

  const newAccountButton = (
    <Button theme={theme} variant="secondary" size="lg" className="w-full" onClick={() => openForm('new')}>
      <span aria-hidden="true" className="leading-none">{NEW_ACCOUNT_PICTURE}</span>
      <span>חדש/ה כאן? פתיחת חשבון</span>
    </Button>
  );

  const childContent = (
    <div className="space-y-4">
      {form === 'new' && !basics ? (
        <div className={`p-4 rounded-2xl space-y-3 ${theme.cardBgClass}`}>
          <h3 className="text-sm font-extrabold">{NEW_ACCOUNT_PICTURE} קודם נכיר: מי לומד?</h3>
          <LearnerBasicsForm
            theme={theme}
            initial={EMPTY_LEARNER_BASICS}
            submitLabel="המשך"
            onSubmit={finishBasics}
          />
          <button type="button" onClick={() => openForm('existing')} className="text-xs font-bold underline opacity-80 hover:opacity-100">
            חזרה
          </button>
        </div>
      ) : (
        <CredentialsForm
          mode={form}
          theme={theme}
          isBusy={isBusy}
          username={username}
          password={password}
          onUsernameChange={setUsername}
          onPasswordChange={setPassword}
          onSubmit={() => onSubmitCredentials(form, username, password)}
          onSuggestUsername={form === 'new' && basics ? () => setUsername(suggestUsername(basics.name)) : undefined}
          secondaryAction={
            form === 'existing' ? (
              <>
                <GoogleOption theme={theme} isBusy={isBusy} onGoogle={onGoogle} />
                {newAccountButton}
              </>
            ) : undefined
          }
          onBack={form === 'new' ? () => setBasics(null) : undefined}
        />
      )}

      {messages}

      {isUsernameTaken && form === 'new' && (
        <Button theme={theme} variant="secondary" className="w-full" onClick={() => openForm('existing')}>
          לכניסה עם השם הזה
        </Button>
      )}
    </div>
  );

  if (!showParentLink) return childContent;

  return (
    <div className="space-y-2">
      {childContent}
      <ParentLink />
    </div>
  );
}
