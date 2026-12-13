import * as THREE from "three";
import { mergeStaticGroup } from "./environment/sceneMaterials.js";
import { BUS_BUILDERS } from "./vehicles/busVariants.js";
import { CAR_BUILDERS } from "./vehicles/carVariants.js";
import { LCV_BUILDERS } from "./vehicles/lcvVariants.js";
import { TRUCK_BUILDERS } from "./vehicles/truckVariants.js";
import { disposeSharedVehicleTextures } from "./vehicles/vehicleGraphics.js";
import { disposeVehicleLightGeometries } from "./vehicles/VehicleLights.js";
import { disposeVehicleMaterials } from "./vehicles/VehicleMaterials.js";
import { disposeWheelGeometries } from "./vehicles/Wheel.js";

export const VEHICLE_HALF_LENGTH = {
  CAR: 1.55,
  LCV: 1.85,
  BUS: 2.65,
  TRUCK: 2.95,
};

const VEHICLE_WIDTH = {
  CAR: 1.9,
  LCV: 2.05,
  BUS: 2.25,
  TRUCK: 2.3,
};

const VEHICLE_BUILDERS = {
  CAR: CAR_BUILDERS,
  LCV: LCV_BUILDERS,
  BUS: BUS_BUILDERS,
  TRUCK: TRUCK_BUILDERS,
};

let SHARED_BLOB_SHADOW_MAT = null;
let SHARED_BLOB_SHADOW_GEOS = {};

function getBlobShadowMaterial() {
  if (!SHARED_BLOB_SHADOW_MAT) {
    SHARED_BLOB_SHADOW_MAT = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    SHARED_BLOB_SHADOW_MAT.userData.shared = true;
  }
  return SHARED_BLOB_SHADOW_MAT;
}

function getBlobShadowGeo(vehicleType) {
  if (!SHARED_BLOB_SHADOW_GEOS[vehicleType]) {
    const w = VEHICLE_WIDTH[vehicleType] ?? 2.0;
    const len = (VEHICLE_HALF_LENGTH[vehicleType] ?? 1.8) * 2.04;
    const geo = new THREE.PlaneGeometry(w, len);
    geo.rotateX(-Math.PI / 2);
    geo.userData.shared = true;
    SHARED_BLOB_SHADOW_GEOS[vehicleType] = geo;
  }
  return SHARED_BLOB_SHADOW_GEOS[vehicleType];
}

export function disposeAllSharedVehicleResources() {
  disposeSharedVehicleTextures();
  disposeVehicleMaterials();
  disposeWheelGeometries();
  disposeVehicleLightGeometries();
  if (SHARED_BLOB_SHADOW_MAT) {
    SHARED_BLOB_SHADOW_MAT.dispose();
    SHARED_BLOB_SHADOW_MAT = null;
  }
  Object.values(SHARED_BLOB_SHADOW_GEOS).forEach((g) => g.dispose());
  SHARED_BLOB_SHADOW_GEOS = {};
}

export function createVehicleAssembly(vehicleType) {
  const builders = VEHICLE_BUILDERS[vehicleType] ?? VEHICLE_BUILDERS.CAR;
  const builder = builders[Math.floor(Math.random() * builders.length)];
  const { bodyGroup, wheels, wheelRadius, lights, exhaustOffset } = builder();

  // Merge static non-rotating parts grouped by material + renderOrder
  mergeStaticGroup(bodyGroup);

  const root = new THREE.Group();

  // Ground contact blob shadow
  const blobShadow = new THREE.Mesh(
    getBlobShadowGeo(vehicleType),
    getBlobShadowMaterial()
  );
  blobShadow.position.set(0, 0.025, 0);
  blobShadow.castShadow = false;
  blobShadow.receiveShadow = false;
  root.add(blobShadow);

  // Suspension group holds body + lights for pitch dip/lift & idle vibration
  const suspensionGroup = new THREE.Group();
  suspensionGroup.add(bodyGroup, lights.lightsGroup);
  root.add(suspensionGroup);

  // Rotating wheel pivots stay directly on root at y = wheelRadius
  for (let i = 0; i < wheels.length; i += 1) {
    root.add(wheels[i]);
  }

  return {
    root,
    suspensionGroup,
    wheels,
    wheelRadius,
    lights,
    exhaustOffset,
  };
}
