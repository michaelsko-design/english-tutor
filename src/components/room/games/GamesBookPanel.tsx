import React, { useEffect, useMemo, useState } from 'react';
import { celebrate } from '../../../utils/celebrate';
import { Lock } from 'lucide-react';
import { RoomActivityReward, isActivityRewardedToday } from '../../../data/roomActivities';
import {
  GAME_FULL_REWARD_MIN_SCORE,
  WORD_GAMES,
  WordGameId,
  buildCrosswordPuzzle,
  buildFindingPuzzle,
  buildScramble,
  buildSearchPuzzle,
  getBestGameScore,
  GameWord,
  getWordGame,
  isGameUnlocked,
  loadGameWords,
  recordGameResult,
} from '../../../data/wordGames';
import { LearnerProfile } from '../../../types/learner';
import { ThemeDefinition } from '../../../themes/themeRegistry';
import { ActivityRewardSummary } from '../ActivityRewardSummary';
import { holdDiamonds } from '../../../services/diamondFlight';
import { RoomPanelFrame } from '../RoomPanelFrame';
import { CrosswordGame } from './CrosswordGame';
import { ScrambleGame } from './ScrambleGame';
import { WordHuntGame } from './WordHuntGame';
import { formatVibeGain } from '../../../utils/bidi';
import { useProAccess } from '../../../hooks/useProAccess';

interface GamesBookPanelProps {
  profile: LearnerProfile;
  theme: ThemeDefinition;
  onUpdateProfile: (updated: LearnerProfile) => void;
  onSpeakEnglish: (text: string, rate?: number) => void;
  onClose: () => void;
}

type BookView =
  | { kind: 'menu' }
  | { kind: 'play'; gameId: WordGameId; seed: number }
  | {
      kind: 'result';
      gameId: WordGameId;
      score: number;
      reward: RoomActivityReward | null;
      /** The score was too low for today's full reward, which is still open */
      isBelowRewardScore: boolean;
    };

const newSeed = () => Math.floor(Math.random() * 1_000_000_000);

