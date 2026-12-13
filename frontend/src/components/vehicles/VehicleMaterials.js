import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { getVehicleTexture } from "./vehicleGraphics.js";

// Restrained 2-tone automotive palette
export const VEHICLE_PAINTS = {
  DEEP_BLUE: 0x1d4ed8,
  SIGNAL_RED: 0xdc2626,
  PEARL_WHITE: 0xf8fafc,
  GRAPHITE_GREY: 0x475469,
  FOREST_GREEN: 0x15803d,
  TAXI_YELLOW: 0xeab308,
  AMBER_COACH: 0xd97706,
  FLEET_TEAL: 0x0d9488,
};

let envRenderTarget = null;
let sharedEnvMap = null;
let currentTier = "high";

const MATERIAL_CACHE = new Map();
const CLEARCOAT_MATS = new Set();
const ENV_MATS = new Set();

export function initVehicleEnvironmentMap(renderer) {
  if (sharedEnvMap || !renderer) return;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const room = new RoomEnvironment();
  envRenderTarget = pmrem.fromScene(room, 0.04);
  sharedEnvMap = envRenderTarget.texture;
  room.dispose();
  pmrem.dispose();

  // Apply envMap to any material created prior to init
  ENV_MATS.forEach((mat) => {
    if (currentTier === "high") {
      mat.envMap = sharedEnvMap;
      mat.needsUpdate = true;
    }
  });
}

export function getQualityTier() {
  return currentTier;
}

export function setVehicleQualityTier(tier) {
  if (tier !== "high" && tier !== "low") return;
  if (tier === currentTier) return;
  currentTier = tier;

  const isHigh = tier === "high";
  CLEARCOAT_MATS.forEach((mat) => {
    mat.clearcoat = isHigh ? 0.62 : 0.0;
    mat.roughness = isHigh ? 0.34 : 0.44;
    mat.needsUpdate = true;
  });

  ENV_MATS.forEach((mat) => {
    mat.envMap = isHigh ? sharedEnvMap : null;
    mat.needsUpdate = true;
  });
}

function registerCached(key, mat, { clearcoat = false, useEnv = false } = {}) {
  mat.userData.shared = true;
  MATERIAL_CACHE.set(key, mat);
  if (clearcoat) CLEARCOAT_MATS.add(mat);
  if (useEnv) ENV_MATS.add(mat);
  return mat;
}

export function getPaintMaterial(hex) {
  const key = `paint_${hex}`;
  if (MATERIAL_CACHE.has(key)) {
    return MATERIAL_CACHE.get(key);
  }
  const isHigh = currentTier === "high";
  const mat = new THREE.MeshPhysicalMaterial({
    color: hex,
    roughness: isHigh ? 0.34 : 0.44,
    metalness: 0.16,
    clearcoat: isHigh ? 0.62 : 0.0,
    clearcoatRoughness: 0.15,
    envMap: isHigh ? sharedEnvMap : null,
    envMapIntensity: 0.44,
  });
  return registerCached(key, mat, { clearcoat: true, useEnv: true });
}

export function getSatinMaterial(hex) {
  const key = `satin_${hex}`;
  if (MATERIAL_CACHE.has(key)) {
    return MATERIAL_CACHE.get(key);
  }
  const isHigh = currentTier === "high";
  const mat = new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.44,
    metalness: 0.08,
    envMap: isHigh ? sharedEnvMap : null,
    envMapIntensity: 0.28,
  });
  return registerCached(key, mat, { useEnv: true });
}

export function getGlassMaterial(opacity = 0.56) {
  const key = `glass_${opacity}`;
  if (MATERIAL_CACHE.has(key)) {
    return MATERIAL_CACHE.get(key);
  }
  const isHigh = currentTier === "high";
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x162b44,
    roughness: 0.05,
    metalness: 0.08,
    transparent: true,
    opacity,
    depthWrite: false,
    envMap: isHigh ? sharedEnvMap : null,
    envMapIntensity: 0.55,
  });
  return registerCached(key, mat, { useEnv: true });
}

export function getTrimPlasticMaterial() {
  const key = "trim_plastic";
  if (MATERIAL_CACHE.has(key)) return MATERIAL_CACHE.get(key);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.86,
    metalness: 0.04,
  });
  return registerCached(key, mat);
}

export function getBrushedMetalMaterial() {
  const key = "brushed_metal";
  if (MATERIAL_CACHE.has(key)) return MATERIAL_CACHE.get(key);
  const isHigh = currentTier === "high";
  const mat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.36,
    metalness: 0.72,
    envMap: isHigh ? sharedEnvMap : null,
    envMapIntensity: 0.42,
  });
  return registerCached(key, mat, { useEnv: true });
}

export function getTireRubberMaterial() {
  const key = "tire_rubber";
  if (MATERIAL_CACHE.has(key)) return MATERIAL_CACHE.get(key);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x141923,
    roughness: 0.92,
    metalness: 0.0,
  });
  return registerCached(key, mat);
}

export function getBrakeDiscMaterial() {
  const key = "brake_disc";
  if (MATERIAL_CACHE.has(key)) return MATERIAL_CACHE.get(key);
  const isHigh = currentTier === "high";
  const mat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.4,
    metalness: 0.78,
    envMap: isHigh ? sharedEnvMap : null,
    envMapIntensity: 0.35,
  });
  return registerCached(key, mat, { useEnv: true });
}

export function getSilhouetteMaterial() {
  const key = "interior_silhouette";
  if (MATERIAL_CACHE.has(key)) return MATERIAL_CACHE.get(key);
  const mat = new THREE.MeshLambertMaterial({ color: 0x263244 });
  return registerCached(key, mat);
}

export function getTexturedVehicleMaterial(textureKey, anisotropy = 4) {
  const key = `tex_${textureKey}`;
  if (MATERIAL_CACHE.has(key)) return MATERIAL_CACHE.get(key);
  const isHigh = currentTier === "high";
  const mat = new THREE.MeshStandardMaterial({
    map: getVehicleTexture(textureKey, anisotropy),
    roughness: 0.42,
    metalness: 0.08,
    envMap: isHigh ? sharedEnvMap : null,
    envMapIntensity: 0.25,
  });
  return registerCached(key, mat, { useEnv: true });
}

export function disposeVehicleMaterials() {
  MATERIAL_CACHE.forEach((mat) => mat.dispose());
  MATERIAL_CACHE.clear();
  CLEARCOAT_MATS.clear();
  ENV_MATS.clear();
  if (envRenderTarget) {
    envRenderTarget.dispose();
    envRenderTarget = null;
  }
  sharedEnvMap = null;
}
