import * as THREE from 'three';
import { buildCharacterRig, type CharacterRig } from './characterBuilder';
import { getNpcWorldCoords, STORY_NPCS, type StoryNpcId, type StoryNpcSpec } from './story';
import type { MaterialTier } from './types';
import type { FloatingOriginState, WorldModeId } from './worldSchema';
import type { WorldRuntime } from './worldRuntime';

interface NpcInstance {
  spec: StoryNpcSpec;
  root: THREE.Group;
  rig: CharacterRig;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  spriteTex: THREE.CanvasTexture;
  worldX: number;
  worldZ: number;
  groundY: number;
  baseHeading: number;
  phase: number;
  lastBadge: 'none' | 'active' | 'ready' | 'done';
}

function makeNpcLabelTexture(
  name: string,
  role: string,
  accentHex: string,
  badge: 'none' | 'active' | 'ready' | 'done'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);

  // Фон плашки
  ctx.fillStyle = 'rgba(11, 18, 32, 0.88)';
  ctx.strokeStyle =
    badge === 'ready'
      ? '#fbbf24'
      : badge === 'active'
      ? '#38bdf8'
      : badge === 'done'
      ? '#4ade80'
      : 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(16, 18, 480, 92, 18);
  ctx.fill();
  ctx.stroke();

  // Цветной маркер роли
  ctx.fillStyle = accentHex;
  ctx.fillRect(34, 34, 8, 60);

  // Имя и должность
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(name, 56, 52);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '22px sans-serif';
  ctx.fillText(role, 56, 86);

  // Бейдж статуса сюжета
  if (badge === 'ready' || badge === 'active' || badge === 'done') {
    const cx = 448;
    const cy = 64;
    ctx.fillStyle = badge === 'ready' ? '#f59e0b' : badge === 'active' ? '#0284c7' : '#16a34a';
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = badge === 'ready' ? '#0f172a' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText(badge === 'done' ? '✓' : '!', cx, cy + 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Система 3D-НПС (использует существующий buildCharacterRig в позе standing).
 * Поддерживает floating origin на карте «Россия» и корректную очистку памяти через dispose().
 */
export class NpcSystem {
  public readonly group = new THREE.Group();
  private readonly items: NpcInstance[] = [];
  private readonly ringGeo: THREE.RingGeometry;
  private worldMode: WorldModeId;
  private originX = 0;
  private originZ = 0;

  constructor(world: WorldRuntime, worldMode: WorldModeId, tier: MaterialTier) {
    this.group.name = 'npc_system';
    this.worldMode = worldMode;
    this.ringGeo = new THREE.RingGeometry(0.95, 1.32, 24);
    this.ringGeo.rotateX(-Math.PI * 0.5);

    STORY_NPCS.forEach((spec, idx) => {
      const coords = getNpcWorldCoords(spec, worldMode);
      const groundY =
        worldMode === 'russia_corridor' && 'sampleWorldHeight' in world
          ? (world as { sampleWorldHeight: (wx: number, wz: number) => number }).sampleWorldHeight(
              coords.x,
              coords.z
            )
          : world.sampleHeight(coords.x, coords.z);

      const root = new THREE.Group();
      root.name = `npc_${spec.id}`;

      const rig = buildCharacterRig(
        {
          jacketColor: spec.appearance.jacketColor,
          pantsColor: spec.appearance.pantsColor,
          bootsColor: spec.appearance.bootsColor,
          hatKind: spec.appearance.hatKind,
          accessoryKind: spec.appearance.accessoryKind,
        },
        tier,
        'standing',
        false
      );
      // Подошвы в standing-позе чуть приподняты — сажаем точно на поверхность
      rig.root.position.y = 0.02;
      root.add(rig.root);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.ringGeo, ringMat);
      ring.position.y = 0.08;
      root.add(ring);

      const spriteTex = makeNpcLabelTexture(spec.name, spec.role, spec.accentHex, 'none');
      const spriteMat = new THREE.SpriteMaterial({
        map: spriteTex,
        transparent: true,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(0, 2.38, 0);
      sprite.scale.set(3.4, 0.85, 1);
      root.add(sprite);

      root.position.set(coords.x, groundY, coords.z);
      root.rotation.y = coords.headingRad;
      this.group.add(root);

      this.items.push({
        spec,
        root,
        rig,
        ring,
        ringMat,
        sprite,
        spriteMat,
        spriteTex,
        worldX: coords.x,
        worldZ: coords.z,
        groundY,
        baseHeading: coords.headingRad,
        phase: idx * 1.37,
        lastBadge: 'none',
      });
    });
  }

  public syncPositions(origin: FloatingOriginState): void {
    this.originX = origin.originX;
    this.originZ = origin.originZ;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.root.position.set(it.worldX - this.originX, it.groundY, it.worldZ - this.originZ);
    }
  }

  public update(
    localX: number,
    localZ: number,
    timeSec: number,
    activeNpcId: StoryNpcId | null,
    readyNpcIds: ReadonlySet<StoryNpcId>,
    doneNpcIds: ReadonlySet<StoryNpcId>
  ): void {
    const drawLimitSq = this.worldMode === 'russia_corridor' ? 420 * 420 : 280 * 280;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      const lx = it.worldX - this.originX;
      const lz = it.worldZ - this.originZ;
      const dx = localX - lx;
      const dz = localZ - lz;
      const distSq = dx * dx + dz * dz;

      it.root.visible = distSq <= drawLimitSq;
      if (!it.root.visible) continue;

      // Обновление бейджа только при смене статуса (без пересоздания текстур каждый кадр)
      const badge: 'none' | 'active' | 'ready' | 'done' = readyNpcIds.has(it.spec.id)
        ? 'ready'
        : activeNpcId === it.spec.id
        ? 'active'
        : doneNpcIds.has(it.spec.id)
        ? 'done'
        : 'none';

      if (badge !== it.lastBadge) {
        it.lastBadge = badge;
        it.spriteTex.dispose();
        it.spriteTex = makeNpcLabelTexture(it.spec.name, it.spec.role, it.spec.accentHex, badge);
        it.spriteMat.map = it.spriteTex;
        it.spriteMat.needsUpdate = true;
        it.ringMat.color.setHex(
          badge === 'ready' ? 0xfbbf24 : badge === 'active' ? 0x38bdf8 : badge === 'done' ? 0x4ade80 : 0x94a3b8
        );
      }

      // Лёгкая живая анимация дыхания и поворота к игроку
      it.rig.headGroup.rotation.y = Math.sin(timeSec * 0.9 + it.phase) * 0.14;
      const bob = Math.sin(timeSec * 1.8 + it.phase) * 0.015;
      it.rig.root.position.y = 0.02 + bob;
      const pulse = 1 + Math.sin(timeSec * 3.0 + it.phase) * (badge === 'ready' ? 0.14 : 0.05);
      it.ring.scale.set(pulse, 1, pulse);

      if (distSq < 28 * 28 && distSq > 0.25) {
        const targetYaw = Math.atan2(dx, dz);
        it.root.rotation.y = targetYaw;
      } else {
        it.root.rotation.y = it.baseHeading;
      }

      it.sprite.visible = distSq <= 95 * 95;
    }
  }

  public findNearestNpc(
    localX: number,
    localZ: number,
    maxDistM = 22
  ): { spec: StoryNpcSpec; distM: number } | null {
    let best: { spec: StoryNpcSpec; distM: number } | null = null;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      const lx = it.worldX - this.originX;
      const lz = it.worldZ - this.originZ;
      const d = Math.hypot(localX - lx, localZ - lz);
      if (d <= maxDistM && (!best || d < best.distM)) {
        best = { spec: it.spec, distM: d };
      }
    }
    return best;
  }

  public dispose(): void {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.rig.dispose();
      it.ringMat.dispose();
      it.spriteTex.dispose();
      it.spriteMat.dispose();
    }
    this.items.length = 0;
    this.ringGeo.dispose();
    this.group.clear();
  }
}
