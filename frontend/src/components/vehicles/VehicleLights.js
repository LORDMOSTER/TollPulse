import * as THREE from "three";

const LIGHT_GEO_CACHE = new Map();

function getCachedGeo(key, factory) {
  if (LIGHT_GEO_CACHE.has(key)) return LIGHT_GEO_CACHE.get(key);
  const geo = factory();
  geo.userData.shared = true;
  LIGHT_GEO_CACHE.set(key, geo);
  return geo;
}

let HEADLIGHT_MAT = null;
function getHeadlightMat() {
  if (!HEADLIGHT_MAT) {
    HEADLIGHT_MAT = new THREE.MeshLambertMaterial({
      color: 0xf8fafc,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.9,
    });
    HEADLIGHT_MAT.userData.shared = true;
  }
  return HEADLIGHT_MAT;
}

export function buildVehicleLights({ halfWidth, frontZ, rearZ, lightY }) {
  const lightsGroup = new THREE.Group();

  const lensGeo = getCachedGeo(
    "lamp_lens",
    () => new THREE.BoxGeometry(0.26, 0.12, 0.06)
  );
  const blinkerGeo = getCachedGeo(
    "blinker_lens",
    () => new THREE.BoxGeometry(0.11, 0.1, 0.06)
  );

  // Per-vehicle dynamic materials for brake lights and hazard blinkers
  const brakeMat = new THREE.MeshLambertMaterial({
    color: 0x991b1b,
    emissive: 0xdc2626,
    emissiveIntensity: 0.25,
  });
  const hazardMat = new THREE.MeshLambertMaterial({
    color: 0x92400e,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
  });

  const headMat = getHeadlightMat();
  const lxOffset = halfWidth - 0.24;

  [-lxOffset, lxOffset].forEach((lx) => {
    const head = new THREE.Mesh(lensGeo, headMat);
    head.position.set(lx, lightY, frontZ);

    const tail = new THREE.Mesh(lensGeo, brakeMat);
    tail.position.set(lx, lightY, rearZ);

    const sideSign = lx < 0 ? -1 : 1;
    const frontHazard = new THREE.Mesh(blinkerGeo, hazardMat);
    frontHazard.position.set(lx + sideSign * 0.12, lightY - 0.09, frontZ);

    const rearHazard = new THREE.Mesh(blinkerGeo, hazardMat);
    rearHazard.position.set(lx + sideSign * 0.12, lightY - 0.09, rearZ);

    lightsGroup.add(head, tail, frontHazard, rearHazard);
  });

  return {
    lightsGroup,
    updateLights(isBraking, isHazard, timeSec) {
      brakeMat.emissiveIntensity = isBraking ? 1.15 : 0.22;
      if (isHazard) {
        const blinkOn = Math.floor(timeSec * 6) % 2 === 0;
        hazardMat.emissiveIntensity = blinkOn ? 1.1 : 0.05;
      } else {
        hazardMat.emissiveIntensity = 0.0;
      }
    },
  };
}

export class ExhaustPuffPool {
  constructor(scene) {
    this.puffs = [];
    const puffGeo = getCachedGeo(
      "exhaust_puff",
      () => new THREE.IcosahedronGeometry(0.16, 0)
    );
    for (let i = 0; i < 16; i += 1) {
      const mat = new THREE.MeshLambertMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      mesh.castShadow = false;
      scene.add(mesh);
      this.puffs.push({
        mesh,
        mat,
        active: false,
        elapsedMs: 0,
        durationMs: 750,
        vx: 0,
        vy: 0,
        vz: 0,
      });
    }
  }

  emitBurst(x, y, z) {
    for (let k = 0; k < 3; k += 1) {
      const item = this.puffs.find((p) => !p.active) ?? this.puffs[0];
      item.active = true;
      item.elapsedMs = -k * 90; // slight stagger without timers
      item.mesh.position.set(
        x + (k - 1) * 0.1,
        y + k * 0.15,
        z + k * 0.18
      );
      item.mesh.scale.setScalar(0.55 + k * 0.15);
      item.mesh.visible = true;
      item.mat.opacity = 0.55;
      item.vx = (k - 1) * 0.25;
      item.vy = 1.15 + k * 0.2;
      item.vz = 1.4;
    }
  }

  update(dtSec, dtMs) {
    for (let i = 0; i < this.puffs.length; i += 1) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.elapsedMs += dtMs;
      if (p.elapsedMs < 0) continue;
      const t = Math.min(1, p.elapsedMs / p.durationMs);
      p.mesh.position.x += p.vx * dtSec;
      p.mesh.position.y += p.vy * dtSec;
      p.mesh.position.z += p.vz * dtSec;
      const sc = 0.6 + t * 1.1;
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = 0.55 * (1 - t);
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
      }
    }
  }
}

export function disposeVehicleLightGeometries() {
  LIGHT_GEO_CACHE.forEach((geo) => geo.dispose());
  LIGHT_GEO_CACHE.clear();
  if (HEADLIGHT_MAT) {
    HEADLIGHT_MAT.dispose();
    HEADLIGHT_MAT = null;
  }
}
