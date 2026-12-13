import * as THREE from "three";
import {
  emissiveFlatMaterial,
  enableShadows,
  flatMaterial,
  getOrCreateEnvTexture,
  makeEnvCanvas,
  mergeStaticGroup,
  PALETTE,
} from "./sceneMaterials.js";

function getSignboardTexture(laneNum, label, maxAnisotropy) {
  return getOrCreateEnvTexture(
    `gantry_sign_${laneNum}`,
    maxAnisotropy,
    () => {
      const [c, ctx] = makeEnvCanvas(1024, 256);

      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 0, c.width, c.height);

      // Crisp NHAI green header band
      ctx.fillStyle = "#15803D";
      ctx.fillRect(14, 14, c.width - 28, 56);

      // Clean solid border
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

      ctx.fillStyle = "#FFFFFF";
      ctx.font =
        "700 28px Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `FASTag ELECTRONIC TOLL  •  GATE ${laneNum}`,
        c.width / 2,
        43
      );

      // Crisp existing plaza label
      ctx.fillStyle = "#FFFFFF";
      ctx.font =
        "800 62px Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.fillText(label, c.width / 2 - 28, 154);

      // Downward lane indicator arrow
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(c.width - 110, 102, 70, 96);
      ctx.fillStyle = "#101828";
      ctx.font = "900 58px Inter, Arial, sans-serif";
      ctx.fillText("↓", c.width - 75, 152);

      return [c, ctx];
    }
  );
}

