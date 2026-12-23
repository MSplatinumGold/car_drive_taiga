import { useEffect, useRef, useState } from 'react';
import { BaseModal } from './components/BaseModal';
import { HudOverlay } from './components/HudOverlay';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TaigaGameEngine } from './game/engine';
import type { HudSnapshot, SaveState } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TaigaGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [save, setSave] = useState<SaveState | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new TaigaGameEngine(el, {
      onHudUpdate: (snap) => setHud(snap),
      onSaveUpdate: (s) => setSave(s),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const engine = engineRef.current;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1220]">
      {/* Isolated WebGL canvas container — React state NEVER remounts the canvas */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {hud && save && engine && (
        <>
          {hud.phase === 'title' && (
            <TitleScreen
              activeVehicle={save.activeVehicle}
              currentPreset={save.graphics.preset}
              isSoftwareGl={hud.isSoftwareGl}
              onSelectPreset={(p) => engine.setPreset(p)}
              onStart={() => engine.startGame()}
              onOpenBase={() => engine.setPhase('base')}
              onOpenSettings={() => engine.setPhase('paused')}
            />
          )}

          {hud.phase === 'playing' && (
            <HudOverlay
              hud={hud}
              roads={engine.getRoadPolylines()}
              roadEvents={engine.getRoadEvents()}
              muted={save.audio.muted}
              onOpenPause={() => engine.setPhase('paused')}
              onOpenBase={() => engine.setPhase('base')}
              onCycleCamera={() => engine.cycleCamera()}
              onCycleTime={() => engine.cycleTimeOfDay()}
              onCycleWeather={() => engine.cycleWeather()}
              onCycleSeason={() => engine.cycleSeason()}
              onToggleTrailer={() => engine.toggleTrailer()}
              onCycleHud={() => engine.cycleHudMode()}
              onToggleMute={() => engine.toggleMute()}
              onTeleport={(locId) => engine.teleportToLocation(locId)}
              onAction={(a) => engine.triggerAction(a)}
              onSelectLowPreset={() => engine.setPreset('low')}
              onTouchChange={(partial) => engine.setTouchInput(partial)}
            />
          )}

          {hud.phase === 'base' && (
            <BaseModal
              save={save}
              trailerAttached={hud.trailerAttached}
              onClose={() => engine.setPhase('playing')}
              onSwitchVehicle={(id) => engine.switchVehicle(id)}
              onToggleTrailer={() => engine.toggleTrailer()}
              onPaint={(hex) => engine.paintVehicle(hex)}
              onBuyUpgrade={(id) => engine.buyUpgrade(id)}
              onRefuel={() => engine.refuelFull()}
              onBuyJerrycan={() => engine.buyJerrycan()}
              onRepair={(part) => engine.repairPart(part)}
            />
          )}

          {hud.phase === 'paused' && (
            <SettingsModal
              save={save}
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
              onTow={() => engine.towToSawmill()}
            />
          )}
        </>
      )}
    </div>
  );
}
