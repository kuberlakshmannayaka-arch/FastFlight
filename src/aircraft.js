import * as THREE from 'three';

export const AIRCRAFT_ORDER = [
  'drone',
  'a380',
  'rafale',
  'global7500',
  'bell407',
  'wright',
];

export const AIRCRAFT_CONFIGS = {
  drone: {
    id: 'drone',
    name: 'Quadcopter',
    shortName: 'Quadcopter',
    chaseDistance: 8.4,
    chaseHeight: 2.9,
    clearance: 2.0,
    fpvOffset: [0, 0.14, -0.55],
    maxPitch: 0.38,
    maxRoll: 0.44,
    accelScale: 1.0,
    turnScale: 1.0,
    audioProfile: 'rotor',
  },
  a380: {
    id: 'a380',
    name: 'Airbus A380-800',
    shortName: 'A380-800',
    chaseDistance: 19.2,
    chaseHeight: 5.4,
    clearance: 3.4,
    fpvOffset: [0, 0.78, -5.0],
    maxPitch: 0.24,
    maxRoll: 0.34,
    accelScale: 1.15,
    turnScale: 0.78,
    audioProfile: 'jet',
  },
  rafale: {
    id: 'rafale',
    name: 'Dassault Rafale',
    shortName: 'Rafale',
    chaseDistance: 11.8,
    chaseHeight: 3.4,
    clearance: 2.3,
    fpvOffset: [0, 0.56, -1.7],
    maxPitch: 0.36,
    maxRoll: 0.56,
    accelScale: 1.35,
    turnScale: 1.24,
    audioProfile: 'jet',
  },
  global7500: {
    id: 'global7500',
    name: 'Bombardier Global 7500',
    shortName: 'Global 7500',
    chaseDistance: 14.5,
    chaseHeight: 4.0,
    clearance: 2.7,
    fpvOffset: [0, 0.52, -3.9],
    maxPitch: 0.26,
    maxRoll: 0.38,
    accelScale: 1.2,
    turnScale: 0.92,
    audioProfile: 'jet',
  },
  bell407: {
    id: 'bell407',
    name: 'Bell 407',
    shortName: 'Bell 407',
    chaseDistance: 11.4,
    chaseHeight: 3.5,
    clearance: 2.6,
    fpvOffset: [0, 0.36, -1.35],
    maxPitch: 0.34,
    maxRoll: 0.42,
    accelScale: 1.02,
    turnScale: 1.06,
    audioProfile: 'rotor',
  },
  wright: {
    id: 'wright',
    name: 'Wright Flyer (1903)',
    shortName: 'Wright Flyer',
    chaseDistance: 12.2,
    chaseHeight: 3.6,
    clearance: 2.5,
    fpvOffset: [0, 0.38, -1.6],
    maxPitch: 0.24,
    maxRoll: 0.3,
    accelScale: 0.82,
    turnScale: 0.84,
    audioProfile: 'prop',
  },
};

function makeSweptShape(points) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  return shape;
}

function extrudeFlatPlanform(points, thickness, bevel = false) {
  const shape = makeSweptShape(points);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel,
    bevelThickness: bevel ? 0.02 : 0,
    bevelSize: bevel ? 0.02 : 0,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  return geo;
}

function extrudeVerticalFin(points, thickness) {
  // Points in [zForwardNegToBackPos, yUp] -> extruded along X centered at 0
  const shape = makeSweptShape(points);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(thickness * 0.5, 0, 0);
  return geo;
}

