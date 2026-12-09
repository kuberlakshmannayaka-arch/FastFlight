import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createNoise2D } from 'simplex-noise';

export const CHUNK_SIZE = 160;
export const CHUNK_SEGMENTS = 44;
export const GRID_RADIUS = 3; // 7x7 grid centered on the drone

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashChunkCoords(seed, cx, cz) {
  let h = (seed ^ Math.imul(cx, 374761393) ^ Math.imul(cz, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function distPointToSegmentSq(px, py, pz, ax, ay, az, bx, by, bz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq <= 1e-8) {
    const dx = px - ax;
    const dy = py - ay;
    const dz = pz - az;
    return dx * dx + dy * dy + dz * dz;
  }
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq)
  );
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

export class TerrainManager {
  constructor(scene, initialSeed, initialEnv) {
    this.scene = scene;
    this.seed = initialSeed;
    this.env = initialEnv;

    this.chunks = new Map();
    this.lastChunkX = null;
    this.lastChunkZ = null;

    this._initNoise(initialSeed);
    this._initSharedAssets();
    this._initWater();

    // Reusable objects to prevent per-frame GC allocations
    this._tempMatrix = new THREE.Matrix4();
    this._tempPos = new THREE.Vector3();
    this._tempQuat = new THREE.Quaternion();
    this._tempScale = new THREE.Vector3();
    this._tempEuler = new THREE.Euler();
    this._tempColor = new THREE.Color();
    this._prevDronePos = null;
    this._paletteColors = {
      sand: new THREE.Color(),
      grass: new THREE.Color(),
      forest: new THREE.Color(),
      rock: new THREE.Color(),
      snow: new THREE.Color(),
    };
    this._syncPaletteColors(initialEnv.palette);

    this.updateChunksAround(0, 0);
  }

  _initNoise(seed) {
    this.continentalNoise = createNoise2D(mulberry32(seed + 101));
    this.hillNoise = createNoise2D(mulberry32(seed + 202));
    this.ridgeNoise = createNoise2D(mulberry32(seed + 303));
    this.detailNoise = createNoise2D(mulberry32(seed + 404));
    this.forestNoise = createNoise2D(mulberry32(seed + 505));
  }

  _initSharedAssets() {
    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: false,
    });

    // Stylized 3-tier pine foliage geometry
    const tier1 = new THREE.ConeGeometry(1.75, 2.8, 7);
    tier1.translate(0, 3.0, 0);
    const tier2 = new THREE.ConeGeometry(1.38, 2.5, 7);
    tier2.rotateY(0.45);
    tier2.translate(0, 4.45, 0);
    const tier3 = new THREE.ConeGeometry(0.95, 2.1, 7);
    tier3.rotateY(0.9);
    tier3.translate(0, 5.75, 0);
    this.treeFoliageGeo = mergeGeometries([tier1, tier2, tier3]);
    tier1.dispose();
    tier2.dispose();
    tier3.dispose();

    this.treeFoliageMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.env.treeFoliageColor),
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    });

    this.treeTrunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 2.4, 6);
    this.treeTrunkGeo.translate(0, 1.2, 0);
    this.treeTrunkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.env.treeTrunkColor),
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
    });

    // Low-poly sculpted boulder geometry
    this.rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const posAttr = this.rockGeo.attributes.position;
    const rng = mulberry32(9917);
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const jitter = 0.86 + rng() * 0.28;
      posAttr.setXYZ(i, vx * jitter, vy * (0.85 + rng() * 0.2), vz * jitter);
    }
    this.rockGeo.computeVertexNormals();

    this.rockMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.env.rockColor),
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    });

    // Floating scenic waypoint ring
    this.ringGeo = new THREE.TorusGeometry(4.4, 0.22, 8, 28);
    this.ringMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.env.ringColor),
      emissive: new THREE.Color(this.env.ringColor),
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.4,
    });
  }

  _initWater() {
    const waterGeo = new THREE.PlaneGeometry(2000, 2000, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.env.waterColor),
      emissive: new THREE.Color(this.env.waterEmissive),
      emissiveIntensity: 0.35,
      roughness: 0.16,
      metalness: 0.42,
      transparent: true,
      opacity: this.env.waterOpacity,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.receiveShadow = true;
    this.waterMesh.position.y = this.env.waterLevel;
    this.waterMesh.visible = this.env.waterEnabled;
    this.scene.add(this.waterMesh);
  }

  _syncPaletteColors(palette) {
    this._paletteColors.sand.set(palette.sand);
    this._paletteColors.grass.set(palette.grass);
    this._paletteColors.forest.set(palette.forest);
    this._paletteColors.rock.set(palette.rock);
    this._paletteColors.snow.set(palette.snow);
  }

  setEnvironment(env) {
    this.env = env;
    this._syncPaletteColors(env.palette);

    this.treeFoliageMat.color.set(env.treeFoliageColor);
    this.treeTrunkMat.color.set(env.treeTrunkColor);
    this.rockMat.color.set(env.rockColor);
    this.ringMat.color.set(env.ringColor);
    this.ringMat.emissive.set(env.ringColor);

    const treeAlpha = env.treeOpacity !== undefined ? env.treeOpacity : env.showTrees ? 1.0 : 0.0;
    const showTrees = treeAlpha > 0.03;
    const needTreeAlpha = treeAlpha < 0.99;

    if (this.treeFoliageMat.transparent !== needTreeAlpha) {
      this.treeFoliageMat.transparent = needTreeAlpha;
      this.treeFoliageMat.depthWrite = !needTreeAlpha;
      this.treeFoliageMat.needsUpdate = true;
      this.treeTrunkMat.transparent = needTreeAlpha;
      this.treeTrunkMat.depthWrite = !needTreeAlpha;
      this.treeTrunkMat.needsUpdate = true;
    }
    this.treeFoliageMat.opacity = treeAlpha;
    this.treeTrunkMat.opacity = treeAlpha;

    const waterOpacity = env.waterOpacity !== undefined ? env.waterOpacity : env.waterEnabled ? 0.84 : 0.0;
    this.waterMesh.visible = waterOpacity > 0.015;
    this.waterMesh.position.y = 0.0;
    this.waterMat.color.set(env.waterColor);
    this.waterMat.emissive.set(env.waterEmissive);
    this.waterMat.opacity = waterOpacity;

    for (const chunk of this.chunks.values()) {
      this._recolorChunk(chunk);
      if (chunk.treeFoliageMesh) chunk.treeFoliageMesh.visible = showTrees;
      if (chunk.treeTrunkMesh) chunk.treeTrunkMesh.visible = showTrees;
    }
  }

  setSeed(newSeed, dronePos) {
    this.seed = newSeed;
    this._initNoise(newSeed);
    this._prevDronePos = null;

    for (const chunk of this.chunks.values()) {
      this._disposeChunk(chunk);
    }
    this.chunks.clear();
    this.lastChunkX = null;
    this.lastChunkZ = null;

    this.updateChunksAround(dronePos.x, dronePos.z);
  }

  getTerrainHeight(x, z) {
    const warpX = this.detailNoise(x * 0.0012, z * 0.0012) * 52;
    const warpZ = this.detailNoise(x * 0.0012 + 17.3, z * 0.0012 - 9.1) * 52;
    const wx = x + warpX;
    const wz = z + warpZ;

    const basin = this.continentalNoise(wx * 0.00125, wz * 0.00125);
    const mountainMask = smoothstep(0.04, 0.68, basin);

    // Multi-octave rolling hills
    const h1 = this.hillNoise(wx * 0.0032, wz * 0.0032);
    const h2 = this.hillNoise(wx * 0.0072 + 13.7, wz * 0.0072 - 7.4);
    const h3 = this.hillNoise(wx * 0.0155 - 21.1, wz * 0.0155 + 31.8);
    const hills = h1 * 0.62 + h2 * 0.27 + h3 * 0.11;

    // Ridged alpine peaks
    const r1 = 1 - Math.abs(this.ridgeNoise(wx * 0.0023, wz * 0.0023));
    const r2 = 1 - Math.abs(this.ridgeNoise(wx * 0.0054 + 41.2, wz * 0.0054 - 19.7));
    const ridgeVal = r1 * r1 * 0.72 + r2 * r2 * 0.28;

    const micro = this.detailNoise(x * 0.028, z * 0.028) * 1.1;

    return basin * 16.5 + hills * 19.5 + mountainMask * ridgeVal * 72.0 + micro + 8.5;
  }

  getTerrainNormal(x, z, target = new THREE.Vector3()) {
    const eps = 1.4;
    const hL = this.getTerrainHeight(x - eps, z);
    const hR = this.getTerrainHeight(x + eps, z);
    const hD = this.getTerrainHeight(x, z - eps);
    const hU = this.getTerrainHeight(x, z + eps);
    target.set(hL - hR, 2 * eps, hD - hU).normalize();
    return target;
  }

  getGroundFloorHeight(x, z) {
    const h = this.getTerrainHeight(x, z);
    const waterActive = this.env.waterOpacity !== undefined ? this.env.waterOpacity > 0.2 : this.env.waterEnabled;
    return waterActive ? Math.max(h, 0.0) : h;
  }

  _computeColorAt(height, slope, jitter, outColor) {
    const { sand, grass, forest, rock, snow } = this._paletteColors;
    const h = height + jitter;

    if (h < 2.2) {
      outColor.copy(sand);
    } else if (h < 14.5) {
      outColor.copy(sand).lerp(grass, smoothstep(2.2, 14.5, h));
    } else if (h < 33.5) {
      outColor.copy(grass).lerp(forest, smoothstep(14.5, 33.5, h));
    } else if (h < 53.0) {
      outColor.copy(forest).lerp(rock, smoothstep(33.5, 53.0, h));
    } else {
      outColor.copy(rock).lerp(snow, smoothstep(53.0, 72.0, h));
    }

    // Steep slopes expose bare rock (and suppress snow accumulation)
    const rockSlope = smoothstep(0.16, 0.38, slope);
    if (rockSlope > 0) {
      outColor.lerp(rock, rockSlope * 0.9);
    }
  }

  _recolorChunk(chunk) {
    const colors = chunk.colorAttr.array;
    const { heights, slopes, jitters, vertexCount } = chunk;
    const { sand, grass, forest, rock, snow } = this._paletteColors;

    const sr = sand.r, sg = sand.g, sb = sand.b;
    const gr = grass.r, gg = grass.g, gb = grass.b;
    const fr = forest.r, fg = forest.g, fb = forest.b;
    const rr = rock.r, rg = rock.g, rb = rock.b;
    const nr = snow.r, ng = snow.g, nb = snow.b;

    for (let i = 0; i < vertexCount; i++) {
      const h = heights[i] + jitters[i];
      let r, g, b;

      if (h < 2.2) {
        r = sr; g = sg; b = sb;
      } else if (h < 14.5) {
        let u = (h - 2.2) / 12.3;
        u = u * u * (3 - 2 * u);
        r = sr + (gr - sr) * u;
        g = sg + (gg - sg) * u;
        b = sb + (gb - sb) * u;
      } else if (h < 33.5) {
        let u = (h - 14.5) / 19.0;
        u = u * u * (3 - 2 * u);
        r = gr + (fr - gr) * u;
        g = gg + (fg - gg) * u;
        b = gb + (fb - gb) * u;
      } else if (h < 53.0) {
        let u = (h - 33.5) / 19.5;
        u = u * u * (3 - 2 * u);
        r = fr + (rr - fr) * u;
        g = fg + (rg - fg) * u;
        b = fb + (rb - fb) * u;
      } else {
        let u = Math.min(1, (h - 53.0) / 19.0);
        u = u * u * (3 - 2 * u);
        r = rr + (nr - rr) * u;
        g = rg + (ng - rg) * u;
        b = rb + (nb - rb) * u;
      }

      const slope = slopes[i];
      if (slope > 0.16) {
        let s = Math.min(1, (slope - 0.16) / 0.22);
        s = s * s * (3 - 2 * s) * 0.9;
        r += (rr - r) * s;
        g += (rg - g) * s;
        b += (rb - b) * s;
      }

      const idx = i * 3;
      colors[idx] = r;
      colors[idx + 1] = g;
      colors[idx + 2] = b;
    }

    chunk.colorAttr.needsUpdate = true;
  }

  _buildChunk(cx, cz) {
    const group = new THREE.Group();
    const worldOffsetX = cx * CHUNK_SIZE;
    const worldOffsetZ = cz * CHUNK_SIZE;

    const vertsPerRow = CHUNK_SEGMENTS + 1;
    const vertexCount = vertsPerRow * vertsPerRow;

    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 3);

    const heights = new Float32Array(vertexCount);
    const slopes = new Float32Array(vertexCount);
    const jitters = new Float32Array(vertexCount);

    const normalVec = new THREE.Vector3();
    const colorTmp = this._tempColor;
    const step = CHUNK_SIZE / CHUNK_SEGMENTS;
    const halfSize = CHUNK_SIZE * 0.5;

    let ptr = 0;
    for (let iz = 0; iz <= CHUNK_SEGMENTS; iz++) {
      const localZ = -halfSize + iz * step;
      const worldZ = worldOffsetZ + localZ;

      for (let ix = 0; ix <= CHUNK_SEGMENTS; ix++) {
        const localX = -halfSize + ix * step;
        const worldX = worldOffsetX + localX;

        const h = this.getTerrainHeight(worldX, worldZ);
        this.getTerrainNormal(worldX, worldZ, normalVec);
        const slope = 1 - normalVec.y;
        const jitter = this.detailNoise(worldX * 0.018 + 5.1, worldZ * 0.018 - 3.4) * 2.6;

        heights[ptr] = h;
        slopes[ptr] = slope;
        jitters[ptr] = jitter;

        const p3 = ptr * 3;
        positions[p3] = worldX;
        positions[p3 + 1] = h;
        positions[p3 + 2] = worldZ;

        normals[p3] = normalVec.x;
        normals[p3 + 1] = normalVec.y;
        normals[p3 + 2] = normalVec.z;

        this._computeColorAt(h, slope, jitter, colorTmp);
        colors[p3] = colorTmp.r;
        colors[p3 + 1] = colorTmp.g;
        colors[p3 + 2] = colorTmp.b;

        ptr++;
      }
    }

    const indexCount = CHUNK_SEGMENTS * CHUNK_SEGMENTS * 6;
    const indices = new Uint32Array(indexCount);
    let idx = 0;
    for (let iz = 0; iz < CHUNK_SEGMENTS; iz++) {
      for (let ix = 0; ix < CHUNK_SEGMENTS; ix++) {
        const a = iz * vertsPerRow + ix;
        const b = (iz + 1) * vertsPerRow + ix;
        const c = (iz + 1) * vertsPerRow + (ix + 1);
        const d = iz * vertsPerRow + (ix + 1);

        indices[idx++] = a;
        indices[idx++] = b;
        indices[idx++] = d;
        indices[idx++] = b;
        indices[idx++] = c;
        indices[idx++] = d;
      }
    }

    const terrainGeo = new THREE.BufferGeometry();
    terrainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    terrainGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    const colorAttr = new THREE.BufferAttribute(colors, 3);
    terrainGeo.setAttribute('color', colorAttr);
    terrainGeo.setIndex(new THREE.BufferAttribute(indices, 1));

    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    terrainMesh.castShadow = true;
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    // Deterministic instanced props for this chunk
    const rng = mulberry32(hashChunkCoords(this.seed, cx, cz));
    const props = this._buildChunkProps(group, worldOffsetX, worldOffsetZ, rng);

    this.scene.add(group);

    return {
      key: `${cx},${cz}`,
      cx,
      cz,
      group,
      terrainGeo,
      colorAttr,
      heights,
      slopes,
      jitters,
      vertexCount,
      ...props,
    };
  }

  _buildChunkProps(group, offsetX, offsetZ, rng) {
    const treeTransforms = [];
    const treeTints = [];
    const rockTransforms = [];
    const rings = [];

    const normalVec = new THREE.Vector3();

    // 1. Pine trees
    const maxTreeSamples = 56;
    for (let i = 0; i < maxTreeSamples; i++) {
      const wx = offsetX + (rng() - 0.5) * (CHUNK_SIZE - 8);
      const wz = offsetZ + (rng() - 0.5) * (CHUNK_SIZE - 8);
      const h = this.getTerrainHeight(wx, wz);

      if (h < 3.0 || h > 41.0) continue;
      const density = this.forestNoise(wx * 0.011, wz * 0.011);
      if (density < -0.18 && rng() > 0.22) continue;

      this.getTerrainNormal(wx, wz, normalVec);
      if (normalVec.y < 0.8) continue;

      const scale = 0.78 + rng() * 0.85;
      treeTransforms.push({
        x: wx,
        y: h - 0.25,
        z: wz,
        rotY: rng() * Math.PI * 2,
        tiltX: (rng() - 0.5) * 0.08,
        tiltZ: (rng() - 0.5) * 0.08,
        scale,
      });
      const shade = 0.82 + rng() * 0.3;
      treeTints.push(shade);
    }

    let treeFoliageMesh = null;
    let treeTrunkMesh = null;
    if (treeTransforms.length > 0) {
      treeFoliageMesh = new THREE.InstancedMesh(
        this.treeFoliageGeo,
        this.treeFoliageMat,
        treeTransforms.length
      );
      treeTrunkMesh = new THREE.InstancedMesh(
        this.treeTrunkGeo,
        this.treeTrunkMat,
        treeTransforms.length
      );
      treeFoliageMesh.castShadow = true;
      treeFoliageMesh.receiveShadow = true;
      treeTrunkMesh.castShadow = true;
      treeTrunkMesh.receiveShadow = true;

      for (let i = 0; i < treeTransforms.length; i++) {
        const t = treeTransforms[i];
        this._tempPos.set(t.x, t.y, t.z);
        this._tempEuler.set(t.tiltX, t.rotY, t.tiltZ);
        this._tempQuat.setFromEuler(this._tempEuler);
        this._tempScale.set(t.scale, t.scale * (0.92 + (t.scale % 0.22)), t.scale);
        this._tempMatrix.compose(this._tempPos, this._tempQuat, this._tempScale);

        treeFoliageMesh.setMatrixAt(i, this._tempMatrix);
        treeTrunkMesh.setMatrixAt(i, this._tempMatrix);

        const s = treeTints[i];
        this._tempColor.setRGB(s, s * (0.98 + (i % 3) * 0.02), s);
        treeFoliageMesh.setColorAt(i, this._tempColor);
      }

      treeFoliageMesh.instanceMatrix.needsUpdate = true;
      treeTrunkMesh.instanceMatrix.needsUpdate = true;
      if (treeFoliageMesh.instanceColor) treeFoliageMesh.instanceColor.needsUpdate = true;

      treeFoliageMesh.visible = this.env.showTrees;
      treeTrunkMesh.visible = this.env.showTrees;
      group.add(treeFoliageMesh);
      group.add(treeTrunkMesh);
    }

    // 2. Boulders
    const maxRockSamples = 20;
    for (let i = 0; i < maxRockSamples; i++) {
      const wx = offsetX + (rng() - 0.5) * (CHUNK_SIZE - 10);
      const wz = offsetZ + (rng() - 0.5) * (CHUNK_SIZE - 10);
      const h = this.getTerrainHeight(wx, wz);

      if (h < 0.2) continue;
      this.getTerrainNormal(wx, wz, normalVec);
      if (normalVec.y < 0.65) continue;

      const sx = 0.85 + rng() * 2.1;
      const sy = 0.55 + rng() * 1.45;
      const sz = 0.85 + rng() * 2.1;
      rockTransforms.push({
        x: wx,
        y: h - sy * 0.35,
        z: wz,
        rx: rng() * Math.PI,
        ry: rng() * Math.PI * 2,
        rz: rng() * Math.PI,
        sx,
        sy,
        sz,
      });
    }

    let rockMesh = null;
    if (rockTransforms.length > 0) {
      rockMesh = new THREE.InstancedMesh(this.rockGeo, this.rockMat, rockTransforms.length);
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;

      for (let i = 0; i < rockTransforms.length; i++) {
        const r = rockTransforms[i];
        this._tempPos.set(r.x, r.y, r.z);
        this._tempEuler.set(r.rx, r.ry, r.rz);
        this._tempQuat.setFromEuler(this._tempEuler);
        this._tempScale.set(r.sx, r.sy, r.sz);
        this._tempMatrix.compose(this._tempPos, this._tempQuat, this._tempScale);
        rockMesh.setMatrixAt(i, this._tempMatrix);

        const shade = 0.82 + (i % 5) * 0.06;
        this._tempColor.setRGB(shade, shade, shade);
        rockMesh.setColorAt(i, this._tempColor);
      }

      rockMesh.instanceMatrix.needsUpdate = true;
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
      group.add(rockMesh);
    }

    // 3. Floating scenic rings (1-2 per chunk in open scenic airspaces)
    const ringCount = rng() < 0.72 ? 1 : 2;
    for (let i = 0; i < ringCount; i++) {
      const wx = offsetX + (rng() - 0.5) * (CHUNK_SIZE * 0.68);
      const wz = offsetZ + (rng() - 0.5) * (CHUNK_SIZE * 0.68);
      const groundH = Math.max(this.getTerrainHeight(wx, wz), 0);
      const wy = groundH + 16 + rng() * 14;

      rings.push({
        x: wx,
        baseY: wy,
        y: wy,
        z: wz,
        yaw: rng() * Math.PI * 2,
        phase: rng() * Math.PI * 2,
        cooldown: 0,
        wasInside: false,
        flash: 0,
        scale: 1,
      });
    }

    let ringMesh = null;
    if (rings.length > 0) {
      ringMesh = new THREE.InstancedMesh(this.ringGeo, this.ringMat, rings.length);
      ringMesh.castShadow = false;
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];
        this._tempPos.set(ring.x, ring.y, ring.z);
        this._tempEuler.set(0, ring.yaw, 0);
        this._tempQuat.setFromEuler(this._tempEuler);
        this._tempScale.set(1, 1, 1);
        this._tempMatrix.compose(this._tempPos, this._tempQuat, this._tempScale);
        ringMesh.setMatrixAt(i, this._tempMatrix);
      }
      ringMesh.instanceMatrix.needsUpdate = true;
      group.add(ringMesh);
    }

    return {
      treeFoliageMesh,
      treeTrunkMesh,
      rockMesh,
      ringMesh,
      rings,
    };
  }

  _disposeChunk(chunk) {
    this.scene.remove(chunk.group);
    chunk.terrainGeo.dispose();
    if (chunk.treeFoliageMesh) chunk.treeFoliageMesh.dispose();
    if (chunk.treeTrunkMesh) chunk.treeTrunkMesh.dispose();
    if (chunk.rockMesh) chunk.rockMesh.dispose();
    if (chunk.ringMesh) chunk.ringMesh.dispose();
  }

  updateChunksAround(worldX, worldZ) {
    const cx = Math.round(worldX / CHUNK_SIZE);
    const cz = Math.round(worldZ / CHUNK_SIZE);

    if (cx === this.lastChunkX && cz === this.lastChunkZ) {
      return;
    }

    this.lastChunkX = cx;
    this.lastChunkZ = cz;

    // Dispose chunks outside the 7x7 window
    for (const [key, chunk] of this.chunks.entries()) {
      if (Math.abs(chunk.cx - cx) > GRID_RADIUS || Math.abs(chunk.cz - cz) > GRID_RADIUS) {
        this._disposeChunk(chunk);
        this.chunks.delete(key);
      }
    }

    // Generate missing chunks inside the 7x7 window
    for (let dz = -GRID_RADIUS; dz <= GRID_RADIUS; dz++) {
      for (let dx = -GRID_RADIUS; dx <= GRID_RADIUS; dx++) {
        const ncx = cx + dx;
        const ncz = cz + dz;
        const key = `${ncx},${ncz}`;
        if (!this.chunks.has(key)) {
          this.chunks.set(key, this._buildChunk(ncx, ncz));
        }
      }
    }
  }

  getNearestRingAhead(pos, forwardDir, maxDistance = 95) {
    let bestRing = null;
    let bestScore = Infinity;

    for (const chunk of this.chunks.values()) {
      for (const ring of chunk.rings) {
        if (ring.cooldown > 0) continue;
        const dx = ring.x - pos.x;
        const dy = ring.y - pos.y;
        const dz = ring.z - pos.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > maxDistance * maxDistance || distSq < 64) continue;

        const dist = Math.sqrt(distSq);
        const dot = (dx * forwardDir.x + dz * forwardDir.z) / dist;
        if (dot > 0.62 && dist < bestScore) {
          bestScore = dist;
          bestRing = ring;
        }
      }
    }

    return bestRing;
  }

  update(dt, dronePos, elapsed, onRingPass) {
    this.updateChunksAround(dronePos.x, dronePos.z);

    if (!this._prevDronePos) {
      this._prevDronePos = dronePos.clone();
    }
    const prevX = this._prevDronePos.x;
    const prevY = this._prevDronePos.y;
    const prevZ = this._prevDronePos.z;

    // Keep water plane centered under the drone on a snapped grid
    if (this.env.waterEnabled) {
      this.waterMesh.position.x = Math.round(dronePos.x / 40) * 40;
      this.waterMesh.position.z = Math.round(dronePos.z / 40) * 40;
    }

    // Animate scenic waypoint rings & check fly-through proximity
    const passRadiusSq = 4.65 * 4.65;
    for (const chunk of this.chunks.values()) {
      if (!chunk.ringMesh || chunk.rings.length === 0) continue;

      let dirty = false;
      for (let i = 0; i < chunk.rings.length; i++) {
        const ring = chunk.rings[i];
        ring.y = ring.baseY + Math.sin(elapsed * 1.4 + ring.phase) * 0.85;
        const rotY = ring.yaw + elapsed * 0.35;

        if (ring.cooldown > 0) {
          ring.cooldown = Math.max(0, ring.cooldown - dt);
        }

        const segDistSq = distPointToSegmentSq(
          ring.x,
          ring.y,
          ring.z,
          prevX,
          prevY,
          prevZ,
          dronePos.x,
          dronePos.y,
          dronePos.z
        );
        const isInside = segDistSq <= passRadiusSq;

        if (isInside && !ring.wasInside && ring.cooldown <= 0) {
          ring.cooldown = 3.0;
          ring.flash = 1.0;
          if (onRingPass) onRingPass(ring);
        }
        ring.wasInside = isInside;

        if (ring.flash > 0) {
          ring.flash = Math.max(0, ring.flash - dt * 1.4);
          ring.scale = 1 + Math.sin((1 - ring.flash) * Math.PI) * 0.36;
        } else {
          ring.scale = 1.0;
        }

        this._tempPos.set(ring.x, ring.y, ring.z);
        this._tempEuler.set(0, rotY, Math.sin(elapsed * 0.9 + ring.phase) * 0.08);
        this._tempQuat.setFromEuler(this._tempEuler);
        this._tempScale.set(ring.scale, ring.scale, ring.scale);
        this._tempMatrix.compose(this._tempPos, this._tempQuat, this._tempScale);
        chunk.ringMesh.setMatrixAt(i, this._tempMatrix);
        dirty = true;
      }

      if (dirty) {
        chunk.ringMesh.instanceMatrix.needsUpdate = true;
      }
    }

    this._prevDronePos.copy(dronePos);
  }

  dispose() {
    for (const chunk of this.chunks.values()) {
      this._disposeChunk(chunk);
    }
    this.chunks.clear();

    this.terrainMat.dispose();
    this.treeFoliageGeo.dispose();
    this.treeFoliageMat.dispose();
    this.treeTrunkGeo.dispose();
    this.treeTrunkMat.dispose();
    this.rockGeo.dispose();
    this.rockMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.waterMesh.geometry.dispose();
    this.waterMat.dispose();
  }
}
