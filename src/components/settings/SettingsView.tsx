import React, { useEffect, useId, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { getRecommendedGradeForAge, type CompanionId, type LearnerProfile, type ThemeId } from '../../types/learner';
import { resolveTheme } from '../../themes/themeRegistry';
import { canUseCompanion, canUseTheme, resolveAllowedLook } from '../../data/proGate';
import { useProAccess } from '../../hooks/useProAccess';
import { ParentInfoSheet } from '../pro/ParentInfoSheet';
import { ThemePreviewSheet } from './ThemePreviewSheet';
import { getHebrewCopy } from '../../utils/hebrewGender';
import { DEFAULT_VOICE_PREFERENCE } from '../../utils/ttsVoice';
import {
  PARENT_APPROVAL_AGE,
  isFriendsHubEnabled,
  isUsernameSearchable,
} from '../../data/friends';
import { buildSavedProfile, type ProfileDraft } from '../../utils/buildSavedProfile';
import { usernameFromEmail } from '../../utils/username';
import { auth } from '../../services/firebase';
import type { AccountResult } from '../../services/accountService';
import { APP_NAME } from '../../config/appInfo';
import { AppLogo } from '../AppLogo';
import { AccountPrivacyCard } from './AccountPrivacyCard';
import { AnalyticsOptOutCard } from './AnalyticsOptOutCard';
import { FeedbackCard } from './FeedbackCard';
import { useTrackFeature } from '../../hooks/useTrackFeature';
import { ParentLinkCard } from './ParentLinkCard';
import { StreakReminderCard } from './StreakReminderCard';
import { VoiceLabCard } from './VoiceLabCard';
import { Button } from '../ui/Button';
import { AppShareActions } from '../AppShareActions';
import { APP_SHARE_MENU_LABEL_HE } from '../../data/appShare';
import { GradeSelect } from './GradeSelect';
import { PLACEMENT_BUTTON_HE } from '../../data/placementOffer';
import { FriendsHubFields, GenderAgeFields, NameField, ShabbatToggle, ThemePicker, VoiceStepsToggle } from './ProfileFields';
import { getVoiceStepsState, setVoiceStepsEnabled } from '../../utils/voiceStepsPref';
import { CompanionPicker } from './CompanionPicker';
import { SettingsTabs, tabButtonId, tabPanelId, type SettingsTabItem } from './SettingsTabs';
import { SCREEN_PICTURE_IDS } from '../art/mapPictureIds';

type SettingsTabId = 'profile' | 'look' | 'friends' | 'account';

const SETTINGS_TABS: SettingsTabItem<SettingsTabId>[] = [
  { id: 'profile', labelHe: 'פרופיל', icon: '👤', pictureId: SCREEN_PICTURE_IDS['ui-profile'] },
  { id: 'look', labelHe: 'עיצוב', icon: '🎨', pictureId: SCREEN_PICTURE_IDS['ui-settings-look'] },
  { id: 'friends', labelHe: 'חברים', icon: '👫', pictureId: SCREEN_PICTURE_IDS['ui-settings-friends'] },
  { id: 'account', labelHe: 'חשבון', icon: '🔒', pictureId: SCREEN_PICTURE_IDS['ui-settings-account'] },
];

const NAME_SAVE_DELAY_MS = 600;
const SAVED_NOTICE_MS = 2500;

interface SettingsViewProps {
  profile: LearnerProfile;
  /** Called with the updated profile after every change (App.handleUpdateProfile) */
  onProfileChange: (updated: LearnerProfile) => void;
  onClose: () => void;
  /** Leaves the settings for the placement test on the home screen */
  onOpenPlacement: () => void;
  onSignOut: () => Promise<void>;
  onDeleteAccount: (friendCode: string | undefined, pin: string) => Promise<AccountResult>;
}

function toDraft(profile: LearnerProfile): ProfileDraft {
  return {
    name: profile.name || '',
    age: profile.age || 12,
    gender: profile.gender || 'girl',
    gradeId: profile.gradeId || getRecommendedGradeForAge(12),
    themeId: profile.themeId || 'cozy-studio',
    ...(profile.companionId ? { companionId: profile.companionId } : {}),
    isShabbatObserver: profile.isShabbatObserver !== undefined ? profile.isShabbatObserver : true,
    isFriendsHubOn: isFriendsHubEnabled(profile),
    isUsernameSearchOn: isUsernameSearchable(profile),
    // Only the female voice exists; an old saved 'male' is replaced on the next save.
    voicePreference: DEFAULT_VOICE_PREFERENCE,
    hasParentConsent: Boolean(profile.parentalConsentAt),
  };
}

/** What the settings edit; two profiles with the same signature need no save */
function signature(profile: LearnerProfile): string {
  return JSON.stringify([
    toDraft(profile),
    profile.stats?.shabbatShieldActive,
    profile.parentalConsentAt,
  ]);
}

/** The settings screen: tabs, and every change is saved as it is made */
export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  onProfileChange,
  onClose,
  onOpenPlacement,
  onSignOut,
  onDeleteAccount,
}) => {
  const idPrefix = useId();
  useTrackFeature('feature_settings', true);
  const [activeTab, setActiveTab] = useState<SettingsTabId>('profile');
  const [draft, setDraft] = useState<ProfileDraft>(() => toDraft(profile));
  const [isParentApprovingFriends, setIsParentApprovingFriends] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSavedShown, setIsSavedShown] = useState(false);
  const proAccess = useProAccess();
  // A Pro theme or mascot tried by a free learner: held here only, never saved (ends with settings)
  const [preview, setPreview] = useState<{ themeId?: ThemeId; companionId?: CompanionId }>({});
  const [isUpsellOpen, setIsUpsellOpen] = useState(false);
  const [voiceStepsState, setVoiceStepsState] = useState(() => getVoiceStepsState());

  const draftRef = useRef(draft);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const nameTimerRef = useRef<number | undefined>(undefined);
  const savedTimerRef = useRef<number | undefined>(undefined);

  const allowedLook = resolveAllowedLook(draft.themeId, draft.companionId, proAccess);
  const isPreviewing = Boolean(preview.themeId || preview.companionId);
  const activeTheme = resolveTheme(allowedLook.themeId, allowedLook.companionId);
  const previewTheme = resolveTheme(preview.themeId ?? allowedLook.themeId, preview.companionId ?? allowedLook.companionId);
  const heb = getHebrewCopy(draft.gender, draft.name || (draft.gender === 'girl' ? 'נועה' : 'עידו'));
  const isChild = draft.age < PARENT_APPROVAL_AGE;
  const isTurningFriendsOnForChild =
    isChild && draft.isFriendsHubOn && !isFriendsHubEnabled(profile);
  const hasUsername = Boolean(usernameFromEmail(auth?.currentUser?.email ?? null));

  useEffect(
    () => () => {
      window.clearTimeout(nameTimerRef.current);
      window.clearTimeout(savedTimerRef.current);
    },
    []
  );

  const save = (next: ProfileDraft, isParentApproved: boolean) => {
    if (!next.name.trim()) {
      setErrorMsg(
        next.gender === 'girl'
          ? 'כתבי את השם שלך כדי שנשמור את השינויים 😊'
          : 'כתוב את השם שלך כדי שנשמור את השינויים 😊'
      );
      return;
    }
    const isChildNow = next.age < PARENT_APPROVAL_AGE;
    const isTurningFriendsOn =
      isChildNow && next.isFriendsHubOn && !isFriendsHubEnabled(profileRef.current);
    if (isTurningFriendsOn && !isParentApproved) return;

    const built = buildSavedProfile(profileRef.current, next, new Date());
    if (signature(built) === signature(profileRef.current)) return;
    onProfileChange(built);
    setIsSavedShown(true);
    window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setIsSavedShown(false), SAVED_NOTICE_MS);
  };

  const commit = (patch: Partial<ProfileDraft>, isParentApproved = isParentApprovingFriends) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    save(next, isParentApproved);
  };

  const handleNameChange = (value: string) => {
    const next = { ...draftRef.current, name: value };
    draftRef.current = next;
    setDraft(next);
    setErrorMsg('');
    window.clearTimeout(nameTimerRef.current);
    nameTimerRef.current = window.setTimeout(() => save(draftRef.current, isParentApprovingFriends), NAME_SAVE_DELAY_MS);
  };

  const flushName = () => {
    if (nameTimerRef.current === undefined) return;
    window.clearTimeout(nameTimerRef.current);
    nameTimerRef.current = undefined;
    save(draftRef.current, isParentApprovingFriends);
  };

  const handleClose = () => {
    flushName();
    onClose();
  };

  const handleOpenPlacement = () => {
    flushName();
    onOpenPlacement();
  };

  const handleThemeChange = (themeId: ThemeId) => {
    if (!canUseTheme(themeId, proAccess)) {
      setPreview({ themeId });
      return;
    }
    commit({ themeId });
  };

  const handleCompanionChange = (companionId: CompanionId) => {
    if (!canUseCompanion(companionId, proAccess)) {
      setPreview({ companionId });
      return;
    }
    commit({ companionId });
  };

  const handleAgeChange = (age: number) => commit({ age, gradeId: getRecommendedGradeForAge(age) });

  const handleParentApproval = (isApproving: boolean) => {
    setIsParentApprovingFriends(isApproving);
    if (isApproving) save(draftRef.current, true);
  };

  const handleToggleVoiceSteps = () => {
    const nextEnabled = voiceStepsState !== 'enabled';
    setVoiceStepsEnabled(nextEnabled);
    setVoiceStepsState(getVoiceStepsState());
  };

  const panelProps = (id: SettingsTabId) => ({
    id: tabPanelId(idPrefix, id),
    role: 'tabpanel' as const,
    'aria-labelledby': tabButtonId(idPrefix, id),
    // Every panel sits in the same grid cell, so the card is as tall as the tallest tab
    'aria-hidden': activeTab !== id,
    // Transparent, not display:none or visibility:hidden: the browser keeps the hidden tabs'
    // pictures painted and decoded, so a tab appears at once. `inert` keeps them out of reach.
    ref: (el: HTMLDivElement | null) => {
      if (el) el.inert = activeTab !== id;
    },
    className: `space-y-5 [grid-area:1/1] ${activeTab === id ? '' : 'opacity-0 pointer-events-none'}`,
  });

  return (
    <div
      className={`min-h-screen w-full ${activeTheme.pageBgClass} flex items-center justify-center p-3 sm:p-6 md:p-8 transition-colors duration-300`}
    >
      <div className={`w-full max-w-xl rounded-3xl p-5 sm:p-6 md:p-8 ${activeTheme.cardBgClass} space-y-5 relative`}>
        <button
          type="button"
          onClick={handleClose}
          className={`absolute top-4 left-4 min-w-11 min-h-11 flex items-center justify-center rounded-xl ${activeTheme.secondaryBtnClass}`}
          aria-label="חזרה לדשבורד"
          title="חזרה לדשבורד"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-1.5">
          <AppLogo size={56} className="mx-auto shadow-lg" />
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-purple-500/15 text-purple-600 dark:text-purple-300">
            <span>{APP_NAME}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">הגדרות</h1>
          <p className={`text-xs sm:text-sm ${activeTheme.mutedTextClass}`}>{heb.onboardingSubtitle}</p>
          <p role="status" aria-live="polite" className="min-h-4 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {isSavedShown ? 'נשמר ✓' : ''}
          </p>
        </div>

        <SettingsTabs
          tabs={SETTINGS_TABS}
          activeId={activeTab}
          theme={activeTheme}
          idPrefix={idPrefix}
          onChange={setActiveTab}
        />

        <div className="grid">
        <div {...panelProps('profile')}>
          <NameField
            value={draft.name}
            gender={draft.gender}
            errorMsg={errorMsg}
            theme={activeTheme}
            onChange={handleNameChange}
            onBlur={flushName}
          />
          <GenderAgeFields
            gender={draft.gender}
            age={draft.age}
            theme={activeTheme}
            onGenderChange={(gender) => commit({ gender })}
            onAgeChange={handleAgeChange}
          />
          <div className="space-y-2">
            <GradeSelect gradeId={draft.gradeId} theme={activeTheme} onChange={(gradeId) => commit({ gradeId })} />
            <Button theme={activeTheme} variant="secondary" className="w-full" onClick={handleOpenPlacement}>
              {PLACEMENT_BUTTON_HE}
            </Button>
          </div>
          <ShabbatToggle
            isOn={draft.isShabbatObserver}
            theme={activeTheme}
            onToggle={() => commit({ isShabbatObserver: !draft.isShabbatObserver })}
          />
          <VoiceStepsToggle
            state={voiceStepsState}
            theme={activeTheme}
            onToggle={handleToggleVoiceSteps}
          />
          <div className="space-y-1.5">
            <span className="block text-xs sm:text-sm font-bold">תזכורת יומית:</span>
            <StreakReminderCard profile={profile} theme={activeTheme} />
          </div>
        </div>

        <div {...panelProps('look')}>
          <ThemePicker
            themeId={activeTheme.id}
            onChange={handleThemeChange}
            isProOnly={(id) => !canUseTheme(id, proAccess)}
            savedThemeId={draft.themeId}
          />
          <CompanionPicker
            theme={activeTheme}
            onChange={handleCompanionChange}
            isProOnly={(id) => !canUseCompanion(id, proAccess)}
            savedCompanionId={draft.companionId}
          />
          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold">
              <Volume2 className="w-4 h-4 text-pink-500" />
              <span>קול ההקראה:</span>
            </span>
            <VoiceLabCard voicePreference={DEFAULT_VOICE_PREFERENCE} theme={activeTheme} />
          </div>
        </div>

        <div {...panelProps('friends')}>
          <FriendsHubFields
            isOn={draft.isFriendsHubOn}
            isChild={isChild}
            isTurningOnForChild={isTurningFriendsOnForChild}
            isParentApproving={isParentApprovingFriends}
            hasUsername={hasUsername}
            isUsernameSearchOn={draft.isUsernameSearchOn}
            theme={activeTheme}
            onToggle={() => {
              setIsParentApprovingFriends(false);
              commit({ isFriendsHubOn: !draft.isFriendsHubOn }, false);
            }}
            onParentApprovalChange={handleParentApproval}
            onUsernameSearchChange={(isUsernameSearchOn) => commit({ isUsernameSearchOn })}
          />
          {/* Sharing the app doesn't use the friends hub, so it is here even with the hub off */}
          <section aria-label={APP_SHARE_MENU_LABEL_HE} className="space-y-1.5">
            <span className="block text-xs sm:text-sm font-bold">📣 {APP_SHARE_MENU_LABEL_HE}:</span>
            <AppShareActions gender={draft.gender} place="settings" theme={activeTheme} />
          </section>
        </div>

        <div {...panelProps('account')}>
          <div className="space-y-1.5">
            <span className="block text-xs sm:text-sm font-bold">הורים:</span>
            <ParentLinkCard profile={profile} theme={activeTheme} />
          </div>
          <AnalyticsOptOutCard profile={profile} theme={activeTheme} onProfileChange={onProfileChange} />
          <FeedbackCard gradeId={profile.gradeId ?? 'unknown'} theme={activeTheme} />
          <div className="space-y-1.5">
            <span className="block text-xs sm:text-sm font-bold">פרטיות וחשבון:</span>
            <AccountPrivacyCard
              profile={profile}
              theme={activeTheme}
              onSignOut={onSignOut}
              onDeleteAccount={onDeleteAccount}
            />
          </div>
        </div>
        </div>
      </div>

      {isPreviewing && (
        <ThemePreviewSheet
          previewTheme={previewTheme}
          theme={activeTheme}
          gender={draft.gender}
          onAskParent={() => {
            setPreview({});
            setIsUpsellOpen(true);
          }}
          onClose={() => setPreview({})}
        />
      )}
      {isUpsellOpen && auth?.currentUser && (
        <ParentInfoSheet
          learner={{
            uid: auth.currentUser.uid,
            name: draft.name,
            gender: draft.gender,
            avatarEmoji: profile.equippedAvatarEmoji || activeTheme.companion.avatarEmoji,
            isGuest: auth.currentUser.isAnonymous,
          }}
          focus="themes"
          theme={activeTheme}
          onClose={() => setIsUpsellOpen(false)}
        />
      )}
    </div>
  );
};