function createSharedLights() {
  return {
    portLedMat: new THREE.MeshStandardMaterial({
      color: '#ff3b5c',
      emissive: '#ff2b4e',
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
    starboardLedMat: new THREE.MeshStandardMaterial({
      color: '#34f58c',
      emissive: '#22e67c',
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
    beaconMat: new THREE.MeshStandardMaterial({
      color: '#ffd166',
      emissive: '#ffbe3d',
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  };
}

function addNavLights(group, portPos, starboardPos, beaconPos, sharedLights, size = 0.06) {
  const ledGeo = new THREE.SphereGeometry(size, 10, 8);
  const port = new THREE.Mesh(ledGeo, sharedLights.portLedMat);
  port.position.set(...portPos);
  const starboard = new THREE.Mesh(ledGeo, sharedLights.starboardLedMat);
  starboard.position.set(...starboardPos);
  const beacon = new THREE.Mesh(ledGeo, sharedLights.beaconMat);
  beacon.position.set(...beaconPos);
  group.add(port, starboard, beacon);
}

function disposeGroup(group) {
  const geometries = new Set();
  const materials = new Set();
  group.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
      else materials.add(obj.material);
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

function createQuadcopter() {
  const group = new THREE.Group();
  const lights = createSharedLights();

  const bodyMat = new THREE.MeshStandardMaterial({ color: '#dce3ec', roughness: 0.34, metalness: 0.28 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#252c36', roughness: 0.5, metalness: 0.62 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: '#111924',
    emissive: '#38bdf8',
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.8,
  });
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#181e26', roughness: 0.4, metalness: 0.5 });
  const discMat = new THREE.MeshBasicMaterial({
    color: '#e2ecf5',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 1.18), bodyMat);
  hull.castShadow = true;
  group.add(hull);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.78), darkMat);
  canopy.position.set(0, 0.18, 0.04);
  canopy.castShadow = true;
  group.add(canopy);

  const camPod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.24), darkMat);
  camPod.position.set(0, -0.02, -0.62);
  group.add(camPod);

  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), visorMat);
  visor.position.set(0, -0.02, -0.72);
  visor.scale.set(1.15, 0.85, 0.6);
  group.add(visor);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), lights.beaconMat);
  beacon.position.set(0, 0.06, 0.6);
  group.add(beacon);

  const armAngles = [
    { angle: Math.PI * 0.25, side: 'right', dir: 1 },
    { angle: -Math.PI * 0.25, side: 'left', dir: -1 },
    { angle: Math.PI * 0.75, side: 'right', dir: -1 },
    { angle: -Math.PI * 0.75, side: 'left', dir: 1 },
  ];

  const armGeo = new THREE.BoxGeometry(0.11, 0.08, 1.05);
  const motorGeo = new THREE.CylinderGeometry(0.13, 0.14, 0.16, 12);
  const bladeGeo = new THREE.BoxGeometry(0.95, 0.02, 0.09);
  const discGeo = new THREE.RingGeometry(0.12, 0.49, 24);
  discGeo.rotateX(-Math.PI / 2);
  const ledGeo = new THREE.SphereGeometry(0.055, 10, 8);

  const rotors = [];
  const discs = [];
  for (const cfg of armAngles) {
    const armPivot = new THREE.Group();
    armPivot.rotation.y = -cfg.angle;

    const arm = new THREE.Mesh(armGeo, darkMat);
    arm.position.set(0, 0.02, -0.52);
    arm.castShadow = true;
    armPivot.add(arm);

    const motor = new THREE.Mesh(motorGeo, darkMat);
    motor.position.set(0, 0.1, -1.0);
    motor.castShadow = true;
    armPivot.add(motor);

    const led = new THREE.Mesh(ledGeo, cfg.side === 'left' ? lights.portLedMat : lights.starboardLedMat);
    led.position.set(0, -0.02, -1.0);
    armPivot.add(led);

    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(0, 0.19, -1.0);
    rotorGroup.userData.spinDir = cfg.dir;

    const bladeA = new THREE.Mesh(bladeGeo, bladeMat);
    const bladeB = new THREE.Mesh(bladeGeo, bladeMat);
    bladeB.rotation.y = Math.PI / 2;
    rotorGroup.add(bladeA, bladeB);

    const disc = new THREE.Mesh(discGeo, discMat.clone());
    rotorGroup.add(disc);
    armPivot.add(rotorGroup);
    group.add(armPivot);

    rotors.push(rotorGroup);
    discs.push(disc);
  }

  return {
    group,
    config: AIRCRAFT_CONFIGS.drone,
    update(dt, speed, climbRate, elapsed) {
      const rate = 24 + speed * 1.1 + Math.max(0, climbRate) * 1.4;
      for (let i = 0; i < rotors.length; i++) {
        rotors[i].rotation.y += rate * rotors[i].userData.spinDir * dt;
        discs[i].material.opacity = THREE.MathUtils.clamp(0.12 + speed * 0.008, 0.12, 0.3);
      }
      lights.beaconMat.emissiveIntensity = 0.7 + 0.8 * Math.max(0, Math.sin(elapsed * 4.5));
    },
    dispose: () => disposeGroup(group),
  };
}

