import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { CurriculumUnit, MissionNode } from '../data/curriculum';
import { LearnerGender, ProficiencyTier } from '../types/learner';
import { ThemeDefinition } from '../themes/themeRegistry';
import { MAP_BG_ASPECT } from '../themes/themeArt';
import { MapStop, buildWorldMap, getUnitGradeNumber } from '../data/worldMap';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useProAccess } from '../hooks/useProAccess';
import { useOpenProUpsell } from './pro/proUpsellContext';
import { isPackNew } from '../data/contentPacks';
import { toLocalDateStr } from '../utils/dates';
import { ArtImage } from './art/ArtImage';
import { MapPathLayer } from './worldMap/MapPathLayer';
import { MapLandmark, UnitBanner } from './worldMap/mapPieces';
import { BossCastleStop, MissionCoinStop } from './worldMap/MapStops';
import { MissionSheet } from './worldMap/MissionSheet';
import { hasMasterTrophy, type MissionLadder } from '../data/tierProgress';
import { WORLD_MAP_STYLES } from './worldMap/worldMapStyles';
import { Button } from './ui/Button';
import { PLACEMENT_BUTTON_HE } from '../data/placementOffer';

interface MissionMapProps {
  units: CurriculumUnit[];
  missionProgress: Record<string, number>;
  selectedTier: ProficiencyTier;
  onSelectTier?: (tier: ProficiencyTier) => void;
  /** A mission's stars per tier, for its sheet's tier ladder */
  getLadder?: (missionId: string) => MissionLadder;
  theme: ThemeDefinition;
  gender: LearnerGender;
  onStartMission: (mission: MissionNode) => void;
  onSpeakEnglish: (text: string, rate?: number) => void;
  /** Scroll the map to this mission (the new-pack card); a new `requestId` scrolls again */
  focusRequest?: { missionId: string; requestId: number } | null;
  /** The grade and tier the learner practises, under the title, with the button to the placement test */
  levelLabelHe?: string;
  onOpenPlacement?: () => void;
}

/** Where the current mission lands in the map window, as a share of its height from the top */
const CURRENT_STOP_VIEW_SHARE = 0.55;
/**
 * The map window: about one phone screen, so the page around it still scrolls. On wide screens it
 * fills the height under the header, the map title and the level row, beside the home panel.
 */
const MAP_WINDOW_HEIGHT_CLASS = 'h-[min(76vh,760px)] wide:h-[calc(100dvh-15.75rem)] wide:min-h-[420px]';

/**
 * The World Map (Feature 26): one illustrated region per unit on the theme's map background,
 * a path through all of them with a coin for every mission and a castle for every Boss. The
 * companion stands on the next mission, and tapping a stop opens its mission sheet.
 */
