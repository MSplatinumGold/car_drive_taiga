import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BaseModal } from './components/BaseModal';
import { CompanyModal } from './components/CompanyModal';
import { DebugPanel } from './components/DebugPanel';
import { HelpModal } from './components/HelpModal';
import { HudOverlay } from './components/HudOverlay';
import { JobsModal } from './components/JobsModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { PropertyModal } from './components/PropertyModal';
import { SettingsModal } from './components/SettingsModal';
import { ShopModal } from './components/ShopModal';
import { StoryModal } from './components/StoryModal';
import { TitleScreen } from './components/TitleScreen';
import { TutorialOverlay } from './components/TutorialOverlay';
import { VEHICLE_CATALOG, VEHICLE_ORDER, VEHICLE_SPECS } from './game/constants';
import { TaigaGameEngine } from './game/engine';
import type { MpUiSnapshot } from './game/multiplayerClient';
import { evaluateStoryProgress, type StoryNpcId } from './game/story';
import type { HudSnapshot, SaveState } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TaigaGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [save, setSave] = useState<SaveState | null>(null);
  const [mpSnap, setMpSnap] = useState<MpUiSnapshot | null>(null);
  const [debugOpen, setDebugOpen] = useState(false);
  const [mpOpen, setMpOpen] = useState(false);
  const [jobsOpen, setJobsOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyNpcFocus, setStoryNpcFocus] = useState<StoryNpcId | null>(null);
  const [, setJobRev] = useState(0);
  const hudRef = useRef<HudSnapshot | null>(null);
  hudRef.current = hud;

  const openStory = useCallback((npcId?: string) => {
    setStoryNpcFocus((npcId as StoryNpcId | undefined) ?? null);
    setStoryOpen(true);
  }, []);

  const handleTalkNpc = useCallback((npcId: StoryNpcId) => {
    engineRef.current?.talkToNpc(npcId);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'F3') {
        e.preventDefault();
        setDebugOpen((prev) => !prev);
        return;
      }
      if (e.code === 'F1') {
        e.preventDefault();
        setHelpOpen((prev) => !prev);
        return;
      }
      if (e.code === 'F2') {
        e.preventDefault();
        setStoryOpen((prev) => {
          if (!prev) {
            const nearId = hudRef.current?.nearNpc?.id as StoryNpcId | undefined;
            setStoryNpcFocus(nearId ?? null);
          }
          return !prev;
        });
        return;
      }
      const target = e.target as HTMLElement | null;
      const isEditable =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isEditable) return;
      if (e.code === 'KeyZ' && !e.repeat) {
        setJobsOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        setHelpOpen(false);
        setStoryOpen(false);
        setJobsOpen(false);
        setShopOpen(false);
        setPropertiesOpen(false);
        setCompanyOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new TaigaGameEngine(el, {
      onHudUpdate: (snap) => setHud(snap),
      onSaveUpdate: (s) => setSave(s),
      onMpUpdate: (m) => setMpSnap(m),
      onJobsUpdate: () => setJobRev((r) => r + 1),
    });
    engineRef.current = engine;
    setMpSnap(engine.getMpUiSnapshot());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const engine = engineRef.current;
  const mpConnected = mpSnap?.status === 'connected';
  const mpPlayerCount = mpSnap?.playerCount ?? 0;

  const storyMapMarkers = useMemo(() => {
    if (!save) {
      return { activeNpcId: null as StoryNpcId | null, readyNpcIds: new Set<StoryNpcId>() };
    }
    const list = evaluateStoryProgress(save.economy);
    let activeNpcId: StoryNpcId | null = null;
    const readyNpcIds = new Set<StoryNpcId>();
    for (const item of list) {
      if (item.status === 'ready') {
        readyNpcIds.add(item.chapter.npcId);
        if (!activeNpcId) activeNpcId = item.chapter.npcId;
      } else if (item.status === 'active' && !activeNpcId) {
        activeNpcId = item.chapter.npcId;
      }
    }
    return { activeNpcId, readyNpcIds };
  }, [save]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1220]">
      {/* Isolated WebGL canvas container — React state NEVER remounts the canvas */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {hud && save && engine && (
        <>
          {hud.phase === 'title' && (
            <TitleScreen
              activeVehicle={save.activeVehicle}
              worldMode={save.worldMode}
              currentPreset={save.graphics.preset}
              isSoftwareGl={hud.isSoftwareGl}
              mpConnected={mpConnected}
              mpPlayerCount={mpPlayerCount}
              onSelectWorldMode={(m) => engine.setWorldMode(m)}
              onSelectPreset={(p) => engine.setPreset(p)}
              onStart={() => engine.startGame()}
              onOpenBase={() => engine.setPhase('base')}
              onOpenSettings={() => engine.setPhase('paused')}
              onOpenMultiplayer={() => setMpOpen(true)}
              onOpenHelp={() => setHelpOpen(true)}
            />
          )}

          {hud.phase === 'playing' && (
            <HudOverlay
              hud={hud}
              roads={engine.getRoadPolylines()}
              corridorRoads={engine.getCorridorMapRoads()}
              storyActiveNpcId={storyMapMarkers.activeNpcId}
              storyReadyNpcIds={storyMapMarkers.readyNpcIds}
              roadEvents={engine.getRoadEvents()}
              muted={save.audio.muted}
              mpConnected={mpConnected}
              mpPlayerCount={mpPlayerCount}
              mpShowRadarNames={save.mpShowRadarNames}
              mpChatMessages={mpSnap?.chatMessages ?? []}
              onSendChat={(text) => engine.mpSendChat(text)}
              onTypingChat={(typing) => engine.setTypingChat(typing)}
              onOpenPause={() => engine.setPhase('paused')}
              onOpenBase={() => engine.setPhase('base')}
              onOpenJobs={() => setJobsOpen(true)}
              onOpenStory={openStory}
              onOpenHelp={() => setHelpOpen(true)}
              onInteractJob={() => engine.interactActiveJob()}
              onOpenMultiplayer={() => setMpOpen(true)}
              onCycleCamera={() => engine.cycleCamera()}
              onCycleTime={() => engine.cycleTimeOfDay()}
              onCycleWeather={() => engine.cycleWeather()}
              onCycleSeason={() => engine.cycleSeason()}
              onToggleTrailer={() => engine.toggleTrailer()}
              onRefuel={() => engine.refuelVehicle()}
              onCycleHud={() => engine.cycleHudMode()}
              onToggleMute={() => engine.toggleMute()}
              onTeleport={(locId) => engine.teleportToLocation(locId)}
              onTeleportCoords={(x, z) => engine.teleportToCoords(x, z)}
              onAction={(a) => engine.triggerAction(a)}
              onSelectLowPreset={() => engine.setPreset('low')}
              onTouchChange={(partial) => engine.setTouchInput(partial)}
            />
          )}

          {hud.phase === 'playing' && !jobsOpen && !helpOpen && !storyOpen && save.economy.tutorialStage !== 'completed' && (
            <TutorialOverlay
              stage={save.economy.tutorialStage}
              hasActiveJob={Boolean(hud.activeJob)}
              onAdvance={() => engine.advanceTutorial()}
              onClaimBike={() => engine.claimTutorialBike()}
              onOpenJobs={() => setJobsOpen(true)}
              onOpenBase={() => engine.setPhase('base')}
              onOpenHelp={() => setHelpOpen(true)}
              onSkip={() => engine.skipTutorial()}
            />
          )}

          {hud.phase === 'base' && (
            <BaseModal
              save={save}
              trailerAttached={hud.trailerAttached}
              rareMarketNonce={engine.getRareMarketRefreshNonce()}
              usedMarketNonce={engine.getUsedMarketRefreshNonce()}
              auctionRefreshNonce={engine.getAuctionRefreshNonce()}
              onClose={() => {
                engine.setShowroomMode(false);
                engine.setPhase('playing');
              }}
              onSwitchVehicle={(id) => engine.switchVehicle(id)}
              onBuyTrailer={(kind) => engine.buyTrailer(kind)}
              onToggleTrailer={() => engine.toggleTrailer()}
              onPaint={(hex) => engine.paintVehicle(hex)}
              onSetLivery={(livery) => engine.setVehicleLivery(livery)}
              onBuyUpgrade={(id) => engine.buyUpgrade(id)}
              onUpdateTuning={(patch) => engine.updateTuning(patch)}
              onResetTuning={() => engine.resetTuning()}
              onRefuel={() => engine.refuelVehicle()}
              onRepairPart={(part) => engine.repairPart(part)}
              onRepairAll={() => engine.repairAll()}
              onTowPaid={() => {
                engine.towToSawmill(true);
                engine.setPhase('playing');
              }}
              onBuyRarePart={(partId) => engine.buyRarePart(partId)}
              onSellRarePart={(partId) => engine.sellRarePart(partId)}
              onRefreshRareMarket={() => engine.refreshRareMarket()}
              onBuyUsedVehicle={(listingId) => engine.buyUsedVehicle(listingId)}
              onSellVehicle={(id) => engine.sellVehicle(id)}
              onRefreshUsedMarket={() => engine.refreshUsedMarket()}
              onBuyAuctionVehicle={(lot, paidRub) => engine.buyAuctionVehicle(lot, paidRub)}
              onRefreshAuction={() => engine.refreshAuction()}
              onUpdateCharacter={(patch) => engine.updateCharacter(patch)}
              onSetShowroomMode={(active, shiftRight) => engine.setShowroomMode(active, shiftRight)}
              onFocusShowroomNode={(node) => engine.focusShowroomNode(node)}
              getShowroomAnchors={() => engine.getShowroomAnchors()}
              onOpenShop={() => setShopOpen(true)}
              onOpenProperties={() => setPropertiesOpen(true)}
              onOpenCompany={() => setCompanyOpen(true)}
            />
          )}

          {hud.phase === 'paused' && (
            <SettingsModal
              save={save}
              hud={hud}
              fps={hud.fps}
              isSoftwareGl={hud.isSoftwareGl}
              gpuName={hud.gpuName}
              onClose={() => engine.setPhase('playing')}
              onSelectPreset={(p) => engine.setPreset(p)}
              onChangeGraphics={(g) => engine.applyGraphicsSettings(g)}
              onChangePhysics={(p) => engine.setPhysicsSettings(p)}
              onChangeAudio={(a) => engine.setAudioSettings(a)}
              onChangeTime={(t) => engine.setTimeOfDay(t)}
              onChangeWeather={(w) => engine.setWeather(w)}
              onChangeSeason={(s) => engine.setSeason(s)}
              onChangeDynamicTime={(v) => engine.setDynamicTime(v)}
              onChangeDynamicWeather={(v) => engine.setDynamicWeather(v)}
              onChangeMobileHud={(m) => engine.setMobileHud(m)}
              onChangeMpShowRadarNames={(v) => engine.setMpShowRadarNames(v)}
              onAction={(a) => engine.triggerAction(a)}
              onTow={() => engine.towToSawmill()}
              onOpenDebug={() => setDebugOpen(true)}
            />
          )}

          <MultiplayerModal
            open={mpOpen}
            mp={mpSnap}
            onClose={() => setMpOpen(false)}
            onConnect={(nick, code) => engine.mpConnect(nick, code)}
            onDisconnect={() => engine.mpDisconnect()}
            onRefreshInfo={() => engine.mpRefreshInfo()}
            onSetRoomSettings={(patch) => engine.mpSetRoomSettings(patch)}
            onTeleportToPlayer={(id) => engine.mpTeleportToPlayer(id)}
          />

          {jobsOpen && (() => {
            const jobState = engine.getJobUiState();
            return (
              <JobsModal
                save={save}
                offers={jobState.offers}
                missions={jobState.missions}
                activeJob={jobState.activeJob}
                lastPayout={jobState.lastPayout}
                trailerAttached={hud.trailerAttached}
                isBrokenDown={hud.isBrokenDown}
                onClose={() => setJobsOpen(false)}
                onRefresh={() => engine.refreshJobOffers()}
                onAccept={(offerId) => {
                  const res = engine.acceptJob(offerId);
                  if (res.ok) setJobsOpen(false);
                }}
                onCancel={() => engine.cancelActiveJob()}
                onDismissPayout={() => engine.dismissLastJobPayout()}
              />
            );
          })()}

          {shopOpen && (
            <ShopModal
              moneyRub={save.economy.moneyRub}
              character={save.economy.character}
              onClose={() => setShopOpen(false)}
              onBuyItem={(itemId) => engine.buyClothingItem(itemId)}
              onEquipItem={(itemId) => engine.equipClothingItem(itemId)}
              onBuyBundle={(bundleId) => engine.buyOutfitBundle(bundleId)}
            />
          )}

          {propertiesOpen && (
            <PropertyModal
              moneyRub={save.economy.moneyRub}
              ownedProperties={save.economy.ownedProperties}
              worldMode={save.worldMode}
              onClose={() => setPropertiesOpen(false)}
              onBuy={(propertyId) => engine.buyProperty(propertyId)}
              onSell={(propertyId) => engine.sellProperty(propertyId)}
              onTeleport={(propertyId) => {
                const res = engine.teleportToProperty(propertyId);
                if (res.ok) setPropertiesOpen(false);
              }}
            />
          )}

          {companyOpen && (
            <CompanyModal
              moneyRub={save.economy.moneyRub}
              ownedBusinesses={save.economy.ownedBusinesses}
              employees={save.economy.employees}
              ownedProperties={save.economy.ownedProperties}
              ownedVehicles={VEHICLE_ORDER.filter(
                (id) => id !== 'bicycle' && save.vehicles[id].owned
              ).map((id) => ({
                id,
                name: VEHICLE_SPECS[id].name,
                priceRub: VEHICLE_CATALOG[id].priceRub,
              }))}
              worldMode={save.worldMode}
              onClose={() => setCompanyOpen(false)}
              onBuyBusiness={(businessId) => engine.buyBusiness(businessId)}
              onUpgradeBusiness={(businessId) => engine.upgradeBusiness(businessId)}
              onSellBusiness={(businessId) => engine.sellBusiness(businessId)}
              onCollectBusiness={(businessId) => engine.collectBusinessProfit(businessId)}
              onCollectAll={() => engine.collectAllBusinessProfits()}
              onTeleportBusiness={(businessId) => {
                const res = engine.teleportToBusiness(businessId);
                if (res.ok) setCompanyOpen(false);
              }}
              onHireEmployee={(role, name) => engine.hireEmployee(role, name)}
              onAssignEmployee={(employeeId, businessId) =>
                engine.assignEmployee(employeeId, businessId)
              }
              onFireEmployee={(employeeId) => engine.fireEmployee(employeeId)}
            />
          )}

          {helpOpen && (
            <HelpModal
              isInGame={hud.phase === 'playing'}
              onClose={() => setHelpOpen(false)}
              onRestartTutorial={() => engine.restartTutorial()}
            />
          )}

          {storyOpen && (
            <StoryModal
              economy={save.economy}
              initialNpcId={storyNpcFocus}
              onClose={() => setStoryOpen(false)}
              onTalkNpc={handleTalkNpc}
              onClaimReward={(chapterId) => engine.claimStoryReward(chapterId)}
              onTeleportNpc={(npcId) => engine.teleportToNpc(npcId)}
            />
          )}

          <DebugPanel
            open={debugOpen}
            onClose={() => setDebugOpen(false)}
            getSnapshot={() => engine.getDebugSnapshot()}
            onClearErrors={() => engine.clearDebugErrors()}
            onSwitchVehicle={(id) => engine.switchVehicle(id)}
            onSwitchWorldMode={(m) => engine.setWorldMode(m)}
            onTeleportCoords={(x, z) => engine.teleportToCoords(x, z)}
            onResetToSawmill={() => engine.towToSawmill()}
            onDebugAddMoney={(d) => engine.debugAddMoney(d)}
            onDebugAddVehicleXp={(d) => engine.debugAddVehicleXp(d)}
            onDebugResetEconomy={() => engine.debugResetEconomy()}
            onDebugDrainFuel={() => engine.debugDrainFuel()}
            onDebugBreakEngine={() => engine.debugBreakEngine()}
            onDebugLoadParcel={() => engine.debugLoadParcel()}
            onDebugLoadCargo={() => engine.debugLoadCargo()}
            onDebugDropCargo={() => engine.debugDropCargo()}
            onExportSave={() => engine.exportSave()}
            onImportSave={(raw) => engine.importSave(raw)}
          />
        </>
      )}
    </div>
  );
}
