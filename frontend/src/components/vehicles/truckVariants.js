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

function createTruckContainerSemi() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.36;

  const cabPaint = getPaintMaterial(
    pickColor([
      VEHICLE_PAINTS.DEEP_BLUE,
      VEHICLE_PAINTS.SIGNAL_RED,
      VEHICLE_PAINTS.GRAPHITE_GREY,
    ])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  // Steel chassis frame, diesel fuel tanks, boarding steps & mudflaps
  addPart(bodyGroup, new THREE.BoxGeometry(1.56, 0.26, 5.5), plastic, [
    0,
    0.44,
    0.05,
  ]);
  [-0.84, 0.84].forEach((tx) => {
    addPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.22, 0.22, 0.92, 16),
      metal,
      [tx, 0.44, -0.95],
      [Math.PI / 2, 0, 0]
    );
    addPart(bodyGroup, new THREE.BoxGeometry(0.14, 0.06, 0.44), metal, [
      tx * 1.12,
      0.46,
      -2.05,
    ]);
  });

  // Tractor cab + roof aero visor + twin vertical brushed-metal exhaust stacks
  addPart(bodyGroup, new THREE.BoxGeometry(1.9, 0.78, 1.52), cabPaint, [
    0,
    0.9,
    -2.0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.88, 0.22, 1.48), cabPaint, [
    0,
    1.94,
    -2.0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.86, 0.32, 0.94), cabPaint, [
    0,
    2.18,
    -1.72,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.76, 0.1, 0.22), plastic, [
    0,
    1.9,
    -2.8,
  ]);

  [-0.88, 0.88].forEach((px) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.56, 0.1), cabPaint, [
      px,
      1.56,
      -2.7,
    ]);
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.56, 0.12), cabPaint, [
      px,
      1.56,
      -1.3,
    ]);
  });

  [-0.92, 0.92].forEach((ex) => {
    addPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.07, 0.07, 1.9, 12),
      metal,
      [ex, 1.68, -1.18]
    );
  });

  addOccupantSilhouettes(bodyGroup, [[0.42, 1.36, -1.96]]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.64, 0.54, 0.06), [
    0,
    1.56,
    -2.75,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.86, 0.48, 1.24), [
    0,
    1.56,
    -1.96,
  ]);

  // Corrugated steel container + corner castings + door latches + TOLLPULSE CARGO decal
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(2.06, 1.9, 3.68),
    getSatinMaterial(0x64748b),
    [0, 1.48, 0.98]
  );
  const containerMat = getTexturedVehicleMaterial("truck_container_side");
  [-1.035, 1.035].forEach((sx, idx) => {
    addPart(
      bodyGroup,
      new THREE.PlaneGeometry(3.6, 1.8),
      containerMat,
      [sx, 1.48, 0.98],
      [0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]
    );
  });
  addPart(
    bodyGroup,
    new THREE.PlaneGeometry(1.96, 1.76),
    containerMat,
    [0, 1.48, 2.83]
  );
  // Corner castings & vertical door latch bars
  [-0.98, 0.98].forEach((cx) => {
    [-0.82, 2.78].forEach((cz) => {
      [0.58, 2.38].forEach((cy) => {
        addPart(bodyGroup, new THREE.BoxGeometry(0.14, 0.14, 0.14), metal, [
          cx,
          cy,
          cz,
        ]);
      });
    });
  });
  [-0.36, 0.36].forEach((bx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.06, 1.72, 0.06), metal, [
      bx,
      1.48,
      2.85,
    ]);
  });

  // Reflective safety tape strip along container lower rail
  [-1.04, 1.04].forEach((sx) => {
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(0.02, 0.08, 3.5),
      getSatinMaterial(VEHICLE_PAINTS.PEARL_WHITE),
      [sx, 0.62, 0.98]
    );
  });

  addBumpersGrillePlates(bodyGroup, 0.96, -2.78, 2.84, 0.62, 0.38, true);
  addDotChevronBar(bodyGroup, 1.84, 2.84, 0.38);
  addSideMirrors(bodyGroup, 0.95, 1.54, -2.54, 0.18, true);
  addFastagAndWipers(bodyGroup, 1.56, -2.75, 0, 1.4);
  addMudflaps(bodyGroup, 0.96, 2.78);

  addRotatingWheels(
    wheels,
    [
      [-0.96, wheelRadius, -1.96],
      [0.96, wheelRadius, -1.96],
      [-0.96, wheelRadius, 0.62],
      [0.96, wheelRadius, 0.62],
      [-0.96, wheelRadius, 1.42],
      [0.96, wheelRadius, 1.42],
      [-0.96, wheelRadius, 2.22],
      [0.96, wheelRadius, 2.22],
    ],
    wheelRadius,
    0.28,
    true
  );

  const lights = createLightsBundle({
    halfWidth: 0.96,
    frontZ: -2.78,
    rearZ: 2.84,
    lightY: 0.64,
  });

  return {
    bodyGroup,
    wheels,
    wheelRadius,
    lights,
    exhaustOffset: [-0.92, 2.68, -1.18],
  };
}