function createAirbusA380() {
  const group = new THREE.Group();
  const lights = createSharedLights();

  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f3f6fa', roughness: 0.32, metalness: 0.18 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#c8d2de', roughness: 0.42, metalness: 0.22 });
  const tailBlueMat = new THREE.MeshStandardMaterial({ color: '#1b3d70', roughness: 0.35, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#141e2c', roughness: 0.12, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#262e3a', roughness: 0.48, metalness: 0.65 });
  const fanMat = new THREE.MeshStandardMaterial({ color: '#505b69', roughness: 0.35, metalness: 0.75 });

  // Double-deck widebody fuselage
  const lowerHullGeo = new THREE.CylinderGeometry(0.68, 0.68, 8.6, 20);
  lowerHullGeo.rotateX(Math.PI / 2);
  const lowerHull = new THREE.Mesh(lowerHullGeo, whiteMat);
  lowerHull.scale.set(0.94, 1.18, 1);
  lowerHull.castShadow = true;
  group.add(lowerHull);

  // Upper deck hump
  const upperHullGeo = new THREE.CylinderGeometry(0.56, 0.58, 6.8, 18);
  upperHullGeo.rotateX(Math.PI / 2);
  const upperHull = new THREE.Mesh(upperHullGeo, whiteMat);
  upperHull.position.set(0, 0.32, -0.3);
  upperHull.scale.set(0.92, 1.0, 1);
  upperHull.castShadow = true;
  group.add(upperHull);

  // Sculpted nose cone
  const noseGeo = new THREE.SphereGeometry(0.68, 18, 14);
  const nose = new THREE.Mesh(noseGeo, whiteMat);
  nose.position.set(0, 0.08, -4.3);
  nose.scale.set(0.92, 1.12, 1.9);
  nose.castShadow = true;
  group.add(nose);

  // Wrap-around cockpit windshield
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.58), glassMat);
  cockpit.position.set(0, 0.44, -4.65);
  cockpit.rotation.x = 0.24;
  group.add(cockpit);

  // Subtle double-deck window dark strips
  const winStripLower = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.09, 6.9), glassMat);
  winStripLower.position.set(0, 0.05, -0.2);
  const winStripUpper = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 6.0), glassMat);
  winStripUpper.position.set(0, 0.42, -0.35);
  group.add(winStripLower, winStripUpper);

  // Tapered tail cone
  const tailConeGeo = new THREE.ConeGeometry(0.66, 2.6, 18);
  tailConeGeo.rotateX(Math.PI / 2);
  const tailCone = new THREE.Mesh(tailConeGeo, whiteMat);
  tailCone.position.set(0, 0.16, 5.55);
  tailCone.scale.set(0.9, 1.08, 1);
  tailCone.castShadow = true;
  group.add(tailCone);

  // Belly wing-root fairing
  const fairing = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 3.2), bellyMat);
  fairing.position.set(0, -0.58, 0.1);
  group.add(fairing);

  // Swept main wings (left & right with slight dihedral + winglets)
  const rightWingGeo = extrudeFlatPlanform(
    [
      [0.45, 1.4],
      [6.2, -1.7],
      [6.2, -2.5],
      [0.45, -1.35],
    ],
    0.13,
    true
  );
  const rightWing = new THREE.Mesh(rightWingGeo, bellyMat);
  rightWing.position.set(0, -0.42, 0);
  rightWing.rotation.z = 0.055;
  rightWing.castShadow = true;
  group.add(rightWing);

  const leftWingGeo = extrudeFlatPlanform(
    [
      [-0.45, 1.4],
      [-0.45, -1.35],
      [-6.2, -2.5],
      [-6.2, -1.7],
    ],
    0.13,
    true
  );
  const leftWing = new THREE.Mesh(leftWingGeo, bellyMat);
  leftWing.position.set(0, -0.42, 0);
  leftWing.rotation.z = -0.055;
  leftWing.castShadow = true;
  group.add(leftWing);

  // Iconic A380 wingtip fences
  const fenceGeo = new THREE.BoxGeometry(0.05, 0.45, 0.72);
  const fenceR = new THREE.Mesh(fenceGeo, tailBlueMat);
  fenceR.position.set(6.16, -0.02, 2.1);
  const fenceL = new THREE.Mesh(fenceGeo, tailBlueMat);
  fenceL.position.set(-6.16, -0.02, 2.1);
  group.add(fenceR, fenceL);

  // Horizontal tailplane
  const hTailR = new THREE.Mesh(
    extrudeFlatPlanform(
      [
        [0.2, -4.1],
        [2.35, -5.2],
        [2.35, -5.75],
        [0.2, -5.55],
      ],
      0.09
    ),
    bellyMat
  );
  hTailR.position.set(0, 0.25, 0);
  const hTailL = new THREE.Mesh(
    extrudeFlatPlanform(
      [
        [-0.2, -4.1],
        [-0.2, -5.55],
        [-2.35, -5.75],
        [-2.35, -5.2],
      ],
      0.09
    ),
    bellyMat
  );
  hTailL.position.set(0, 0.25, 0);
  group.add(hTailR, hTailL);

  // Tall swept vertical tail stabilizer
  const vTailGeo = extrudeVerticalFin(
    [
      [3.35, 0.45],
      [5.35, 3.0],
      [6.35, 3.0],
      [5.75, 0.45],
    ],
    0.14
  );
  const vTail = new THREE.Mesh(vTailGeo, tailBlueMat);
  vTail.castShadow = true;
  group.add(vTail);

  // 4 underwing turbofan engines with spinning intake fans
  const engineSpecs = [
    { x: -2.05, y: -0.78, z: -0.25 },
    { x: 2.05, y: -0.78, z: -0.25 },
    { x: -3.85, y: -0.62, z: 0.75 },
    { x: 3.85, y: -0.62, z: 0.75 },
  ];
  const nacelleGeo = new THREE.CylinderGeometry(0.32, 0.29, 1.35, 16);
  nacelleGeo.rotateX(Math.PI / 2);
  const intakeGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.14, 14);
  intakeGeo.rotateX(Math.PI / 2);
  const pylonGeo = new THREE.BoxGeometry(0.12, 0.44, 0.95);
  const fanBladeGeo = new THREE.BoxGeometry(0.46, 0.04, 0.03);

  const fans = [];
  for (const eng of engineSpecs) {
    const pylon = new THREE.Mesh(pylonGeo, bellyMat);
    pylon.position.set(eng.x, eng.y + 0.25, eng.z + 0.15);
    group.add(pylon);

    const nacelle = new THREE.Mesh(nacelleGeo, whiteMat);
    nacelle.position.set(eng.x, eng.y, eng.z);
    nacelle.castShadow = true;
    group.add(nacelle);

    const intake = new THREE.Mesh(intakeGeo, darkMat);
    intake.position.set(eng.x, eng.y, eng.z - 0.64);
    group.add(intake);

    const exhaust = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.42, 12).rotateX(Math.PI / 2),
      darkMat
    );
    exhaust.position.set(eng.x, eng.y, eng.z + 0.74);
    group.add(exhaust);

    const fan = new THREE.Group();
    fan.position.set(eng.x, eng.y, eng.z - 0.62);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(fanBladeGeo, fanMat);
      blade.rotation.z = (b * Math.PI) / 3;
      fan.add(blade);
    }
    group.add(fan);
    fans.push(fan);
  }

  addNavLights(group, [-6.2, -0.05, 2.1], [6.2, -0.05, 2.1], [0, 3.0, 6.2], lights, 0.085);

  return {
    group,
    config: AIRCRAFT_CONFIGS.a380,
    update(dt, speed, _climb, elapsed) {
      const spin = 16 + speed * 1.4;
      for (const f of fans) f.rotation.z += spin * dt;
      lights.beaconMat.emissiveIntensity = 0.4 + 1.8 * Math.pow(Math.max(0, Math.sin(elapsed * 3.2)), 6);
    },
    dispose: () => disposeGroup(group),
  };
}