export const MissionMap: React.FC<MissionMapProps> = ({
  units,
  missionProgress,
  selectedTier,
  onSelectTier,
  getLadder,
  theme,
  gender,
  onStartMission,
  onSpeakEnglish,
  focusRequest = null,
  levelLabelHe,
  onOpenPlacement,
}) => {
  const style = WORLD_MAP_STYLES[theme.id];
  const isReducedMotion = usePrefersReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [openMissionId, setOpenMissionId] = useState<string | null>(null);
  const proAccess = useProAccess();
  const openProUpsell = useOpenProUpsell();

  const layout = useMemo(
    () => buildWorldMap(units, missionProgress, theme.art.mapPath.centerline, MAP_BG_ASPECT, proAccess),
    [units, missionProgress, theme, proAccess]
  );
  const allStops = layout.regions.flatMap((r) => r.stops);
  const openStop = allStops.find((s) => s.state.mission.id === openMissionId) ?? null;
  const currentMissionId = layout.currentStop?.state.mission.id ?? null;
  const isGirl = gender === 'girl';

  const scrollToStop = useCallback(
    (stop: MapStop | null, behavior: ScrollBehavior) => {
      const container = scrollRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas || !stop) return;
      const stopY = (stop.position.y / layout.height) * canvas.offsetHeight;
      container.scrollTo({ top: Math.max(0, stopY - container.clientHeight * CURRENT_STOP_VIEW_SHARE), behavior });
    },
    [layout]
  );
  const scrollToCurrent = useCallback(
    (behavior: ScrollBehavior) => scrollToStop(layout.currentStop, behavior),
    [layout, scrollToStop]
  );

  // On open, on a new grade and when the next mission moves: bring the current mission into view
  useLayoutEffect(() => {
    scrollToCurrent('auto');
    // Only these changes should move the map, not every progress update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMissionId, units]);

  // The new-pack card asked for a unit: bring its first mission into view
  useLayoutEffect(() => {
    if (!focusRequest) return;
    const stop = allStops.find((s) => s.state.mission.id === focusRequest.missionId) ?? null;
    scrollToStop(stop, isReducedMotion ? 'auto' : 'smooth');
    // Only a new request should move the map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.requestId]);

  const todayStr = toLocalDateStr(new Date());

  const handleCloseSheet = useCallback(() => setOpenMissionId(null), []);
  const handleSelectStop = useCallback((stop: MapStop) => setOpenMissionId(stop.state.mission.id), []);

  const previousTitleHe = (() => {
    if (!openStop) return null;
    const idx = allStops.indexOf(openStop);
    return idx > 0 ? allStops[idx - 1].state.mission.titleHe : null;
  })();

  return (
    <section aria-label="מפת העולם והמשימות" className="space-y-3 md:space-y-4">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="text-lg sm:text-xl md:text-2xl font-extrabold">🗺️ מפת העולם</h2>
          <p className={`text-xs font-bold ${theme.mutedTextClass}`}>
            {isGirl ? 'לחצי על מטבע כדי לראות את המשימה ולהתחיל' : 'לחץ על מטבע כדי לראות את המשימה ולהתחיל'}
          </p>
        </div>
        {layout.currentStop && (
          <Button theme={theme} variant="secondary" size="sm" className="shrink-0" onClick={() => scrollToCurrent(isReducedMotion ? 'auto' : 'smooth')}>
            <LocateFixed className="w-4 h-4" />
            למשימה הבאה
          </Button>
        )}
      </div>

      {onOpenPlacement && (
        <div className={`rounded-2xl ps-3.5 pe-1.5 py-1.5 flex items-center justify-between gap-2 ${theme.cardBgClass}`}>
          <p className="text-xs sm:text-sm font-extrabold min-w-0">{levelLabelHe}</p>
          <Button theme={theme} variant="secondary" size="sm" className="shrink-0" onClick={onOpenPlacement}>
            {PLACEMENT_BUTTON_HE}
          </Button>
        </div>
      )}

      <div className="mx-auto w-full max-w-[520px] wide:max-w-[680px] rounded-[28px] overflow-hidden border-4 border-white/60 shadow-xl">
        <div ref={scrollRef} className={`relative overflow-y-auto overscroll-contain ${MAP_WINDOW_HEIGHT_CLASS}`}>
          <div
            ref={canvasRef}
            className={`relative w-full ${style.canvasFallbackClass}`}
            style={{ aspectRatio: `1 / ${layout.height}` }}
            dir="ltr" lang="en"
          >
            {layout.regions.map((region) => (
              <div
                key={`bg-${region.unit.unitNumber}`}
                className="absolute inset-x-0"
                style={{
                  top: `${(region.top / layout.height) * 100}%`,
                  height: `${(region.height / layout.height) * 100}%`,
                }}
                aria-hidden="true"
              >
                <ArtImage src={theme.art.mapBg} className="w-full h-full" imgStyle={{ objectFit: 'fill' }} />
              </div>
            ))}

            <MapPathLayer path={layout.path} trail={layout.trail} mapHeight={layout.height} style={theme.art.mapPath} />

            {layout.regions.map((region) => (
              <MapLandmark
                key={`landmark-${region.unit.unitNumber}`}
                theme={theme}
                unit={region.unit}
                gradeNumber={getUnitGradeNumber(region.unit)}
                position={region.landmark.position}
                mapHeight={layout.height}
              />
            ))}

            {allStops.map((stop) => {
              const StopComponent = stop.state.mission.isBoss ? BossCastleStop : MissionCoinStop;
              return (
                <StopComponent
                  key={stop.state.mission.id}
                  stop={stop}
                  mapHeight={layout.height}
                  theme={theme}
                  gender={gender}
                  style={style}
                  onSelect={handleSelectStop}
                  hasMasterTrophy={Boolean(getLadder && hasMasterTrophy(getLadder(stop.state.mission.id)))}
                />
              );
            })}

            {layout.regions.map((region) => (
              <UnitBanner
                key={`banner-${region.unit.unitNumber}`}
                unit={region.unit}
                bannerTop={region.bannerTop}
                mapHeight={layout.height}
                starsEarned={region.stops.reduce((acc, s) => acc + s.state.stars, 0)}
                starsPossible={region.stops.length * 3}
                style={style}
                isNew={isPackNew(region.unit.packId, todayStr)}
              />
            ))}
          </div>
        </div>
      </div>

      {openStop && (
        <MissionSheet
          stop={openStop}
          previousTitleHe={previousTitleHe}
          tier={selectedTier}
          onSelectTier={onSelectTier}
          ladder={getLadder?.(openStop.state.mission.id)}
          theme={theme}
          style={style}
          gender={gender}
          onStart={() => {
            setOpenMissionId(null);
            onStartMission(openStop.state.mission);
          }}
          onAskParent={() => {
            setOpenMissionId(null);
            openProUpsell('missions');
          }}
          onClose={handleCloseSheet}
          onSpeakEnglish={onSpeakEnglish}
        />
      )}
    </section>
  );
};
