import React, { useState } from 'react';
import { Download, KeyRound, LogOut, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { LearnerProfile } from '../../types/learner';
import { ThemeDefinition } from '../../themes/themeRegistry';
import { auth } from '../../services/firebase';
import {
  AccountResult,
  changePin,
  downloadProfileJson,
  getAccountKind,
  hasGoogleLinked,
  linkGoogleToAccount,
} from '../../services/accountService';
import { isNewPin, MIN_PIN_LENGTH, NEW_PIN_LENGTH } from '../../utils/username';
import { TERMS_PAGE_PATH } from '../../config/appInfo';
import { PrivacyNoticeDialog } from '../privacy/PrivacyNoticeDialog';
import { Button } from '../ui/Button';

interface AccountPrivacyCardProps {
  profile: LearnerProfile;
  theme: ThemeDefinition;
  /** Signs out after the waiting cloud save, so the last changes aren't lost (App) */
  onSignOut: () => Promise<void>;
  /** Deletes the account after the waiting cloud save, which would otherwise re-create the profile (App) */
  onDeleteAccount: (friendCode: string | undefined, pin: string) => Promise<AccountResult>;
}

const DELETE_CONFIRM_WORD = 'מחיקה';

/**
 * Settings: the privacy notice, a download of all the learner's data, and deleting the account.
 * Deleting asks for the confirm word, plus the PIN (or Google again) so a parent decides it.
 */
export const AccountPrivacyCard: React.FC<AccountPrivacyCardProps> = ({ profile, theme, onSignOut, onDeleteAccount }) => {
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [pin, setPin] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [errorHe, setErrorHe] = useState<string | null>(null);
  // A guest signing out loses the account for good, so it asks first
  const [isConfirmingGuestSignOut, setIsConfirmingGuestSignOut] = useState(false);

  const user = auth?.currentUser ?? null;
  const isGuest = Boolean(user?.isAnonymous);
  const accountKind = user ? getAccountKind(user) : null;
  // providerData changes in place after linking, so the card remembers the result itself
  const [isGoogleLinked, setIsGoogleLinked] = useState(() => (user ? hasGoogleLinked(user) : false));
  const canLinkGoogle = accountKind === 'password' && !isGoogleLinked;
  const canDelete = confirmWord.trim() === DELETE_CONFIRM_WORD && (accountKind !== 'password' || pin.trim().length >= MIN_PIN_LENGTH);

  const handleDelete = async () => {
    setIsBusy(true);
    setErrorHe(null);
    const result = await onDeleteAccount(profile.friendsHub?.friendCode, pin.trim());
    // On success the sign-in ends and the app returns to the sign-in screen
    if (!result.ok) {
      setErrorHe(result.errorHe);
      setIsBusy(false);
    }
  };

  const handleLinkGoogle = async () => {
    setIsBusy(true);
    setErrorHe(null);
    const result = await linkGoogleToAccount();
    if (result.ok) setIsGoogleLinked(true);
    else setErrorHe(result.errorHe);
    setIsBusy(false);
  };

  const [isPinOpen, setIsPinOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMessageHe, setPinMessageHe] = useState<string | null>(null);
  const [pinErrorHe, setPinErrorHe] = useState<string | null>(null);

  const closePinForm = () => {
    setIsPinOpen(false);
    setCurrentPin('');
    setNewPin('');
    setPinErrorHe(null);
  };

  const handleChangePin = async () => {
    setIsBusy(true);
    setPinErrorHe(null);
    const result = await changePin(currentPin, newPin);
    setIsBusy(false);
    if (result.ok) {
      closePinForm();
      setPinMessageHe('הקוד הסודי הוחלף.');
    } else {
      setPinErrorHe(result.errorHe);
    }
  };

  const handleLogOut = async () => {
    if (!auth) return;
    if (isGuest && !isConfirmingGuestSignOut) {
      setIsConfirmingGuestSignOut(true);
      return;
    }
    setIsBusy(true);
    setErrorHe(null);
    try {
      // The progress stays in the cloud and comes back at the next sign-in (a guest's is gone)
      await onSignOut();
    } catch {
      setErrorHe('אירעה שגיאה בהתנתקות.');
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {user && (
        <>
          {isConfirmingGuestSignOut && (
            <p role="alert" className="text-xs sm:text-sm font-extrabold text-rose-700 dark:text-rose-300">
              בטוחים? חשבון אורח שלא נשמר נמחק בהתנתקות, עם כל ההתקדמות. לחיצה נוספת תנתק.
            </p>
          )}
          <button
            type="button"
            disabled={isBusy}
            onClick={handleLogOut}
            className={`w-full min-h-11 p-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 ${theme.secondaryBtnClass}`}
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            {isConfirmingGuestSignOut ? 'להתנתק בכל זאת' : 'התנתקות מהחשבון'}
          </button>
        </>
      )}
      {canLinkGoogle && (
        <>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleLinkGoogle}
            aria-describedby="link-google-note"
            className={`w-full min-h-11 p-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 ${theme.secondaryBtnClass}`}
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            חיבור חשבון Google (גיבוי אם שוכחים את הקוד)
          </button>
          {/* A parent's Gmail joined here becomes a learner sign-in and can't open the parent area */}
          <p id="link-google-note" className={`text-xs text-center ${theme.mutedTextClass}`}>
            רק חשבון Google של הלומד או הלומדת עצמם, לא של הורה.
          </p>
        </>
      )}
      {accountKind === 'password' && isGoogleLinked && (
        <p className={`text-xs sm:text-sm font-bold text-center ${theme.mutedTextClass}`}>
          חשבון Google מחובר. אפשר להיכנס גם איתו.
        </p>
      )}
      {accountKind === 'password' &&
        (isPinOpen ? (
          <div className="p-3.5 rounded-2xl border border-current/20 space-y-2.5">
            {([(isGoogleLinked ? 'הקוד הסודי הנוכחי (אם שכחתם, השאירו ריק ונאשר עם Google):' : 'הקוד הסודי הנוכחי:'), 'הקוד הסודי החדש (4 ספרות):'] as const).map((label, index) => (
              <label key={label} className="block text-xs font-bold">
                {label}
                <input
                  type="password"
                  dir="ltr"
                  lang="en"
                  autoComplete={index === 0 ? 'current-password' : 'new-password'}
                  inputMode={index === 0 ? undefined : 'numeric'}
                  maxLength={index === 0 ? undefined : NEW_PIN_LENGTH}
                  value={index === 0 ? currentPin : newPin}
                  onChange={(e) => (index === 0 ? setCurrentPin(e.target.value) : setNewPin(e.target.value))}
                  className={`mt-1 w-full px-3 py-2.5 rounded-xl text-base font-bold outline-none ${theme.inputBgClass}`}
                />
              </label>
            ))}
            {pinErrorHe && (
              <p role="alert" className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
                {pinErrorHe}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isBusy || (!isGoogleLinked && currentPin.trim().length < MIN_PIN_LENGTH) || !isNewPin(newPin)}
                onClick={handleChangePin}
                className={`flex-1 min-h-11 rounded-2xl text-sm font-extrabold disabled:opacity-50 ${theme.primaryBtnClass}`}
              >
                שמירת הקוד החדש
              </button>
              <Button theme={theme} variant="secondary" onClick={closePinForm}>
                ביטול
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPinMessageHe(null);
              setIsPinOpen(true);
            }}
            className={`w-full min-h-11 p-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 ${theme.secondaryBtnClass}`}
          >
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            החלפת קוד סודי
          </button>
        ))}
      {pinMessageHe && (
        <p role="status" className={`text-xs sm:text-sm font-bold text-center ${theme.mutedTextClass}`}>
          {pinMessageHe}
        </p>
      )}
      {errorHe && !isDeleteOpen && (
        <p role="alert" className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
          {errorHe}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setIsNoticeOpen(true)}
          className={`min-h-11 p-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 ${theme.secondaryBtnClass}`}
        >
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          פרטיות ומידע
        </button>
        <button
          type="button"
          onClick={() => void downloadProfileJson(profile)}
          className={`min-h-11 p-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 ${theme.secondaryBtnClass}`}
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          הורדת הנתונים
        </button>
      </div>
      <p className="text-center">
        <a href={TERMS_PAGE_PATH} target="_blank" rel="noopener" className={`text-xs font-bold underline ${theme.mutedTextClass}`}>
          תנאי שימוש ומנוי
        </a>
      </p>

      {!isDeleteOpen ? (
        <button
          type="button"
          onClick={() => setIsDeleteOpen(true)}
          className="w-full min-h-11 p-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 border border-rose-500/50 text-rose-700 dark:text-rose-300"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
          מחיקת החשבון
        </button>
      ) : (
        <div className="p-3.5 rounded-2xl border border-rose-500/50 bg-rose-500/10 space-y-2.5">
          <p className="text-xs sm:text-sm font-bold">
            מחיקת החשבון מוחקת לצמיתות את כל ההתקדמות, החברים והתחרויות. אי אפשר לבטל אותה. כדאי שהורה יאשר.
          </p>
          <label className="block text-xs font-bold">
            כדי לאשר, כתבו <span className="font-black">{DELETE_CONFIRM_WORD}</span>:
            <input
              type="text"
              value={confirmWord}
              onChange={(e) => setConfirmWord(e.target.value)}
              className={`mt-1 w-full px-3 py-2.5 rounded-xl text-base font-bold outline-none ${theme.inputBgClass}`}
            />
          </label>
          {accountKind === 'password' && (
            <label className="block text-xs font-bold">
              הקוד הסודי של החשבון:
              <input
                type="password"
                dir="ltr" lang="en"
                autoComplete="current-password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className={`mt-1 w-full px-3 py-2.5 rounded-xl text-base font-bold outline-none ${theme.inputBgClass}`}
              />
            </label>
          )}
          {accountKind === 'google' && (
            <p className={`text-xs ${theme.mutedTextClass}`}>לפני המחיקה ייפתח חלון של Google לאישור החשבון.</p>
          )}
          {errorHe && (
            <p role="alert" className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
              {errorHe}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!canDelete || isBusy}
              onClick={handleDelete}
              className="flex-1 min-h-11 rounded-2xl text-sm font-extrabold bg-rose-600 text-white disabled:opacity-50"
            >
              {isBusy ? 'מוחקים…' : 'מחיקה לצמיתות'}
            </button>
            <Button theme={theme} variant="secondary" onClick={() => {
                setIsDeleteOpen(false);
                setConfirmWord('');
                setPin('');
                setErrorHe(null);
              }}>
              ביטול
            </Button>
          </div>
        </div>
      )}

      {isNoticeOpen && <PrivacyNoticeDialog theme={theme} onClose={() => setIsNoticeOpen(false)} />}
    </div>
  );
};
