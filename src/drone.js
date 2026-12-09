import * as THREE from 'three';
import { createAircraft } from './aircraft.js';

const MAX_ALTITUDE = 260.0;

export class DroneController {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;

    this.group = new THREE.Group();
    this.tiltGroup = new THREE.Group();
    this.tiltGroup.rotation.order = 'YXZ';
    this.group.add(this.tiltGroup);

    this.aircraftId = 'drone';
    this.aircraft = createAircraft(this.aircraftId);
    this.tiltGroup.add(this.aircraft.group);
    this.scene.add(this.group);

    // Flight state
    const startGround = this.terrain.getGroundFloorHeight(0, 0);
    this.position = new THREE.Vector3(0, startGround + 26, 0);
    this.velocity = new THREE.Vector3();
    this.yaw = 0.25;
    this.yawVelocity = 0;
    this.visualPitch = 0;
    this.visualRoll = 0;

    // Modes
    this.cameraMode = 'chase'; // 'chase' | 'fpv'
    this.cameraBlend = 0; // 0 = chase, 1 = fpv
    this.autopilot = false;

    // Camera smoothing state (locked behind aircraft heading)
    const cfg = this.aircraft.config;
    this._chaseDist = cfg.chaseDistance;
    this._chaseHeight = cfg.chaseHeight;
    const initFwdX = -Math.sin(this.yaw);
    const initFwdZ = -Math.cos(this.yaw);
    this._chasePos = new THREE.Vector3(
      this.position.x - initFwdX * this._chaseDist,
      this.position.y + this._chaseHeight,
      this.position.z - initFwdZ * this._chaseDist
    );
    this._chaseLook = new THREE.Vector3(
      this.position.x + initFwdX * 7.5,
      this.position.y + 0.65,
      this.position.z + initFwdZ * 7.5
    );
    this._chaseQuat = new THREE.Quaternion();
    this._fpvPos = new THREE.Vector3();
    this._fpvQuat = new THREE.Quaternion();
    this._fpvEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._lookMat = new THREE.Matrix4();
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._forwardVec = new THREE.Vector3();
    this._rightVec = new THREE.Vector3();

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
  }

  setAircraft(aircraftId) {
    if (this.aircraftId === aircraftId && this.aircraft) {
      return this.aircraft.config;
    }
    if (this.aircraft) {
      this.tiltGroup.remove(this.aircraft.group);
      this.aircraft.dispose();
    }
    this.aircraftId = aircraftId;
    this.aircraft = createAircraft(aircraftId);
    this.tiltGroup.add(this.aircraft.group);
    return this.aircraft.config;
  }

  resetPosition(x = 0, z = 0) {
    const floor = this.terrain.getGroundFloorHeight(x, z);
    const cfg = this.aircraft.config;
    this.position.set(x, floor + 26, z);
    this.velocity.set(0, 0, 0);
    this.yawVelocity = 0;
    this.visualPitch = 0;
    this.visualRoll = 0;
    this._chaseDist = cfg.chaseDistance;
    this._chaseHeight = cfg.chaseHeight;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    this._chasePos.set(
      x - fwdX * cfg.chaseDistance,
      this.position.y + cfg.chaseHeight,
      z - fwdZ * cfg.chaseDistance
    );
    this._chaseLook.set(x + fwdX * 7.5, this.position.y + 0.65, z + fwdZ * 7.5);
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'chase' ? 'fpv' : 'chase';
    return this.cameraMode;
  }

  toggleAutopilot() {
    this.autopilot = !this.autopilot;
    return this.autopilot;
  }

  _updateAutopilotInputs(elapsed) {
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    // Sample terrain ahead for smooth contour following
    let maxAheadGround = this.terrain.getGroundFloorHeight(this.position.x, this.position.z);
    let sumAheadGround = 0;
    const probeDistances = [16, 36, 62, 92];
    for (const d of probeDistances) {
      const gx = this.position.x + fwdX * d;
      const gz = this.position.z + fwdZ * d;
      const gh = this.terrain.getGroundFloorHeight(gx, gz);
      if (gh > maxAheadGround) maxAheadGround = gh;
      sumAheadGround += gh;
    }
    const avgAheadGround = sumAheadGround / probeDistances.length;

    // Lateral terrain clearance probes to gracefully avoid towering peaks
    const leftProbeH = Math.max(
      this.terrain.getGroundFloorHeight(
        this.position.x + (fwdX * 0.85 - rightX * 0.52) * 52,
        this.position.z + (fwdZ * 0.85 - rightZ * 0.52) * 52
      ),
      this.terrain.getGroundFloorHeight(
        this.position.x + (fwdX * 0.8 - rightX * 0.6) * 84,
        this.position.z + (fwdZ * 0.8 - rightZ * 0.6) * 84
      )
    );
    const rightProbeH = Math.max(
      this.terrain.getGroundFloorHeight(
        this.position.x + (fwdX * 0.85 + rightX * 0.52) * 52,
        this.position.z + (fwdZ * 0.85 + rightZ * 0.52) * 52
      ),
      this.terrain.getGroundFloorHeight(
        this.position.x + (fwdX * 0.8 + rightX * 0.6) * 84,
        this.position.z + (fwdZ * 0.8 + rightZ * 0.6) * 84
      )
    );

    // Gentle wandering curves
    let yawTarget =
      Math.sin(elapsed * 0.21) * 0.24 + Math.cos(elapsed * 0.11 + 1.1) * 0.16;

    // Terrain avoidance turn bias if steep peak is directly ahead
    if (maxAheadGround > this.position.y - 6) {
      const diff = rightProbeH - leftProbeH;
      // Positive yaw turns left; negative turns right
      yawTarget += Math.tanh(diff * 0.08) * 0.65;
    }

    // Subtle attraction toward nearest floating scenic ring ahead
    this._forwardVec.set(fwdX, 0, fwdZ);
    const nearestRing = this.terrain.getNearestRingAhead(this.position, this._forwardVec, 96);
    let targetAltitude =
      Math.max(maxAheadGround + 16, avgAheadGround + 21) + Math.sin(elapsed * 0.42) * 2.4;

    if (nearestRing) {
      const rx = nearestRing.x - this.position.x;
      const rz = nearestRing.z - this.position.z;
      const desiredYaw = Math.atan2(-rx, -rz);
      let deltaYaw = desiredYaw - this.yaw;
      while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
      while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
      yawTarget += THREE.MathUtils.clamp(deltaYaw * 0.75, -0.55, 0.55);
      targetAltitude = THREE.MathUtils.lerp(targetAltitude, nearestRing.y, 0.65);
    }

    const altError = targetAltitude - this.position.y;
    const verticalInput = THREE.MathUtils.clamp(altError * 0.14, -0.75, 0.9);

    return {
      pitchInput: 0.86, // Smooth cruise speed
      strafeInput: 0,
      yawInput: THREE.MathUtils.clamp(yawTarget, -0.8, 0.8),
      verticalInput,
    };
  }

  update(dt, input, elapsed, camera) {
    const clampedDt = THREE.MathUtils.clamp(dt, 0, 0.05);
    const cfg = this.aircraft.config;

    let pitchInput = 0;
    let strafeInput = 0;
    let yawInput = 0;
    let verticalInput = 0;

    if (this.autopilot) {
      const auto = this._updateAutopilotInputs(elapsed);
      pitchInput = auto.pitchInput;
      strafeInput = auto.strafeInput;
      yawInput = auto.yawInput;
      verticalInput = auto.verticalInput;
    } else {
      if (input.forward) pitchInput += 1;
      if (input.backward) pitchInput -= 1;
      if (input.right) strafeInput += 1;
      if (input.left) strafeInput -= 1;
      if (input.yawLeft) yawInput += 1;
      if (input.yawRight) yawInput -= 1;
      if (input.up) verticalInput += 1;
      if (input.down) verticalInput -= 1;
    }

    // Smooth yaw angular velocity with forgiving damping
    const yawAccel = 4.4 * cfg.turnScale;
    const yawDrag = 3.4;
    this.yawVelocity += yawInput * yawAccel * clampedDt;
    this.yawVelocity *= Math.exp(-yawDrag * clampedDt);
    this.yaw += this.yawVelocity * clampedDt;

    // Heading basis vectors
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    // Horizon-stabilized linear acceleration + smooth aerodynamic drag
    const hAccel = 36.0 * cfg.accelScale;
    const hDrag = 1.65;
    const vAccel = 26.0;
    const vDrag = 2.6;

    const accelX = (fwdX * pitchInput + rightX * strafeInput) * hAccel;
    const accelZ = (fwdZ * pitchInput + rightZ * strafeInput) * hAccel;

    this.velocity.x += accelX * clampedDt;
    this.velocity.z += accelZ * clampedDt;
    this.velocity.y += verticalInput * vAccel * clampedDt;

    const hDamp = Math.exp(-hDrag * clampedDt);
    const vDamp = Math.exp(-vDrag * clampedDt);
    this.velocity.x *= hDamp;
    this.velocity.z *= hDamp;
    this.velocity.y *= vDamp;

    // Integrate position
    this.position.addScaledVector(this.velocity, clampedDt);

    // Soft ground-clearance cushion (scales with selected aircraft size)
    const sampleOffset = Math.max(1.4, cfg.clearance * 0.7);
    const floorCenter = this.terrain.getGroundFloorHeight(this.position.x, this.position.z);
    const floorN = this.terrain.getGroundFloorHeight(this.position.x, this.position.z - sampleOffset);
    const floorS = this.terrain.getGroundFloorHeight(this.position.x, this.position.z + sampleOffset);
    const floorE = this.terrain.getGroundFloorHeight(this.position.x + sampleOffset, this.position.z);
    const floorW = this.terrain.getGroundFloorHeight(this.position.x - sampleOffset, this.position.z);
    const maxFloor = Math.max(floorCenter, floorN, floorS, floorE, floorW);
    const minY = maxFloor + cfg.clearance;

    if (this.position.y < minY + 1.6 && this.velocity.y < 0) {
      const cushion = 1 - Math.max(0, (this.position.y - minY) / 1.6);
      this.velocity.y += cushion * 32.0 * clampedDt;
    }

    if (this.position.y < minY) {
      this.position.y = THREE.MathUtils.lerp(
        this.position.y,
        minY,
        1 - Math.exp(-18 * clampedDt)
      );
      if (this.position.y < minY - 0.15) this.position.y = minY;
      if (this.velocity.y < 0) this.velocity.y *= 0.15;
    } else if (this.position.y > MAX_ALTITUDE) {
      this.position.y = MAX_ALTITUDE;
      if (this.velocity.y > 0) this.velocity.y = 0;
    }

    // Visual banking & pitching (auto-levels cleanly on input release)
    const localFwdSpeed = this.velocity.x * fwdX + this.velocity.z * fwdZ;
    const localRightSpeed = this.velocity.x * rightX + this.velocity.z * rightZ;

    const targetPitch = THREE.MathUtils.clamp(
      -localFwdSpeed * 0.012 - pitchInput * 0.11,
      -cfg.maxPitch,
      cfg.maxPitch
    );
    const targetRoll = THREE.MathUtils.clamp(
      -localRightSpeed * 0.015 - strafeInput * 0.14 + this.yawVelocity * 0.24,
      -cfg.maxRoll,
      cfg.maxRoll
    );

    const tiltSmooth = 1 - Math.exp(-8.5 * clampedDt);
    this.visualPitch = THREE.MathUtils.lerp(this.visualPitch, targetPitch, tiltSmooth);
    this.visualRoll = THREE.MathUtils.lerp(this.visualRoll, targetRoll, tiltSmooth);

    // Apply transforms to aircraft mesh
    const hoverBob = Math.sin(elapsed * 2.1) * 0.07;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
    this.tiltGroup.position.y = hoverBob;
    this.tiltGroup.rotation.x = this.visualPitch;
    this.tiltGroup.rotation.z = this.visualRoll;

    // Update animated propellers, fans, afterburners, and beacons
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.aircraft.update(clampedDt, speed, this.velocity.y, elapsed);

    // Update Chase & FPV camera blend (fixed to aircraft movement & heading)
    this._updateCamera(clampedDt, camera, fwdX, fwdZ, speed, cfg);

    return {
      altitude: Math.max(0, this.position.y - floorCenter),
      asl: this.position.y,
      speed: Math.hypot(this.velocity.x, this.velocity.y, this.velocity.z),
      horizontalSpeed: speed,
      climbRate: this.velocity.y,
      headingDeg: (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360,
      rollRad: this.visualRoll,
      pitchRad: this.visualPitch,
    };
  }

  _updateCamera(dt, camera, fwdX, fwdZ, speed, cfg) {
    const targetBlend = this.cameraMode === 'fpv' ? 1 : 0;
    this.cameraBlend = THREE.MathUtils.lerp(
      this.cameraBlend,
      targetBlend,
      1 - Math.exp(-7.5 * dt)
    );

    // Smoothly adapt chase camera framing when switching aircraft sizes
    const targetChaseDist = cfg.chaseDistance + Math.min(speed * 0.09, 2.6);
    const targetChaseHeight = cfg.chaseHeight + Math.min(speed * 0.03, 0.8);
    const frameSmooth = 1 - Math.exp(-5.0 * dt);
    this._chaseDist = THREE.MathUtils.lerp(this._chaseDist, targetChaseDist, frameSmooth);
    this._chaseHeight = THREE.MathUtils.lerp(this._chaseHeight, targetChaseHeight, frameSmooth);

    // Chase camera follows directly behind aircraft heading
    const desiredChaseX = this.position.x - fwdX * this._chaseDist;
    const desiredChaseZ = this.position.z - fwdZ * this._chaseDist;
    let desiredChaseY = this.position.y + this._chaseHeight;

    const camGround = this.terrain.getGroundFloorHeight(desiredChaseX, desiredChaseZ);
    if (desiredChaseY < camGround + 1.8) {
      desiredChaseY = camGround + 1.8;
    }

    const posAlpha = 1 - Math.exp(-6.8 * dt);
    this._chasePos.x = THREE.MathUtils.lerp(this._chasePos.x, desiredChaseX, posAlpha);
    this._chasePos.y = THREE.MathUtils.lerp(this._chasePos.y, desiredChaseY, posAlpha);
    this._chasePos.z = THREE.MathUtils.lerp(this._chasePos.z, desiredChaseZ, posAlpha);

    const lookTargetX = this.position.x + fwdX * 7.5;
    const lookTargetY = this.position.y + 0.65;
    const lookTargetZ = this.position.z + fwdZ * 7.5;
    const lookAlpha = 1 - Math.exp(-9.0 * dt);
    this._chaseLook.x = THREE.MathUtils.lerp(this._chaseLook.x, lookTargetX, lookAlpha);
    this._chaseLook.y = THREE.MathUtils.lerp(this._chaseLook.y, lookTargetY, lookAlpha);
    this._chaseLook.z = THREE.MathUtils.lerp(this._chaseLook.z, lookTargetZ, lookAlpha);

    this._lookMat.lookAt(this._chasePos, this._chaseLook, this._upVec);
    this._chaseQuat.setFromRotationMatrix(this._lookMat);

    // FPV cockpit camera positioned cleanly at aircraft nose/cockpit
    const fpvForward = -cfg.fpvOffset[2];
    this._fpvPos.set(
      this.position.x + fwdX * fpvForward,
      this.position.y + cfg.fpvOffset[1],
      this.position.z + fwdZ * fpvForward
    );
    this._fpvEuler.set(this.visualPitch * 0.62, this.yaw, this.visualRoll * 0.48, 'YXZ');
    this._fpvQuat.setFromEuler(this._fpvEuler);

    // Smoothly blend between Chase and FPV
    camera.position.lerpVectors(this._chasePos, this._fpvPos, this.cameraBlend);
    camera.quaternion.slerpQuaternions(this._chaseQuat, this._fpvQuat, this.cameraBlend);

    const chaseFov = 56 + Math.min(speed * 0.28, 7);
    const fpvFov = 74 + Math.min(speed * 0.2, 5);
    const targetFov = THREE.MathUtils.lerp(chaseFov, fpvFov, this.cameraBlend);
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    // Hide aircraft mesh in full FPV so fuselage never obstructs cockpit view
    this.group.visible = this.cameraBlend < 0.72;
  }

  dispose() {
    if (this.aircraft) {
      this.tiltGroup.remove(this.aircraft.group);
      this.aircraft.dispose();
      this.aircraft = null;
    }
    this.scene.remove(this.group);
  }
}
