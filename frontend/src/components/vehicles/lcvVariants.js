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

function createLcvParcelVan() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.32;

  const cabPaint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.FLEET_TEAL, VEHICLE_PAINTS.DEEP_BLUE])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.68, 0.22, 3.48), plastic, [
    0,
    0.34,
    0,
  ]);
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.8, 1.38, 2.3),
    getSatinMaterial(VEHICLE_PAINTS.FLEET_TEAL),
    [0, 1.12, 0.56]
  );

  const parcelSideMat = getTexturedVehicleMaterial("lcv_parcel_side");
  [-0.905, 0.905].forEach((sx, idx) => {
    addPart(
      bodyGroup,
      new THREE.PlaneGeometry(2.2, 1.24),
      parcelSideMat,
      [sx, 1.12, 0.56],
      [0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]
    );
  });
  for (let y = 0.65; y <= 1.6; y += 0.22) {
    addPart(bodyGroup, new THREE.BoxGeometry(1.52, 0.05, 0.06), metal, [
      0,
      y,
      1.72,
    ]);
  }

  // Cab + wind deflector + occupant + tinted glass
  addPart(bodyGroup, new THREE.BoxGeometry(1.66, 0.68, 1.12), cabPaint, [
    0,
    0.76,
    -1.14,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.58, 0.1, 1.04), cabPaint, [
    0,
    1.46,
    -1.1,
  ]);
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.54, 0.34, 0.75),
    cabPaint,
    [0, 1.62, -0.92],
    [0.32, 0, 0]
  );
  addPart(bodyGroup, new THREE.BoxGeometry(0.22, 0.24, 0.68), metal, [
    -0.92,
    0.4,
    -0.2,
  ]);

  addOccupantSilhouettes(bodyGroup, [[0.34, 0.96, -1.04]]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.42, 0.48, 0.06), [
    0,
    1.22,
    -1.68,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.62, 0.42, 0.74), [
    0,
    1.22,
    -1.12,
  ]);

  addBumpersGrillePlates(bodyGroup, 0.84, -1.72, 1.72, 0.56, 0.34, true);
  addDotChevronBar(bodyGroup, 1.56, 1.72, 0.34);
  addSideMirrors(bodyGroup, 0.83, 1.12, -1.52, 0.14, true);
  addFastagAndWipers(bodyGroup, 1.22, -1.68, 0, 1.2);
  addMudflaps(bodyGroup, 0.86, 1.7);

  addRotatingWheels(
    wheels,
    [
      [-0.86, wheelRadius, -1.12],
      [0.86, wheelRadius, -1.12],
      [-0.86, wheelRadius, 1.06],
      [0.86, wheelRadius, 1.06],
    ],
    wheelRadius,
    0.24,
    false
  );

  const lights = createLightsBundle({
    halfWidth: 0.84,
    frontZ: -1.72,
    rearZ: 1.72,
    lightY: 0.58,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createLcvReeferVan() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.32;

  const cabPaint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.PEARL_WHITE, VEHICLE_PAINTS.DEEP_BLUE])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.68, 0.22, 3.48), plastic, [
    0,
    0.34,
    0,
  ]);
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.82, 1.42, 2.32),
    getSatinMaterial(VEHICLE_PAINTS.PEARL_WHITE),
    [0, 1.14, 0.56]
  );

  const reeferSideMat = getTexturedVehicleMaterial("lcv_reefer_side");
  [-0.915, 0.915].forEach((sx, idx) => {
    addPart(
      bodyGroup,
      new THREE.PlaneGeometry(2.24, 1.32),
      reeferSideMat,
      [sx, 1.14, 0.56],
      [0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]
    );
  });

  [-0.36, 0.36].forEach((bx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.06, 1.24, 0.06), metal, [
      bx,
      1.14,
      1.73,
    ]);
  });

  // Over-cab refrigeration condenser unit
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.22, 0.44, 0.44),
    getSatinMaterial(0xe2e8f0),
    [0, 1.62, -0.8]
  );
  addPart(bodyGroup, new THREE.BoxGeometry(0.84, 0.28, 0.08), plastic, [
    0,
    1.62,
    -1.03,
  ]);

  // Cab
  addPart(bodyGroup, new THREE.BoxGeometry(1.66, 0.68, 1.12), cabPaint, [
    0,
    0.76,
    -1.14,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.58, 0.1, 1.04), cabPaint, [
    0,
    1.46,
    -1.1,
  ]);
  addOccupantSilhouettes(bodyGroup, [[0.34, 0.96, -1.04]]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.42, 0.48, 0.06), [
    0,
    1.22,
    -1.68,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.62, 0.42, 0.74), [
    0,
    1.22,
    -1.12,
  ]);

  addBumpersGrillePlates(bodyGroup, 0.84, -1.72, 1.72, 0.56, 0.34, true);
  addDotChevronBar(bodyGroup, 1.56, 1.72, 0.34);
  addSideMirrors(bodyGroup, 0.83, 1.12, -1.52, 0.14, true);
  addFastagAndWipers(bodyGroup, 1.22, -1.68, 0, 1.2);
  addMudflaps(bodyGroup, 0.86, 1.7);

  addRotatingWheels(
    wheels,
    [
      [-0.86, wheelRadius, -1.12],
      [0.86, wheelRadius, -1.12],
      [-0.86, wheelRadius, 1.06],
      [0.86, wheelRadius, 1.06],
    ],
    wheelRadius,
    0.24,
    false
  );

  const lights = createLightsBundle({
    halfWidth: 0.84,
    frontZ: -1.72,
    rearZ: 1.72,
    lightY: 0.58,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createLcvPickupCargo() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.33;

  const paint = getPaintMaterial(
    pickColor([
      VEHICLE_PAINTS.FOREST_GREEN,
      VEHICLE_PAINTS.SIGNAL_RED,
      VEHICLE_PAINTS.GRAPHITE_GREY,
    ])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.66, 0.22, 3.45), plastic, [
    0,
    0.34,
    0,
  ]);
  // Cab + roof + headache rack
  addPart(bodyGroup, new THREE.BoxGeometry(1.66, 0.66, 1.24), paint, [
    0,
    0.76,
    -1.08,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.56, 0.09, 1.16), paint, [
    0,
    1.46,
    -1.06,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.56, 0.42, 0.08), metal, [
    0,
    1.62,
    -0.48,
  ]);

  addOccupantSilhouettes(bodyGroup, [
    [0.32, 0.96, -1.0],
    [-0.32, 0.96, -1.0],
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.42, 0.46, 0.06), [
    0,
    1.22,
    -1.69,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.62, 0.4, 0.82), [
    0,
    1.22,
    -1.08,
  ]);

  // Open cargo bed with dark bed liner, side walls, tailgate & cargo boxes/barrel
  addPart(bodyGroup, new THREE.BoxGeometry(1.76, 0.12, 2.18), plastic, [
    0,
    0.55,
    0.64,
  ]);
  [-0.84, 0.84].forEach((sx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.46, 2.18), paint, [
      sx,
      0.82,
      0.64,
    ]);
  });
  addPart(bodyGroup, new THREE.BoxGeometry(1.78, 0.46, 0.1), paint, [
    0,
    0.82,
    1.68,
  ]);

  addPart(
    bodyGroup,
    new THREE.BoxGeometry(0.76, 0.56, 0.84),
    getSatinMaterial(VEHICLE_PAINTS.AMBER_COACH),
    [-0.32, 0.88, 0.2]
  );
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(0.68, 0.44, 0.72),
    getSatinMaterial(0x92400e),
    [0.34, 0.82, 1.05]
  );
  addPart(
    bodyGroup,
    new THREE.CylinderGeometry(0.24, 0.24, 0.58, 12),
    getPaintMaterial(VEHICLE_PAINTS.DEEP_BLUE),
    [-0.36, 0.9, 1.12]
  );
  addPart(bodyGroup, new THREE.BoxGeometry(1.58, 0.06, 0.08), plastic, [
    0,
    1.18,
    0.2,
  ]);

  addBumpersGrillePlates(bodyGroup, 0.84, -1.72, 1.72, 0.56, 0.34, true);
  addSideMirrors(bodyGroup, 0.83, 1.12, -1.48);
  addFastagAndWipers(bodyGroup, 1.22, -1.69, 0, 1.2);

  addRotatingWheels(
    wheels,
    [
      [-0.84, wheelRadius, -1.08],
      [0.84, wheelRadius, -1.08],
      [-0.84, wheelRadius, 1.05],
      [0.84, wheelRadius, 1.05],
    ],
    wheelRadius,
    0.24,
    false
  );

  const lights = createLightsBundle({
    halfWidth: 0.84,
    frontZ: -1.72,
    rearZ: 1.72,
    lightY: 0.58,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

function createLcvPassengerShuttle() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.31;

  const paint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.PEARL_WHITE, VEHICLE_PAINTS.FLEET_TEAL])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.74, 0.68, 3.46), paint, [
    0,
    0.66,
    0,
  ]);
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.66, 0.2, 3.16),
    getPaintMaterial(VEHICLE_PAINTS.PEARL_WHITE),
    [0, 1.64, 0.08]
  );

  // Pillars & sliding door seam
  [-0.83, 0.83].forEach((px) => {
    [-1.62, -0.65, 0.25, 1.0, 1.64].forEach((pz) => {
      addPart(bodyGroup, new THREE.BoxGeometry(0.08, 0.56, 0.1), paint, [
        px,
        1.28,
        pz,
      ]);
    });
  });

  addOccupantSilhouettes(bodyGroup, [
    [0.34, 0.96, -1.02],
    [-0.3, 0.96, 0.22],
    [0.3, 0.96, 0.92],
  ]);

  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.72, 0.48, 2.9), [
    0,
    1.26,
    0.1,
  ]);
  addGlassPane(
    bodyGroup,
    new THREE.BoxGeometry(1.48, 0.54, 0.06),
    [0, 1.24, -1.7],
    [-0.14, 0, 0]
  );
  addPart(bodyGroup, new THREE.BoxGeometry(1.2, 0.08, 1.6), metal, [
    0,
    1.8,
    0.35,
  ]);
  [-0.875, 0.875].forEach((dx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.03, 0.045, 0.15), plastic, [
      dx,
      0.78,
      -0.2,
    ]);
  });

  addBumpersGrillePlates(bodyGroup, 0.87, -1.74, 1.74, 0.54, 0.32, true);
  addSideMirrors(bodyGroup, 0.87, 1.08, -1.48);
  addFastagAndWipers(bodyGroup, 1.24, -1.7, -0.14, 1.2);

  addRotatingWheels(
    wheels,
    [
      [-0.86, wheelRadius, -1.08],
      [0.86, wheelRadius, -1.08],
      [-0.86, wheelRadius, 1.08],
      [0.86, wheelRadius, 1.08],
    ],
    wheelRadius,
    0.23,
    false
  );

  const lights = createLightsBundle({
    halfWidth: 0.87,
    frontZ: -1.74,
    rearZ: 1.74,
    lightY: 0.56,
  });

  return { bodyGroup, wheels, wheelRadius, lights, exhaustOffset: null };
}

export const LCV_BUILDERS = [
  createLcvParcelVan,
  createLcvReeferVan,
  createLcvPickupCargo,
  createLcvPassengerShuttle,
];