function createTruckFuelTanker() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.36;

  const cabPaint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.SIGNAL_RED, VEHICLE_PAINTS.DEEP_BLUE])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.56, 0.24, 5.5), plastic, [
    0,
    0.44,
    0.05,
  ]);
  [-0.96, 0.96].forEach((ux) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.08, 0.16, 2.8), metal, [
      ux,
      0.46,
      0.85,
    ]);
  });

  // Cab
  addPart(bodyGroup, new THREE.BoxGeometry(1.88, 0.76, 1.48), cabPaint, [
    0,
    0.88,
    -2.0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.84, 0.2, 1.44), cabPaint, [
    0,
    1.88,
    -2.0,
  ]);
  [-0.86, 0.86].forEach((px) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.56, 0.1), cabPaint, [
      px,
      1.52,
      -2.7,
    ]);
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.56, 0.12), cabPaint, [
      px,
      1.52,
      -1.32,
    ]);
  });
  addPart(bodyGroup, new THREE.CylinderGeometry(0.07, 0.07, 1.75, 10), metal, [
    -0.9,
    1.62,
    -1.2,
  ]);

  addOccupantSilhouettes(bodyGroup, [[0.4, 1.32, -1.96]]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.62, 0.54, 0.06), [
    0,
    1.52,
    -2.74,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.84, 0.46, 1.2), [
    0,
    1.52,
    -1.96,
  ]);

  // Smooth cylindrical tank + brushed banding straps + catwalk railing + manhole hatches + rear ladder
  const tankMat = getPaintMaterial(VEHICLE_PAINTS.PEARL_WHITE);
  addPart(
    bodyGroup,
    new THREE.CylinderGeometry(0.92, 0.92, 3.65, 24),
    tankMat,
    [0, 1.48, 0.98],
    [Math.PI / 2, 0, 0]
  );
  // Banding straps along cylinder
  [-0.35, 0.35, 0.98, 1.65, 2.25].forEach((bz) => {
    addPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.935, 0.935, 0.07, 24),
      metal,
      [0, 1.48, bz],
      [Math.PI / 2, 0, 0]
    );
  });

  const placardMat = getTexturedVehicleMaterial("truck_tanker_placard");
  [-0.95, 0.95].forEach((sx, idx) => {
    addPart(
      bodyGroup,
      new THREE.PlaneGeometry(1.9, 0.86),
      placardMat,
      [sx, 1.48, 0.98],
      [0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]
    );
  });
  addPart(
    bodyGroup,
    new THREE.CircleGeometry(0.86, 22),
    placardMat,
    [0, 1.48, 2.81]
  );

  // Tank cradles, catwalk with safety railing & manhole hatches
  [-0.25, 0.98, 2.15].forEach((sz) => {
    addPart(bodyGroup, new THREE.BoxGeometry(1.48, 0.36, 0.22), plastic, [
      0,
      0.72,
      sz,
    ]);
  });
  addPart(bodyGroup, new THREE.BoxGeometry(0.62, 0.08, 3.0), metal, [
    0,
    2.42,
    0.98,
  ]);
  [-0.32, 0.32].forEach((rx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.04, 0.04, 2.9), metal, [
      rx,
      2.66,
      0.98,
    ]);
  });
  [0.1, 1.0, 1.9].forEach((hz) => {
    addPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12),
      plastic,
      [0, 2.5, hz]
    );
  });
  // Rear ladder
  [0.24, 0.56].forEach((lx) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.05, 1.65, 0.05), metal, [
      lx,
      1.52,
      2.83,
    ]);
  });
  for (let ly = 0.88; ly <= 2.16; ly += 0.32) {
    addPart(bodyGroup, new THREE.BoxGeometry(0.32, 0.04, 0.05), metal, [
      0.4,
      ly,
      2.83,
    ]);
  }

  addBumpersGrillePlates(bodyGroup, 0.94, -2.76, 2.82, 0.62, 0.38, true);
  addDotChevronBar(bodyGroup, 1.8, 2.82, 0.38);
  addSideMirrors(bodyGroup, 0.94, 1.5, -2.54, 0.18, true);
  addFastagAndWipers(bodyGroup, 1.52, -2.74, 0, 1.4);
  addMudflaps(bodyGroup, 0.96, 2.78);

  addRotatingWheels(
    wheels,
    [
      [-0.96, wheelRadius, -1.96],
      [0.96, wheelRadius, -1.96],
      [-0.96, wheelRadius, 0.65],
      [0.96, wheelRadius, 0.65],
      [-0.96, wheelRadius, 1.45],
      [0.96, wheelRadius, 1.45],
      [-0.96, wheelRadius, 2.25],
      [0.96, wheelRadius, 2.25],
    ],
    wheelRadius,
    0.28,
    true
  );

  const lights = createLightsBundle({
    halfWidth: 0.94,
    frontZ: -2.76,
    rearZ: 2.82,
    lightY: 0.62,
  });

  return {
    bodyGroup,
    wheels,
    wheelRadius,
    lights,
    exhaustOffset: [-0.9, 2.52, -1.2],
  };
}

