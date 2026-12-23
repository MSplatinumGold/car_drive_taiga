import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORLD_LOCATIONS } from './constants';
import type { ProceduralTextureSet } from './textures';
import type { GraphicsSettings, SeasonType } from './types';
import {
  BRIDGE_INFO,
  HEIGHT_GRID_SEGS,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_LEVEL,
  LAKE_RX,
  LAKE_RZ,
  POND_CENTER_X,
  POND_CENTER_Z,
  POND_LEVEL,
  POND_RX,
  POND_RZ,
  TEST_ASPHALT_STRIP,
  TaigaWorldData,
  WORLD_HALF,
  WORLD_SIZE,
} from './worldData';

export interface TerrainUniforms {
  uTrackMap: { value: THREE.Texture | null };
  uTrackCenter: { value: THREE.Vector2 };
  uTrackSize: { value: number };
  uUseTrack: { value: number };
  uSparkle: { value: number };
  uSunDir: { value: THREE.Vector3 };
}

export interface EnvironmentBundle {
  group: THREE.Group;
  terrainUniforms: TerrainUniforms;
  skyMesh: THREE.Mesh;
  skyUniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uTime: { value: number };
    uNightFactor: { value: number };
    uAuroraIntensity: { value: number };
    uCloudDensity: { value: number };
  };
  outpostLights: THREE.PointLight[];
  windowMats: THREE.MeshBasicMaterial[];
  beaconMeshes: THREE.Mesh[];
  waypointGroup: THREE.Group;
  winchAnchorRing: THREE.Mesh;
  uTime: { value: number };
  uWindStrength: { value: number };
  updateAtmosphereAnim: (dt: number, timeSec: number, windStrength: number) => void;
  updateLods: (camPos: THREE.Vector3, drawDistance: number) => void;
  applySeason: (season: SeasonType) => void;
  dispose: () => void;
}

function makeEnvMat(
  tier: GraphicsSettings['materialTier'],
  opts: {
    color?: number | string;
    map?: THREE.Texture;
    normalMap?: THREE.Texture;
    roughnessMap?: THREE.Texture;
    roughness?: number;
    metalness?: number;
    envMapIntensity?: number;
    vertexColors?: boolean;
    emissive?: number;
    emissiveIntensity?: number;
  }
): THREE.Material {
  if (tier === 'lambert') {
    const params: THREE.MeshLambertMaterialParameters = {
      color: opts.color ?? 0xffffff,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
    };
    if (opts.map !== undefined) params.map = opts.map;
    if (opts.vertexColors !== undefined) params.vertexColors = opts.vertexColors;
    return new THREE.MeshLambertMaterial(params);
  }
  const params: THREE.MeshStandardMaterialParameters = {
    color: opts.color ?? 0xffffff,
    roughness: opts.roughness ?? 0.9,
    metalness: opts.metalness ?? 0.0,
    envMapIntensity: opts.envMapIntensity ?? 0.08,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  };
  if (opts.map !== undefined) params.map = opts.map;
  if (opts.normalMap !== undefined) params.normalMap = opts.normalMap;
  if (opts.roughnessMap !== undefined) params.roughnessMap = opts.roughnessMap;
  if (opts.vertexColors !== undefined) params.vertexColors = opts.vertexColors;
  return new THREE.MeshStandardMaterial(params);
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (g !== p) p.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  for (const p of normalized) p.dispose();
  if (!merged) {
    throw new Error('Failed to merge procedural vegetation geometries');
  }
  return merged;
}

