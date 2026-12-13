import * as THREE from "three";
import { getVehicleTexture } from "./vehicleGraphics.js";
import { buildVehicleLights } from "./VehicleLights.js";
import {
  getBrushedMetalMaterial,
  getGlassMaterial,
  getPaintMaterial,
  getSatinMaterial,
  getSilhouetteMaterial,
  getTexturedVehicleMaterial,
  getTrimPlasticMaterial,
} from "./VehicleMaterials.js";
import { buildWheel } from "./Wheel.js";

export function addPart(group, geo, mat, pos, rot = null, renderOrder = 0) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) {
    mesh.rotation.set(rot[0], rot[1], rot[2]);
  }
  if (renderOrder > 0) {
    mesh.renderOrder = renderOrder;
  }
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function addGlassPane(group, geo, pos, rot = null, opacity = 0.56) {
  return addPart(group, geo, getGlassMaterial(opacity), pos, rot, 2);
}

export function addOccupantSilhouettes(group, positions) {
  const silMat = getSilhouetteMaterial();
  positions.forEach(([x, y, z]) => {
    // Flat torso + head silhouette visible through tinted cabin glass
    addPart(group, new THREE.BoxGeometry(0.28, 0.28, 0.2), silMat, [
      x,
      y,
      z,
    ]);
    addPart(group, new THREE.BoxGeometry(0.16, 0.16, 0.16), silMat, [
      x,
      y + 0.24,
      z - 0.01,
    ]);
  });
}

export function addRotatingWheels(
  wheelsOut,
  positions,
  radius = 0.32,
  width = 0.24,
  isCommercial = false
) {
  positions.forEach(([x, y, z]) => {
    const wheelPivot = buildWheel({
      radius,
      width,
      isCommercial,
      hasBrakeDisc: !isCommercial,
    });
    wheelPivot.position.set(x, y, z);
    wheelsOut.push(wheelPivot);
  });
}

export function addSideMirrors(
  group,
  halfWidth,
  y,
  z,
  armLength = 0.14,
  tallTruckMirror = false
) {
  const plastic = getTrimPlasticMaterial();
  const size = tallTruckMirror ? [0.1, 0.34, 0.12] : [0.16, 0.11, 0.09];
  [-1, 1].forEach((dir) => {
    addPart(group, new THREE.BoxGeometry(armLength, 0.045, 0.045), plastic, [
      dir * (halfWidth + armLength * 0.45),
      y,
      z,
    ]);
    addPart(group, new THREE.BoxGeometry(size[0], size[1], size[2]), plastic, [
      dir * (halfWidth + armLength * 0.92),
      y + (tallTruckMirror ? 0.05 : 0),
      z,
    ]);
  });
}

export function addFastagAndWipers(group, y, z, rotX = 0, width = 1.0) {
  const plastic = getTrimPlasticMaterial();
  // Crisp FASTag RFID windshield sticker
  addPart(
    group,
    new THREE.BoxGeometry(0.16, 0.08, 0.02),
    getSatinMaterial(0xeab308),
    [width * 0.25, y + 0.04, z - 0.025],
    [rotX, 0, 0]
  );
  // Windshield wiper blades
  [-width * 0.22, width * 0.22].forEach((wx) => {
    addPart(
      group,
      new THREE.BoxGeometry(width * 0.34, 0.025, 0.025),
      plastic,
      [wx, y - 0.14, z - 0.03],
      [rotX, 0, 0.16]
    );
  });
}

export function addBumpersGrillePlates(
  group,
  halfWidth,
  frontZ,
  rearZ,
  grilleY,
  bumperY,
  isYellowPlate = false
) {
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();
  const plateTexKey = isYellowPlate ? "plate_yellow" : "plate_white";

  // Front & rear matte-black plastic bumpers
  addPart(group, new THREE.BoxGeometry(halfWidth * 1.96, 0.16, 0.13), plastic, [
    0,
    bumperY,
    frontZ,
  ]);
  addPart(group, new THREE.BoxGeometry(halfWidth * 1.96, 0.16, 0.13), plastic, [
    0,
    bumperY,
    rearZ,
  ]);

  // Slatted dark grille + brushed-metal surround bar
  addPart(group, new THREE.BoxGeometry(halfWidth * 0.9, 0.18, 0.06), plastic, [
    0,
    grilleY,
    frontZ - 0.01,
  ]);
  addPart(group, new THREE.BoxGeometry(halfWidth * 0.86, 0.03, 0.07), metal, [
    0,
    grilleY + 0.07,
    frontZ - 0.015,
  ]);

  // Readable flat front & rear HSRP license plates
  const plateMat = getTexturedVehicleMaterial(plateTexKey);
  addPart(
    group,
    new THREE.PlaneGeometry(0.48, 0.13),
    plateMat,
    [0, bumperY + 0.03, frontZ - 0.072],
    [0, Math.PI, 0]
  );
  addPart(
    group,
    new THREE.PlaneGeometry(0.48, 0.13),
    plateMat,
    [0, bumperY + 0.15, rearZ + 0.072]
  );
}

export function addMudflaps(group, halfWidth, rearZ, y = 0.28) {
  const plastic = getTrimPlasticMaterial();
  [-halfWidth + 0.2, halfWidth - 0.2].forEach((mx) => {
    addPart(group, new THREE.BoxGeometry(0.3, 0.28, 0.05), plastic, [
      mx,
      y,
      rearZ,
    ]);
  });
}

export function addDotChevronBar(group, width, rearZ, y) {
  addPart(
    group,
    new THREE.PlaneGeometry(width, 0.14),
    getTexturedVehicleMaterial("rear_dot_chevron"),
    [0, y, rearZ + 0.075]
  );
}

export function createLightsBundle(opts) {
  return buildVehicleLights(opts);
}

export {
  getBrushedMetalMaterial,
  getPaintMaterial,
  getSatinMaterial,
  getTexturedVehicleMaterial,
  getTrimPlasticMaterial,
  getVehicleTexture,
};