function createDassaultRafale() {
  const group = new THREE.Group();
  const lights = createSharedLights();

  const airframeMat = new THREE.MeshStandardMaterial({ color: '#616d7a', roughness: 0.38, metalness: 0.42 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#272f38', roughness: 0.5, metalness: 0.65 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: '#d8a84e',
    emissive: '#3a290b',
    emissiveIntensity: 0.25,
    roughness: 0.14,
    metalness: 0.68,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: '#7cd8ff',
    transparent: true,
    opacity: 0.72,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: '#ffbe6b',
    transparent: true,
    opacity: 0.85,
  });

  // Sleek central fuselage
  const spineGeo = new THREE.CylinderGeometry(0.36, 0.48, 4.8, 12);
  spineGeo.rotateX(Math.PI / 2);
  const spine = new THREE.Mesh(spineGeo, airframeMat);
  spine.scale.set(1.22, 0.78, 1);
  spine.position.set(0, 0.02, 0.35);
  spine.castShadow = true;
  group.add(spine);

  // Pointed fighter radome nose
  const noseGeo = new THREE.ConeGeometry(0.42, 2.45, 14);
  noseGeo.rotateX(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, darkMat);
  nose.scale.set(1.0, 0.78, 1);
  nose.position.set(0, 0.0, -3.2);
  nose.castShadow = true;
  group.add(nose);

  // Bubble canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), canopyMat);
  canopy.position.set(0, 0.34, -1.3);
  canopy.scale.set(0.88, 0.82, 2.85);
  group.add(canopy);

  // Twin side air intakes
  const intakeGeo = new THREE.BoxGeometry(0.34, 0.32, 1.9);
  const intakeL = new THREE.Mesh(intakeGeo, darkMat);
  intakeL.position.set(-0.46, -0.05, -0.35);
  const intakeR = new THREE.Mesh(intakeGeo, darkMat);
  intakeR.position.set(0.46, -0.05, -0.35);
  group.add(intakeL, intakeR);

  // Signature close-coupled delta wings
  const deltaWingGeo = extrudeFlatPlanform(
    [
      [0.36, 0.65],
      [2.5, -2.0],
      [2.5, -2.35],
      [0.36, -2.2],
      [-0.36, -2.2],
      [-2.5, -2.35],
      [-2.5, -2.0],
      [-0.36, 0.65],
    ],
    0.09,
    true
  );
  const deltaWings = new THREE.Mesh(deltaWingGeo, airframeMat);
  deltaWings.position.set(0, -0.04, 0);
  deltaWings.castShadow = true;
  group.add(deltaWings);

  // Forward canard foreplanes
  const canardR = new THREE.Mesh(
    extrudeFlatPlanform(
      [
        [0.38, 1.55],
        [1.4, 0.85],
        [1.4, 0.58],
        [0.38, 0.88],
      ],
      0.06
    ),
    airframeMat
  );
  canardR.position.set(0, 0.14, 0);
  canardR.rotation.x = 0.05;
  const canardL = new THREE.Mesh(
    extrudeFlatPlanform(
      [
        [-0.38, 1.55],
        [-0.38, 0.88],
        [-1.4, 0.58],
        [-1.4, 0.85],
      ],
      0.06
    ),
    airframeMat
  );
  canardL.position.set(0, 0.14, 0);
  canardL.rotation.x = 0.05;
  group.add(canardR, canardL);

  // Swept vertical tailfin
  const vTail = new THREE.Mesh(
    extrudeVerticalFin(
      [
        [1.1, 0.25],
        [2.35, 1.75],
        [2.95, 1.75],
        [2.75, 0.25],
      ],
      0.08
    ),
    airframeMat
  );
  vTail.castShadow = true;
  group.add(vTail);

  // Wingtip rails
  const railGeo = new THREE.BoxGeometry(0.08, 0.08, 1.15);
  const railL = new THREE.Mesh(railGeo, darkMat);
  railL.position.set(-2.54, -0.04, 2.05);
  const railR = new THREE.Mesh(railGeo, darkMat);
  railR.position.set(2.54, -0.04, 2.05);
  group.add(railL, railR);

  // Twin rear nozzles & afterburners
  const nozzleGeo = new THREE.CylinderGeometry(0.21, 0.24, 0.5, 14);
  nozzleGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.18, 1.15, 12);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.55);

  const afterburners = [];
  for (const sx of [-0.26, 0.26]) {
    const nozzle = new THREE.Mesh(nozzleGeo, darkMat);
    nozzle.position.set(sx, 0.02, 2.75);
    group.add(nozzle);

    const outerFlame = new THREE.Mesh(flameGeo, flameMat);
    outerFlame.position.set(sx, 0.02, 2.95);
    const innerFlame = new THREE.Mesh(flameGeo, flameCoreMat);
    innerFlame.scale.set(0.65, 0.65, 0.65);
    outerFlame.add(innerFlame);
    group.add(outerFlame);
    afterburners.push(outerFlame);
  }

  addNavLights(group, [-2.58, -0.04, 2.05], [2.58, -0.04, 2.05], [0, 1.78, 2.9], lights, 0.055);

  return {
    group,
    config: AIRCRAFT_CONFIGS.rafale,
    update(_dt, speed, _climb, elapsed) {
      const thrust = THREE.MathUtils.clamp(0.35 + speed / 22, 0.35, 1.6);
      const flicker = 0.92 + Math.sin(elapsed * 42) * 0.08;
      for (const ab of afterburners) {
        ab.scale.set(0.75 + thrust * 0.2, 0.75 + thrust * 0.2, thrust * flicker);
      }
      flameMat.opacity = THREE.MathUtils.clamp(0.35 + speed * 0.025, 0.35, 0.85);
      lights.beaconMat.emissiveIntensity = 0.6 + 1.2 * Math.max(0, Math.sin(elapsed * 5.0));
    },
    dispose: () => disposeGroup(group),
  };
}