/** Feature 12, phase 5: the Games Book — word games that unlock with stars. */
export const GamesBookPanel: React.FC<GamesBookPanelProps> = ({ profile, theme, onUpdateProfile, onSpeakEnglish, onClose }) => {
  const [view, setView] = useState<BookView>({ kind: 'menu' });
  // The grade's vocabulary loads when the book opens (a few KB; nearby grades only if it is thin)
  const [words, setWords] = useState<GameWord[] | null>(null);
  const [isLoadFailed, setIsLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // A game tapped before the words arrived: it opens as soon as they do
  const [pendingGameId, setPendingGameId] = useState<WordGameId | null>(null);
  const proAccess = useProAccess();
  useEffect(() => {
    let isActive = true;
    setIsLoadFailed(false);
    loadGameWords(profile, proAccess)
      .then((loaded) => isActive && setWords(loaded))
      .catch(() => isActive && setIsLoadFailed(true));
    return () => {
      isActive = false;
    };
    // The words are read when the book opens; later profile updates don't reshuffle the games.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.gradeId, loadAttempt]);
  const stars = profile.stats.stars || 0;

  const play = (gameId: WordGameId) => {
    if (words) {
      setView({ kind: 'play', gameId, seed: newSeed() });
      return;
    }
    setPendingGameId(gameId);
    if (isLoadFailed) setLoadAttempt((count) => count + 1);
  };

  useEffect(() => {
    if (!words || pendingGameId === null) return;
    setView({ kind: 'play', gameId: pendingGameId, seed: newSeed() });
    setPendingGameId(null);
  }, [words, pendingGameId]);

  const handleFinish = (gameId: WordGameId, score: number) => {
    const now = new Date();
    const isBelowRewardScore =
      score < GAME_FULL_REWARD_MIN_SCORE && !isActivityRewardedToday(profile, getWordGame(gameId).activityId, now);
    const reward = recordGameResult(profile, gameId, score, now);
    // The diamonds fly to the HUD once the result screen shows
    if (reward) holdDiamonds(reward.diamondsEarned);
    if (reward) onUpdateProfile(reward.profile);
    if (reward?.isFullReward) celebrate('medium');
    setView({ kind: 'result', gameId, score, reward, isBelowRewardScore });
  };

  // Built once per play (the seed), so the puzzle stays the same while the learner solves it.
  const playSeed = view.kind === 'play' ? view.seed : null;
  const playGameId = view.kind === 'play' ? view.gameId : null;
  const puzzle = useMemo(() => {
    if (playSeed === null || playGameId === null || !words) return null;
    if (playGameId === 'scramble') return { kind: 'scramble' as const, rounds: buildScramble(words, playSeed) };
    if (playGameId === 'crossword') return { kind: 'crossword' as const, puzzle: buildCrosswordPuzzle(words, playSeed) };
    if (playGameId === 'search') return { kind: 'search' as const, puzzle: buildSearchPuzzle(words, profile.preferredTier, playSeed) };
    return { kind: 'finding' as const, puzzle: buildFindingPuzzle(words, playSeed) };
    // The words and tier are read when a game starts; later profile updates don't reshuffle it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playSeed, playGameId]);

  const renderGame = (gameId: WordGameId, seed: number) => {
    if (!puzzle) return null;
    const common = {
      gender: profile.gender,
      theme,
      onSpeakEnglish,
      onFinish: (score: number) => handleFinish(gameId, score),
    };
    if (puzzle.kind === 'scramble') return <ScrambleGame key={seed} rounds={puzzle.rounds} {...common} />;
    if (puzzle.kind === 'crossword') return <CrosswordGame key={seed} puzzle={puzzle.puzzle} {...common} />;
    return (
      <WordHuntGame
        key={seed}
        puzzle={puzzle.puzzle}
        showEnglishList={puzzle.kind === 'search'}
        isStream={puzzle.kind === 'finding'}
        {...common}
      />
    );
  };

  if (view.kind === 'play') {
    const game = getWordGame(view.gameId);
    return (
      <RoomPanelFrame titleHe={`${game.emoji} ${game.titleHe} · ${game.titleEn}`} theme={theme} onClose={() => setView({ kind: 'menu' })} closeLabel="לספר המשחקים 📖">
        <p className={`text-xs ${theme.mutedTextClass}`}>{game.descriptionHe}</p>
        {renderGame(view.gameId, view.seed)}
      </RoomPanelFrame>
    );
  }

  if (view.kind === 'result') {
    const game = getWordGame(view.gameId);
    return (
      <RoomPanelFrame titleHe={`${game.emoji} ${game.titleHe}`} theme={theme} onClose={() => setView({ kind: 'menu' })} closeLabel="לספר המשחקים 📖">
        <ActivityRewardSummary
          reward={view.reward}
          theme={theme}
          gender={profile.gender}
          headlineHe={`${game.titleHe}: ${view.score}% 🏆 · שיא: ${getBestGameScore(profile, view.gameId) ?? view.score}%`}
          emptyHe={
            profile.gender === 'girl'
              ? 'הפעם לא נפתרו מילים, אז אין פרס. נסי שוב, וכל מילה שתמצאי תיתן ניקוד!'
              : 'הפעם לא נפתרו מילים, אז אין פרס. נסה שוב, וכל מילה שתמצא תיתן ניקוד!'
          }
          partialHe={
            view.isBelowRewardScore && view.reward
              ? `${formatVibeGain(view.reward.xpEarned)} · הפרס היומי ניתן מ־${GAME_FULL_REWARD_MIN_SCORE}% ומעלה. ${
                  profile.gender === 'girl' ? 'נסי שוב ופתרי עוד מילים!' : 'נסה שוב ופתור עוד מילים!'
                }`
              : undefined
          }
          againLabel="שוב! 🔁"
          onAgain={() => play(view.gameId)}
          onClose={onClose}
        />
      </RoomPanelFrame>
    );
  }

  return (
    <RoomPanelFrame titleHe="📖 ספר המשחקים · Games Book" theme={theme} onClose={onClose}>
      <p className={`text-xs ${theme.mutedTextClass}`}>
        משחקי מילים מאוצר המילים של הכיתה שלך ומרשימות המילים שלך. משחקים חדשים נפתחים עם כוכבים — יש לך {stars} ⭐
      </p>
      {isLoadFailed && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm font-bold">
          <span>לא הצלחנו לטעון את המילים. בדקו את החיבור ונסו שוב.</span>
          <button
            type="button"
            onClick={() => setLoadAttempt((count) => count + 1)}
            className={`px-3 py-1.5 rounded-xl ${theme.secondaryBtnClass}`}
          >
            לנסות שוב
          </button>
        </div>
      )}
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {WORD_GAMES.map((game) => {
          const isUnlocked = isGameUnlocked(profile, game.id);
          const best = getBestGameScore(profile, game.id);
          const isWaiting = pendingGameId === game.id && !isLoadFailed;
          return (
            <li key={game.id}>
              <button
                type="button"
                onClick={() => isUnlocked && play(game.id)}
                disabled={!isUnlocked}
                aria-busy={isWaiting || undefined}
                className={`w-full p-3 rounded-2xl text-right flex items-center gap-3 ${theme.secondaryBtnClass} disabled:opacity-60`}
              >
                <span className="text-3xl leading-none" aria-hidden="true">
                  {isUnlocked ? game.emoji : '🔒'}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-extrabold text-sm">
                    {game.titleHe} · <span dir="ltr" lang="en">{game.titleEn}</span>
                  </span>
                  <span className={`block text-xs ${theme.mutedTextClass}`}>
                    {isWaiting
                      ? 'טוענים את המילים…'
                      : isUnlocked
                      ? best !== undefined
                        ? `שיא: ${best}%`
                        : game.descriptionHe
                      : `נפתח ב־${game.starsRequired} ⭐ (חסרים לך ${game.starsRequired - stars})`}
                  </span>
                </span>
                {!isUnlocked && <Lock className="w-4 h-4 opacity-60 shrink-0" />}
              </button>
            </li>
          );
        })}
      </ul>
    </RoomPanelFrame>
  );
};