function createTruckDumper() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.38;

  const cabPaint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.AMBER_COACH, VEHICLE_PAINTS.TAXI_YELLOW])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.62, 0.28, 5.2), plastic, [
    0,
    0.46,
    0.05,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.78, 0.38, 0.12), metal, [
    0,
    0.66,
    -2.72,
  ]);

  addPart(bodyGroup, new THREE.BoxGeometry(1.9, 0.76, 1.48), cabPaint, [
    0,
    0.88,
    -1.9,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.86, 0.2, 1.44), cabPaint, [
    0,
    1.88,
    -1.9,
  ]);
  [-0.86, 0.86].forEach((px) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.56, 0.1), cabPaint, [
      px,
      1.52,
      -2.6,
    ]);
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.56, 0.12), cabPaint, [
      px,
      1.52,
      -1.22,
    ]);
  });
  addPart(bodyGroup, new THREE.CylinderGeometry(0.08, 0.08, 1.65, 10), metal, [
    -0.9,
    1.62,
    -1.12,
  ]);

  addOccupantSilhouettes(bodyGroup, [[0.4, 1.32, -1.88]]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.64, 0.54, 0.06), [
    0,
    1.52,
    -2.64,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.86, 0.46, 1.2), [
    0,
    1.52,
    -1.88,
  ]);

  // Ribbed tipper bed + cab canopy overhang + gravel load
  const bedMat = getSatinMaterial(VEHICLE_PAINTS.GRAPHITE_GREY);
  addPart(bodyGroup, new THREE.BoxGeometry(2.04, 1.36, 3.4), bedMat, [
    0,
    1.28,
    0.85,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(2.0, 0.14, 0.95), bedMat, [
    0,
    2.02,
    -1.2,
  ]);
  for (let z = -0.55; z <= 2.25; z += 0.7) {
    addPart(
      bodyGroup,
      new THREE.BoxGeometry(2.12, 1.24, 0.16),
      getSatinMaterial(0x64748b),
      [0, 1.28, z]
    );
  }
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.76, 0.28, 3.0),
    getSatinMaterial(0x94a3b8),
    [0, 1.98, 0.85]
  );

  addBumpersGrillePlates(bodyGroup, 0.95, -2.66, 2.6, 0.62, 0.4, true);
  addDotChevronBar(bodyGroup, 1.82, 2.6, 0.4);
  addSideMirrors(bodyGroup, 0.95, 1.5, -2.44, 0.16, true);
  addFastagAndWipers(bodyGroup, 1.52, -2.64, 0, 1.4);
  addMudflaps(bodyGroup, 0.96, 2.58);

  addRotatingWheels(
    wheels,
    [
      [-0.98, wheelRadius, -1.86],
      [0.98, wheelRadius, -1.86],
      [-0.98, wheelRadius, 0.82],
      [0.98, wheelRadius, 0.82],
      [-0.98, wheelRadius, 1.88],
      [0.98, wheelRadius, 1.88],
    ],
    wheelRadius,
    0.3,
    true
  );

  const lights = createLightsBundle({
    halfWidth: 0.95,
    frontZ: -2.66,
    rearZ: 2.6,
    lightY: 0.64,
  });

  return {
    bodyGroup,
    wheels,
    wheelRadius,
    lights,
    exhaustOffset: [-0.9, 2.48, -1.12],
  };
}