function createGlobal7500() {
  const group = new THREE.Group();
  const lights = createSharedLights();

  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: 0.28, metalness: 0.22 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#1d3557', roughness: 0.35, metalness: 0.35 });
  const silverMat = new THREE.MeshStandardMaterial({ color: '#c4ceda', roughness: 0.32, metalness: 0.48 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#141e2b', roughness: 0.12, metalness: 0.86 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#242c37', roughness: 0.48, metalness: 0.65 });

  // Slender ultra-long-range business jet fuselage
  const hullGeo = new THREE.CylinderGeometry(0.42, 0.42, 6.9, 18);
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, whiteMat);
  hull.castShadow = true;
  group.add(hull);

  // Streamlined nose
  const noseGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const nose = new THREE.Mesh(noseGeo, whiteMat);
  nose.position.set(0, -0.02, -3.45);
  nose.scale.set(0.95, 0.95, 2.35);
  nose.castShadow = true;
  group.add(nose);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.56), glassMat);
  windshield.position.set(0, 0.24, -3.72);
  windshield.rotation.x = 0.28;
  group.add(windshield);

  // Crisp cheatline & cabin windows
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 6.2), accentMat);
  stripe.position.set(0, -0.05, 0.05);
  const winStrip = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 4.9), glassMat);
  winStrip.position.set(0, 0.11, -0.2);
  group.add(stripe, winStrip);

  // Tapered tail cone
  const tailGeo = new THREE.ConeGeometry(0.42, 2.1, 16);
  tailGeo.rotateX(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, whiteMat);
  tail.position.set(0, 0.05, 4.5);
  tail.castShadow = true;
  group.add(tail);

  // Slept high-aspect transonic wings + blended winglets
  const wingR = new THREE.Mesh(
    extrudeFlatPlanform(
      [
        [0.32, 0.65],
        [4.2, -1.25],
        [4.2, -1.78],
        [0.32, -1.05],
      ],
      0.09,
      true
    ),
    silverMat
  );
  wingR.position.set(0, -0.22, 0);
  wingR.rotation.z = 0.045;
  wingR.castShadow = true;

  const wingL = new THREE.Mesh(
    extrudeFlatPlanform(
      [
        [-0.32, 0.65],
        [-0.32, -1.05],
        [-4.2, -1.78],
        [-4.2, -1.25],
      ],
      0.09,
      true
    ),
    silverMat
  );
  wingL.position.set(0, -0.22, 0);
  wingL.rotation.z = -0.045;
  wingL.castShadow = true;
  group.add(wingR, wingL);

  const wingletGeo = new THREE.BoxGeometry(0.06, 0.45, 0.48);
  const wingletR = new THREE.Mesh(wingletGeo, accentMat);
  wingletR.position.set(4.24, 0.16, 1.52);
  wingletR.rotation.z = -0.22;
  const wingletL = new THREE.Mesh(wingletGeo, accentMat);
  wingletL.position.set(-4.24, 0.16, 1.52);
  wingletL.rotation.z = 0.22;
  group.add(wingletR, wingletL);

  // Signature T-Tail
  const vFin = new THREE.Mesh(
    extrudeVerticalFin(
      [
        [2.75, 0.25],
        [4.1, 2.05],
        [4.95, 2.05],
        [4.5, 0.25],
      ],
      0.1
    ),
    accentMat
  );
  vFin.castShadow = true;
  group.add(vFin);

  const tTail = new THREE.Mesh(
    extrudeFlatPlanform(
      [
        [0, -3.95],
        [1.58, -4.7],
        [1.58, -5.12],
        [0, -4.95],
        [-1.58, -5.12],
        [-1.58, -4.7],
      ],
      0.07
    ),
    whiteMat
  );
  tTail.position.set(0, 2.05, 0);
  tTail.castShadow = true;
  group.add(tTail);

  // Twin rear-fuselage engines
  const engGeo = new THREE.CylinderGeometry(0.24, 0.21, 1.25, 14);
  engGeo.rotateX(Math.PI / 2);
  const pylonGeo = new THREE.BoxGeometry(0.45, 0.08, 0.65);
  const fanBladeGeo = new THREE.BoxGeometry(0.36, 0.035, 0.03);
  const fans = [];

  for (const sx of [-0.66, 0.66]) {
    const pylon = new THREE.Mesh(pylonGeo, silverMat);
    pylon.position.set(sx * 0.56, 0.16, 2.35);
    group.add(pylon);

    const eng = new THREE.Mesh(engGeo, whiteMat);
    eng.position.set(sx, 0.18, 2.35);
    eng.castShadow = true;
    group.add(eng);

    const intakeRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.1, 14).rotateX(Math.PI / 2),
      darkMat
    );
    intakeRing.position.set(sx, 0.18, 1.72);
    group.add(intakeRing);

    const fan = new THREE.Group();
    fan.position.set(sx, 0.18, 1.74);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(fanBladeGeo, darkMat);
      blade.rotation.z = (b * Math.PI) / 3;
      fan.add(blade);
    }
    group.add(fan);
    fans.push(fan);
  }

  addNavLights(group, [-4.26, 0.26, 1.52], [4.26, 0.26, 1.52], [0, 2.1, 4.9], lights, 0.07);

  return {
    group,
    config: AIRCRAFT_CONFIGS.global7500,
    update(dt, speed, _climb, elapsed) {
      const spin = 18 + speed * 1.4;
      for (const f of fans) f.rotation.z += spin * dt;
      lights.beaconMat.emissiveIntensity = 0.5 + 1.5 * Math.max(0, Math.sin(elapsed * 3.8));
    },
    dispose: () => disposeGroup(group),
  };
}