function buildTerrainMesh(
  world: TaigaWorldData,
  tex: ProceduralTextureSet,
  gfx: GraphicsSettings,
  dummyTrackTex: THREE.DataTexture
): { mesh: THREE.Mesh; uniforms: TerrainUniforms } {
  const segs = HEIGHT_GRID_SEGS;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSnow = new THREE.Color('#c2d2e5');
  const cPacked = new THREE.Color('#7a8290');
  const cRoadEdge = new THREE.Color('#97a4b6');
  const cGravel = new THREE.Color('#746558');
  const cIceEdge = new THREE.Color('#5f83a0');
  const cTmp = new THREE.Color();
  const rowVerts = segs + 1;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ix = Math.max(0, Math.min(segs, Math.round(((x + WORLD_HALF) / WORLD_SIZE) * segs)));
    const iz = Math.max(0, Math.min(segs, Math.round(((z + WORLD_HALF) / WORLD_SIZE) * segs)));
    const y = world.heightGrid[iz * rowVerts + ix];
    pos.setY(i, y);

    const s = world.sampleSurface(x, z);
    if (s.surface === 'asphalt') {
      cTmp.set('#373d47');
    } else if (s.surface === 'gravel') {
      cTmp.copy(cGravel);
    } else if (s.surface === 'ice') {
      cTmp.copy(cIceEdge);
    } else if (s.surface === 'packed_snow') {
      const roadBlend = Math.min(1, s.roadDist / 3.4);
      if (roadBlend < 0.65) {
        cTmp.copy(cPacked).lerp(cRoadEdge, roadBlend / 0.65);
      } else {
        cTmp.copy(cRoadEdge).lerp(cSnow, (roadBlend - 0.65) / 0.35);
      }
    } else {
      cTmp.copy(cSnow);
      cTmp.offsetHSL(0, 0, Math.min(0.035, Math.max(-0.045, y * 0.0014)));
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const uniforms: TerrainUniforms = {
    uTrackMap: { value: dummyTrackTex },
    uTrackCenter: { value: new THREE.Vector2(0, 0) },
    uTrackSize: { value: 86 },
    uUseTrack: { value: 0 },
    uSparkle: { value: gfx.snowSparkle },
    uSunDir: { value: new THREE.Vector3(0.4, 0.4, 0.7).normalize() },
  };

  const mat = makeEnvMat(gfx.materialTier, {
    color: 0xffffff,
    map: tex.snowAlbedo,
    normalMap: gfx.materialTier === 'lambert' ? undefined : tex.snowNormal,
    roughnessMap: gfx.materialTier === 'lambert' ? undefined : tex.snowRoughness,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: gfx.materialTier === 'physical' ? 0.16 : 0.06,
    vertexColors: true,
  });

  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.normalScale = new THREE.Vector2(
      gfx.materialTier === 'physical' ? 0.52 : 0.36,
      gfx.materialTier === 'physical' ? 0.52 : 0.36
    );
  }

  if (gfx.materialTier !== 'lambert') {
    const isPhys = gfx.materialTier === 'physical';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSparkle = uniforms.uSparkle;
      shader.uniforms.uSunDir = uniforms.uSunDir;

      shader.vertexShader =
        `varying vec3 vWorldPos;\nvarying vec3 vWorldNorm;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec4 wpInit = modelMatrix * vec4(transformed, 1.0);
          vWorldPos = wpInit.xyz;
          vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
          `
        );

      shader.fragmentShader =
        `varying vec3 vWorldPos;\nvarying vec3 vWorldNorm;\nuniform float uSparkle;\nuniform vec3 uSunDir;\n` +
        `float _sgHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }\n` +
        `float _sgNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); float a=_sgHash(i), b=_sgHash(i+vec2(1.,0.)), c=_sgHash(i+vec2(0.,1.)), d=_sgHash(i+vec2(1.,1.)); return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }\n` +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          // Smooth multi-scale macro snowdrift modulation (kills tiling with ZERO jitter!)
          float macroA = _sgNoise(vWorldPos.xz * 0.032);
          float macroB = _sgNoise(vWorldPos.xz * 0.095 + 17.3);
          float snowMask = smoothstep(0.54, 0.72, diffuseColor.b);
          diffuseColor.rgb *= mix(1.0, 0.91 + 0.14 * (macroA * 0.65 + macroB * 0.35), snowMask);

          ${
            isPhys
              ? `
          // Photorealistic cool-blue snow subsurface scatter & gentle grazing Fresnel sheen
          vec3 _vd = normalize(cameraPosition - vWorldPos);
          float fres = pow(1.0 - max(0.0, dot(normalize(vWorldNorm), _vd)), 3.2);
          float sunWrap = max(0.0, dot(normalize(vWorldNorm), normalize(uSunDir)) * 0.5 + 0.5);
          diffuseColor.rgb += vec3(0.05, 0.08, 0.14) * fres * snowMask * sunWrap * 0.55;
          `
              : ''
          }

          if (uSparkle > 0.01) {
            float distFade = smoothstep(46.0, 6.0, distance(cameraPosition, vWorldPos));
            float fine = _sgNoise(vWorldPos.xz * 6.5);
            vec3 viewDir = normalize(cameraPosition - vWorldPos);
            float align = pow(max(0.0, dot(viewDir, normalize(uSunDir + vec3(0.0, 0.7, 0.0)))), 3.0);
            float sheen = smoothstep(0.76, 0.96, fine) * align * uSparkle * snowMask * distFade;
            diffuseColor.rgb += vec3(0.85, 0.93, 1.0) * sheen * 0.24;
          }
          `
        );
    };
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = gfx.shadowMapSize > 0;
  return { mesh, uniforms };
}

function buildCabin(
  tier: GraphicsSettings['materialTier'],
  tex: ProceduralTextureSet,
  w: number,
  h: number,
  d: number,
  windowMats: THREE.MeshBasicMaterial[],
  castShadow: boolean
): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeEnvMat(tier, { color: 0x9c7858, map: tex.woodAlbedo, roughness: 0.92, envMapIntensity: 0.08 });
  const roofMat = makeEnvMat(tier, { color: 0x5c6675, map: tex.metalAlbedo, roughness: 0.75, metalness: 0.16, envMapIntensity: 0.14 });
  const stoneMat = makeEnvMat(tier, { color: 0x4b5563, roughness: 0.96, envMapIntensity: 0.04 });
  const snowMat = makeEnvMat(tier, { color: 0xc2d0e0, roughness: 0.95, envMapIntensity: 0.06 });

  // Deep stone foundation skirt buried into slopes so cabins NEVER float
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 4.6, d + 0.36), stoneMat);
  foundation.position.y = -2.22;
  foundation.receiveShadow = castShadow;
  g.add(foundation);

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
  body.position.y = h * 0.5 - 0.04;
  body.castShadow = castShadow;
  body.receiveShadow = castShadow;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, h * 0.55, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = h + h * 0.24;
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roof.castShadow = castShadow;
  g.add(roof);

  const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.8, h * 0.4, 4), snowMat);
  roofSnow.rotation.y = Math.PI / 4;
  roofSnow.position.y = h + h * 0.32;
  roofSnow.scale.set((w / Math.max(w, d)) * 0.96, 1, (d / Math.max(w, d)) * 0.96);
  g.add(roofSnow);

  const winMat = new THREE.MeshBasicMaterial({ color: 0xffd27f });
  windowMats.push(winMat);
  const winGeo = new THREE.PlaneGeometry(Math.min(1.1, w * 0.24), Math.min(0.9, h * 0.28));
  for (const sx of [-1, 1]) {
    const wf = new THREE.Mesh(winGeo, winMat);
    wf.position.set(sx * w * 0.26, h * 0.52, d * 0.5 + 0.03);
    g.add(wf);
    const wb = wf.clone();
    wb.position.z = -d * 0.5 - 0.03;
    wb.rotation.y = Math.PI;
    g.add(wb);
  }

  return g;
}

export function buildEnvironment(
  world: TaigaWorldData,
  tex: ProceduralTextureSet,
  gfx: GraphicsSettings
): EnvironmentBundle {
  world.setActiveForestDensity(gfx.forestDensity);
  const group = new THREE.Group();
  const outpostLights: THREE.PointLight[] = [];
  const campfireLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];
  const emberMats: Array<{ mat: THREE.MeshBasicMaterial; phase: number }> = [];
  const windowMats: THREE.MeshBasicMaterial[] = [];
  const beaconMeshes: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const castShadows = gfx.shadowMapSize > 0;
  const uTime = { value: 0 };
  const uWindStrength = { value: 0.55 };
  const hazardMats: THREE.MeshBasicMaterial[] = [];

  // Smoke particle sources (cabin chimneys, wrecks, campfires)
  interface SmokePlume {
    points: THREE.Points;
    origin: THREE.Vector3;
    baseOffsets: Float32Array;
    phases: Float32Array;
    height: number;
    spread: number;
    speed: number;
  }
  const smokePlumes: SmokePlume[] = [];
  const addSmokePlume = (
    ox: number,
    oy: number,
    oz: number,
    height: number,
    countP: number,
    colorHex: number,
    size: number,
    spread = 1.4,
    speed = 0.22
  ) => {
    const posArr = new Float32Array(countP * 3);
    const baseOffsets = new Float32Array(countP);
    const phases = new Float32Array(countP);
    for (let i = 0; i < countP; i++) {
      baseOffsets[i] = i / countP;
      phases[i] = Math.random() * Math.PI * 2;
      posArr[i * 3] = ox;
      posArr[i * 3 + 1] = oy + (i / countP) * height;
      posArr[i * 3 + 2] = oz;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const m = new THREE.PointsMaterial({
      map: tex.puff,
      color: colorHex,
      size,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    group.add(pts);
    disposables.push(g, m);
    smokePlumes.push({
      points: pts,
      origin: new THREE.Vector3(ox, oy, oz),
      baseOffsets,
      phases,
      height,
      spread,
      speed,
    });
  };

  // 1. Expanded Procedural Sky Dome (7 moods: clouds, stars, vivid emerald/violet aurora!)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#1c3556') },
    uHorizonColor: { value: new THREE.Color('#d29a77') },
    uSunColor: { value: new THREE.Color('#ffdca3') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.24, -0.85).normalize() },
    uTime: { value: 0 },
    uNightFactor: { value: 0 },
    uAuroraIntensity: { value: 0.3 },
    uCloudDensity: { value: 0.4 },
  };
  const skyGeo = new THREE.SphereGeometry(960, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uNightFactor;
      uniform float uAuroraIntensity;
      uniform float uCloudDensity;
      varying vec3 vDir;

      float sHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float sNoise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(sHash(i), sHash(i+vec2(1.,0.)), f.x), mix(sHash(i+vec2(0.,1.)), sHash(i+vec2(1.,1.)), f.x), f.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.54));

        // Layered winter cloud deck (wisps on clear/sunset, heavy storm sheet on overcast!)
        if (d.y > 0.02 && uCloudDensity > 0.01) {
          vec2 cUv = d.xz / (d.y + 0.16) * 1.45 + vec2(uTime * 0.008, uTime * 0.004);
          float cl = sNoise(cUv) * 0.58 + sNoise(cUv * 2.4 + 4.1) * 0.42;
          float thresh = mix(0.56, 0.24, clamp(uCloudDensity, 0.0, 1.0));
          float cloudMask = smoothstep(thresh, thresh + 0.34, cl) * smoothstep(0.02, 0.22, d.y) * uCloudDensity;
          vec3 cloudCol = mix(uHorizonColor * 1.08, uSunColor * 0.88, 0.28) * mix(1.0, 0.55, uNightFactor);
          col = mix(col, cloudCol, min(0.86, cloudMask * 0.72));
        }

        // Crisp starfield at dusk / blue hour / night / aurora
        if (uNightFactor > 0.05 && d.y > 0.05) {
          vec2 starUv = d.xz / (d.y + 0.25) * 185.0;
          vec2 cell = floor(starUv);
          vec2 fUv = fract(starUv) - 0.5;
          float sh = sHash(cell);
          float starDot = smoothstep(0.18, 0.02, length(fUv)) * step(0.9935, sh);
          float twinkle = 0.7 + 0.3 * sin(uTime * 2.6 + sh * 42.0);
          float cloudBlock = 1.0 - min(0.85, uCloudDensity * 0.85);
          col += vec3(0.88, 0.94, 1.0) * starDot * twinkle * uNightFactor * cloudBlock * smoothstep(0.05, 0.34, d.y) * 1.35;
        }

        // Northern Lights (subtle on night, vivid emerald + violet-magenta curtains in 'aurora' mood!)
        if (uAuroraIntensity > 0.02 && d.y > 0.08) {
          float waveA = sin(d.x * 4.8 + uTime * 0.22) * 0.14 + cos(d.z * 3.4 - uTime * 0.16) * 0.09;
          float waveB = cos(d.x * 6.5 - uTime * 0.19) * 0.1 + sin(d.z * 4.9 + uTime * 0.12) * 0.08;
          float bandA = exp(-pow((d.y - 0.36 - waveA) * 6.8, 2.0));
          float bandB = exp(-pow((d.y - 0.5 - waveB) * 8.2, 2.0));
          float curtains = 0.38 + 0.62 * sNoise(vec2(d.x * 9.5 + uTime * 0.12, d.z * 6.2 - uTime * 0.05));
          vec3 greenTeal = mix(vec3(0.06, 0.88, 0.54), vec3(0.1, 0.66, 0.82), smoothstep(0.24, 0.56, d.y));
          vec3 magenta = vec3(0.62, 0.2, 0.78);
          vec3 auroraCol = greenTeal * bandA + mix(greenTeal, magenta, 0.68) * bandB * 0.7;
          col += auroraCol * curtains * uAuroraIntensity * smoothstep(0.08, 0.24, d.y);
        }

        float sunAmt = max(0.0, dot(d, normalize(uSunDir)));
        float sunMask = 1.0 - min(0.75, uCloudDensity * 0.7);
        col += uSunColor * (pow(sunAmt, 8.0) * 0.32 + pow(sunAmt, 96.0) * 0.88) * sunMask;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.renderOrder = -10;
  skyMesh.frustumCulled = false;
  group.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  const dummyTrackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  dummyTrackTex.needsUpdate = true;
  disposables.push(dummyTrackTex);

  // 2. Terrain mesh
  const terrain = buildTerrainMesh(world, tex, gfx, dummyTrackTex);
  group.add(terrain.mesh);
  disposables.push(terrain.mesh.geometry, terrain.mesh.material as THREE.Material);

  // 3. Frozen Lake & Secondary River Ford Ice Sheets
  const lakeMat = makeEnvMat(gfx.materialTier, {
    color: 0x99bdd6,
    map: tex.iceAlbedo,
    normalMap: gfx.materialTier === 'lambert' ? undefined : tex.iceNormal,
    roughness: 0.18,
    metalness: 0.12,
    envMapIntensity: 0.28,
  });
  disposables.push(lakeMat);

  const lakeGeo = new THREE.CircleGeometry(1, 36);
  lakeGeo.rotateX(-Math.PI / 2);
  lakeGeo.scale(LAKE_RX * 0.96, 1, LAKE_RZ * 0.96);
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(LAKE_CENTER_X, LAKE_LEVEL + 0.03, LAKE_CENTER_Z);
  lakeMesh.receiveShadow = castShadows;
  group.add(lakeMesh);
  disposables.push(lakeGeo);

  const pondGeo = new THREE.CircleGeometry(1, 32);
  pondGeo.rotateX(-Math.PI / 2);
  pondGeo.scale(POND_RX * 0.96, 1, POND_RZ * 0.96);
  const pondMesh = new THREE.Mesh(pondGeo, lakeMat);
  pondMesh.position.set(POND_CENTER_X, POND_LEVEL + 0.03, POND_CENTER_Z);
  pondMesh.receiveShadow = castShadows;
  group.add(pondMesh);
  disposables.push(pondGeo);

  // 4. OPTIMIZED 3×3 SPATIAL-CHUNK FOREST WITH LOD0 (detailed) / LOD1 (cheap cone proxy) / CULLED!
  const visibleTrees = world.trees.filter(
    (t) => t.tierPriority <= world.treeDensityLimit
  );

  const spruceTrunkMat = makeEnvMat(gfx.materialTier, {
    color: 0x4b382a,
    map: tex.barkAlbedo,
    roughness: 0.96,
    envMapIntensity: 0.04,
  });
  const pineBarkMat = makeEnvMat(gfx.materialTier, {
    color: 0x76472c,
    map: tex.barkAlbedo,
    roughness: 0.94,
    envMapIntensity: 0.04,
  });
  const birchBarkMat = makeEnvMat(gfx.materialTier, {
    color: 0xd8dde3,
    roughness: 0.86,
    envMapIntensity: 0.08,
  });
  const foliageMat = makeEnvMat(gfx.materialTier, {
    color: 0xffffff,
    roughness: 0.96,
    envMapIntensity: 0.04,
  });
  const treeSnowMat = makeEnvMat(gfx.materialTier, {
    color: 0xb6c5d6,
    roughness: 0.98,
    envMapIntensity: 0.04,
  });
  const birchTwigMat = makeEnvMat(gfx.materialTier, {
    color: 0x87929e,
    roughness: 0.92,
    envMapIntensity: 0.06,
  });
  const lodProxyMat = makeEnvMat('lambert', {
    color: 0xffffff,
  });

  const attachWindSway = (mat: THREE.Material) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.uniforms.uWindStrength = uWindStrength;
      shader.vertexShader =
        `uniform float uTime;\nuniform float uWindStrength;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float _wh = max(0.0, transformed.y - 1.8);
          float _phase = uTime * (1.15 + uWindStrength * 0.65);
          #ifdef USE_INSTANCING
            _phase += instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
          #endif
          float _sway = _wh * _wh * 0.0085 * uWindStrength;
          transformed.x += sin(_phase) * _sway;
          transformed.z += cos(_phase * 0.83) * _sway * 0.55;
          `
        );
    };
  };
  if (gfx.preset !== 'ultra-low') {
    attachWindSway(foliageMat);
    attachWindSway(treeSnowMat);
    attachWindSway(birchTwigMat);
  }
  disposables.push(
    spruceTrunkMat,
    pineBarkMat,
    birchBarkMat,
    foliageMat,
    treeSnowMat,
    birchTwigMat,
    lodProxyMat
  );

  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();

  // Shared merged tree geometries across all 9 spatial chunks!
  const spruceTrunkGeo = new THREE.CylinderGeometry(0.14, 0.34, 5.2, 6).translate(0, 2.5, 0);
  const spruceFolGeo = safeMerge([
    new THREE.ConeGeometry(2.55, 2.9, 7).translate(0, 3.1, 0),
    new THREE.ConeGeometry(2.15, 2.8, 7).translate(0, 4.6, 0),
    new THREE.ConeGeometry(1.7, 2.7, 6).translate(0, 6.1, 0),
    new THREE.ConeGeometry(1.22, 2.5, 6).translate(0, 7.6, 0),
    new THREE.ConeGeometry(0.72, 2.3, 5).translate(0, 9.0, 0),
  ]);
  const spruceSnowGeo = safeMerge([
    new THREE.ConeGeometry(1.9, 0.85, 7).translate(0, 4.05, 0),
    new THREE.ConeGeometry(1.45, 0.82, 6).translate(0, 5.6, 0),
    new THREE.ConeGeometry(1.02, 0.78, 6).translate(0, 7.1, 0),
    new THREE.ConeGeometry(0.62, 0.72, 5).translate(0, 8.6, 0),
  ]);
  const pineTrunkGeo = safeMerge([
    new THREE.CylinderGeometry(0.16, 0.34, 8.6, 6).translate(0, 4.2, 0),
    new THREE.CylinderGeometry(0.08, 0.13, 2.2, 5).rotateZ(0.85).translate(0.9, 6.7, 0.1),
    new THREE.CylinderGeometry(0.07, 0.12, 1.9, 5).rotateZ(-0.78).translate(-0.85, 7.2, -0.2),
  ]);
  const pineFolGeo = safeMerge([
    new THREE.DodecahedronGeometry(2.15, 0).scale(1.25, 0.52, 1.15).translate(0, 8.3, 0),
    new THREE.DodecahedronGeometry(1.45, 0).scale(1.2, 0.5, 1.1).translate(1.45, 7.45, 0.25),
    new THREE.DodecahedronGeometry(1.3, 0).scale(1.15, 0.48, 1.05).translate(-1.35, 7.9, -0.3),
    new THREE.DodecahedronGeometry(1.35, 0).scale(1.1, 0.55, 1.1).translate(0.15, 9.25, 0.1),
  ]);
  const pineSnowGeo = safeMerge([
    new THREE.DodecahedronGeometry(1.8, 0).scale(1.18, 0.24, 1.08).translate(0, 8.85, 0),
    new THREE.DodecahedronGeometry(1.15, 0).scale(1.12, 0.22, 1.0).translate(1.45, 7.92, 0.25),
    new THREE.DodecahedronGeometry(1.05, 0).scale(1.08, 0.22, 0.96).translate(-1.35, 8.32, -0.3),
  ]);
  const birchTrunkGeo = safeMerge([
    new THREE.CylinderGeometry(0.11, 0.22, 7.2, 6).translate(0, 3.5, 0),
    new THREE.CylinderGeometry(0.06, 0.1, 2.2, 5).rotateZ(0.38).translate(0.45, 5.9, 0.08),
    new THREE.CylinderGeometry(0.055, 0.095, 2.0, 5).rotateZ(-0.4).translate(-0.42, 5.7, -0.1),
  ]);
  const birchBranchGeo = safeMerge([
    new THREE.DodecahedronGeometry(1.55, 0).scale(1.08, 0.85, 1.0).translate(0, 7.45, 0),
    new THREE.DodecahedronGeometry(1.18, 0).scale(1.05, 0.82, 1.0).translate(0.95, 6.75, 0.28),
    new THREE.DodecahedronGeometry(1.12, 0).scale(1.0, 0.8, 0.98).translate(-0.88, 6.65, -0.22),
    new THREE.DodecahedronGeometry(1.02, 0).scale(0.95, 0.88, 0.95).translate(0.12, 8.35, 0.1),
  ]);
  const lodConeGeo = new THREE.ConeGeometry(2.35, 8.8, 4).translate(0, 5.0, 0);
  disposables.push(
    spruceTrunkGeo,
    spruceFolGeo,
    spruceSnowGeo,
    pineTrunkGeo,
    pineFolGeo,
    pineSnowGeo,
    birchTrunkGeo,
    birchBranchGeo,
    lodConeGeo
  );

  interface ForestChunk {
    cx: number;
    cz: number;
    lod0: THREE.Group;
    lod1: THREE.Group;
  }
  const forestChunks: ForestChunk[] = [];
  const snowCapMeshes: THREE.Object3D[] = [];
  const gridN = 3;
  const chunkSize = WORLD_SIZE / gridN;
  const buckets: typeof visibleTrees[] = Array.from({ length: gridN * gridN }, () => []);
  for (let i = 0; i < visibleTrees.length; i++) {
    const t = visibleTrees[i];
    const gx = Math.max(0, Math.min(gridN - 1, Math.floor((t.x + WORLD_HALF) / chunkSize)));
    const gz = Math.max(0, Math.min(gridN - 1, Math.floor((t.z + WORLD_HALF) / chunkSize)));
    buckets[gz * gridN + gx].push(t);
  }

  for (let gz = 0; gz < gridN; gz++) {
    for (let gx = 0; gx < gridN; gx++) {
      const list = buckets[gz * gridN + gx];
      if (list.length === 0) continue;

      const lod0 = new THREE.Group();
      const lod1 = new THREE.Group();
      group.add(lod0, lod1);

      const sp = list.filter((t) => t.archetype === 0);
      const pn = list.filter((t) => t.archetype === 1);
      const br = list.filter((t) => t.archetype === 2);

      const addIM = (parent: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, n: number, cs: boolean) => {
        const im = new THREE.InstancedMesh(g, m, n);
        im.castShadow = cs;
        im.receiveShadow = cs;
        im.frustumCulled = true;
        parent.add(im);
        return im;
      };

      if (sp.length > 0) {
        const imTr = addIM(lod0, spruceTrunkGeo, spruceTrunkMat, sp.length, castShadows && gfx.shadowMapSize >= 1024);
        const imFo = addIM(lod0, spruceFolGeo, foliageMat, sp.length, castShadows);
        const imSn = addIM(lod0, spruceSnowGeo, treeSnowMat, sp.length, false);
        snowCapMeshes.push(imSn);
        for (let i = 0; i < sp.length; i++) {
          const t = sp[i];
          pos.set(t.x, t.y - 0.18, t.z);
          quat.setFromAxisAngle(up, t.rotY);
          scl.set(t.scale, t.scale, t.scale);
          mat4.compose(pos, quat, scl);
          imTr.setMatrixAt(i, mat4);
          imFo.setMatrixAt(i, mat4);
          imSn.setMatrixAt(i, mat4);
          col.setRGB(0.08 * t.tint, 0.21 * t.tint, 0.13 * t.tint);
          imFo.setColorAt(i, col);
        }
        [imTr, imFo, imSn].forEach((im) => {
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          im.computeBoundingSphere();
        });
      }

      if (pn.length > 0) {
        const imTr = addIM(lod0, pineTrunkGeo, pineBarkMat, pn.length, castShadows && gfx.shadowMapSize >= 1024);
        const imFo = addIM(lod0, pineFolGeo, foliageMat, pn.length, castShadows);
        const imSn = addIM(lod0, pineSnowGeo, treeSnowMat, pn.length, false);
        snowCapMeshes.push(imSn);
        for (let i = 0; i < pn.length; i++) {
          const t = pn[i];
          pos.set(t.x, t.y - 0.18, t.z);
          quat.setFromAxisAngle(up, t.rotY);
          scl.set(t.scale * 1.04, t.scale * 1.08, t.scale * 1.04);
          mat4.compose(pos, quat, scl);
          imTr.setMatrixAt(i, mat4);
          imFo.setMatrixAt(i, mat4);
          imSn.setMatrixAt(i, mat4);
          col.setRGB(0.13 * t.tint, 0.24 * t.tint, 0.12 * t.tint);
          imFo.setColorAt(i, col);
        }
        [imTr, imFo, imSn].forEach((im) => {
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          im.computeBoundingSphere();
        });
      }

      if (br.length > 0) {
        const imTr = addIM(lod0, birchTrunkGeo, birchBarkMat, br.length, castShadows && gfx.shadowMapSize >= 1024);
        const imBr = addIM(lod0, birchBranchGeo, birchTwigMat, br.length, false);
        for (let i = 0; i < br.length; i++) {
          const t = br[i];
          pos.set(t.x, t.y - 0.15, t.z);
          quat.setFromAxisAngle(up, t.rotY);
          scl.set(t.scale * 0.92, t.scale * 1.12, t.scale * 0.92);
          mat4.compose(pos, quat, scl);
          imTr.setMatrixAt(i, mat4);
          imBr.setMatrixAt(i, mat4);
          col.setRGB(0.68 * t.tint, 0.74 * t.tint, 0.8 * t.tint);
          imBr.setColorAt(i, col);
        }
        [imTr, imBr].forEach((im) => {
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          im.computeBoundingSphere();
        });
      }

      // LOD1 ultra-cheap 4-sided cone proxy for distant horizon forests!
      const imLod = addIM(lod1, lodConeGeo, lodProxyMat, list.length, false);
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        pos.set(t.x, t.y - 0.18, t.z);
        quat.setFromAxisAngle(up, t.rotY);
        scl.set(t.scale * 0.95, t.scale * (t.archetype === 1 ? 1.15 : 1.0), t.scale * 0.95);
        mat4.compose(pos, quat, scl);
        imLod.setMatrixAt(i, mat4);
        if (t.archetype === 2) col.setRGB(0.55 * t.tint, 0.58 * t.tint, 0.62 * t.tint);
        else col.setRGB(0.1 * t.tint, 0.22 * t.tint, 0.12 * t.tint);
        imLod.setColorAt(i, col);
      }
      imLod.instanceMatrix.needsUpdate = true;
      if (imLod.instanceColor) imLod.instanceColor.needsUpdate = true;
      imLod.computeBoundingSphere();
      lod1.visible = false;

      forestChunks.push({
        cx: -WORLD_HALF + (gx + 0.5) * chunkSize,
        cz: -WORLD_HALF + (gz + 0.5) * chunkSize,
        lod0,
        lod1,
      });
    }
  }

  const makeForestIM = (
    g: THREE.BufferGeometry,
    m: THREE.Material,
    n: number,
    cs: boolean
  ) => {
    const im = new THREE.InstancedMesh(g, m, n);
    im.castShadow = cs;
    im.receiveShadow = cs;
    im.frustumCulled = true;
    group.add(im);
    disposables.push(g);
    return im;
  };

  // --- Understory Snow-Laden Shrubs / Bushes along roads & forest edges ---
  const visBushes = world.bushes.filter(
    (b) => b.tierPriority <= Math.min(1, gfx.forestDensity * 0.95)
  );
  if (visBushes.length > 0 && gfx.preset !== 'ultra-low') {
    const bushGeo = safeMerge([
      new THREE.DodecahedronGeometry(0.68, 0).scale(1.15, 0.72, 1.05).translate(0, 0.36, 0),
      new THREE.DodecahedronGeometry(0.46, 0).scale(1.1, 0.68, 1.0).translate(0.46, 0.28, 0.24),
      new THREE.DodecahedronGeometry(0.42, 0).scale(1.05, 0.66, 1.0).translate(-0.42, 0.24, -0.22),
    ]);
    const bushSnowGeo = safeMerge([
      new THREE.DodecahedronGeometry(0.56, 0).scale(1.12, 0.28, 1.02).translate(0, 0.68, 0),
      new THREE.DodecahedronGeometry(0.36, 0).scale(1.06, 0.24, 0.96).translate(0.46, 0.54, 0.24),
    ]);
    const imBush = makeForestIM(bushGeo, foliageMat, visBushes.length, false);
    const imBushSnow = makeForestIM(bushSnowGeo, treeSnowMat, visBushes.length, false);
    for (let i = 0; i < visBushes.length; i++) {
      const b = visBushes[i];
      pos.set(b.x, b.y - 0.08, b.z);
      quat.setFromAxisAngle(up, b.rotY);
      scl.setScalar(b.scale);
      mat4.compose(pos, quat, scl);
      imBush.setMatrixAt(i, mat4);
      imBushSnow.setMatrixAt(i, mat4);
      col.setRGB(0.14 * b.tint, 0.22 * b.tint, 0.14 * b.tint);
      imBush.setColorAt(i, col);
    }
    imBush.instanceMatrix.needsUpdate = true;
    if (imBush.instanceColor) imBush.instanceColor.needsUpdate = true;
    imBush.computeBoundingSphere();
    imBushSnow.instanceMatrix.needsUpdate = true;
    imBushSnow.computeBoundingSphere();
  }

  // 5. Instanced Snow-capped Boulders
  const visRocks = world.rocks.filter((r) => r.tierPriority <= world.rockDensityLimit);
  if (visRocks.length > 0) {
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = makeEnvMat(gfx.materialTier, { color: 0x677280, roughness: 0.94 });
    const imRocks = new THREE.InstancedMesh(rockGeo, rockMat, visRocks.length);
    imRocks.castShadow = castShadows && gfx.shadowMapSize >= 1024;
    imRocks.receiveShadow = castShadows;
    imRocks.frustumCulled = true;
    const imRockSnow = new THREE.InstancedMesh(rockGeo, treeSnowMat, visRocks.length);
    imRockSnow.frustumCulled = true;
    for (let i = 0; i < visRocks.length; i++) {
      const r = visRocks[i];
      pos.set(r.x, r.y + r.sy * 0.45, r.z);
      quat.setFromEuler(new THREE.Euler(r.rotX, r.rotY, 0));
      scl.set(r.sx, r.sy, r.sz);
      mat4.compose(pos, quat, scl);
      imRocks.setMatrixAt(i, mat4);
      col.setScalar(0.8 * r.tint);
      imRocks.setColorAt(i, col);

      pos.y += r.sy * 0.34;
      scl.set(r.sx * 0.86, r.sy * 0.42, r.sz * 0.86);
      mat4.compose(pos, quat, scl);
      imRockSnow.setMatrixAt(i, mat4);
    }
    imRocks.instanceMatrix.needsUpdate = true;
    if (imRocks.instanceColor) imRocks.instanceColor.needsUpdate = true;
    imRocks.computeBoundingSphere();
    imRockSnow.instanceMatrix.needsUpdate = true;
    imRockSnow.computeBoundingSphere();
    group.add(imRocks, imRockSnow);
    disposables.push(rockGeo, rockMat);
  }

  // 6. Road wooden reflector posts
  if (world.roadPosts.length > 0) {
    const postGeo = new THREE.BoxGeometry(0.11, 1.05, 0.11);
    postGeo.translate(0, 0.52, 0);
    const postMat = makeEnvMat(gfx.materialTier, { color: 0x69513c, roughness: 0.9 });
    const refGeo = new THREE.BoxGeometry(0.125, 0.14, 0.125);
    refGeo.translate(0, 0.92, 0);
    const refMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const imPosts = new THREE.InstancedMesh(postGeo, postMat, world.roadPosts.length);
    const imRefs = new THREE.InstancedMesh(refGeo, refMat, world.roadPosts.length);
    imPosts.frustumCulled = true;
    imRefs.frustumCulled = true;
    for (let i = 0; i < world.roadPosts.length; i++) {
      const p = world.roadPosts[i];
      pos.set(p.x, p.y - 0.1, p.z);
      quat.setFromAxisAngle(up, p.rotY);
      scl.set(1, 1, 1);
      mat4.compose(pos, quat, scl);
      imPosts.setMatrixAt(i, mat4);
      imRefs.setMatrixAt(i, mat4);
    }
    imPosts.instanceMatrix.needsUpdate = true;
    imPosts.computeBoundingSphere();
    imRefs.instanceMatrix.needsUpdate = true;
    imRefs.computeBoundingSphere();
    group.add(imPosts, imRefs);
    disposables.push(postGeo, postMat, refGeo, refMat);
  }

  // 7. Fallen logs
  if (world.logs.length > 0 && gfx.preset !== 'ultra-low') {
    const logGeo = new THREE.CylinderGeometry(0.22, 0.28, 1, 7);
    logGeo.rotateZ(Math.PI / 2);
    const logMat = makeEnvMat(gfx.materialTier, { color: 0x5c4230, map: tex.barkAlbedo, roughness: 0.96 });
    const imLogs = new THREE.InstancedMesh(logGeo, logMat, world.logs.length);
    imLogs.frustumCulled = true;
    for (let i = 0; i < world.logs.length; i++) {
      const l = world.logs[i];
      pos.set(l.x, l.y, l.z);
      quat.setFromAxisAngle(up, l.rotY);
      scl.set(l.length, 1, 1);
      mat4.compose(pos, quat, scl);
      imLogs.setMatrixAt(i, mat4);
    }
    imLogs.instanceMatrix.needsUpdate = true;
    imLogs.computeBoundingSphere();
    group.add(imLogs);
    disposables.push(logGeo, logMat);
  }

  // 8. Sawmill Main Base at (0, 0)
  const sawmillGroup = new THREE.Group();
  const shedY = world.sampleHeight(-18, -14);
  const shed = buildCabin(gfx.materialTier, tex, 9.5, 4.2, 7.5, windowMats, castShadows);
  shed.position.set(-18, shedY, -14);
  shed.rotation.y = 0.22;
  sawmillGroup.add(shed);
  if (gfx.preset !== 'ultra-low') {
    addSmokePlume(-16.5, shedY + 6.4, -13.2, 13, 14, 0xd8dee6, 3.6, 2.2, 0.16);
  }

  const canopyGroup = new THREE.Group();
  const cgY = world.sampleHeight(18, -12);
  canopyGroup.position.set(18, cgY, -12);
  canopyGroup.rotation.y = -0.35;
  const timberMat = makeEnvMat(gfx.materialTier, { color: 0x6b4e37, map: tex.woodAlbedo, roughness: 0.9 });
  const roofMetal = makeEnvMat(gfx.materialTier, { color: 0x4b5563, map: tex.metalAlbedo, roughness: 0.6 });
  for (const sx of [-3.4, 3.4]) {
    for (const sz of [-2.8, 2.8]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.32), timberMat);
      pillar.position.set(sx, 1.9, sz);
      pillar.castShadow = castShadows;
      canopyGroup.add(pillar);
    }
  }
  const cRoof = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.28, 6.8), roofMetal);
  cRoof.position.y = 3.9;
  cRoof.castShadow = castShadows;
  canopyGroup.add(cRoof);
  const cSnow = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.22, 6.9), treeSnowMat);
  cSnow.position.y = 4.12;
  canopyGroup.add(cSnow);
  sawmillGroup.add(canopyGroup);

  const fuelIsland = new THREE.Group();
  fuelIsland.position.set(-13, world.sampleHeight(-13, 14), 14);
  const pumpBase = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.22, 1.8),
    makeEnvMat(gfx.materialTier, { color: 0x475569, roughness: 0.9 })
  );
  pumpBase.position.y = 0.11;
  fuelIsland.add(pumpBase);
  const pump = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 1.85, 0.56),
    makeEnvMat(gfx.materialTier, { color: 0xc2410c, roughness: 0.45 })
  );
  pump.position.y = 1.05;
  pump.castShadow = castShadows;
  fuelIsland.add(pump);
  const pumpLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.22, 0.6),
    new THREE.MeshBasicMaterial({ color: 0xfde68a })
  );
  pumpLamp.position.y = 2.08;
  fuelIsland.add(pumpLamp);
  sawmillGroup.add(fuelIsland);

  const stackGroup = new THREE.Group();
  stackGroup.position.set(21, world.sampleHeight(21, 11), 11);
  stackGroup.rotation.y = 0.4;
  const sLogGeo = new THREE.CylinderGeometry(0.32, 0.34, 6.5, 8);
  sLogGeo.rotateZ(Math.PI / 2);
  const sLogMat = makeEnvMat(gfx.materialTier, { color: 0x7c5c40, map: tex.barkAlbedo, roughness: 0.95 });
  for (let row = 0; row < 3; row++) {
    for (let colI = 0; colI < 4 - row; colI++) {
      const m = new THREE.Mesh(sLogGeo, sLogMat);
      m.position.set(0, 0.32 + row * 0.56, (colI - (3 - row) * 0.5) * 0.7);
      m.castShadow = castShadows;
      stackGroup.add(m);
    }
  }
  sawmillGroup.add(stackGroup);

  const lampPost = new THREE.Group();
  lampPost.position.set(-7, world.sampleHeight(-7, -8), -8);
  const lpPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.2, 8), roofMetal);
  lpPole.position.y = 3.6;
  lampPost.add(lpPole);
  const lpBulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.22, 0.35),
    new THREE.MeshBasicMaterial({ color: 0xffd27f })
  );
  lpBulb.position.set(0.6, 7.1, 0);
  lampPost.add(lpBulb);
  sawmillGroup.add(lampPost);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 4.9, 32),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.set(0, world.sampleHeight(0, 0) + 0.08, 0);
  sawmillGroup.add(baseRing);

  group.add(sawmillGroup);

  // 8b. Rock-Solid Grounded Wooden Bridge with Deep Piers & Stone Bank Abutments!
  const bridgeGrp = new THREE.Group();
  bridgeGrp.position.set(BRIDGE_INFO.x, BRIDGE_INFO.deckY, BRIDGE_INFO.z);
  bridgeGrp.rotation.y = BRIDGE_INFO.rotY;
  const plankMat = makeEnvMat(gfx.materialTier, {
    color: 0x6c4f38,
    map: tex.woodAlbedo,
    roughness: 0.94,
    envMapIntensity: 0.06,
  });
  const abutmentMat = makeEnvMat(gfx.materialTier, {
    color: 0x515966,
    roughness: 0.96,
    envMapIntensity: 0.04,
  });
  disposables.push(plankMat, abutmentMat);

  const deckCount = 16;
  for (let i = 0; i < deckCount; i++) {
    const pz = -BRIDGE_INFO.length * 0.48 + (i / (deckCount - 1)) * (BRIDGE_INFO.length * 0.96);
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(BRIDGE_INFO.width, 0.24, BRIDGE_INFO.length / deckCount - 0.1),
      plankMat
    );
    plank.position.set(0, -0.11, pz);
    plank.receiveShadow = castShadows;
    bridgeGrp.add(plank);
  }
  // Longitudinal steel/timber stringer beams underneath planks
  for (const sx of [-BRIDGE_INFO.width * 0.34, 0, BRIDGE_INFO.width * 0.34]) {
    const stringer = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.42, BRIDGE_INFO.length + 1.2),
      plankMat
    );
    stringer.position.set(sx, -0.4, 0);
    bridgeGrp.add(stringer);
  }
  // Side curbs, railings, deep vertical piers (-6.5m below deck into creek bed!)
  const pierPositions = [
    -BRIDGE_INFO.length * 0.42,
    -BRIDGE_INFO.length * 0.14,
    BRIDGE_INFO.length * 0.14,
    BRIDGE_INFO.length * 0.42,
  ];
  for (const pz of pierPositions) {
    // Horizontal bent cap tying piers together
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(BRIDGE_INFO.width + 0.35, 0.32, 0.36),
      plankMat
    );
    cap.position.set(0, -0.62, pz);
    bridgeGrp.add(cap);
  }
  for (const sx of [-1, 1]) {
    const railBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.22, BRIDGE_INFO.length + 0.6),
      plankMat
    );
    railBeam.position.set(sx * (BRIDGE_INFO.width * 0.49), 0.85, 0);
    bridgeGrp.add(railBeam);

    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.18, BRIDGE_INFO.length + 0.4),
      plankMat
    );
    curb.position.set(sx * (BRIDGE_INFO.width * 0.47), 0.08, 0);
    bridgeGrp.add(curb);

    for (const pz of pierPositions) {
      // Deep timber pile extending from railing top (+0.98) down to -6.4m deep underground!
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7.4, 0.3), plankMat);
      post.position.set(sx * (BRIDGE_INFO.width * 0.49), -2.72, pz);
      post.castShadow = castShadows;
      bridgeGrp.add(post);
    }
  }
  // Massive stone bank abutments locking both ends solidly into graded embankments!
  for (const endSign of [-1, 1]) {
    const abut = new THREE.Mesh(
      new THREE.BoxGeometry(BRIDGE_INFO.width + 1.4, 5.4, 2.2),
      abutmentMat
    );
    abut.position.set(0, -2.75, endSign * (BRIDGE_INFO.length * 0.5 - 0.15));
    abut.receiveShadow = castShadows;
    bridgeGrp.add(abut);
  }
  group.add(bridgeGrp);

  // 8b2. Тестовый асфальтовый участок (300 м, прямой выезд от лесопилки с разметкой и столбиками каждые 50 м)
  {
    const asphaltLen = TEST_ASPHALT_STRIP.endZ - TEST_ASPHALT_STRIP.startZ;
    const asphaltCenterZ = (TEST_ASPHALT_STRIP.startZ + TEST_ASPHALT_STRIP.endZ) * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#2d333b';
      ctx.fillRect(0, 0, 256, 512);
      // Мелкая процедурная зернистость асфальта
      for (let i = 0; i < 4200; i++) {
        const px = (i * 73) % 256;
        const py = (i * 197 + ((i * 13) % 251)) % 512;
        const shade = 36 + ((i * 29) % 24);
        ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
        ctx.fillRect(px, py, 2, 2);
      }
      // Боковые сплошные линии
      ctx.fillStyle = '#d4dbe4';
      ctx.fillRect(10, 0, 6, 512);
      ctx.fillRect(240, 0, 6, 512);
      // Прерывистая осевая разметка
      ctx.fillStyle = '#e5e7eb';
      for (let y = 24; y < 512; y += 128) {
        ctx.fillRect(125, y, 6, 68);
      }
    }
    const asphaltTex = new THREE.CanvasTexture(canvas);
    asphaltTex.wrapS = THREE.ClampToEdgeWrapping;
    asphaltTex.wrapT = THREE.RepeatWrapping;
    asphaltTex.repeat.set(1, asphaltLen / 18);
    asphaltTex.colorSpace = THREE.SRGBColorSpace;
    asphaltTex.anisotropy = Math.min(8, gfx.anisotropy ?? 4);

    const asphaltGeo = new THREE.PlaneGeometry(TEST_ASPHALT_STRIP.width, asphaltLen, 1, 1);
    asphaltGeo.rotateX(-Math.PI / 2);
    const asphaltMat = makeEnvMat(gfx.materialTier, {
      color: 0xffffff,
      map: asphaltTex,
      roughness: 0.88,
      envMapIntensity: 0.08,
    });
    asphaltMat.polygonOffset = true;
    asphaltMat.polygonOffsetFactor = -2;
    asphaltMat.polygonOffsetUnits = -2;
    const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
    asphaltMesh.position.set(TEST_ASPHALT_STRIP.x, TEST_ASPHALT_STRIP.deckY + 0.045, asphaltCenterZ);
    asphaltMesh.receiveShadow = castShadows;
    group.add(asphaltMesh);
    disposables.push(asphaltTex, asphaltGeo, asphaltMat);

    // Столбики-отметки каждые 50 м по обочинам (визуальный ориентир для замера разгона и торможения)
    const postGeo = new THREE.BoxGeometry(0.16, 1.05, 0.16);
    const postMat = makeEnvMat(gfx.materialTier, { color: 0xe2e8f0, roughness: 0.85 });
    const bandGeo = new THREE.BoxGeometry(0.18, 0.16, 0.18);
    const bandMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (let z = TEST_ASPHALT_STRIP.startZ; z <= TEST_ASPHALT_STRIP.endZ; z += 50) {
      for (const side of [-1, 1]) {
        const px = TEST_ASPHALT_STRIP.x + side * (TEST_ASPHALT_STRIP.width * 0.5 + 0.95);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, TEST_ASPHALT_STRIP.deckY + 0.52, z);
        group.add(post);
        const band = new THREE.Mesh(bandGeo, bandMat);
        band.position.set(px, TEST_ASPHALT_STRIP.deckY + 0.86, z);
        group.add(band);
      }
    }
    disposables.push(postGeo, postMat, bandGeo, bandMat);
  }

  // 8c. Animal pawprint & hoofprint trails across snow
  if (world.animalTracks.length > 0 && gfx.preset !== 'ultra-low') {
    const pawGeo = new THREE.CircleGeometry(0.16, 6);
    pawGeo.rotateX(-Math.PI / 2);
    const pawMat = new THREE.MeshBasicMaterial({
      color: 0x3b4d63,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const imPaws = new THREE.InstancedMesh(pawGeo, pawMat, world.animalTracks.length);
    imPaws.frustumCulled = true;
    for (let i = 0; i < world.animalTracks.length; i++) {
      const tr = world.animalTracks[i];
      pos.set(tr.x, tr.y, tr.z);
      quat.setFromAxisAngle(up, tr.rotY);
      scl.set(0.9, 1, 1.25);
      mat4.compose(pos, quat, scl);
      imPaws.setMatrixAt(i, mat4);
    }
    imPaws.instanceMatrix.needsUpdate = true;
    imPaws.computeBoundingSphere();
    group.add(imPaws);
    disposables.push(pawGeo, pawMat);
  }

  // 8d. 8 Dynamic Roadside Event Props!
  const icePatchMat = new THREE.MeshStandardMaterial({
    color: 0x7cb5d9,
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const blackIceMat = new THREE.MeshStandardMaterial({
    color: 0x264866,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const branchMat = makeEnvMat(gfx.materialTier, { color: 0x4b3526, map: tex.barkAlbedo, roughness: 0.96 });
  const rustMat = makeEnvMat(gfx.materialTier, { color: 0x5c3626, roughness: 0.92, metalness: 0.25 });
  const wreckDarkMat = makeEnvMat(gfx.materialTier, { color: 0x1e2229, roughness: 0.88 });
  const signYellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const stoneMat = makeEnvMat(gfx.materialTier, { color: 0x475569, roughness: 0.96 });
  disposables.push(icePatchMat, blackIceMat, branchMat, rustMat, wreckDarkMat, signYellowMat, stoneMat);

  for (const ev of world.roadEvents) {
    const ey = world.sampleHeight(ev.x, ev.z);
    if (ev.kind === 'ice_patch') {
      const sheet = new THREE.Mesh(new THREE.CircleGeometry(ev.radius * 0.72, 16), icePatchMat);
      sheet.rotation.x = -Math.PI / 2;
      sheet.scale.set(1.15, 0.78, 1);
      sheet.position.set(ev.x, ey + 0.06, ev.z);
      group.add(sheet);
    } else if (ev.kind === 'frozen_puddle') {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(ev.radius * 0.62, 14), blackIceMat);
      puddle.rotation.x = -Math.PI / 2;
      puddle.scale.set(1.25, 0.72, 1);
      puddle.rotation.z = ev.rotY;
      puddle.position.set(ev.x, ey + 0.055, ev.z);
      group.add(puddle);
    } else if (ev.kind === 'branches') {
      const bGrp = new THREE.Group();
      bGrp.position.set(ev.x, ey + 0.06, ev.z);
      bGrp.rotation.y = ev.rotY;
      for (let b = 0; b < 6; b++) {
        const stick = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.09, 2.2 + (b % 3) * 0.9, 6),
          branchMat
        );
        stick.rotation.z = Math.PI / 2;
        stick.rotation.y = (b - 2.5) * 0.42;
        stick.position.set(((b % 3) - 1) * 1.1, 0.05, (b - 2.5) * 0.55);
        bGrp.add(stick);
      }
      group.add(bGrp);
    } else if (ev.kind === 'fallen_tree') {
      const ftGrp = new THREE.Group();
      ftGrp.position.set(ev.x, ey + 0.14, ev.z);
      ftGrp.rotation.y = ev.rotY + 1.05;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 6.2, 7), branchMat);
      trunk.rotation.z = Math.PI / 2;
      trunk.castShadow = castShadows;
      ftGrp.add(trunk);
      const snowStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.28), treeSnowMat);
      snowStrip.position.y = 0.2;
      ftGrp.add(snowStrip);
      group.add(ftGrp);
    } else if (ev.kind === 'campfire') {
      const cfGrp = new THREE.Group();
      cfGrp.position.set(ev.x, ey, ev.z);
      // Stone ring
      for (let s = 0; s < 8; s++) {
        const a = (s / 8) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
        st.position.set(Math.cos(a) * 0.72, 0.06, Math.sin(a) * 0.72);
        cfGrp.add(st);
      }
      // Crossed firewood logs
      for (let l = 0; l < 3; l++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.0, 6), branchMat);
        log.position.y = 0.14;
        log.rotation.set(0.4, (l * Math.PI) / 3, Math.PI / 2);
        cfGrp.add(log);
      }
      // Glowing ember flame core
      const emberMat = new THREE.MeshBasicMaterial({ color: 0xff7b24 });
      emberMats.push({ mat: emberMat, phase: ev.id * 1.7 });
      disposables.push(emberMat);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 6), emberMat);
      flame.position.y = 0.38;
      cfGrp.add(flame);
      group.add(cfGrp);

      if (gfx.preset !== 'ultra-low' && campfireLights.length < 10) {
        const cfLight = new THREE.PointLight(0xff8c3a, 24, 22, 1.6);
        cfLight.position.set(ev.x, ey + 1.1, ev.z);
        group.add(cfLight);
        campfireLights.push({ light: cfLight, baseIntensity: 24, phase: ev.id * 1.7 });
      }
      if (gfx.preset !== 'ultra-low') {
        addSmokePlume(ev.x, ey + 0.9, ev.z, 9.5, 8, 0xcbd5e1, 2.4, 1.4, 0.24);
      }
    } else if (ev.kind === 'moose_crossing') {
      const mcGrp = new THREE.Group();
      const postX = ev.x + Math.cos(ev.rotY) * 4.5;
      const postZ = ev.z - Math.sin(ev.rotY) * 4.5;
      mcGrp.position.set(postX, world.sampleHeight(postX, postZ), postZ);
      mcGrp.rotation.y = ev.rotY;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), branchMat);
      pole.position.y = 0.9;
      mcGrp.add(pole);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.08), signYellowMat);
      sign.position.y = 2.05;
      sign.rotation.z = Math.PI / 4;
      mcGrp.add(sign);
      group.add(mcGrp);
    } else if (ev.kind === 'snowdrift') {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(ev.radius * 0.68, 10, 6), treeSnowMat);
      mound.scale.set(1.2, 0.22, 0.85);
      mound.position.set(ev.x, ey - 0.12, ev.z);
      mound.rotation.y = ev.rotY;
      group.add(mound);
    } else if (ev.kind === 'wreck') {
      const wGrp = new THREE.Group();
      wGrp.position.set(ev.x, ey + 0.35, ev.z);
      wGrp.rotation.set(0.06, ev.rotY + 0.4, 0.18);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.68, 3.6), rustMat);
      hull.castShadow = castShadows;
      wGrp.add(hull);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 1.8), rustMat);
      cab.position.set(0, 0.58, -0.2);
      wGrp.add(cab);
      for (const sx of [-0.78, 0.78]) {
        for (const sz of [-1.1, 1.1]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), wreckDarkMat);
          wh.rotation.z = Math.PI / 2;
          wh.position.set(sx, -0.22, sz);
          wGrp.add(wh);
        }
      }
      const hazMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      hazardMats.push(hazMat);
      disposables.push(hazMat);
      for (const sx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), hazMat);
        hl.position.set(sx, 0.1, 1.82);
        wGrp.add(hl);
        const tl = hl.clone();
        tl.position.z = -1.82;
        wGrp.add(tl);
      }
      group.add(wGrp);
      if (gfx.preset !== 'ultra-low') {
        addSmokePlume(ev.x, ey + 0.9, ev.z, 7, 8, 0x94a3b8, 2.2, 1.0, 0.28);
      }
    }
  }

  // Subtle warm point lights at Sawmill base
  if (gfx.preset !== 'ultra-low') {
    const baseLight = new THREE.PointLight(0xffbe6b, 48, 38, 1.5);
    baseLight.position.set(-4, 6.5, -4);
    group.add(baseLight);
    outpostLights.push(baseLight);

    const pumpLight = new THREE.PointLight(0xffd27f, 24, 22, 1.6);
    pumpLight.position.set(-13, 3.2, 14);
    group.add(pumpLight);
    outpostLights.push(pumpLight);
  }

  // 9. Nine Remote Outpost Landmarks (deeply grounded cabins & radio towers!)
  const cordonY = world.sampleHeight(-259, -205);
  const cordon = buildCabin(gfx.materialTier, tex, 6.8, 3.4, 5.2, windowMats, castShadows);
  cordon.position.set(-259, cordonY, -205);
  cordon.rotation.y = 0.6;
  group.add(cordon);
  if (gfx.preset !== 'ultra-low') addSmokePlume(-258, cordonY + 5.2, -204.5, 11, 10, 0xd8dee6, 3.2, 1.8, 0.17);

  const fisherY = world.sampleHeight(297, -184);
  const fisher = buildCabin(gfx.materialTier, tex, 5.6, 3.1, 4.8, windowMats, castShadows);
  fisher.position.set(297, fisherY, -184);
  fisher.rotation.y = -0.8;
  group.add(fisher);
  if (gfx.preset !== 'ultra-low') addSmokePlume(297.6, fisherY + 4.8, -183.5, 10, 10, 0xd8dee6, 3.0, 1.8, 0.18);

  const logY = world.sampleHeight(284, 256);
  const logCamp = buildCabin(gfx.materialTier, tex, 8.2, 3.8, 6.2, windowMats, castShadows);
  logCamp.position.set(284, logY, 256);
  logCamp.rotation.y = 2.4;
  group.add(logCamp);
  if (gfx.preset !== 'ultra-low') addSmokePlume(284.5, logY + 5.8, 256.5, 12, 10, 0xd8dee6, 3.4, 2.0, 0.16);

  const weatherGrp = new THREE.Group();
  const wsY = world.sampleHeight(-199, 323);
  weatherGrp.position.set(-199, wsY, 323);
  weatherGrp.add(buildCabin(gfx.materialTier, tex, 5.8, 3.4, 5.8, windowMats, castShadows));
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.45, 16, 6),
    makeEnvMat(gfx.materialTier, { color: 0xb91c1c, roughness: 0.6, metalness: 0.4 })
  );
  mast.position.set(0, 10, 0);
  weatherGrp.add(mast);
  const beacon1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 })
  );
  beacon1.position.set(0, 18.2, 0);
  weatherGrp.add(beacon1);
  beaconMeshes.push(beacon1);
  group.add(weatherGrp);
  if (gfx.preset !== 'ultra-low') addSmokePlume(-198.2, wsY + 5.2, 323.5, 11, 10, 0xd8dee6, 3.2, 2.5, 0.22);

  const buranY = world.sampleHeight(434, 376);
  const buranHut = buildCabin(gfx.materialTier, tex, 5.2, 3.2, 4.8, windowMats, castShadows);
  buranHut.position.set(434, buranY, 376);
  buranHut.rotation.y = -0.5;
  group.add(buranHut);
  if (gfx.preset !== 'ultra-low') addSmokePlume(434.5, buranY + 4.9, 376.2, 12, 10, 0xd8dee6, 3.3, 2.8, 0.26);

  const outGrp = new THREE.Group();
  const outY = world.sampleHeight(-430, -332);
  outGrp.position.set(-430, outY, -332);
  for (const sx of [-1.8, 1.8]) {
    for (const sz of [-1.8, 1.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 13.0, 0.36), plankMat);
      leg.position.set(sx, 1.7, sz);
      leg.castShadow = castShadows;
      outGrp.add(leg);
    }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 3.8), plankMat);
    brace.position.set(sx, 3.2, 0);
    outGrp.add(brace);
  }
  for (const sz of [-1.8, 1.8]) {
    const braceZ = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 0.18), plankMat);
    braceZ.position.set(0, 5.4, sz);
    outGrp.add(braceZ);
  }
  const watchBox = buildCabin(gfx.materialTier, tex, 4.6, 2.8, 4.6, windowMats, castShadows);
  watchBox.position.y = 8.1;
  outGrp.add(watchBox);
  group.add(outGrp);
  if (gfx.preset !== 'ultra-low') addSmokePlume(-429.4, outY + 12.2, -331.4, 11, 10, 0xd8dee6, 3.2, 2.2, 0.2);

  // NEW 1: River Ford cabin
  const fordY = world.sampleHeight(-656, 434);
  const fordCabin = buildCabin(gfx.materialTier, tex, 5.8, 3.1, 4.8, windowMats, castShadows);
  fordCabin.position.set(-656, fordY, 434);
  fordCabin.rotation.y = 0.7;
  group.add(fordCabin);
  if (gfx.preset !== 'ultra-low') addSmokePlume(-655.4, fordY + 4.9, 434.5, 10, 8, 0xd8dee6, 3.0, 1.9, 0.19);

  // NEW 2: Quarry "Quartz" shelter
  const quarryY = world.sampleHeight(776, -496);
  const quarryHut = buildCabin(gfx.materialTier, tex, 7.6, 3.5, 5.8, windowMats, castShadows);
  quarryHut.position.set(776, quarryY, -496);
  quarryHut.rotation.y = -0.35;
  group.add(quarryHut);
  if (gfx.preset !== 'ultra-low') addSmokePlume(776.6, quarryY + 5.2, -495.2, 11, 8, 0xd8dee6, 3.3, 2.1, 0.18);

  // NEW 3: Northern Radio Hub with tall blinking mast
  const hubGrp = new THREE.Group();
  const hubY = world.sampleHeight(-795, -706);
  hubGrp.position.set(-795, hubY, -706);
  hubGrp.add(buildCabin(gfx.materialTier, tex, 6.4, 3.6, 6.0, windowMats, castShadows));
  const hubMast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.52, 22, 6),
    makeEnvMat(gfx.materialTier, { color: 0xb91c1c, roughness: 0.55, metalness: 0.45 })
  );
  hubMast.position.set(0, 13, 0);
  hubGrp.add(hubMast);
  const beacon2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 })
  );
  beacon2.position.set(0, 24.2, 0);
  hubGrp.add(beacon2);
  beaconMeshes.push(beacon2);
  group.add(hubGrp);
  if (gfx.preset !== 'ultra-low') addSmokePlume(-794.2, hubY + 5.4, -705.2, 12, 10, 0xd8dee6, 3.4, 2.6, 0.24);

  // Grounded outpost signpost markers
  const markerPostMat = makeEnvMat(gfx.materialTier, { color: 0x5c4330, roughness: 0.92 });
  const markerLampMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  for (let i = 1; i < WORLD_LOCATIONS.length; i++) {
    const loc = WORLD_LOCATIONS[i];
    const mPost = new THREE.Group();
    const my = world.sampleHeight(loc.x, loc.z);
    mPost.position.set(loc.x, my, loc.z);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 0.18), markerPostMat);
    pole.position.y = 0.8;
    mPost.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.32), markerLampMat);
    lamp.position.y = 2.15;
    mPost.add(lamp);
    group.add(mPost);
  }

  // 10. Waypoint & winch highlight ring
  const waypointGroup = new THREE.Group();
  const wpRing = new THREE.Mesh(
    new THREE.RingGeometry(5.2, 6.2, 32),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
  );
  wpRing.rotation.x = -Math.PI / 2;
  wpRing.position.y = 0.25;
  waypointGroup.add(wpRing);
  const wpBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 2.2, 28, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  wpBeam.position.y = 14;
  waypointGroup.add(wpBeam);
  waypointGroup.visible = false;
  group.add(waypointGroup);

  const winchAnchorRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.055, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  winchAnchorRing.rotation.x = Math.PI / 2;
  winchAnchorRing.visible = false;
  group.add(winchAnchorRing);

  return {
    group,
    terrainUniforms: terrain.uniforms,
    skyMesh,
    skyUniforms,
    outpostLights,
    windowMats,
    beaconMeshes,
    waypointGroup,
    winchAnchorRing,
    uTime,
    uWindStrength,
    updateAtmosphereAnim: (dt, timeSec, windStrength) => {
      uTime.value = timeSec;
      skyUniforms.uTime.value = timeSec;
      uWindStrength.value = windStrength;

      // Blink amber hazard lights on roadside wrecked cars
      const blink = Math.sin(timeSec * 5.6) > 0;
      for (let i = 0; i < hazardMats.length; i++) {
        hazardMats[i].color.setHex(blink ? 0xf59e0b : 0x3b2307);
      }

      // Flicker roadside hunter campfires warmly
      for (let i = 0; i < emberMats.length; i++) {
        const em = emberMats[i];
        const f = 0.72 + 0.28 * Math.sin(timeSec * 9.5 + em.phase) * Math.cos(timeSec * 5.1 + em.phase * 1.3);
        em.mat.color.setRGB(1.0 * f, 0.45 * f, 0.1 * f);
      }
      for (let i = 0; i < campfireLights.length; i++) {
        const cf = campfireLights[i];
        const f = 0.78 + 0.22 * Math.sin(timeSec * 8.2 + cf.phase);
        cf.light.intensity = cf.baseIntensity * f;
      }

      // Animate drifting chimney, campfire & wreck smoke plumes
      for (let p = 0; p < smokePlumes.length; p++) {
        const sp = smokePlumes[p];
        const attr = sp.points.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < sp.baseOffsets.length; i++) {
          const t = (sp.baseOffsets[i] + timeSec * sp.speed) % 1;
          arr[i * 3] =
            sp.origin.x + t * sp.spread * windStrength + Math.sin(timeSec + sp.phases[i]) * 0.45 * t;
          arr[i * 3 + 1] = sp.origin.y + t * sp.height;
          arr[i * 3 + 2] =
            sp.origin.z +
            t * sp.spread * 0.45 * windStrength +
            Math.cos(timeSec * 0.8 + sp.phases[i]) * 0.35 * t;
        }
        attr.needsUpdate = true;
      }
      void dt;
    },
    updateLods: (camPos, drawDistance) => {
      const lod0Max = drawDistance * 0.55 + 420;
      const lod1Max = drawDistance + 420;
      for (let i = 0; i < forestChunks.length; i++) {
        const ch = forestChunks[i];
        const d = Math.hypot(ch.cx - camPos.x, ch.cz - camPos.z);
        if (d <= lod0Max) {
          ch.lod0.visible = true;
          ch.lod1.visible = false;
        } else if (d <= lod1Max) {
          ch.lod0.visible = false;
          ch.lod1.visible = true;
        } else {
          ch.lod0.visible = false;
          ch.lod1.visible = false;
        }
      }
    },
    applySeason: (season) => {
      const cSnow =
        season === 'autumn'
          ? new THREE.Color('#7f6944')
          : season === 'thaw'
          ? new THREE.Color('#999e9f')
          : new THREE.Color('#c2d2e5');
      const cPacked =
        season === 'autumn'
          ? new THREE.Color('#5a4633')
          : season === 'thaw'
          ? new THREE.Color('#5c554c')
          : new THREE.Color('#7a8290');
      const cRoadEdge =
        season === 'autumn'
          ? new THREE.Color('#6f5838')
          : season === 'thaw'
          ? new THREE.Color('#797c79')
          : new THREE.Color('#97a4b6');
      const cGravel =
        season === 'autumn'
          ? new THREE.Color('#5e4934')
          : season === 'thaw'
          ? new THREE.Color('#5c4f42')
          : new THREE.Color('#746558');
      const cIceEdge =
        season === 'autumn'
          ? new THREE.Color('#324d66')
          : season === 'thaw'
          ? new THREE.Color('#4d708c')
          : new THREE.Color('#5f83a0');

      const geo = terrain.mesh.geometry;
      const posAttr = geo.attributes.position;
      const colAttr = geo.attributes.color as THREE.BufferAttribute;
      const arr = colAttr.array as Float32Array;
      const tmp = new THREE.Color();
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const z = posAttr.getZ(i);
        const s = world.sampleSurface(x, z);
        if (s.surface === 'asphalt') tmp.set('#373d47');
        else if (s.surface === 'gravel') tmp.copy(cGravel);
        else if (s.surface === 'ice') tmp.copy(cIceEdge);
        else if (s.surface === 'packed_snow') {
          const rb = Math.min(1, s.roadDist / 3.4);
          if (rb < 0.65) tmp.copy(cPacked).lerp(cRoadEdge, rb / 0.65);
          else tmp.copy(cRoadEdge).lerp(cSnow, (rb - 0.65) / 0.35);
        } else {
          tmp.copy(cSnow);
          tmp.offsetHSL(0, 0, Math.min(0.035, Math.max(-0.045, y * 0.0014)));
        }
        arr[i * 3] = tmp.r;
        arr[i * 3 + 1] = tmp.g;
        arr[i * 3 + 2] = tmp.b;
      }
      colAttr.needsUpdate = true;

      if ('color' in lakeMat) {
        (lakeMat as THREE.MeshStandardMaterial).color.setHex(
          season === 'autumn' ? 0x2c4b66 : season === 'thaw' ? 0x628ba6 : 0x99bdd6
        );
      }
      if ('color' in birchTwigMat) {
        (birchTwigMat as THREE.MeshStandardMaterial).color.setHex(
          season === 'autumn' ? 0xd99b26 : season === 'thaw' ? 0x878b8e : 0x87929e
        );
      }
      if ('color' in foliageMat) {
        (foliageMat as THREE.MeshStandardMaterial).color.setHex(
          season === 'autumn' ? 0xd4a56a : season === 'thaw' ? 0xdce4e0 : 0xffffff
        );
      }
      const showCaps = season !== 'autumn';
      for (let i = 0; i < snowCapMeshes.length; i++) {
        snowCapMeshes[i].visible = showCaps;
      }
      if ('color' in treeSnowMat) {
        (treeSnowMat as THREE.MeshStandardMaterial).color.setHex(
          season === 'thaw' ? 0x8f98a0 : 0xb6c5d6
        );
      }
      terrain.uniforms.uSparkle.value =
        season === 'autumn' ? 0 : season === 'thaw' ? gfx.snowSparkle * 0.3 : gfx.snowSparkle;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