function createTruckFlatbedHauler() {
  const bodyGroup = new THREE.Group();
  const wheels = [];
  const wheelRadius = 0.36;

  const cabPaint = getPaintMaterial(
    pickColor([VEHICLE_PAINTS.GRAPHITE_GREY, VEHICLE_PAINTS.FOREST_GREEN])
  );
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();

  addPart(bodyGroup, new THREE.BoxGeometry(1.56, 0.24, 5.55), plastic, [
    0,
    0.44,
    0.05,
  ]);
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(2.06, 0.18, 3.74),
    getSatinMaterial(VEHICLE_PAINTS.GRAPHITE_GREY),
    [0, 0.8, 0.96]
  );
  for (let z = -0.6; z <= 2.6; z += 0.8) {
    [-0.98, 0.98].forEach((sx) => {
      addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.34, 0.1), metal, [
        sx,
        1.04,
        z,
      ]);
    });
  }

  // Cab
  addPart(bodyGroup, new THREE.BoxGeometry(1.9, 0.78, 1.54), cabPaint, [
    0,
    0.9,
    -2.0,
  ]);
  addPart(bodyGroup, new THREE.BoxGeometry(1.88, 0.22, 1.5), cabPaint, [
    0,
    1.94,
    -2.0,
  ]);
  [-0.88, 0.88].forEach((px) => {
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.56, 0.1), cabPaint, [
      px,
      1.54,
      -2.72,
    ]);
    addPart(bodyGroup, new THREE.BoxGeometry(0.1, 0.56, 0.12), cabPaint, [
      px,
      1.54,
      -1.3,
    ]);
  });
  [-0.92, 0.92].forEach((ex) => {
    addPart(bodyGroup, new THREE.CylinderGeometry(0.07, 0.07, 1.85, 10), metal, [
      ex,
      1.66,
      -1.18,
    ]);
  });

  addOccupantSilhouettes(bodyGroup, [[0.42, 1.34, -1.96]]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.64, 0.54, 0.06), [
    0,
    1.54,
    -2.76,
  ]);
  addGlassPane(bodyGroup, new THREE.BoxGeometry(1.86, 0.46, 1.24), [
    0,
    1.54,
    -1.96,
  ]);

  // Flatbed cargo: crate + stacked pipes + tie-down straps
  addPart(
    bodyGroup,
    new THREE.BoxGeometry(1.64, 0.96, 1.38),
    getSatinMaterial(VEHICLE_PAINTS.DEEP_BLUE),
    [0, 1.36, 0.05]
  );
  const containerMat = getTexturedVehicleMaterial("truck_container_side");
  [-0.825, 0.825].forEach((sx, idx) => {
    addPart(
      bodyGroup,
      new THREE.PlaneGeometry(1.28, 0.86),
      containerMat,
      [sx, 1.36, 0.05],
      [0, idx === 0 ? -Math.PI / 2 : Math.PI / 2, 0]
    );
  });

  const pipeMat = getSatinMaterial(VEHICLE_PAINTS.AMBER_COACH);
  [-0.48, 0, 0.48].forEach((px) => {
    addPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.22, 0.22, 1.75, 14),
      pipeMat,
      [px, 1.12, 1.82],
      [Math.PI / 2, 0, 0]
    );
  });
  [-0.24, 0.24].forEach((px) => {
    addPart(
      bodyGroup,
      new THREE.CylinderGeometry(0.22, 0.22, 1.75, 14),
      pipeMat,
      [px, 1.48, 1.82],
      [Math.PI / 2, 0, 0]
    );
  });
  [0.05, 1.82].forEach((sz) => {
    addPart(bodyGroup, new THREE.BoxGeometry(1.96, 0.06, 0.08), plastic, [
      0,
      1.86,
      sz,
    ]);
  });

  addBumpersGrillePlates(bodyGroup, 0.96, -2.78, 2.84, 0.62, 0.38, true);
  addDotChevronBar(bodyGroup, 1.84, 2.84, 0.38);
  addSideMirrors(bodyGroup, 0.95, 1.52, -2.54, 0.18, true);
  addFastagAndWipers(bodyGroup, 1.54, -2.76, 0, 1.4);
  addMudflaps(bodyGroup, 0.96, 2.8);

  addRotatingWheels(
    wheels,
    [
      [-0.96, wheelRadius, -1.96],
      [0.96, wheelRadius, -1.96],
      [-0.96, wheelRadius, 0.62],
      [0.96, wheelRadius, 0.62],
      [-0.96, wheelRadius, 1.42],
      [0.96, wheelRadius, 1.42],
      [-0.96, wheelRadius, 2.22],
      [0.96, wheelRadius, 2.22],
    ],
    wheelRadius,
    0.28,
    true
  );

  const lights = createLightsBundle({
    halfWidth: 0.96,
    frontZ: -2.78,
    rearZ: 2.84,
    lightY: 0.64,
  });

  return {
    bodyGroup,
    wheels,
    wheelRadius,
    lights,
    exhaustOffset: [-0.92, 2.65, -1.18],
  };
}

export const TRUCK_BUILDERS = [
  createTruckContainerSemi,
  createTruckFuelTanker,
  createTruckDumper,
  createTruckFlatbedHauler,
];