function createBell407() {
  const group = new THREE.Group();
  const lights = createSharedLights();

  const navyMat = new THREE.MeshStandardMaterial({ color: '#1f3b5c', roughness: 0.34, metalness: 0.3 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.32, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#13202e', roughness: 0.12, metalness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#333d4a', roughness: 0.45, metalness: 0.65 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#1b2129', roughness: 0.4, metalness: 0.5 });
  const discMat = new THREE.MeshBasicMaterial({
    color: '#dce8f5',
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Teardrop fuselage cabin
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.74, 18, 14), navyMat);
  cabin.scale.set(0.95, 0.92, 1.95);
  cabin.position.set(0, 0.08, -0.2);
  cabin.castShadow = true;
  group.add(cabin);

  // Lower trim stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 2.0), trimMat);
  stripe.position.set(0, -0.08, -0.15);
  group.add(stripe);

  // Panoramic cockpit glass bubble
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), glassMat);
  canopy.scale.set(0.92, 0.84, 1.4);
  canopy.position.set(0, 0.16, -0.78);
  group.add(canopy);

  // Upper turbine cowling
  const cowling = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.42, 1.45), trimMat);
  cowling.position.set(0, 0.72, 0.15);
  cowling.castShadow = true;
  group.add(cowling);

  // Tail boom
  const boomGeo = new THREE.CylinderGeometry(0.11, 0.22, 3.0, 12);
  boomGeo.rotateX(Math.PI / 2);
  const boom = new THREE.Mesh(boomGeo, navyMat);
  boom.position.set(0, 0.26, 2.15);
  boom.castShadow = true;
  group.add(boom);

  // Horizontal stabilizer & endplates
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.36), trimMat);
  hStab.position.set(0, 0.26, 2.65);
  const endplateL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.34), navyMat);
  endplateL.position.set(-0.72, 0.26, 2.65);
  const endplateR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.34), navyMat);
  endplateR.position.set(0.72, 0.26, 2.65);
  group.add(hStab, endplateL, endplateR);

  // Vertical tailfin
  const tailFin = new THREE.Mesh(
    extrudeVerticalFin(
      [
        [3.1, 0.05],
        [3.55, 0.92],
        [3.85, 0.92],
        [3.65, -0.25],
        [3.35, -0.25],
      ],
      0.08
    ),
    trimMat
  );
  group.add(tailFin);

  // Tubular landing skids
  const skidGeo = new THREE.CylinderGeometry(0.045, 0.045, 2.75, 10);
  skidGeo.rotateX(Math.PI / 2);
  const strutGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8);
  for (const sx of [-0.66, 0.66]) {
    const skid = new THREE.Mesh(skidGeo, metalMat);
    skid.position.set(sx, -0.82, -0.1);
    skid.castShadow = true;
    group.add(skid);

    for (const sz of [-0.75, 0.55]) {
      const strut = new THREE.Mesh(strutGeo, metalMat);
      strut.position.set(sx * 0.85, -0.56, sz);
      strut.rotation.z = sx > 0 ? 0.3 : -0.3;
      group.add(strut);
    }
  }

  // Main 4-blade rotor + blur disc
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.35, 10), metalMat);
  mast.position.set(0, 1.04, 0.0);
  group.add(mast);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.18, 0.0);
  const mainBladeGeo = new THREE.BoxGeometry(5.6, 0.03, 0.18);
  const mainBladeA = new THREE.Mesh(mainBladeGeo, bladeMat);
  const mainBladeB = new THREE.Mesh(mainBladeGeo, bladeMat);
  mainBladeB.rotation.y = Math.PI / 2;
  const mainDisc = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 2.82, 32).rotateX(-Math.PI / 2),
    discMat
  );
  mainRotor.add(mainBladeA, mainBladeB, mainDisc);
  group.add(mainRotor);

  // 2-blade tail rotor on port side
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-0.14, 0.42, 3.56);
  const tailBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.92, 0.09), trimMat);
  tailRotor.add(tailBlade);
  group.add(tailRotor);

  addNavLights(group, [-0.74, 0.26, 2.65], [0.74, 0.26, 2.65], [0, 0.94, 3.7], lights, 0.055);

  return {
    group,
    config: AIRCRAFT_CONFIGS.bell407,
    update(dt, speed, climbRate, elapsed) {
      const rate = 20 + speed * 0.7 + Math.max(0, climbRate) * 1.1;
      mainRotor.rotation.y += rate * dt;
      tailRotor.rotation.x += rate * 2.4 * dt;
      discMat.opacity = THREE.MathUtils.clamp(0.14 + speed * 0.006, 0.14, 0.28);
      lights.beaconMat.emissiveIntensity = 0.6 + 1.3 * Math.max(0, Math.sin(elapsed * 4.2));
    },
    dispose: () => disposeGroup(group),
  };
}

