import { type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent, useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import { STORY_NPCS, type StoryNpcId } from '../game/story';
import type { CorridorMapRoad, HudSnapshot } from '../game/types';
import { RUSSIA_CORRIDOR_MANIFEST, type PoiKind } from '../game/worldSchema';

interface CorridorMapViewProps {
  mode: 'mini' | 'full';
  hud: HudSnapshot;
  roads: CorridorMapRoad[];
  width: number;
  height: number;
  activeNpcId?: StoryNpcId | null;
  readyNpcIds?: ReadonlySet<StoryNpcId>;
  focusRequest?: { x: number; z: number; pxPerM: number; nonce: number } | null;
  onTeleportCoords?: (x: number, z: number) => void;
}

const MIN_PX_PER_M = 0.022;
const MAX_PX_PER_M = 1.6;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function poiColor(kind: PoiKind): string {
  switch (kind) {
    case 'gas_station':
      return '#34d399';
    case 'garage':
      return '#fbbf24';
    case 'hotel':
      return '#38bdf8';
    case 'cafe':
      return '#fb7185';
    case 'port':
      return '#a78bfa';
    case 'viewpoint':
    case 'landmark':
      return '#f8fafc';
    case 'village':
      return '#cbd5e1';
    default:
      return '#94a3b8';
  }
}

function roadOrder(rc: CorridorMapRoad['roadClass']): number {
  switch (rc) {
    case 'forest_track':
      return 0;
    case 'gravel_branch':
      return 1;
    case 'parking_lot':
      return 2;
    case 'city_street':
      return 3;
    case 'city_avenue':
      return 4;
    case 'highway_2lane':
      return 5;
    case 'highway_4lane':
      return 6;
  }
}

/**
 * Сглаженная кривая для отрисовки рек (Москва-река, Обь) на 2D-карте.
 */
function traceSmoothPolyline(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; z: number }>,
  sx: (wx: number) => number,
  sy: (wz: number) => number
): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(sx(pts[0].x), sy(pts[0].z));
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) * 0.5;
    const mz = (pts[i].z + pts[i + 1].z) * 0.5;
    ctx.quadraticCurveTo(sx(pts[i].x), sy(pts[i].z), sx(mx), sy(mz));
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(sx(last.x), sy(last.z));
}

function pickScaleBar(pxPerM: number): { meters: number; label: string } {
  const targetPx = 76;
  const rawM = targetPx / Math.max(1e-4, pxPerM);
  const steps = [100, 200, 250, 500, 1000, 2000, 5000, 10000];
  let best = steps[0];
  for (const s of steps) {
    if (s <= rawM * 1.45) best = s;
  }
  return {
    meters: best,
    label: best >= 1000 ? `${best / 1000} км` : `${best} м`,
  };
}

/**
 * Реальная 2D-карта коридора «Россия» на Canvas 2D (без DOM/SVG-нагрузки на FPS).
 * Работает как компактная миникарта вокруг машины и как полноэкранная карта с зумом,
 * панорамированием и кликом-переездом по городам, мостам, POI и НПС.
 */
