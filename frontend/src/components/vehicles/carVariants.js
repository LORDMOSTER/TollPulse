import * as THREE from "three";
import {
  addBumpersGrillePlates,
  addFastagAndWipers,
  addGlassPane,
  addOccupantSilhouettes,
  addPart,
  addRotatingWheels,
  addSideMirrors,
  createLightsBundle,
  getBrushedMetalMaterial,
  getPaintMaterial,
  getTexturedVehicleMaterial,
  getTrimPlasticMaterial,
} from "./vehicleParts.js";
import { VEHICLE_PAINTS } from "./VehicleMaterials.js";

function pickColor(palette) {
  return palette[Math.floor(Math.random() * palette.length)];
}

function createCarSedan() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.3;

  const primaryHex = pickColor([
    VEHICLE_PAINTS.DEEP_BLUE,
    VEHICLE_PAINTS.PEARL_WHITE,
    VEHICLE_PAINTS.GRAPHITE_GREY,
  ]);
  const paint = getPaintMaterial(primaryHex);
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  // Separate lower chassis, hood, trunk, roof & A/B/C pillars so tinted glass reveals interior silhouettes
  addPart(bodyGroup, new THREE.BoxGeometry(1.58, 0.4, 2.9), paint, [0, 0.45, 0]);
  // Sculpted sloped hood
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.52, 0.14, 0.78),
    paint,
    [0, 0.65, -1.04],
    [0.08, 0, 0]
  );
  // Trunk deck
  addPart(bodyGroup, new THREE.BoxGeometry(1.52, 0.14, 0.56), paint, [
    0,
    0.66,
    1.16,
  ]);
  // Roof panel & shark-fin antenna
  addPart(bodyGroup, new THREE.BoxGeometry(1.3, 0.08, 1.04), paint, [
    0,
    1.16,
    0.08,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(0.05, 0.12, 0.16), plastic, [
    0,
    1.24,
    0.42,
  ]);

  // Rocker skirts & wheel arch flares
  addPart(bodyGroup, new THREE.BoxGeometry(1.62, 0.1, 2.58), plastic, [
    0,
    0.25,
    0,
  ]);
  [-0.92, 0.92].forEach((wz) => {
    [-0.78, 0.78].forEach((wx) => {
      addPart(bodyGroup, new THREE.BoxGeometry(0.08, 0.18, 0.68), plastic, [
        wx,
        0.48,
        wz,
      ]);
    });
  });

  // A, B, C pillars framing the tinted glass
  [-0.61, 0.61].forEach((px) => {
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.07, 0.54, 0.07),
      paint,
      [px, 0.93, -0.58],
      [-0.68, 0, 0]
    );
    addPart(bodyGroup, new THREE.BoxGeometry(0.06, 0.46, 0.1), plastic, [
      px,
      0.93,
      0.08,
    ]);
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.07, 0.52, 0.08),
      paint,
      [px, 0.93, 0.74],
      [0.62, 0, 0]
    );
  });

  // Driver & front passenger flat silhouettes inside cabin
  addOccupantSilhouettes(bodyGroup, [
    [0.28, 0.72, 0.05],
    [-0.28, 0.72, 0.08],
  ]);

  // Tinted transparent blue-grey glass (renderOrder = 2)
  addGlassPane(
    bodyGroup,
    new THREE.BoxGeometry(1.24, 0.52, 0.05),
    [0, 0.94, -0.58],
    [-0.68, 0, 0]
  );
  addGlassPane(
    bodyGroup,
    new THREE.BoxGeometry(1.24, 0.5, 0.05),
    [0, 0.94, 0.74],
    [0.62, 0, 0]
  );
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.26, 0.36, 1.06), [
    0,
    0.94,
    0.08,
  ]);

  // Door seam lines, brushed metal door handles & dual exhausts
  [-0.795, 0.795].forEach((dx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.015, 0.34, 0.02), plastic, [
      dx,
      0.48,
      0.08,
    ]);
    [-0.22, 0.42].forEach((dz) => {
      addPart(bodyGroup, new THREE.BoxGeometry(0.03, 0.045, 0.15), metal, [
        dx,
        0.6,
        dz,
      ]);
    });
  });
  [-0.46, 0.46].forEach((ex) => {
    addPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.045, 0.045, 0.12, 10),
      metal,
      [ex, 0.24, 1.48],
      [Math.PI / 2, 0, 0]
    );
  });

  addBumpersGrillePlates(bodyGroup, 0.79, -1.46, 1.46, 0.48, 0.3);
  addSideMirrors(bodyGroup, 0.79, 0.78, -0.48);
  addFastagAndWipers(bodyGroup, 0.94, -0.58, -0.68, 1.12);

  addRotatingWheels(
    wheels,
    [
      [-0.78, wheelRadius, -0.92],
      [0.78, wheelRadius, -0.92],
      [-0.78, wheelRadius, 0.92],
      [0.78, wheelRadius, 0.92],
    ],
    wheelRadius,
    0.22,
    false
  );

  const lights = createLightsBundle({
    halfWidth: 0.79,
    frontZ: -1.46,
    rearZ: 1.46,
    lightY: 0.5,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createCarSuv() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.34;

  const primaryHex = pickColor([
    VEHICLE_PAINTS.FOREST_GREEN,
    VEHICLE_PAINTS.GRAPHITE_GREY,
    VEHICLE_PAINTS.DEEP_BLUE,
  ]);
  const paint = getPaintMaterial(primaryHex);
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  // Elevated SUV body + lower plastic cladding + silver skid plates
  addPart(bodyGroup, new THREE.BoxGeometry(1.68, 0.52, 3.0), paint, [
    0,
    0.6,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.72, 0.16, 2.9), plastic, [
    0,
    0.35,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.62, 0.1, 0.78), paint, [
    0,
    0.88,
    -1.08,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.5, 0.09, 1.88), paint, [
    0,
    1.4,
    0.28,
  ]);

  // Skid plates & side steps
  addPart(bodyGroup, new THREE.BoxGeometry(0.96, 0.09, 0.12), metal, [
    0,
    0.25,
    -1.52,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(0.96, 0.09, 0.12), metal, [
    0,
    0.25,
    1.52,
  ]);
  [-0.88, 0.88].forEach((sx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.05, 1.2), metal, [
      sx,
      0.3,
      0,
    ]);
  });

  // Roof rails + crossbars
  [-0.58, 0.58].forEach((rx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.07, 0.07, 1.65), metal, [
      rx,
      1.48,
      0.28,
    ]);
  });
  [-0.25, 0.65].forEach((rz) => {
    addPart(bodyGroup, new THREE.BoxGeometry(1.22, 0.05, 0.08), plastic, [
      0,
      1.5,
      rz,
    ]);
  });

  // A, B, C pillars
  [-0.69, 0.69].forEach((px) => {
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.08, 0.56, 0.08),
      paint,
      [px, 1.14, -0.64],
      [-0.22, 0, 0]
    );
    addPart(bodyGroup, new THREE.BoxGeometry(0.07, 0.52, 0.1), plastic, [
      px,
      1.14,
      0.24,
    ]);
    addPart(bodyGroup, new THREE.BoxGeometry(0.08, 0.54, 0.14), paint, [
      px,
      1.14,
      1.12,
    ]);
  });

  addOccupantSilhouettes(bodyGroup, [
    [0.3, 0.96, 0.04],
    [-0.3, 0.96, 0.08],
  ]);

  // Tinted glass
  addGlassPane(
    bodyGroup,
    new THREE.BoxGeometry(1.34, 0.48, 0.06),
    [0, 1.15, -0.66],
    [-0.22, 0, 0]
  );
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.42, 0.44, 1.7), [
    0,
    1.15,
    0.26,
  ]);

  // Rear tailgate spare wheel
  addPart(
    bodyGroup,
    new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16),
    plastic,
    [0, 0.9, 1.58],
    [Math.PI / 2, 0, 0]
  );
  addPart(
    bodyGroup,
    new THREE.CylinderGeometry(0.18, 0.18, 0.22, 12),
    metal,
    [0, 0.9, 1.58],
    [Math.PI / 2, 0, 0]
  );

  // Door handles & antenna
  [-0.845, 0.845].forEach((dx) => {
    [-0.24, 0.46].forEach((dz) => {
      addPart(bodyGroup, new THREE.BoxGeometry(0.03, 0.05, 0.15), metal, [
        dx,
        0.74,
        dz,
      ]);
    });
  });

  addBumpersGrillePlates(bodyGroup, 0.84, -1.51, 1.51, 0.64, 0.36);
  addSideMirrors(bodyGroup, 0.84, 0.96, -0.6);
  addFastagAndWipers(bodyGroup, 1.15, -0.66, -0.22, 1.2);

  addRotatingWheels(
    wheels,
    [
      [-0.84, wheelRadius, -0.96],
      [0.84, wheelRadius, -0.96],
      [-0.84, wheelRadius, 0.96],
      [0.84, wheelRadius, 0.96],
    ],
    wheelRadius,
    0.26,
    false
  );

  const lights = createLightsBundle({
    halfWidth: 0.84,
    frontZ: -1.51,
    rearZ: 1.51,
    lightY: 0.66,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createCarSportsCoupe() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.29;

  const primaryHex = pickColor([
    VEHICLE_PAINTS.SIGNAL_RED,
    VEHICLE_PAINTS.DEEP_BLUE,
    VEHICLE_PAINTS.PEARL_WHITE,
  ]);
  const paint = getPaintMaterial(primaryHex);
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  // Wide low-slung body + front splitter + rear diffuser
  addPart(bodyGroup, new THREE.BoxGeometry(1.66, 0.36, 2.94), paint, [
    0,
    0.4,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.7, 0.06, 0.28), plastic, [
    0,
    0.2,
    -1.42,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.6, 0.12, 0.22), plastic, [
    0,
    0.23,
    1.42,
  ]);

  // Hood + black racing accent stripe + roof + fastback pillars
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.58, 0.1, 0.86),
    paint,
    [0, 0.58, -1.0],
    [0.08, 0, 0]
  );
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(0.42, 0.03, 0.88),
    plastic,
    [0, 0.63, -1.0],
    [0.08, 0, 0]
  );
  addPart(bodyGroup, new THREE.BoxGeometry(1.28, 0.07, 0.84), paint, [
    0,
    1.0,
    0.04,
  ]);

  [-0.6, 0.6].forEach((px) => {
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.07, 0.48, 0.07),
      paint,
      [px, 0.8, -0.56],
      [-0.78, 0, 0]
    );
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.07, 0.58, 0.08),
      paint,
      [px, 0.79, 0.82],
      [0.92, 0, 0]
    );
  });

  addOccupantSilhouettes(bodyGroup, [
    [0.28, 0.58, 0.02],
    [-0.28, 0.58, 0.06],
  ]);

  addGlassPane(
    bodyGroup,
    new THREE.BoxGeometry(1.22, 0.46, 0.05),
    [0, 0.8, -0.56],
    [-0.78, 0, 0]
  );
  addGlassPane(
    bodyGroup,
    new THREE.BoxGeometry(1.2, 0.54, 0.05),
    [0, 0.79, 0.82],
    [0.92, 0, 0]
  );
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.26, 0.26, 0.92), [
    0,
    0.8,
    0.08,
  ]);

  // Rear GT Wing Spoiler + quad brushed-metal exhausts
  [-0.48, 0.48].forEach((sx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.06, 0.22, 0.12), plastic, [
      sx,
      0.7,
      1.32,
    ]);
  });
  addPart(bodyGroup, new THREE.BoxGeometry(1.54, 0.06, 0.24), plastic, [
    0,
    0.82,
    1.34,
  ]);
  [-0.52, -0.38, 0.38, 0.52].forEach((ex) => {
    addPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8),
      metal,
      [ex, 0.22, 1.48],
      [Math.PI / 2, 0, 0]
    );
  });

  addBumpersGrillePlates(bodyGroup, 0.83, -1.48, 1.48, 0.4, 0.25);
  addSideMirrors(bodyGroup, 0.83, 0.68, -0.4);
  addFastagAndWipers(bodyGroup, 0.8, -0.56, -0.78, 1.12);

  addRotatingWheels(
    wheels,
    [
      [-0.84, wheelRadius, -0.94],
      [0.84, wheelRadius, -0.94],
      [-0.84, wheelRadius, 0.94],
      [0.84, wheelRadius, 0.94],
    ],
    wheelRadius,
    0.24,
    false
  );

  const lights = createLightsBundle({
    halfWidth: 0.83,
    frontZ: -1.48,
    rearZ: 1.48,
    lightY: 0.44,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createCarHatchbackTaxi() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.28;

  const paint = getPaintMaterial(VEHICLE_PAINTS.TAXI_YELLOW);
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.54, 0.44, 2.7), paint, [
    0,
    0.45,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.56, 0.12, 0.68), paint, [
    0,
    0.66,
    -0.96,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.3, 0.08, 1.24), paint, [
    0,
    1.16,
    0.3,
  ]);

  // Checkered taxi door graphic band on both sides
  const taxiDoorMat = getTexturedVehicleMaterial("taxi_door_graphics");
  [-0.775, 0.775].forEach((sx, idx) => {
    addPart(
      bodyGroup,
      new THREE.PlaneGeometry(1.58, 0.34),
      taxiDoorMat,
      [sx, 0.48, 0.06],
      [0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]
    );
  });

  // Pillars + occupant silhouettes + tinted glass
  [-0.6, 0.6].forEach((px) => {
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.07, 0.5, 0.07),
      paint,
      [px, 0.93, -0.44],
      [-0.54, 0, 0]
    );
    addPart(bodyGroup, new THREE.BoxGeometry(0.06, 0.46, 0.1), plastic, [
      px,
      0.93,
      0.24,
    ]);
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.07, 0.48, 0.08),
      paint,
      [px, 0.93, 1.02],
      [0.3, 0, 0]
    );
  });

  addOccupantSilhouettes(bodyGroup, [
    [0.26, 0.72, 0.12],
    [-0.26, 0.72, 0.16],
  ]);

  addGlassPane(
    bodyGroup,
    new THREE.BoxGeometry(1.2, 0.46, 0.05),
    [0, 0.93, -0.44],
    [-0.54, 0, 0]
  );
  addGlassPane(
    bodyGroup,
    new THREE.BoxGeometry(1.2, 0.44, 0.05),
    [0, 0.93, 1.02],
    [0.3, 0, 0]
  );
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.26, 0.34, 1.2), [
    0,
    0.93,
    0.28,
  ]);

  // TAXI roof box + door handles
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(0.58, 0.16, 0.22),
    getPaintMaterial(VEHICLE_PAINTS.PEARL_WHITE),
    [0, 1.26, 0.16]
  );
  addPart(bodyGroup, new THREE.BoxGeometry(0.42, 0.09, 0.24), plastic, [
    0,
    1.26,
    0.16,
  ]);
  [-0.775, 0.775].forEach((dx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.03, 0.045, 0.14), metal, [
      dx,
      0.6,
      -0.16,
    ]);
  });

  addBumpersGrillePlates(bodyGroup, 0.77, -1.35, 1.35, 0.48, 0.3, true);
  addSideMirrors(bodyGroup, 0.77, 0.76, -0.36);
  addFastagAndWipers(bodyGroup, 0.93, -0.44, -0.54, 1.08);

  addRotatingWheels(
    wheels,
    [
      [-0.76, wheelRadius, -0.84],
      [0.76, wheelRadius, -0.84],
      [-0.76, wheelRadius, 0.86],
      [0.76, wheelRadius, 0.86],
    ],
    wheelRadius,
    0.21,
    false
  );

  const lights = createLightsBundle({
    halfWidth: 0.77,
    frontZ: -1.35,
    rearZ: 1.35,
    lightY: 0.48,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

export const CAR_BUILDERS = [
  createCarSedan,
  createCarSuv,
  createCarSportsCoupe,
  createCarHatchbackTaxi,
];
