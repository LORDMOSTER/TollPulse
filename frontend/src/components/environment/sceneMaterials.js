import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const PALETTE = {
  SKY_BG: 0xdbe3eb,
  ASPHALT: 0x334155,
  ASPHALT_WEAR: 0x2b3748,
  OFF_WHITE: 0xf8fafc,
  SLATE_LIGHT: 0xe2e8f0,
  SLATE_MID: 0xcbd5e1,
  SLATE_MUTED: 0x94a3b8,
  SLATE_DARK: 0x475469,
  CHARCOAL: 0x1e293b,
  GLASS_DARK: 0x0f172a,
  BLUE_ACCENT: 0x1d4ed8,
  GREEN_ACCENT: 0x15803d,
  RED_ACCENT: 0xdc2626,
  RED_DARK: 0xb91c1c,
  AMBER_ACCENT: 0xb45309,
  HAZARD_YELLOW: 0xeab308,
  VERGE_GREEN: 0x8aa88d,
  FOLIAGE_DARK: 0x3f6a4d,
  FOLIAGE_LIGHT: 0x4d7c5b,
  TRUNK_BROWN: 0x6b4f3a,
};

const ENV_TEXTURE_CACHE = new Map();
const SHARED_MATERIAL_CACHE = new Map();

export function flatMaterial(hex, extra = {}) {
  const hasMap = Boolean(extra.map);
  const isTransparent = Boolean(extra.transparent);
  if (!hasMap && !isTransparent && Object.keys(extra).length === 0) {
    const key = `lambert_${hex}`;
    if (SHARED_MATERIAL_CACHE.has(key)) {
      return SHARED_MATERIAL_CACHE.get(key);
    }
    const mat = new THREE.MeshLambertMaterial({ color: hex });
    mat.userData.shared = true;
    SHARED_MATERIAL_CACHE.set(key, mat);
    return mat;
  }

  return new THREE.MeshLambertMaterial({
    color: hex,
    ...extra,
  });
}

export function emissiveFlatMaterial(hex, emissiveHex = hex, intensity = 0.65) {
  return new THREE.MeshLambertMaterial({
    color: hex,
    emissive: emissiveHex,
    emissiveIntensity: intensity,
  });
}

export function makeEnvCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")];
}

export function getOrCreateEnvTexture(key, maxAnisotropy, drawFn, repeat = null) {
  if (ENV_TEXTURE_CACHE.has(key)) {
    return ENV_TEXTURE_CACHE.get(key);
  }
  const [canvas] = drawFn();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  texture.userData.shared = true;
  ENV_TEXTURE_CACHE.set(key, texture);
  return texture;
}

export function disposeEnvTextures() {
  ENV_TEXTURE_CACHE.forEach((tex) => {
    tex.dispose();
  });
  ENV_TEXTURE_CACHE.clear();
  SHARED_MATERIAL_CACHE.forEach((mat) => {
    mat.dispose();
  });
  SHARED_MATERIAL_CACHE.clear();
}

export function enableShadows(object, cast = true, receive = true) {
  object.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

/**
 * Merges static non-instanced child meshes inside `root` grouped by material + renderOrder,
 * reducing draw calls while skipping any object in `excludeSet`.
 */
export function mergeStaticGroup(root, excludeSet = new Set()) {
  root.updateMatrixWorld(true);

  const buckets = new Map();
  const toRemove = [];

  root.traverse((child) => {
    if (!child.isMesh || child.isInstancedMesh) return;

    let cur = child;
    while (cur) {
      if (excludeSet.has(cur)) return;
      cur = cur.parent;
    }

    const mat = child.material;
    if (!mat || Array.isArray(mat)) return;

    const renderOrder = child.renderOrder || 0;
    const key = `${mat.uuid}__ro${renderOrder}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        material: mat,
        renderOrder,
        geos: [],
        castShadow: child.castShadow,
        receiveShadow: child.receiveShadow,
      });
    }

    const entry = buckets.get(key);
    entry.castShadow = entry.castShadow || child.castShadow;
    entry.receiveShadow = entry.receiveShadow || child.receiveShadow;

    let geo = child.geometry.index
      ? child.geometry.toNonIndexed()
      : child.geometry.clone();

    if (!geo.attributes.uv) {
      const count = geo.attributes.position.count;
      geo.setAttribute(
        "uv",
        new THREE.BufferAttribute(new Float32Array(count * 2), 2)
      );
    }
    Object.keys(geo.attributes).forEach((attr) => {
      if (attr !== "position" && attr !== "normal" && attr !== "uv") {
        geo.deleteAttribute(attr);
      }
    });

    geo.applyMatrix4(child.matrixWorld);
    entry.geos.push(geo);
    toRemove.push(child);
  });

  toRemove.forEach((mesh) => {
    if (mesh.parent) mesh.parent.remove(mesh);
    if (!mesh.geometry?.userData?.shared) {
      mesh.geometry.dispose();
    }
  });

  buckets.forEach(({ material, renderOrder, geos, castShadow, receiveShadow }) => {
    if (geos.length === 0) return;
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) {
      geos.forEach((g) => g.dispose());
    }
    if (!merged) return;
    const mergedMesh = new THREE.Mesh(merged, material);
    mergedMesh.castShadow = castShadow;
    mergedMesh.receiveShadow = receiveShadow;
    mergedMesh.renderOrder = renderOrder;
    mergedMesh.frustumCulled = true;
    root.add(mergedMesh);
  });

  return root;
}

export function disposeMaterial(mat) {
  if (!mat) return;
  const textureKeys = [
    "map",
    "alphaMap",
    "aoMap",
    "bumpMap",
    "emissiveMap",
    "envMap",
    "lightMap",
    "metalnessMap",
    "normalMap",
    "roughnessMap",
  ];
  textureKeys.forEach((key) => {
    const tex = mat[key];
    if (tex && !tex.userData?.shared && typeof tex.dispose === "function") {
      tex.dispose();
    }
  });
  if (!mat.userData?.shared) {
    mat.dispose();
  }
}

export function disposeObject3D(object) {
  object.traverse((child) => {
    if (child.isInstancedMesh && typeof child.dispose === "function") {
      child.dispose();
    }
    if (child.geometry && !child.geometry.userData?.shared) {
      child.geometry.dispose();
    }
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach(disposeMaterial);
      } else {
        disposeMaterial(child.material);
      }
    }
  });
}