export function CorridorMapView({
  mode,
  hud,
  roads,
  width,
  height,
  activeNpcId,
  readyNpcIds,
  focusRequest,
  onTeleportCoords,
}: CorridorMapViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sortedRoads = useMemo(
    () => [...roads].sort((a, b) => roadOrder(a.roadClass) - roadOrder(b.roadClass)),
    [roads]
  );

  // Состояние камеры только для полноэкранной карты
  const [view, setView] = useState(() => ({
    cx: hud.worldX,
    cz: hud.worldZ,
    pxPerM: 0.12,
  }));
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startCx: number;
    startCz: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (mode !== 'full' || !focusRequest) return;
    setView({
      cx: focusRequest.x,
      cz: focusRequest.z,
      pxPerM: clamp(focusRequest.pxPerM, MIN_PX_PER_M, MAX_PX_PER_M),
    });
  }, [mode, focusRequest]);

  // Активные параметры проекции
  const miniZoom = clamp(0.115 - Math.min(hud.speedKmh, 140) * 0.00032, 0.068, 0.115);
  const cx = mode === 'mini' ? hud.worldX : view.cx;
  const cz = mode === 'mini' ? hud.worldZ : view.cz;
  const pxPerM = mode === 'mini' ? miniZoom : view.pxPerM;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sx = (wx: number) => width * 0.5 + (wx - cx) * pxPerM;
    const sy = (wz: number) => height * 0.5 + (wz - cz) * pxPerM;
    const halfWorldW = width / (2 * pxPerM);
    const halfWorldH = height / (2 * pxPerM);
    const minWX = cx - halfWorldW - 400;
    const maxWX = cx + halfWorldW + 400;
    const minWZ = cz - halfWorldH - 400;
    const maxWZ = cz + halfWorldH + 400;

    // Фон биомов (Центральная Россия / Сибирь / Дальний Восток)
    ctx.fillStyle = '#0c1526';
    ctx.fillRect(0, 0, width, height);

    const sibStart = sx(4500);
    const feStart = sx(15000);
    if (sibStart < width && feStart > 0) {
      ctx.fillStyle = 'rgba(20, 42, 62, 0.35)';
      ctx.fillRect(Math.max(0, sibStart), 0, Math.min(width, feStart) - Math.max(0, sibStart), height);
    }
    if (feStart < width) {
      ctx.fillStyle = 'rgba(18, 48, 66, 0.42)';
      ctx.fillRect(Math.max(0, feStart), 0, width - Math.max(0, feStart), height);
    }

    // Сетка на полной карте
    if (mode === 'full') {
      const gridStep = pxPerM < 0.05 ? 2000 : pxPerM < 0.16 ? 1000 : pxPerM < 0.5 ? 250 : 100;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const gx0 = Math.floor((cx - halfWorldW) / gridStep) * gridStep;
      for (let gx = gx0; gx <= cx + halfWorldW; gx += gridStep) {
        const x = sx(gx);
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      const gz0 = Math.floor((cz - halfWorldH) / gridStep) * gridStep;
      for (let gz = gz0; gz <= cz + halfWorldH; gz += gridStep) {
        const y = sy(gz);
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    }

    // Территории городов (мягкая подложка под застройку)
    for (const city of RUSSIA_CORRIDOR_MANIFEST.cities) {
      const x = sx(city.centerX);
      const y = sy(city.centerZ);
      const r = city.radiusM * pxPerM;
      if (x + r < -20 || x - r > width + 20 || y + r < -20 || y - r > height + 20) continue;
      ctx.fillStyle =
        city.id === 'moscow'
          ? 'rgba(71, 85, 105, 0.28)'
          : city.id === 'vladivostok'
          ? 'rgba(56, 78, 102, 0.28)'
          : 'rgba(64, 82, 98, 0.26)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, r), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Водоёмы (полилинии рек и эллипсы бухт/озёр)
    for (const wb of RUSSIA_CORRIDOR_MANIFEST.waterBodies) {
      if (wb.polyline && wb.polyline.length >= 2) {
        ctx.save();
        ctx.strokeStyle = '#1d4f7a';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(3, (wb.halfWidthM ?? 40) * 2 * pxPerM);
        traceSmoothPolyline(ctx, wb.polyline, sx, sy);
        ctx.stroke();
        ctx.restore();
      } else {
        const x = sx(wb.centerX);
        const y = sy(wb.centerZ);
        const rx = wb.radiusX * pxPerM;
        const rz = wb.radiusZ * pxPerM;
        if (x + Math.max(rx, rz) < -40 || x - Math.max(rx, rz) > width + 40) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(wb.rotY);
        ctx.fillStyle = '#1c4d78';
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(2, rx), Math.max(2, rz), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Дороги (слоями от просёлков до 4-полосной трассы и МКАД)
    for (const road of sortedRoads) {
      const pts = road.nodes;
      if (pts.length < 2) continue;
      // Быстрое отсечение по bbox
      let rMinX = Infinity;
      let rMaxX = -Infinity;
      let rMinZ = Infinity;
      let rMaxZ = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.x < rMinX) rMinX = p.x;
        if (p.x > rMaxX) rMaxX = p.x;
        if (p.z < rMinZ) rMinZ = p.z;
        if (p.z > rMaxZ) rMaxZ = p.z;
      }
      if (rMaxX < minWX || rMinX > maxWX || rMaxZ < minWZ || rMinZ > maxWZ) continue;

      if (mode === 'mini' && road.roadClass === 'forest_track' && pxPerM < 0.08) continue;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx(pts[0].x), sy(pts[0].z));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(sx(pts[i].x), sy(pts[i].z));
      }
      if (road.isRing) ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (road.roadClass === 'highway_4lane') {
        ctx.strokeStyle = '#090f1b';
        ctx.lineWidth = Math.max(4.0, 14 * pxPerM + 2);
        ctx.stroke();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = Math.max(2.2, 11 * pxPerM);
        ctx.stroke();
      } else if (road.roadClass === 'highway_2lane') {
        ctx.strokeStyle = '#0b1220';
        ctx.lineWidth = Math.max(3.0, 9.5 * pxPerM + 1.4);
        ctx.stroke();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = Math.max(1.6, 8 * pxPerM);
        ctx.stroke();
      } else if (road.roadClass === 'city_avenue') {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = Math.max(1.4, 9 * pxPerM);
        ctx.stroke();
      } else if (road.roadClass === 'city_street') {
        if (pxPerM >= 0.055) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.58)';
          ctx.lineWidth = Math.max(1.0, 5.5 * pxPerM);
          ctx.stroke();
        }
      } else if (road.roadClass === 'parking_lot') {
        if (pxPerM >= 0.14) {
          ctx.strokeStyle = 'rgba(100, 116, 139, 0.6)';
          ctx.lineWidth = Math.max(1.5, 7 * pxPerM);
          ctx.stroke();
        }
      } else {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = road.roadClass === 'gravel_branch' ? '#b4926c' : '#7a6855';
        ctx.lineWidth = Math.max(1.1, 5 * pxPerM);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Мосты
    for (const br of RUSSIA_CORRIDOR_MANIFEST.bridges) {
      const x = sx(br.x);
      const y = sy(br.z);
      if (x < -40 || x > width + 40 || y < -40 || y > height + 40) continue;
      const lenPx = Math.max(mode === 'mini' ? 6 : 8, br.lengthM * pxPerM);
      const widPx = Math.max(3, br.widthM * pxPerM * 1.1);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(br.rotY);
      ctx.fillStyle = br.style === 'cable_stayed' ? '#38bdf8' : '#d97706';
      ctx.fillRect(-lenPx * 0.5, -widPx * 0.5, lenPx, widPx);
      ctx.restore();
    }

    // Линия к активному заказу (если известны мировые координаты)
    if (hud.activeJob?.targetWorldX !== undefined && hud.activeJob?.targetWorldZ !== undefined) {
      const tx = sx(hud.activeJob.targetWorldX);
      const ty = sy(hud.activeJob.targetWorldZ);
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = hud.activeJob.stage === 'deliver' ? '#34d399' : '#fbbf24';
      ctx.lineWidth = mode === 'mini' ? 1.5 : 2;
      ctx.beginPath();
      ctx.moveTo(sx(hud.worldX), sy(hud.worldZ));
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
    }

    // Точки интереса (POI)
    for (const poi of RUSSIA_CORRIDOR_MANIFEST.pois) {
      const x = sx(poi.x);
      const y = sy(poi.z);
      if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;
      if (mode === 'mini' && (poi.kind === 'bus_stop' || poi.kind === 'parking')) continue;
      if (mode === 'full' && pxPerM < 0.06 && poi.kind !== 'garage' && poi.kind !== 'port') continue;
      const r = poi.kind === 'garage' ? (mode === 'mini' ? 3.5 : 4.6) : mode === 'mini' ? 2.6 : 3.4;
      ctx.fillStyle = poiColor(poi.kind);
      ctx.strokeStyle = '#090f1b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (poi.kind === 'garage') {
        ctx.rect(x - r, y - r, r * 2, r * 2);
      } else {
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      if (mode === 'full' && pxPerM >= 0.22 && poi.kind !== 'bus_stop' && poi.kind !== 'parking') {
        ctx.font = '600 10px sans-serif';
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.fillText(poi.name, x, y - r - 4);
      }
    }

    // Сюжетные НПС (все 5)
    for (const npc of STORY_NPCS) {
      const x = sx(npc.corridorX);
      const y = sy(npc.corridorZ);
      if (x < -24 || x > width + 24 || y < -24 || y > height + 24) continue;
      const isReady = readyNpcIds?.has(npc.id) ?? false;
      const isActive = activeNpcId === npc.id;

      if (isReady || isActive) {
        ctx.strokeStyle = isReady ? '#fbbf24' : '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, mode === 'mini' ? 6.5 : 8.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = npc.accentHex;
      ctx.strokeStyle = '#0b1220';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, mode === 'mini' ? 3.5 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (mode === 'full' && (pxPerM >= 0.08 || isReady || isActive)) {
        ctx.font = 'bold 10.5px sans-serif';
        ctx.fillStyle = isReady ? '#fde68a' : '#f8fafc';
        ctx.textAlign = 'center';
        ctx.fillText(npc.name, x, y + (isReady || isActive ? 18 : 14));
      }
    }

    // Подписи городов
    for (const city of RUSSIA_CORRIDOR_MANIFEST.cities) {
      const x = sx(city.centerX);
      const y = sy(city.centerZ - (pxPerM > 0.08 ? city.radiusM * 0.45 : 0));
      if (x < -60 || x > width + 60 || y < -20 || y > height + 20) continue;
      if (mode === 'mini' && pxPerM < 0.06) continue;
      ctx.font = mode === 'mini' ? 'bold 10px sans-serif' : 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(11, 18, 32, 0.78)';
      const label = city.name;
      const tw = ctx.measureText(label).width;
      ctx.fillRect(x - tw * 0.5 - 4, y - 9, tw + 8, 15);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label, x, y + 2);
    }

    // Маркер активного заказа (поверх линий и подписей)
    if (hud.activeJob?.targetWorldX !== undefined && hud.activeJob?.targetWorldZ !== undefined) {
      const tx = sx(hud.activeJob.targetWorldX);
      const ty = sy(hud.activeJob.targetWorldZ);
      const cX = mode === 'mini' ? clamp(tx, 8, width - 8) : tx;
      const cY = mode === 'mini' ? clamp(ty, 8, height - 8) : ty;
      ctx.save();
      ctx.translate(cX, cY);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = hud.activeJob.stage === 'deliver' ? '#34d399' : '#fbbf24';
      ctx.strokeStyle = '#090f1b';
      ctx.lineWidth = 1.6;
      const sz = mode === 'mini' ? 5 : 7;
      ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
      ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
      ctx.restore();
    }

    // Игроки в мультиплеере
    if (hud.mpRadarPeers) {
      for (const peer of hud.mpRadarPeers) {
        if (peer.worldX === undefined || peer.worldZ === undefined) continue;
        const px = sx(peer.worldX);
        const py = sy(peer.worldZ);
        if (px < -10 || px > width + 10 || py < -10 || py > height + 10) continue;
        ctx.fillStyle = peer.color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, mode === 'mini' ? 3.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (mode === 'full') {
          ctx.font = 'bold 10px sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(peer.name, px, py - 8);
        }
      }
    }

    // Стрелка игрока (в +X восток, +Z юг — совпадает с ориентацией TaigaMapSvg)
    const px = sx(hud.worldX);
    const py = sy(hud.worldZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-hud.headingRad + Math.PI);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 1.6;
    const sc = mode === 'mini' ? 0.72 : 1.0;
    ctx.beginPath();
    ctx.moveTo(0, -9 * sc);
    ctx.lineTo(6.5 * sc, 7 * sc);
    ctx.lineTo(0, 3.5 * sc);
    ctx.lineTo(-6.5 * sc, 7 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Масштабная линейка
    const bar = pickScaleBar(pxPerM);
    const barPx = bar.meters * pxPerM;
    const bx = 10;
    const by = height - 10;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx, by - 4);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + barPx, by);
    ctx.lineTo(bx + barPx, by - 4);
    ctx.stroke();
    ctx.font = '600 9.5px sans-serif';
    ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.textAlign = 'left';
    ctx.fillText(bar.label, bx + 2, by - 6);
  }, [mode, width, height, cx, cz, pxPerM, sortedRoads, hud, activeNpcId, readyNpcIds]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { wx: cx, wz: cz };
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    return {
      wx: cx + (lx - width * 0.5) / pxPerM,
      wz: cz + (ly - height * 0.5) / pxPerM,
    };
  };

  const findHitTarget = (wx: number, wz: number): { label: string; x: number; z: number } | null => {
    const thresholdM = 18 / pxPerM;
    for (const npc of STORY_NPCS) {
      if (Math.hypot(npc.corridorX - wx, npc.corridorZ - wz) <= thresholdM) {
        return { label: `НПС: ${npc.name}`, x: npc.corridorX + 8, z: npc.corridorZ + 8 };
      }
    }
    for (const poi of RUSSIA_CORRIDOR_MANIFEST.pois) {
      if (Math.hypot(poi.x - wx, poi.z - wz) <= thresholdM) {
        return { label: poi.name, x: poi.x, z: poi.z };
      }
    }
    for (const br of RUSSIA_CORRIDOR_MANIFEST.bridges) {
      if (Math.hypot(br.x - wx, br.z - wz) <= Math.max(thresholdM, br.lengthM * 0.35)) {
        return { label: br.name, x: Math.round(br.x - br.lengthM * 0.5 - 30), z: br.z };
      }
    }
    for (const city of RUSSIA_CORRIDOR_MANIFEST.cities) {
      if (Math.hypot(city.centerX - wx, city.centerZ - wz) <= Math.max(thresholdM, 120)) {
        return { label: city.name, x: city.spawnX, z: city.spawnZ };
      }
    }
    return null;
  };

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    if (mode !== 'full') return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.25 : 0.8;
    setView((prev) => ({
      ...prev,
      pxPerM: clamp(prev.pxPerM * factor, MIN_PX_PER_M, MAX_PX_PER_M),
    }));
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'full') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCx: view.cx,
      startCz: view.cz,
      moved: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'full') return;
    const d = dragRef.current;
    if (d && d.pointerId === e.pointerId) {
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (Math.hypot(dx, dy) > 4) d.moved = true;
      setView((prev) => ({
        ...prev,
        cx: clamp(d.startCx - dx / prev.pxPerM, -2600, 21400),
        cz: clamp(d.startCz - dy / prev.pxPerM, -2800, 2800),
      }));
      return;
    }
    const { wx, wz } = screenToWorld(e.clientX, e.clientY);
    const hit = findHitTarget(wx, wz);
    setHoverLabel(hit ? `${hit.label} (клик — переезд)` : null);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'full') return;
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.moved || !onTeleportCoords) return;
    const { wx, wz } = screenToWorld(e.clientX, e.clientY);
    const hit = findHitTarget(wx, wz);
    if (hit) {
      onTeleportCoords(hit.x, hit.z);
    }
  };

  const handleDoubleClick = (e: ReactPointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    if (mode !== 'full' || !onTeleportCoords) return;
    const { wx, wz } = screenToWorld(e.clientX, e.clientY);
    onTeleportCoords(Math.round(wx), Math.round(wz));
  };

  return (
    <div className="relative select-none" style={{ width, height }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ width, height }}
        className={`block rounded-lg ${mode === 'full' ? 'cursor-grab active:cursor-grabbing' : ''}`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onDoubleClick={handleDoubleClick}
      />

      {mode === 'full' && (
        <>
          <div className="pointer-events-auto absolute top-2 right-2 flex flex-col gap-1">
            <button
              type="button"
              onClick={() =>
                setView((p) => ({ ...p, pxPerM: clamp(p.pxPerM * 1.4, MIN_PX_PER_M, MAX_PX_PER_M) }))
              }
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-500/50 bg-[#0b1220]/90 text-slate-100 hover:border-amber-400"
              title="Приблизить"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setView((p) => ({ ...p, pxPerM: clamp(p.pxPerM / 1.4, MIN_PX_PER_M, MAX_PX_PER_M) }))
              }
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-500/50 bg-[#0b1220]/90 text-slate-100 hover:border-amber-400"
              title="Отдалить"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setView({ cx: hud.worldX, cz: hud.worldZ, pxPerM: 0.22 })}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-500/50 bg-[#0b1220]/90 text-amber-300 hover:border-amber-400"
              title="К машине"
            >
              <LocateFixed className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="pointer-events-none absolute top-2 left-2 rounded bg-[#0b1220]/88 px-2 py-0.5 text-[10px] font-medium text-slate-200 tabular-nums">
            {hoverLabel ?? `X: ${Math.round(hud.worldX)} · Z: ${Math.round(hud.worldZ)} · 2×клик = переезд`}
          </div>
        </>
      )}
    </div>
  );
}
