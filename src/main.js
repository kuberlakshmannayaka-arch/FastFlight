import * as THREE from 'three';
import {
  ENVIRONMENTS,
  ENVIRONMENT_ORDER,
  EnvironmentController,
  createSkyDome,
} from './environments.js';
import { TerrainManager } from './terrain.js';
import { DroneController } from './drone.js';
import { DroneAudio } from './audio.js';
import { AIRCRAFT_ORDER, AIRCRAFT_CONFIGS } from './aircraft.js';

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function headingToCardinal(deg) {
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return CARDINALS[idx];
}

function initApp() {
  const canvas = document.getElementById('scene-canvas');
  const hudEl = document.getElementById('hud');
  const fpvReticleEl = document.getElementById('fpv-reticle');
  const fpvLadderEl = fpvReticleEl.querySelector('.fpv-reticle__pitch-ladder');
  const toastEl = document.getElementById('toast');

  const seedValueEl = document.getElementById('hud-seed');
  const altValueEl = document.getElementById('hud-alt');
  const spdValueEl = document.getElementById('hud-spd');
  const hdgValueEl = document.getElementById('hud-hdg');
  const cardinalEl = document.getElementById('hud-cardinal');
  const pointsValueEl = document.getElementById('hud-points');
  const pointsItemEl = pointsValueEl.closest('.telemetry-item--points');

  const btnSeed = document.getElementById('btn-seed');
  const btnCamera = document.getElementById('btn-camera');
  const labelCamera = document.getElementById('label-camera');
  const btnAutopilot = document.getElementById('btn-autopilot');
  const labelAutopilot = document.getElementById('label-autopilot');
  const btnAudio = document.getElementById('btn-audio');
  const labelAudio = document.getElementById('label-audio');
  const btnHideUi = document.getElementById('btn-hide-ui');
  const legendCard = document.getElementById('legend-card');
  const btnLegendToggle = document.getElementById('btn-legend-toggle');
  const envButtons = Array.from(document.querySelectorAll('.env-pill[data-env]'));
  const btnEnvAuto = document.getElementById('btn-env-auto');
  const aircraftButtons = Array.from(document.querySelectorAll('.aircraft-pill'));

  // Renderer
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Scene & Camera
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    56,
    window.innerWidth / window.innerHeight,
    0.25,
    2400
  );

  // Lights
  const sun = new THREE.DirectionalLight(0xfff5e0, 2.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -170;
  sun.shadow.camera.right = 170;
  sun.shadow.camera.top = 170;
  sun.shadow.camera.bottom = -170;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 560;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight(0x9ed4ff, 0x49634d, 1.05);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0xbcd8ee, 0.35);
  scene.add(ambient);

  const lights = {
    sun,
    sunDir: new THREE.Vector3(0.54, 0.44, -0.71).normalize(),
    hemi,
    ambient,
  };

  // Sky Dome & Environments
  const skyDome = createSkyDome();
  scene.add(skyDome.mesh);
  const envController = new EnvironmentController(scene, lights, skyDome);

  // World Terrain & Drone
  let currentSeed = 4219;
  seedValueEl.textContent = String(currentSeed);

  const terrain = new TerrainManager(scene, currentSeed, envController.current);
  const drone = new DroneController(scene, terrain);
  const audio = new DroneAudio();

  // Toast helper
  let toastTimer = null;
  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 1700);
  }

  // UI state sync helpers
  let uiHidden = false;

  function syncEnvironmentUI(envId) {
    envButtons.forEach((btn) => {
      const active = btn.dataset.env === envId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function syncEnvAutoUI() {
    if (!btnEnvAuto) return;
    btnEnvAuto.classList.toggle('is-active', envController.autoCycle);
    btnEnvAuto.setAttribute('aria-pressed', String(envController.autoCycle));
  }

  function switchEnvironment(envId, announce = true) {
    if (!ENVIRONMENTS[envId]) return;
    const env = envController.transitionTo(envId);
    syncEnvironmentUI(envId);
    if (announce) showToast(env.name);
  }

  function syncCameraUI() {
    const isFpv = drone.cameraMode === 'fpv';
    labelCamera.textContent = isFpv ? 'FPV Cockpit' : 'Chase Cam';
    btnCamera.setAttribute('aria-pressed', String(isFpv));
    fpvReticleEl.classList.toggle('is-visible', isFpv && !uiHidden);
  }

  function syncAutopilotUI() {
    labelAutopilot.textContent = drone.autopilot ? 'Autopilot On' : 'Zen Autopilot';
    btnAutopilot.setAttribute('aria-pressed', String(drone.autopilot));
  }

  function syncAudioUI() {
    labelAudio.textContent = audio.enabled ? 'Audio On' : 'Sound Off';
    btnAudio.setAttribute('aria-pressed', String(audio.enabled));
  }

  function syncAircraftUI(aircraftId) {
    aircraftButtons.forEach((btn) => {
      const active = btn.dataset.aircraft === aircraftId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function switchAircraft(aircraftId, announce = true) {
    if (!AIRCRAFT_CONFIGS[aircraftId]) return;
    const cfg = drone.setAircraft(aircraftId);
    audio.setProfile(cfg.audioProfile);
    syncAircraftUI(aircraftId);
    if (announce) showToast(cfg.name);
  }

  function cycleAircraft() {
    const idx = AIRCRAFT_ORDER.indexOf(drone.aircraftId);
    const nextId = AIRCRAFT_ORDER[(idx + 1) % AIRCRAFT_ORDER.length];
    switchAircraft(nextId, true);
  }

  function toggleUIHidden() {
    uiHidden = !uiHidden;
    hudEl.classList.toggle('is-hidden', uiHidden);
    btnHideUi.setAttribute('aria-pressed', String(uiHidden));
    fpvReticleEl.classList.toggle('is-visible', drone.cameraMode === 'fpv' && !uiHidden);
    showToast(uiHidden ? 'UI hidden — press H to restore' : 'UI restored');
  }

  function handleToggleCamera() {
    const mode = drone.toggleCamera();
    syncCameraUI();
    showToast(mode === 'fpv' ? 'FPV Cockpit Camera' : 'Chase Camera');
  }

  function handleToggleAutopilot() {
    const active = drone.toggleAutopilot();
    syncAutopilotUI();
    showToast(active ? 'Zen Autopilot engaged' : 'Manual flight control');
  }

  async function handleToggleAudio() {
    const enabled = await audio.toggle();
    syncAudioUI();
    showToast(enabled ? 'Procedural rotor audio enabled' : 'Audio muted');
  }

  function handleRerollSeed() {
    currentSeed = Math.floor(1000 + Math.random() * 9000);
    seedValueEl.textContent = String(currentSeed);
    terrain.setSeed(currentSeed, drone.position);
    drone.resetPosition(drone.position.x, drone.position.z);
    showToast(`Terrain Seed #${currentSeed}`);
  }

  // Click listeners (blur after click so Spacebar never re-triggers buttons)
  envButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchEnvironment(btn.dataset.env);
      btn.blur();
    });
  });

  if (btnEnvAuto) {
    btnEnvAuto.addEventListener('click', () => {
      const autoOn = envController.setAutoCycle(!envController.autoCycle);
      syncEnvAutoUI();
      showToast(autoOn ? 'Auto atmosphere cycle on' : 'Auto atmosphere paused');
      btnEnvAuto.blur();
    });
  }

  aircraftButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchAircraft(btn.dataset.aircraft);
      btn.blur();
    });
  });

  btnCamera.addEventListener('click', () => {
    handleToggleCamera();
    btnCamera.blur();
  });

  btnAutopilot.addEventListener('click', () => {
    handleToggleAutopilot();
    btnAutopilot.blur();
  });

  btnAudio.addEventListener('click', () => {
    handleToggleAudio();
    btnAudio.blur();
  });

  btnHideUi.addEventListener('click', () => {
    toggleUIHidden();
    btnHideUi.blur();
  });

  btnSeed.addEventListener('click', () => {
    handleRerollSeed();
    btnSeed.blur();
  });

  btnLegendToggle.addEventListener('click', () => {
    const collapsed = legendCard.classList.toggle('is-collapsed');
    btnLegendToggle.setAttribute('aria-expanded', String(!collapsed));
    btnLegendToggle.blur();
  });

  // Keyboard input state
  const pressedCodes = new Set();
  const flightInput = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    yawLeft: false,
    yawRight: false,
    up: false,
    down: false,
  };

  function syncFlightInput() {
    flightInput.forward = pressedCodes.has('KeyW') || pressedCodes.has('ArrowUp');
    flightInput.backward = pressedCodes.has('KeyS') || pressedCodes.has('ArrowDown');
    flightInput.left = pressedCodes.has('ArrowLeft');
    flightInput.right = pressedCodes.has('ArrowRight');
    flightInput.yawLeft = pressedCodes.has('KeyA');
    flightInput.yawRight = pressedCodes.has('KeyD');
    flightInput.up = pressedCodes.has('Space');
    flightInput.down = pressedCodes.has('ShiftLeft') || pressedCodes.has('ShiftRight');
  }

  const PREVENT_SCROLL_CODES = new Set([
    'Space',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
  ]);

  window.addEventListener('keydown', (e) => {
    if (PREVENT_SCROLL_CODES.has(e.code)) {
      e.preventDefault();
    }

    pressedCodes.add(e.code);
    syncFlightInput();

    if (e.repeat) return;

    switch (e.code) {
      case 'KeyC':
        handleToggleCamera();
        break;
      case 'KeyF':
        handleToggleAutopilot();
        break;
      case 'KeyM':
        handleToggleAudio();
        break;
      case 'KeyH':
        toggleUIHidden();
        break;
      case 'KeyR':
        handleRerollSeed();
        break;
      case 'KeyV':
        cycleAircraft();
        break;
      case 'Digit1':
        switchEnvironment(ENVIRONMENT_ORDER[0]);
        break;
      case 'Digit2':
        switchEnvironment(ENVIRONMENT_ORDER[1]);
        break;
      case 'Digit3':
        switchEnvironment(ENVIRONMENT_ORDER[2]);
        break;
      case 'Digit4':
        switchEnvironment(ENVIRONMENT_ORDER[3]);
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    pressedCodes.delete(e.code);
    syncFlightInput();
  });

  function clearKeys() {
    pressedCodes.clear();
    syncFlightInput();
  }
  window.addEventListener('blur', clearKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearKeys();
  });

  // Resize handler
  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  }
  window.addEventListener('resize', handleResize);

  // Main Animation Loop
  let lastTime = null;
  let elapsed = 0;
  let lastHudUpdate = 0;
  let lastAltStr = '';
  let lastSpdStr = '';
  let lastHdgStr = '';
  let lastCardStr = '';
  let points = 0;
  let pointsPopTimer = null;
  let rafId = 0;

  function incrementPoints() {
    points += 1;
    pointsValueEl.textContent = String(points);
    if (pointsItemEl) {
      pointsItemEl.classList.add('is-popped');
      if (pointsPopTimer) clearTimeout(pointsPopTimer);
      pointsPopTimer = setTimeout(() => {
        pointsItemEl.classList.remove('is-popped');
      }, 260);
    }
    audio.playRingChime();
    showToast(`+1 Point · Total: ${points}`);
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);

    if (lastTime === null) lastTime = now;
    const rawDt = Math.max(0.001, (now - lastTime) / 1000);
    const dt = Math.min(rawDt, 0.05);
    const envDt = Math.min(rawDt, 0.5);
    lastTime = now;
    elapsed += dt;

    // Update automatic atmosphere cycling & smooth cross-fade on wall-clock time
    const envUpdate = envController.update(envDt);
    if (envUpdate.targetChanged) {
      syncEnvironmentUI(envUpdate.targetId);
    }
    if (envUpdate.terrainDirty) {
      terrain.setEnvironment(envUpdate.blended);
    }

    // Update physics & camera
    const telemetry = drone.update(dt, flightInput, elapsed, camera);

    // Update infinite terrain chunks, water, and scenic rings
    terrain.update(dt, drone.position, elapsed, incrementPoints);

    // Update procedural audio
    audio.update(telemetry.speed, telemetry.climbRate);

    // Keep sky dome centered around camera
    skyDome.mesh.position.copy(camera.position);

    // Keep shadow frustum snapped around drone to prevent shadow shimmer
    const snapX = Math.round(drone.position.x / 4) * 4;
    const snapZ = Math.round(drone.position.z / 4) * 4;
    sun.target.position.set(snapX, 0, snapZ);
    sun.position.set(
      snapX + lights.sunDir.x * 230,
      lights.sunDir.y * 230,
      snapZ + lights.sunDir.z * 230
    );

    // Update subtle FPV reticle horizon bank
    if (drone.cameraMode === 'fpv' && !uiHidden && fpvLadderEl) {
      fpvLadderEl.style.transform = `rotate(${(-telemetry.rollRad * 0.48).toFixed(4)}rad) translateY(${(
        telemetry.pitchRad * 26
      ).toFixed(2)}px)`;
    }

    // Update DOM telemetry at ~16 Hz
    if (now - lastHudUpdate > 60) {
      lastHudUpdate = now;

      const altStr = String(Math.round(telemetry.altitude)).padStart(3, '0');
      if (altStr !== lastAltStr) {
        altValueEl.textContent = altStr;
        lastAltStr = altStr;
      }

      const spdStr = telemetry.speed.toFixed(1).padStart(4, '0');
      if (spdStr !== lastSpdStr) {
        spdValueEl.textContent = spdStr;
        lastSpdStr = spdStr;
      }

      const deg = Math.round(telemetry.headingDeg) % 360;
      const hdgStr = `${String(deg).padStart(3, '0')}°`;
      if (hdgStr !== lastHdgStr) {
        hdgValueEl.textContent = hdgStr;
        lastHdgStr = hdgStr;
      }

      const cardStr = headingToCardinal(deg);
      if (cardStr !== lastCardStr) {
        cardinalEl.textContent = cardStr;
        lastCardStr = cardStr;
      }
    }

    renderer.render(scene, camera);
  }

  // Initial state sync & start loop
  syncEnvironmentUI(envController.currentId);
  syncEnvAutoUI();
  syncAircraftUI(drone.aircraftId);
  syncCameraUI();
  syncAutopilotUI();
  syncAudioUI();

  rafId = requestAnimationFrame(animate);

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    drone.dispose();
    terrain.dispose();
    audio.dispose();
    skyDome.mesh.geometry.dispose();
    skyDome.mesh.material.dispose();
    renderer.dispose();
  });
}

initApp();
