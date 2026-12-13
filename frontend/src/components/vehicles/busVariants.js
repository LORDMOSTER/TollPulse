import * as THREE from "three";
import {
  addBumpersGrillePlates,
  addDotChevronBar,
  addFastagAndWipers,
  addGlassPane,
  addMudflaps,
  addOccupantSilhouettes,
  addPart,
  addRotatingWheels,
  addSideMirrors,
  createLightsBundle,
  getBrushedMetalMaterial,
  getPaintMaterial,
  getSatinMaterial,
  getTexturedVehicleMaterial,
  getTrimPlasticMaterial,
} from "./vehicleParts.js";
import { VEHICLE_PAINTS } from "./VehicleMaterials.js";

function pickColor(palette) {
  return palette[Math.floor(Math.random() * palette.length)];
}

function createBusIntercityAc() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.34;

  const paint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.AMBER_COACH, VEHICLE_PAINTS.DEEP_BLUE])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  // Lower skirt, body & roof
  addPart(bodyGroup, new THREE.BoxGeometry(2.0, 0.34, 5.08), plastic, [
    0,
    0.48,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.98, 0.88, 5.12), paint, [
    0,
    0.84,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.96, 0.14, 5.08), paint, [
    0,
    1.96,
    0,
  ]);

  const liveryMat = getTexturedVehicleMaterial("bus_intercity_side");
  [-0.995, 0.995].forEach((sx, idx) => {
    addPart(
      bodyGroup,
      new THREE.PlaneGeometry(4.4, 0.62),
      liveryMat,
      [sx, 0.86, 0.08],
      [0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]
    );
  });

  // Passenger & driver silhouettes + window pillars
  for (let z = -1.7; z <= 1.9; z += 0.9) {
    addPart(bodyGroup, new THREE.BoxGeometry(1.98, 0.64, 0.1), paint, [
      0,
      1.58,
      z,
    ]);
  }
  addOccupantSilhouettes(bodyGroup, [
    [0.44, 1.32, -2.05],
    [-0.48, 1.38, -0.9],
    [0.48, 1.38, 0.1],
    [-0.48, 1.38, 1.0],
  ]);

  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.96, 0.62, 4.46), [
    0,
    1.58,
    0.1,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.76, 0.8, 0.06), [
    0,
    1.46,
    -2.55,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.56, 0.5, 0.06), [
    0,
    1.52,
    2.55,
  ]);

  // Destination LED board & twin roof AC units
  addPart(
    bodyGroup,
    new THREE.PlaneGeometry(1.42, 0.24),
    getTexturedVehicleMaterial("bus_dest_board"),
    [0, 1.94, -2.57],
    [0, Math.PI, 0]
  );
  [-0.85, 0.95].forEach((az) => {
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(1.26, 0.22, 1.35),
      getSatinMaterial(0xe2e8f0),
      [0, 2.15, az]
    );
    addPart(bodyGroup, new THREE.BoxGeometry(0.96, 0.08, 0.95), metal, [
      0,
      2.29,
      az,
    ]);
  });

  addBumpersGrillePlates(bodyGroup, 0.96, -2.58, 2.58, 0.6, 0.34, true);
  addDotChevronBar(bodyGroup, 1.84, 2.58, 0.34);
  addSideMirrors(bodyGroup, 0.99, 1.44, -2.5, 0.16, true);
  addFastagAndWipers(bodyGroup, 1.3, -2.55, 0, 1.4);
  addMudflaps(bodyGroup, 0.96, 2.54);

  addRotatingWheels(
    wheels,
    [
      [-0.96, wheelRadius, -1.68],
      [0.96, wheelRadius, -1.68],
      [-0.96, wheelRadius, 1.15],
      [0.96, wheelRadius, 1.15],
      [-0.96, wheelRadius, 1.9],
      [0.96, wheelRadius, 1.9],
    ],
    wheelRadius,
    0.26,
    true
  );

  const lights = createLightsBundle({
    halfWidth: 0.96,
    frontZ: -2.58,
    rearZ: 2.58,
    lightY: 0.62,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createBusDoubleDecker() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.34;

  const paint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.SIGNAL_RED, VEHICLE_PAINTS.DEEP_BLUE])
  );
  const trim = getSatinMaterial(VEHICLE_PAINTS.PEARL_WHITE);

  // Lower deck, mid stripe, upper deck (total height 2.74m)
  addPart(bodyGroup, new THREE.BoxGeometry(2.02, 0.58, 5.14), paint, [
    0,
    0.6,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(2.04, 0.24, 5.12), trim, [
    0,
    1.46,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(2.0, 0.18, 5.12), paint, [
    0,
    2.48,
    0,
  ]);

  for (let z = -1.6; z <= 1.9; z += 0.9) {
    addPart(bodyGroup, new THREE.BoxGeometry(2.02, 1.68, 0.11), paint, [
      0,
      1.6,
      z,
    ]);
  }
  addOccupantSilhouettes(bodyGroup, [
    [0.42, 0.94, -2.0],
    [-0.45, 1.92, -1.4],
    [0.45, 1.92, 0.2],
  ]);

  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.98, 0.46, 4.42), [
    0,
    1.04,
    0.1,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.98, 0.5, 4.52), [
    0,
    2.04,
    0.05,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.76, 0.58, 0.06), [
    0,
    1.04,
    -2.57,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.76, 0.56, 0.06), [
    0,
    2.06,
    -2.57,
  ]);

  addPart(
    bodyGroup,
    new THREE.PlaneGeometry(1.42, 0.22),
    getTexturedVehicleMaterial("bus_dest_board"),
    [0, 1.48, -2.58],
    [0, Math.PI, 0]
  );

  [-1.0, 1.0].forEach((hz) => {
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.9, 0.1, 0.9),
      getSatinMaterial(0xe2e8f0),
      [0, 2.63, hz]
    );
  });

  addBumpersGrillePlates(bodyGroup, 0.98, -2.58, 2.58, 0.54, 0.34, true);
  addDotChevronBar(bodyGroup, 1.88, 2.58, 0.34);
  addSideMirrors(bodyGroup, 1.01, 1.24, -2.52, 0.16, true);
  addFastagAndWipers(bodyGroup, 0.95, -2.57, 0, 1.4);
  addMudflaps(bodyGroup, 0.98, 2.55);

  addRotatingWheels(
    wheels,
    [
      [-0.98, wheelRadius, -1.68],
      [0.98, wheelRadius, -1.68],
      [-0.98, wheelRadius, 1.15],
      [0.98, wheelRadius, 1.15],
      [-0.98, wheelRadius, 1.9],
      [0.98, wheelRadius, 1.9],
    ],
    wheelRadius,
    0.26,
    true
  );

  const lights = createLightsBundle({
    halfWidth: 0.98,
    frontZ: -2.58,
    rearZ: 2.58,
    lightY: 0.54,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createBusCityTransit() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.33;

  const paint = getPaintMaterial(VEHICLE_PAINTS.PEARL_WHITE);
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.98, 0.72, 5.06), paint, [
    0,
    0.66,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.96, 0.18, 5.04), paint, [
    0,
    1.88,
    0,
  ]);

  const transitMat = getTexturedVehicleMaterial("bus_transit_side");
  [-0.995, 0.995].forEach((sx, idx) => {
    addPart(
      bodyGroup,
      new THREE.PlaneGeometry(4.6, 0.62),
      transitMat,
      [sx, 0.76, 0],
      [0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]
    );
  });

  for (let z = -1.6; z <= 1.8; z += 0.85) {
    addPart(bodyGroup, new THREE.BoxGeometry(1.98, 0.68, 0.11), paint, [
      0,
      1.44,
      z,
    ]);
  }
  [-1.7, 0.55].forEach((dz) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.08, 1.24, 0.66), plastic, [
      -1.0,
      1.02,
      dz,
    ]);
  });

  addOccupantSilhouettes(bodyGroup, [
    [0.44, 1.24, -2.0],
    [-0.45, 1.3, -0.6],
    [0.45, 1.3, 0.8],
  ]);

  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.96, 0.66, 4.38), [
    0,
    1.44,
    0.1,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.76, 0.78, 0.06), [
    0,
    1.36,
    -2.53,
  ]);

  addPart(
    bodyGroup,
    new THREE.PlaneGeometry(1.36, 0.22),
    getTexturedVehicleMaterial("bus_dest_board"),
    [0, 1.86, -2.54],
    [0, Math.PI, 0]
  );
  addPart(bodyGroup, new THREE.BoxGeometry(1.1, 0.18, 1.6), metal, [
    0,
    2.06,
    0,
  ]);

  addBumpersGrillePlates(bodyGroup, 0.96, -2.54, 2.54, 0.56, 0.34, true);
  addDotChevronBar(bodyGroup, 1.84, 2.54, 0.34);
  addSideMirrors(bodyGroup, 0.99, 1.38, -2.48, 0.16, true);
  addFastagAndWipers(bodyGroup, 1.2, -2.53, 0, 1.4);

  addRotatingWheels(
    wheels,
    [
      [-0.96, wheelRadius, -1.65],
      [0.96, wheelRadius, -1.65],
      [-0.96, wheelRadius, 1.15],
      [0.96, wheelRadius, 1.15],
      [-0.96, wheelRadius, 1.9],
      [0.96, wheelRadius, 1.9],
    ],
    wheelRadius,
    0.25,
    true
  );

  const lights = createLightsBundle({
    halfWidth: 0.96,
    frontZ: -2.54,
    rearZ: 2.54,
    lightY: 0.56,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createBusSleeperCoach() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.34;

  const paint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.GRAPHITE_GREY, VEHICLE_PAINTS.FOREST_GREEN])
  );
  const accent = getPaintMaterial(VEHICLE_PAINTS.AMBER_COACH);

  addPart(bodyGroup, new THREE.BoxGeometry(2.0, 0.42, 5.16), paint, [
    0,
    0.56,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(2.04, 0.2, 5.14), accent, [
    0,
    1.22,
    0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.98, 0.2, 5.14), paint, [
    0,
    2.04,
    0,
  ]);

  for (let z = -1.5; z <= 1.9; z += 1.1) {
    addPart(bodyGroup, new THREE.BoxGeometry(2.02, 1.22, 0.14), paint, [
      0,
      1.36,
      z,
    ]);
  }

  addOccupantSilhouettes(bodyGroup, [
    [0.44, 1.32, -2.05],
    [-0.45, 1.54, -0.4],
  ]);

  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.98, 0.34, 4.2), [
    0,
    0.92,
    0.2,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.98, 0.42, 4.35), [
    0,
    1.62,
    0.14,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.76, 0.84, 0.06), [
    0,
    1.46,
    -2.58,
  ]);

  addPart(
    bodyGroup,
    new THREE.PlaneGeometry(1.42, 0.22),
    getTexturedVehicleMaterial("bus_dest_board"),
    [0, 1.98, -2.6],
    [0, Math.PI, 0]
  );
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.36, 0.22, 3.3),
    getSatinMaterial(0xe2e8f0),
    [0, 2.27, 0.1]
  );

  addBumpersGrillePlates(bodyGroup, 0.96, -2.6, 2.6, 0.6, 0.36, true);
  addDotChevronBar(bodyGroup, 1.84, 2.6, 0.36);
  addSideMirrors(bodyGroup, 1.0, 1.46, -2.52, 0.16, true);
  addFastagAndWipers(bodyGroup, 1.25, -2.58, 0, 1.4);
  addMudflaps(bodyGroup, 0.96, 2.56);

  addRotatingWheels(
    wheels,
    [
      [-0.96, wheelRadius, -1.68],
      [0.96, wheelRadius, -1.68],
      [-0.96, wheelRadius, 1.18],
      [0.96, wheelRadius, 1.18],
      [-0.96, wheelRadius, 1.92],
      [0.96, wheelRadius, 1.92],
    ],
    wheelRadius,
    0.26,
    true
  );

  const lights = createLightsBundle({
    halfWidth: 0.96,
    frontZ: -2.6,
    rearZ: 2.6,
    lightY: 0.62,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

export const BUS_BUILDERS = [
  createBusIntercityAc,
  createBusDoubleDecker,
  createBusCityTransit,
  createBusSleeperCoach,
];