function createWrightFlyer() {
  const group = new THREE.Group();
  const lights = createSharedLights();

  const canvasMat = new THREE.MeshStandardMaterial({
    color: '#ece2ca',
    roughness: 0.85,
    metalness: 0.02,
  });
  const spruceMat = new THREE.MeshStandardMaterial({
    color: '#7f5532',
    roughness: 0.75,
    metalness: 0.05,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#2c3035',
    roughness: 0.55,
    metalness: 0.72,
  });
  const pilotMat = new THREE.MeshStandardMaterial({
    color: '#433831',
    roughness: 0.82,
  });
  const propDiscMat = new THREE.MeshBasicMaterial({
    color: '#d9c6a3',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Lower & upper biplane wings (wide muslin wingspan)
  const wingGeo = new THREE.BoxGeometry(8.2, 0.06, 1.32);
  const lowerWing = new THREE.Mesh(wingGeo, canvasMat);
  lowerWing.position.set(0, -0.35, 0);
  lowerWing.castShadow = true;

  const upperWing = new THREE.Mesh(wingGeo, canvasMat);
  upperWing.position.set(0, 0.82, 0);
  upperWing.castShadow = true;
  group.add(lowerWing, upperWing);

  // Spruce interplane struts connecting upper & lower wings
  const strutGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.17, 6);
  for (const sx of [-3.6, -2.2, -0.85, 0.85, 2.2, 3.6]) {
    for (const sz of [-0.46, 0.46]) {
      const strut = new THREE.Mesh(strutGeo, spruceMat);
      strut.position.set(sx, 0.235, sz);
      strut.castShadow = true;
      group.add(strut);
    }
  }

  // Twin lower wooden skids & forward canard booms
  const skidGeo = new THREE.BoxGeometry(0.06, 0.06, 3.85);
  for (const sx of [-0.65, 0.65]) {
    const skid = new THREE.Mesh(skidGeo, spruceMat);
    skid.position.set(sx, -0.78, -0.68);
    skid.castShadow = true;
    group.add(skid);

    // Forward boom risers to front elevator
    const boomTop = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 2.15), spruceMat);
    boomTop.position.set(sx, -0.18, -1.55);
    boomTop.rotation.x = 0.14;
    group.add(boomTop);

    // Skid support posts
    for (const sz of [-0.4, 0.35]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 6), spruceMat);
      post.position.set(sx, -0.56, sz);
      group.add(post);
    }
  }

  // Iconic forward biplane elevator (canard)
  const elevGeo = new THREE.BoxGeometry(2.35, 0.045, 0.55);
  const elevBottom = new THREE.Mesh(elevGeo, canvasMat);
  elevBottom.position.set(0, -0.45, -2.35);
  const elevTop = new THREE.Mesh(elevGeo, canvasMat);
  elevTop.position.set(0, -0.05, -2.35);
  group.add(elevBottom, elevTop);

  // Rear wooden tail booms + twin vertical rudder
  for (const sx of [-0.52, 0.52]) {
    const tailBoomTop = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 2.0), spruceMat);
    tailBoomTop.position.set(sx, 0.42, 1.45);
    tailBoomTop.rotation.x = -0.16;
    const tailBoomBot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 2.0), spruceMat);
    tailBoomBot.position.set(sx, -0.08, 1.45);
    tailBoomBot.rotation.x = 0.1;
    group.add(tailBoomTop, tailBoomBot);
  }

  const rudderGeo = new THREE.BoxGeometry(0.045, 1.1, 0.48);
  const rudderL = new THREE.Mesh(rudderGeo, canvasMat);
  rudderL.position.set(-0.24, 0.24, 2.38);
  const rudderR = new THREE.Mesh(rudderGeo, canvasMat);
  rudderR.position.set(0.24, 0.24, 2.38);
  group.add(rudderL, rudderR);

  // Engine block & prone pilot on lower wing
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.45), ironMat);
  engine.position.set(0.38, -0.16, -0.05);
  const pilotTorso = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.95), pilotMat);
  pilotTorso.position.set(-0.22, -0.22, -0.1);
  const pilotHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), pilotMat);
  pilotHead.position.set(-0.22, -0.14, -0.62);
  group.add(engine, pilotTorso, pilotHead);

  // Twin counter-rotating rear pusher propellers
  const propBladeGeo = new THREE.BoxGeometry(1.45, 0.1, 0.03);
  const propDiscGeo = new THREE.RingGeometry(0.14, 0.74, 24);
  const props = [];

  for (const [idx, sx] of [-1.05, 1.05].entries()) {
    const propGroup = new THREE.Group();
    propGroup.position.set(sx, 0.24, 0.82);
    propGroup.userData.spinDir = idx === 0 ? 1 : -1;

    const blade = new THREE.Mesh(propBladeGeo, spruceMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8).rotateX(Math.PI / 2), ironMat);
    const disc = new THREE.Mesh(propDiscGeo, propDiscMat);
    propGroup.add(blade, hub, disc);
    group.add(propGroup);
    props.push(propGroup);
  }

  addNavLights(group, [-4.12, 0.82, 0], [4.12, 0.82, 0], [0, 0.82, 2.38], lights, 0.05);

  return {
    group,
    config: AIRCRAFT_CONFIGS.wright,
    update(dt, speed, _climb, elapsed) {
      const spin = 18 + speed * 1.45;
      for (const p of props) {
        p.rotation.z += spin * p.userData.spinDir * dt;
      }
      lights.beaconMat.emissiveIntensity = 0.4 + 0.8 * Math.max(0, Math.sin(elapsed * 3.0));
    },
    dispose: () => disposeGroup(group),
  };
}

export function createAircraft(id) {
  switch (id) {
    case 'a380':
      return createAirbusA380();
    case 'rafale':
      return createDassaultRafale();
    case 'global7500':
      return createGlobal7500();
    case 'bell407':
      return createBell407();
    case 'wright':
      return createWrightFlyer();
    case 'drone':
    default:
      return createQuadcopter();
  }
}
