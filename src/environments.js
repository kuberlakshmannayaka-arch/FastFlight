import * as THREE from 'three';

export const ENVIRONMENT_ORDER = ['alpine', 'golden', 'misty', 'dunes'];

export const ENVIRONMENTS = {
  alpine: {
    id: 'alpine',
    name: 'Alpine Morning',
    accent: '#7ad7ff',
    skyTop: '#245ea3',
    skyMid: '#6ba8de',
    skyHorizon: '#d3e7f5',
    sunGlow: '#fff4dc',
    sunCore: '#ffffff',
    sunHaloPower: 14.0,
    sunHaloStrength: 0.42,
    fogColor: '#d3e7f5',
    fogDensity: 0.00142,
    sunColor: '#fff5e0',
    sunIntensity: 2.35,
    sunDirection: [0.54, 0.44, -0.71],
    hemiSky: '#9ed4ff',
    hemiGround: '#49634d',
    hemiIntensity: 1.05,
    ambientColor: '#bcd8ee',
    ambientIntensity: 0.35,
    waterEnabled: true,
    waterLevel: 0.0,
    waterColor: '#2d7fa3',
    waterEmissive: '#0c2b3d',
    waterOpacity: 0.84,
    showTrees: true,
    treeFoliageColor: '#2f6441',
    treeTrunkColor: '#5c4636',
    rockColor: '#777f88',
    ringColor: '#66dcff',
    palette: {
      sand: '#d8cca9',
      grass: '#69a257',
      forest: '#346642',
      rock: '#757d87',
      snow: '#f2f6fa',
    },
  },
  golden: {
    id: 'golden',
    name: 'Golden Hour',
    accent: '#ffb56b',
    skyTop: '#24294f',
    skyMid: '#9c5661',
    skyHorizon: '#f0a367',
    sunGlow: '#ffd494',
    sunCore: '#fff3d6',
    sunHaloPower: 8.5,
    sunHaloStrength: 0.65,
    fogColor: '#eda066',
    fogDensity: 0.00178,
    sunColor: '#ffb364',
    sunIntensity: 2.55,
    sunDirection: [-0.66, 0.17, -0.73],
    hemiSky: '#ffc288',
    hemiGround: '#4a3228',
    hemiIntensity: 0.95,
    ambientColor: '#c9886b',
    ambientIntensity: 0.34,
    waterEnabled: true,
    waterLevel: 0.0,
    waterColor: '#565a73',
    waterEmissive: '#221f33',
    waterOpacity: 0.82,
    showTrees: true,
    treeFoliageColor: '#354b32',
    treeTrunkColor: '#473126',
    rockColor: '#6c5a54',
    ringColor: '#ffd269',
    palette: {
      sand: '#cfa476',
      grass: '#6e7b41',
      forest: '#384c32',
      rock: '#685753',
      snow: '#f6d2be',
    },
  },
  misty: {
    id: 'misty',
    name: 'Misty Highlands',
    accent: '#9adbc9',
    skyTop: '#52616f',
    skyMid: '#8293a0',
    skyHorizon: '#b9c5cd',
    sunGlow: '#e0eaf0',
    sunCore: '#f2f7fa',
    sunHaloPower: 10.0,
    sunHaloStrength: 0.22,
    fogColor: '#b9c5cd',
    fogDensity: 0.00265,
    sunColor: '#dbe6ee',
    sunIntensity: 1.48,
    sunDirection: [0.34, 0.56, -0.75],
    hemiSky: '#c7d5de',
    hemiGround: '#434d47',
    hemiIntensity: 1.28,
    ambientColor: '#a6b5bf',
    ambientIntensity: 0.48,
    waterEnabled: true,
    waterLevel: 0.0,
    waterColor: '#4c636d',
    waterEmissive: '#1e2a30',
    waterOpacity: 0.88,
    showTrees: true,
    treeFoliageColor: '#32493f',
    treeTrunkColor: '#453b34',
    rockColor: '#596168',
    ringColor: '#8ee6cd',
    palette: {
      sand: '#8c9489',
      grass: '#597059',
      forest: '#374c41',
      rock: '#575f67',
      snow: '#d4dce0',
    },
  },
  dunes: {
    id: 'dunes',
    name: 'Off-World Dunes',
    accent: '#ff9c66',
    skyTop: '#4c3244',
    skyMid: '#ac6756',
    skyHorizon: '#e5ac88',
    sunGlow: '#ffe0bd',
    sunCore: '#fff4e3',
    sunHaloPower: 12.0,
    sunHaloStrength: 0.48,
    fogColor: '#e5ac88',
    fogDensity: 0.00172,
    sunColor: '#ffe0bc',
    sunIntensity: 2.45,
    sunDirection: [0.46, 0.36, -0.81],
    hemiSky: '#f0be9e',
    hemiGround: '#6b3726',
    hemiIntensity: 1.0,
    ambientColor: '#cfa086',
    ambientIntensity: 0.36,
    waterEnabled: false,
    waterLevel: -25.0,
    waterColor: '#57362b',
    waterEmissive: '#291712',
    waterOpacity: 0.0,
    showTrees: false,
    treeFoliageColor: '#7a4536',
    treeTrunkColor: '#523027',
    rockColor: '#6d3b31',
    ringColor: '#ffaa70',
    palette: {
      sand: '#df9d74',
      grass: '#c77049',
      forest: '#a34b30',
      rock: '#5f322a',
      snow: '#e7c3a8',
    },
  },
};