export function buildGantryAndSigns(laneConfig, maxAnisotropy) {
  const gantryGroup = new THREE.Group();
  const gantryZ = 1.65;
  const dummy = new THREE.Object3D();

  // Main horizontal truss chords
  const lowerChord = new THREE.Mesh(
    new THREE.BoxGeometry(16.6, 0.34, 0.42),
    flatMaterial(PALETTE.ASPHALT)
  );
  lowerChord.position.set(0, 5.12, gantryZ);

  const upperChord = new THREE.Mesh(
    new THREE.BoxGeometry(16.6, 0.18, 0.28),
    flatMaterial(PALETTE.SLATE_DARK)
  );
  upperChord.position.set(0, 5.82, gantryZ);

  const rearChord = new THREE.Mesh(
    new THREE.BoxGeometry(16.6, 0.14, 0.14),
    flatMaterial(PALETTE.SLATE_DARK)
  );
  rearChord.position.set(0, 5.45, gantryZ - 0.24);
  gantryGroup.add(lowerChord, upperChord, rearChord);

  // Instanced vertical & diagonal Warren truss struts
  const verticalStrutCoords = [];
  for (let gx = -7.2; gx <= 7.21; gx += 1.2) {
    verticalStrutCoords.push(gx);
  }
  const verticalInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.11, 0.64, 0.12),
    flatMaterial(PALETTE.SLATE_DARK),
    verticalStrutCoords.length
  );
  verticalStrutCoords.forEach((gx, i) => {
    dummy.position.set(gx, 5.47, gantryZ);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    verticalInst.setMatrixAt(i, dummy.matrix);
  });
  verticalInst.instanceMatrix.needsUpdate = true;
  gantryGroup.add(verticalInst);

  const diagInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.08, 1.32, 0.08),
    flatMaterial(PALETTE.SLATE_MUTED),
    verticalStrutCoords.length - 1
  );
  for (let i = 0; i < verticalStrutCoords.length - 1; i += 1) {
    const midX = (verticalStrutCoords[i] + verticalStrutCoords[i + 1]) / 2;
    const tilt = i % 2 === 0 ? 1.05 : -1.05;
    dummy.position.set(midX, 5.47, gantryZ);
    dummy.rotation.set(0, 0, tilt);
    dummy.updateMatrix();
    diagInst.setMatrixAt(i, dummy.matrix);
  }
  diagInst.instanceMatrix.needsUpdate = true;
  gantryGroup.add(diagInst);

  // Twin-leg outer support columns + gusset plates + base flanges
  [-7.5, 7.5].forEach((gx) => {
    const frontLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 5.95, 0.24),
      flatMaterial(PALETTE.ASPHALT)
    );
    frontLeg.position.set(gx, 2.97, gantryZ + 0.1);

    const rearLeg = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 5.95, 0.22),
      flatMaterial(PALETTE.SLATE_DARK)
    );
    rearLeg.position.set(gx, 2.97, gantryZ - 0.22);

    const basePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.16, 0.82),
      flatMaterial(PALETTE.CHARCOAL)
    );
    basePlate.position.set(gx, 0.28, gantryZ - 0.06);

    const gusset = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.72, 0.46),
      flatMaterial(PALETTE.CHARCOAL)
    );
    gusset.position.set(gx, 5.28, gantryZ);
    gantryGroup.add(frontLeg, rearLeg, basePlate, gusset);
  });

  // Cable tray running along back of gantry truss + cross-tie brackets
  const cableTray = new THREE.Mesh(
    new THREE.BoxGeometry(15.2, 0.08, 0.22),
    flatMaterial(PALETTE.CHARCOAL)
  );
  cableTray.position.set(0, 5.02, gantryZ - 0.28);
  gantryGroup.add(cableTray);

  const cableTieInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.06, 0.12, 0.26),
    flatMaterial(PALETTE.SLATE_MID),
    16
  );
  for (let i = 0; i < 16; i += 1) {
    dummy.position.set(-7.0 + i * 0.93, 5.03, gantryZ - 0.28);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    cableTieInst.setMatrixAt(i, dummy.matrix);
  }
  cableTieInst.instanceMatrix.needsUpdate = true;
  gantryGroup.add(cableTieInst);

  // Instanced structural hex bolts along gantry chord joints & sign brackets
  const boltPositions = [];
  for (let bx = -7.2; bx <= 7.21; bx += 1.2) {
    boltPositions.push([bx, 5.12, gantryZ + 0.22]);
    boltPositions.push([bx, 5.82, gantryZ + 0.15]);
  }
  [-7.5, 7.5].forEach((gx) => {
    [0.37, 5.12, 5.5].forEach((by) => {
      boltPositions.push([gx - 0.16, by, gantryZ + 0.24]);
      boltPositions.push([gx + 0.16, by, gantryZ + 0.24]);
    });
  });

  const boltInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6),
    flatMaterial(PALETTE.SLATE_MID),
    boltPositions.length
  );
  boltPositions.forEach(([bx, by, bz], idx) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    boltInst.setMatrixAt(idx, dummy.matrix);
  });
  boltInst.instanceMatrix.needsUpdate = true;
  gantryGroup.add(boltInst);

  // Per-lane Signboard + Status LEDs + ANPR Cameras + RFID Reader Boxes
  const laneLedMats = {};
  const dynamicLedMeshes = new Set();
  const ledAuxMat = emissiveFlatMaterial(
    PALETTE.HAZARD_YELLOW,
    PALETTE.HAZARD_YELLOW,
    0.75
  );
  const readerLedMat = emissiveFlatMaterial(
    PALETTE.GREEN_ACCENT,
    PALETTE.GREEN_ACCENT,
    0.85
  );

  Object.entries(laneConfig).forEach(([plazaId, { x, laneNum, signText }]) => {
    const signTex = getSignboardTexture(laneNum, signText, maxAnisotropy);
    const laneLedMat = emissiveFlatMaterial(
      PALETTE.GREEN_ACCENT,
      PALETTE.GREEN_ACCENT,
      0.85
    );
    laneLedMats[plazaId] = laneLedMat;

    // Signboard cabinet + mounting brackets
    const signBack = new THREE.Mesh(
      new THREE.BoxGeometry(4.68, 1.24, 0.18),
      flatMaterial(PALETTE.CHARCOAL)
    );
    signBack.position.set(x, 5.38, gantryZ + 0.18);

    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(4.56, 1.16),
      new THREE.MeshLambertMaterial({
        map: signTex,
        emissive: 0xffffff,
        emissiveMap: signTex,
        emissiveIntensity: 0.24,
      })
    );
    signFace.position.set(x, 5.38, gantryZ + 0.28);

    // Sign bezel status LEDs (top-left dynamic status, top-right amber link)
    const ledGreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.1, 0.06),
      laneLedMat
    );
    ledGreen.position.set(x - 2.05, 5.95, gantryZ + 0.29);
    dynamicLedMeshes.add(ledGreen);

    const ledAmber = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.08, 0.06),
      ledAuxMat
    );
    ledAmber.position.set(x - 1.85, 5.95, gantryZ + 0.29);

    gantryGroup.add(signBack, signFace, ledGreen, ledAmber);

    // Sleek dark-anodized ANPR Camera Unit + Drop Mount Bracket on lower gantry chord
    const camBracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.36, 0.1),
      flatMaterial(PALETTE.SLATE_DARK)
    );
    camBracket.position.set(x - 1.25, 4.78, gantryZ + 0.18);

    const anprBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.2, 0.42),
      flatMaterial(PALETTE.ASPHALT)
    );
    anprBody.position.set(x - 1.25, 4.56, gantryZ + 0.24);
    anprBody.rotation.x = 0.42;

    const anprHood = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.06, 0.48),
      flatMaterial(PALETTE.CHARCOAL)
    );
    anprHood.position.set(x - 1.25, 4.66, gantryZ + 0.26);
    anprHood.rotation.x = 0.42;

    const anprLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.08, 10),
      flatMaterial(PALETTE.GLASS_DARK)
    );
    anprLens.rotation.x = Math.PI / 2 + 0.42;
    anprLens.position.set(x - 1.25, 4.48, gantryZ + 0.44);

    // Secondary overview camera on right side of lane
    const auxCamBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.16, 0.3),
      flatMaterial(PALETTE.SLATE_DARK)
    );
    auxCamBody.position.set(x + 1.25, 4.62, gantryZ + 0.2);
    auxCamBody.rotation.x = 0.35;

    gantryGroup.add(camBracket, anprBody, anprHood, anprLens, auxCamBody);

    // Unified dark-slate RFID / ANPR Reader Unit suspended beneath canopy front (consistent across Lanes 1, 2, 3)
    const rfidMount = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.34, 0.14),
      flatMaterial(PALETTE.SLATE_DARK)
    );
    rfidMount.position.set(x, 3.3, 1.05);

    const rfidHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.34, 0.36),
      flatMaterial(PALETTE.CHARCOAL)
    );
    rfidHousing.position.set(x, 3.06, 1.12);
    rfidHousing.rotation.x = 0.35;

    const rfidSensorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.2, 0.06),
      flatMaterial(PALETTE.GLASS_DARK)
    );
    rfidSensorPanel.position.set(x - 0.05, 3.01, 1.29);
    rfidSensorPanel.rotation.x = 0.35;

    const rfidStatusLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.05),
      readerLedMat
    );
    rfidStatusLed.position.set(x + 0.29, 3.01, 1.29);
    rfidStatusLed.rotation.x = 0.35;

    // Top gantry whip/patch telemetry antenna
    const antennaPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.04, 0.55, 8),
      flatMaterial(PALETTE.SLATE_MID)
    );
    antennaPole.position.set(x + 1.9, 6.1, gantryZ);

    gantryGroup.add(
      rfidMount,
      rfidHousing,
      rfidSensorPanel,
      rfidStatusLed,
      antennaPole
    );
  });

  enableShadows(gantryGroup, true, true);
  mergeStaticGroup(gantryGroup, dynamicLedMeshes);
  return { gantryGroup, laneLedMats };
}
