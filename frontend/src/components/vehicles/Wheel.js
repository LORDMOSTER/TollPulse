import * as THREE from "three";
import {
  getBrakeDiscMaterial,
  getBrushedMetalMaterial,
  getTireRubberMaterial,
  getTrimPlasticMaterial,
} from "./VehicleMaterials.js";

const WHEEL_GEO_CACHE = new Map();

function cacheGeo(key, geo) {
  geo.userData.shared = true;
  WHEEL_GEO_CACHE.set(key, geo);
  return geo;
}

function getOrCreateWheelGeos(radius, width, isCommercial) {
  const key = `${radius.toFixed(2)}_${width.toFixed(2)}_${isCommercial ? "c" : "p"}`;
  if (WHEEL_GEO_CACHE.has(key)) {
    return WHEEL_GEO_CACHE.get(key);
  }

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
  tireGeo.rotateZ(Math.PI / 2);

  const sidewallGeo = new THREE.CylinderGeometry(
    radius * 0.94,
    radius * 0.94,
    width + 0.015,
    18
  );
  sidewallGeo.rotateZ(Math.PI / 2);

  const rimRingGeo = new THREE.CylinderGeometry(
    radius * 0.62,
    radius * 0.62,
    width + 0.02,
    16
  );
  rimRingGeo.rotateZ(Math.PI / 2);

  const rimDishGeo = new THREE.CylinderGeometry(
    radius * 0.56,
    radius * 0.56,
    width * 0.45,
    16
  );
  rimDishGeo.rotateZ(Math.PI / 2);

  const hubGeo = new THREE.CylinderGeometry(
    radius * 0.2,
    radius * 0.2,
    width + 0.04,
    10
  );
  hubGeo.rotateZ(Math.PI / 2);

  const discGeo = new THREE.CylinderGeometry(
    radius * 0.48,
    radius * 0.48,
    width * 0.22,
    14
  );
  discGeo.rotateZ(Math.PI / 2);

  const spokeCount = isCommercial ? 6 : 5;
  const spokeLen = radius * 0.56;
  const spokeGeo = new THREE.BoxGeometry(width + 0.032, spokeLen, radius * 0.11);

  const bundle = {
    tireGeo: cacheGeo(`${key}_tire`, tireGeo),
    sidewallGeo: cacheGeo(`${key}_side`, sidewallGeo),
    rimRingGeo: cacheGeo(`${key}_rim`, rimRingGeo),
    rimDishGeo: cacheGeo(`${key}_dish`, rimDishGeo),
    hubGeo: cacheGeo(`${key}_hub`, hubGeo),
    discGeo: cacheGeo(`${key}_disc`, discGeo),
    spokeGeo: cacheGeo(`${key}_spoke`, spokeGeo),
    spokeCount,
  };
  WHEEL_GEO_CACHE.set(key, bundle);
  return bundle;
}

export function buildWheel({
  radius = 0.32,
  width = 0.24,
  isCommercial = false,
  hasBrakeDisc = true,
}) {
  const wheelPivot = new THREE.Group();
  const geos = getOrCreateWheelGeos(radius, width, isCommercial);

  const tireMat = getTireRubberMaterial();
  const plasticMat = getTrimPlasticMaterial();
  const metalMat = getBrushedMetalMaterial();

  const tire = new THREE.Mesh(geos.tireGeo, tireMat);
  const sidewall = new THREE.Mesh(geos.sidewallGeo, plasticMat);
  const rimRing = new THREE.Mesh(geos.rimRingGeo, metalMat);
  const rimDish = new THREE.Mesh(geos.rimDishGeo, plasticMat);
  const hub = new THREE.Mesh(geos.hubGeo, metalMat);

  wheelPivot.add(tire, sidewall, rimRing, rimDish, hub);

  if (hasBrakeDisc && !isCommercial) {
    const disc = new THREE.Mesh(geos.discGeo, getBrakeDiscMaterial());
    wheelPivot.add(disc);
  }

  for (let i = 0; i < geos.spokeCount; i += 1) {
    const angle = (i * Math.PI * 2) / geos.spokeCount;
    const spoke = new THREE.Mesh(geos.spokeGeo, metalMat);
    spoke.rotation.x = angle;
    spoke.position.set(
      0,
      Math.cos(angle) * radius * 0.28,
      Math.sin(angle) * radius * 0.28
    );
    wheelPivot.add(spoke);
  }

  return wheelPivot;
}

export function disposeWheelGeometries() {
  WHEEL_GEO_CACHE.forEach((val) => {
    if (val && typeof val.dispose === "function") {
      val.dispose();
    }
  });
  WHEEL_GEO_CACHE.clear();
}