export function createSkyDome() {
  const geometry = new THREE.SphereGeometry(1850, 32, 20);
  const uniforms = {
    uSkyTop: { value: new THREE.Color(ENVIRONMENTS.alpine.skyTop) },
    uSkyMid: { value: new THREE.Color(ENVIRONMENTS.alpine.skyMid) },
    uSkyHorizon: { value: new THREE.Color(ENVIRONMENTS.alpine.skyHorizon) },
    uSunGlow: { value: new THREE.Color(ENVIRONMENTS.alpine.sunGlow) },
    uSunCore: { value: new THREE.Color(ENVIRONMENTS.alpine.sunCore) },
    uSunDirection: { value: new THREE.Vector3(...ENVIRONMENTS.alpine.sunDirection).normalize() },
    uSunHaloPower: { value: ENVIRONMENTS.alpine.sunHaloPower },
    uSunHaloStrength: { value: ENVIRONMENTS.alpine.sunHaloStrength },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSkyTop;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunGlow;
      uniform vec3 uSunCore;
      uniform vec3 uSunDirection;
      uniform float uSunHaloPower;
      uniform float uSunHaloStrength;

      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float y = dir.y;

        float midMix = smoothstep(-0.02, 0.26, y);
        float topMix = smoothstep(0.18, 0.84, y);

        vec3 sky = mix(uSkyHorizon, uSkyMid, midMix);
        sky = mix(sky, uSkyTop, topMix);

        float sunDot = max(dot(dir, normalize(uSunDirection)), 0.0);
        float halo = pow(sunDot, uSunHaloPower) * uSunHaloStrength;
        float corona = pow(sunDot, 110.0) * 0.45;
        float core = smoothstep(0.9986, 0.9996, sunDot);

        float horizonFade = smoothstep(-0.08, 0.05, y);
        vec3 color = sky + uSunGlow * (halo + corona) * horizonFade;
        color = mix(color, uSunCore, core * horizonFade);

        gl_FragColor = vec4(color, 1.0);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

function smoothstep01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function makeEnvSnapshot(env) {
  return {
    id: env.id,
    name: env.name,
    accent: new THREE.Color(env.accent),
    skyTop: new THREE.Color(env.skyTop),
    skyMid: new THREE.Color(env.skyMid),
    skyHorizon: new THREE.Color(env.skyHorizon),
    sunGlow: new THREE.Color(env.sunGlow),
    sunCore: new THREE.Color(env.sunCore),
    sunHaloPower: env.sunHaloPower,
    sunHaloStrength: env.sunHaloStrength,
    fogColor: new THREE.Color(env.fogColor),
    fogDensity: env.fogDensity,
    sunColor: new THREE.Color(env.sunColor),
    sunIntensity: env.sunIntensity,
    sunDirection: new THREE.Vector3(...env.sunDirection).normalize(),
    hemiSky: new THREE.Color(env.hemiSky),
    hemiGround: new THREE.Color(env.hemiGround),
    hemiIntensity: env.hemiIntensity,
    ambientColor: new THREE.Color(env.ambientColor),
    ambientIntensity: env.ambientIntensity,
    waterEnabled: env.waterEnabled,
    waterLevel: env.waterLevel,
    waterColor: new THREE.Color(env.waterColor),
    waterEmissive: new THREE.Color(env.waterEmissive),
    waterOpacity: env.waterEnabled ? env.waterOpacity : 0.0,
    showTrees: env.showTrees,
    treeOpacity: env.showTrees ? 1.0 : 0.0,
    treeFoliageColor: new THREE.Color(env.treeFoliageColor),
    treeTrunkColor: new THREE.Color(env.treeTrunkColor),
    rockColor: new THREE.Color(env.rockColor),
    ringColor: new THREE.Color(env.ringColor),
    palette: {
      sand: new THREE.Color(env.palette.sand),
      grass: new THREE.Color(env.palette.grass),
      forest: new THREE.Color(env.palette.forest),
      rock: new THREE.Color(env.palette.rock),
      snow: new THREE.Color(env.palette.snow),
    },
  };
}

function copySnapshot(dst, src) {
  dst.id = src.id;
  dst.name = src.name;
  dst.accent.copy(src.accent);
  dst.skyTop.copy(src.skyTop);
  dst.skyMid.copy(src.skyMid);
  dst.skyHorizon.copy(src.skyHorizon);
  dst.sunGlow.copy(src.sunGlow);
  dst.sunCore.copy(src.sunCore);
  dst.sunHaloPower = src.sunHaloPower;
  dst.sunHaloStrength = src.sunHaloStrength;
  dst.fogColor.copy(src.fogColor);
  dst.fogDensity = src.fogDensity;
  dst.sunColor.copy(src.sunColor);
  dst.sunIntensity = src.sunIntensity;
  dst.sunDirection.copy(src.sunDirection);
  dst.hemiSky.copy(src.hemiSky);
  dst.hemiGround.copy(src.hemiGround);
  dst.hemiIntensity = src.hemiIntensity;
  dst.ambientColor.copy(src.ambientColor);
  dst.ambientIntensity = src.ambientIntensity;
  dst.waterEnabled = src.waterEnabled;
  dst.waterLevel = src.waterLevel;
  dst.waterColor.copy(src.waterColor);
  dst.waterEmissive.copy(src.waterEmissive);
  dst.waterOpacity = src.waterOpacity;
  dst.showTrees = src.showTrees;
  dst.treeOpacity = src.treeOpacity;
  dst.treeFoliageColor.copy(src.treeFoliageColor);
  dst.treeTrunkColor.copy(src.treeTrunkColor);
  dst.rockColor.copy(src.rockColor);
  dst.ringColor.copy(src.ringColor);
  dst.palette.sand.copy(src.palette.sand);
  dst.palette.grass.copy(src.palette.grass);
  dst.palette.forest.copy(src.palette.forest);
  dst.palette.rock.copy(src.palette.rock);
  dst.palette.snow.copy(src.palette.snow);
}

export class EnvironmentController {
  constructor(scene, lights, skyDome) {
    this.scene = scene;
    this.lights = lights;
    this.skyDome = skyDome;
    this.currentId = 'alpine';
    this.current = ENVIRONMENTS.alpine;

    this.autoCycle = true;
    this.holdDuration = 4.0;
    this.transitionDuration = 4.0;
    this.holdTimer = 0;
    this.transitionProgress = 1.0;

    this._snapshots = {};
    for (const id of ENVIRONMENT_ORDER) {
      this._snapshots[id] = makeEnvSnapshot(ENVIRONMENTS[id]);
    }
    this._from = makeEnvSnapshot(ENVIRONMENTS.alpine);
    this._to = makeEnvSnapshot(ENVIRONMENTS.alpine);
    this.blended = makeEnvSnapshot(ENVIRONMENTS.alpine);

    if (!this.scene.fog) {
      this.scene.fog = new THREE.FogExp2(this.current.fogColor, this.current.fogDensity);
    }
    this.apply(this.currentId);
  }

  setAutoCycle(enabled) {
    this.autoCycle = Boolean(enabled);
    if (this.autoCycle) {
      this.holdTimer = 0;
    }
    return this.autoCycle;
  }

  _applyBlendedToScene() {
    const b = this.blended;
    const { uniforms } = this.skyDome;
    uniforms.uSkyTop.value.copy(b.skyTop);
    uniforms.uSkyMid.value.copy(b.skyMid);
    uniforms.uSkyHorizon.value.copy(b.skyHorizon);
    uniforms.uSunGlow.value.copy(b.sunGlow);
    uniforms.uSunCore.value.copy(b.sunCore);
    uniforms.uSunDirection.value.copy(b.sunDirection);
    uniforms.uSunHaloPower.value = b.sunHaloPower;
    uniforms.uSunHaloStrength.value = b.sunHaloStrength;

    this.scene.fog.color.copy(b.fogColor);
    this.scene.fog.density = b.fogDensity;

    this.lights.sun.color.copy(b.sunColor);
    this.lights.sun.intensity = b.sunIntensity;
    this.lights.sunDir.copy(b.sunDirection);

    this.lights.hemi.color.copy(b.hemiSky);
    this.lights.hemi.groundColor.copy(b.hemiGround);
    this.lights.hemi.intensity = b.hemiIntensity;

    this.lights.ambient.color.copy(b.ambientColor);
    this.lights.ambient.intensity = b.ambientIntensity;

    document.documentElement.style.setProperty('--accent', `#${b.accent.getHexString()}`);
  }

  apply(envId) {
    const env = ENVIRONMENTS[envId] || ENVIRONMENTS.alpine;
    this.currentId = env.id;
    this.current = env;
    this.transitionProgress = 1.0;
    this.holdTimer = 0;

    const snap = this._snapshots[env.id];
    copySnapshot(this._from, snap);
    copySnapshot(this._to, snap);
    copySnapshot(this.blended, snap);
    this._applyBlendedToScene();
    return env;
  }

  transitionTo(envId) {
    const env = ENVIRONMENTS[envId] || ENVIRONMENTS.alpine;
    this.currentId = env.id;
    this.current = env;
    copySnapshot(this._from, this.blended);
    copySnapshot(this._to, this._snapshots[env.id]);
    this.transitionProgress = 0.0;
    this.holdTimer = 0;
    return env;
  }

  update(dt) {
    if (this.transitionProgress < 1.0) {
      this.transitionProgress = Math.min(1.0, this.transitionProgress + dt / this.transitionDuration);
      const t = smoothstep01(this.transitionProgress);
      const a = this._from;
      const b = this._to;
      const out = this.blended;

      out.accent.lerpColors(a.accent, b.accent, t);
      out.skyTop.lerpColors(a.skyTop, b.skyTop, t);
      out.skyMid.lerpColors(a.skyMid, b.skyMid, t);
      out.skyHorizon.lerpColors(a.skyHorizon, b.skyHorizon, t);
      out.sunGlow.lerpColors(a.sunGlow, b.sunGlow, t);
      out.sunCore.lerpColors(a.sunCore, b.sunCore, t);
      out.sunHaloPower = THREE.MathUtils.lerp(a.sunHaloPower, b.sunHaloPower, t);
      out.sunHaloStrength = THREE.MathUtils.lerp(a.sunHaloStrength, b.sunHaloStrength, t);

      out.fogColor.lerpColors(a.fogColor, b.fogColor, t);
      out.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);

      out.sunColor.lerpColors(a.sunColor, b.sunColor, t);
      out.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
      out.sunDirection.lerpVectors(a.sunDirection, b.sunDirection, t).normalize();

      out.hemiSky.lerpColors(a.hemiSky, b.hemiSky, t);
      out.hemiGround.lerpColors(a.hemiGround, b.hemiGround, t);
      out.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);

      out.ambientColor.lerpColors(a.ambientColor, b.ambientColor, t);
      out.ambientIntensity = THREE.MathUtils.lerp(a.ambientIntensity, b.ambientIntensity, t);

      out.waterColor.lerpColors(a.waterColor, b.waterColor, t);
      out.waterEmissive.lerpColors(a.waterEmissive, b.waterEmissive, t);
      out.waterOpacity = THREE.MathUtils.lerp(a.waterOpacity, b.waterOpacity, t);
      out.waterEnabled = out.waterOpacity > 0.2;

      out.treeOpacity = THREE.MathUtils.lerp(a.treeOpacity, b.treeOpacity, t);
      out.showTrees = out.treeOpacity > 0.03;
      out.treeFoliageColor.lerpColors(a.treeFoliageColor, b.treeFoliageColor, t);
      out.treeTrunkColor.lerpColors(a.treeTrunkColor, b.treeTrunkColor, t);
      out.rockColor.lerpColors(a.rockColor, b.rockColor, t);
      out.ringColor.lerpColors(a.ringColor, b.ringColor, t);

      out.palette.sand.lerpColors(a.palette.sand, b.palette.sand, t);
      out.palette.grass.lerpColors(a.palette.grass, b.palette.grass, t);
      out.palette.forest.lerpColors(a.palette.forest, b.palette.forest, t);
      out.palette.rock.lerpColors(a.palette.rock, b.palette.rock, t);
      out.palette.snow.lerpColors(a.palette.snow, b.palette.snow, t);

      this._applyBlendedToScene();
      return { blended: out, terrainDirty: true, targetChanged: false };
    }

    if (this.autoCycle) {
      this.holdTimer += dt;
      if (this.holdTimer >= this.holdDuration) {
        const idx = ENVIRONMENT_ORDER.indexOf(this.currentId);
        const nextId = ENVIRONMENT_ORDER[(idx + 1) % ENVIRONMENT_ORDER.length];
        this.transitionTo(nextId);
        return { blended: this.blended, terrainDirty: true, targetChanged: true, targetId: nextId };
      }
    }

    return { blended: this.blended, terrainDirty: false, targetChanged: false };
  }
}
