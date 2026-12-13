import * as THREE from "three";
import {
  getBrushedMetalMaterial,
  getGlassMaterial,
  getPaintMaterial,
  getSatinMaterial,
  getSilhouetteMaterial,
  getTrimPlasticMaterial,
} from "../vehicles/VehicleMaterials.js";
import {
  emissiveFlatMaterial,
  enableShadows,
  flatMaterial,
  getOrCreateEnvTexture,
  makeEnvCanvas,
  mergeStaticGroup,
  PALETTE,
} from "./sceneMaterials.js";

function getHazardBaseTexture(maxAnisotropy) {
  return getOrCreateEnvTexture(
    "booth_hazard_base",
    maxAnisotropy,
    () => {
      const [c, ctx] = makeEnvCanvas(512, 128);
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = "#1E293B";
      for (let x = -128; x < 640; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 32, 0);
        ctx.lineTo(x - 32, 128);
        ctx.lineTo(x - 64, 128);
        ctx.closePath();
        ctx.fill();
      }
      return [c, ctx];
    },
    [3, 1]
  );
}

function getMonitorUiTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("booth_monitor_ui", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 160);
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, 256, 160);

    // Top bar
    ctx.fillStyle = "#1D4ED8";
    ctx.fillRect(8, 8, 240, 22);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(16, 15, 68, 8);

    // Status pills
    ctx.fillStyle = "#15803D";
    ctx.fillRect(14, 42, 68, 28);
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(92, 42, 150, 28);

    // Telemetry bars
    ctx.fillStyle = "#334155";
    ctx.fillRect(14, 80, 228, 66);
    ctx.fillStyle = "#15803D";
    ctx.fillRect(24, 92, 120, 10);
    ctx.fillStyle = "#EAB308";
    ctx.fillRect(24, 110, 86, 10);
    ctx.fillStyle = "#2563EB";
    ctx.fillRect(24, 128, 152, 10);
    return [c, ctx];
  });
}

function getWallClockTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("booth_wall_clock", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(128, 128);
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(0, 0, 128, 128);

    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();

    ctx.strokeStyle = "#101828";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64, 28);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(92, 74);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(64, 64, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#DC2626";
    ctx.fill();
    return [c, ctx];
  });
}

function getAcLouversTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("booth_ac_louvers", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 160);
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(0, 0, 256, 160);

    // Fan circular grille
    ctx.beginPath();
    ctx.arc(92, 80, 54, 0, Math.PI * 2);
    ctx.fillStyle = "#334155";
    ctx.fill();

    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth = 6;
    for (let y = 36; y <= 124; y += 16) {
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.lineTo(142, y);
      ctx.stroke();
    }

    // Side control slats
    ctx.fillStyle = "#94A3B8";
    for (let y = 32; y <= 128; y += 18) {
      ctx.fillRect(168, y, 66, 8);
    }
    return [c, ctx];
  });
}

function getLaneBadgeTexture(laneNum, maxAnisotropy) {
  return getOrCreateEnvTexture(`lane_badge_${laneNum}`, maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 128);
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 112);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 64px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(laneNum, 128, 66);
    return [c, ctx];
  });
}

function buildBoothInterior(islandX, maxAnisotropy) {
  const interior = new THREE.Group();
  const satinMid = getSatinMaterial(PALETTE.SLATE_MID);
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();
  const chairBlue = getPaintMaterial(PALETTE.BLUE_ACCENT);

  // Operator desk/console (satin laminate top + matte base)
  const deskTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.05, 1.15),
    satinMid
  );
  deskTop.position.set(islandX + 0.14, 1.1, 0.44);

  const deskBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.68, 0.36),
    plastic
  );
  deskBody.position.set(islandX + 0.16, 0.74, 0.8);

  const deskLeg = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.68, 0.06),
    metal
  );
  deskLeg.position.set(islandX + 0.16, 0.74, -0.08);
  interior.add(deskTop, deskBody, deskLeg);

  // Monitor with flat-color UI screen
  const monitorStand = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.14, 0.12),
    metal
  );
  monitorStand.position.set(islandX + 0.2, 1.19, 0.42);

  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(islandX + 0.22, 1.38, 0.42);
  monitorGroup.rotation.y = -0.25;

  const monitorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.3, 0.48),
    plastic
  );

  const monitorScreenMat = new THREE.MeshLambertMaterial({
    map: getMonitorUiTexture(maxAnisotropy),
    emissive: 0xffffff,
    emissiveMap: getMonitorUiTexture(maxAnisotropy),
    emissiveIntensity: 0.48,
  });

  const monitorScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.43, 0.25),
    monitorScreenMat
  );
  monitorScreen.position.set(-0.03, 0, 0);
  monitorScreen.rotation.y = -Math.PI / 2;
  monitorGroup.add(monitorFrame, monitorScreen);
  interior.add(monitorStand, monitorGroup);

  // Keyboard, mouse & desk phone/scanner cradle
  const keyboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.025, 0.32),
    plastic
  );
  keyboard.position.set(islandX + 0.02, 1.14, 0.4);

  const mouse = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.025, 0.06),
    plastic
  );
  mouse.position.set(islandX + 0.02, 1.14, 0.64);
  interior.add(keyboard, mouse);

  // Ticket / receipt printer with white receipt strip
  const printerBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.15, 0.22),
    getSatinMaterial(PALETTE.OFF_WHITE)
  );
  printerBody.position.set(islandX + 0.2, 1.2, 0.84);

  const printerSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.02, 0.12),
    plastic
  );
  printerSlot.position.set(islandX + 0.2, 1.28, 0.84);

  const receiptStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.08, 0.02),
    flatMaterial(0xffffff)
  );
  receiptStrip.position.set(islandX + 0.2, 1.31, 0.84);
  receiptStrip.rotation.x = 0.25;
  interior.add(printerBody, printerSlot, receiptStrip);

  // Swivel operator chair (brushed metal base/stem + satin blue seat & backrest + operator silhouette)
  const chairBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.2, 0.06, 8),
    metal
  );
  chairBase.position.set(islandX - 0.18, 0.43, 0.3);

  const chairStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.36, 8),
    metal
  );
  chairStem.position.set(islandX - 0.18, 0.62, 0.3);

  const chairSeat = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.07, 0.36),
    chairBlue
  );
  chairSeat.position.set(islandX - 0.18, 0.82, 0.3);

  const chairBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.42, 0.34),
    chairBlue
  );
  chairBack.position.set(islandX - 0.34, 1.05, 0.3);

  // Subtle operator silhouette seated inside booth
  const silMat = getSilhouetteMaterial();
  const opTorso = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.26), silMat);
  opTorso.position.set(islandX - 0.16, 1.02, 0.32);
  const opHead = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, 0.15), silMat);
  opHead.position.set(islandX - 0.14, 1.29, 0.32);
  interior.add(chairBase, chairStem, chairSeat, chairBack, opTorso, opHead);

  // Storage cabinet against back wall (satin panels + brushed metal handles)
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 1.32, 0.62),
    getSatinMaterial(PALETTE.SLATE_MUTED)
  );
  cabinet.position.set(islandX - 0.16, 1.06, -0.82);

  const cabinetSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 1.22, 0.02),
    plastic
  );
  cabinetSeam.position.set(islandX - 0.16, 1.06, -0.82);

  const cabinetHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.18, 0.12),
    metal
  );
  cabinetHandle.position.set(islandX + 0.08, 1.15, -0.82);
  interior.add(cabinet, cabinetSeam, cabinetHandle);

  // Wall clock on inner left wall facing into lane/camera
  const clockFrame = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.04, 16),
    flatMaterial(PALETTE.CHARCOAL)
  );
  clockFrame.rotation.z = Math.PI / 2;
  clockFrame.position.set(islandX - 0.42, 2.02, 0.15);

  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.14, 16),
    new THREE.MeshBasicMaterial({
      map: getWallClockTexture(maxAnisotropy),
    })
  );
  clockFace.rotation.y = Math.PI / 2;
  clockFace.position.set(islandX - 0.395, 2.02, 0.15);
  interior.add(clockFrame, clockFace);

  // Ceiling light fixture (emissive off-white panel)
  const ceilingLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.05, 1.15),
    emissiveFlatMaterial(PALETTE.OFF_WHITE, PALETTE.OFF_WHITE, 0.75)
  );
  ceilingLight.position.set(islandX, 2.58, 0.05);
  interior.add(ceilingLight);

  return {
    interior,
    monitorGroup,
    monitorScreenMat,
    receiptStrip,
  };
}

export function buildTollBooth(laneX, laneNum, isRightmostLane, maxAnisotropy) {
  const boothGroup = new THREE.Group();
  const islandX = laneX - 2.5;

  // Hazard-striped cabin base plinth (stepped cleanly outside island curb to avoid Z-fighting)
  const baseHazard = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.16, 2.68),
    new THREE.MeshLambertMaterial({
      map: getHazardBaseTexture(maxAnisotropy),
    })
  );
  baseHazard.position.set(islandX, 0.26, 0);
  boothGroup.add(baseHazard);

  // Cabin floor slab
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.08, 2.54),
    flatMaterial(PALETTE.SLATE_MID)
  );
  floor.position.set(islandX, 0.38, 0);
  boothGroup.add(floor);

  // Hollow cabin structure with satin architectural coated-steel walls
  const wallMat = getSatinMaterial(PALETTE.SLATE_LIGHT);
  const frameMat = getTrimPlasticMaterial();

  // Back wall (z = -1.21) & left outer wall (inset in Z between back & front walls)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.04, 2.24, 0.1), wallMat);
  backWall.position.set(islandX, 1.54, -1.21);

  const leftWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 2.24, 2.3),
    wallMat
  );
  leftWall.position.set(islandX - 0.47, 1.54, 0);

  // Lower wainscot panels beneath front (+Z) and right lane-facing (+X) windows
  const frontLower = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.74, 0.1),
    wallMat
  );
  frontLower.position.set(islandX, 0.79, 1.21);

  const rightLower = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.74, 2.3),
    wallMat
  );
  rightLower.position.set(islandX + 0.47, 0.79, 0);

  // Upper header lintels above windows
  const frontHeader = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.4, 0.1),
    wallMat
  );
  frontHeader.position.set(islandX, 2.46, 1.21);

  const rightHeader = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.4, 2.3),
    wallMat
  );
  rightHeader.position.set(islandX + 0.47, 2.46, 0);

  // Corner & intermediate window mullions (flush in middle window opening)
  const cornerFrontRight = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 1.1, 0.12),
    wallMat
  );
  cornerFrontRight.position.set(islandX + 0.46, 1.71, 1.21);

  const rightMullion = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 1.14, 0.12),
    frameMat
  );
  rightMullion.position.set(islandX + 0.47, 1.72, -0.35);

  boothGroup.add(
    backWall,
    leftWall,
    frontLower,
    rightLower,
    frontHeader,
    rightHeader,
    cornerFrontRight,
    rightMullion
  );

  // Framed reflective tinted glass panes (renderOrder = 2 so interior reads crisply)
  const glassMat = getGlassMaterial(0.32);

  const frontSill = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.06, 0.13),
    frameMat
  );
  frontSill.position.set(islandX, 1.16, 1.21);

  const frontGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 1.06),
    glassMat
  );
  frontGlass.position.set(islandX, 1.72, 1.22);
  frontGlass.renderOrder = 2;

  const sideSill = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.06, 2.28),
    frameMat
  );
  sideSill.position.set(islandX + 0.47, 1.16, 0.02);

  const sideGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(2.18, 1.06),
    glassMat
  );
  sideGlass.rotation.y = Math.PI / 2;
  sideGlass.position.set(islandX + 0.48, 1.72, 0.02);
  sideGlass.renderOrder = 2;
  boothGroup.add(frontSill, frontGlass, sideSill, sideGlass);

  // Exterior side/rear access door with brushed metal handle
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.92, 0.86),
    frameMat
  );
  doorFrame.position.set(islandX - 0.51, 1.38, -0.58);

  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 1.82, 0.76),
    getSatinMaterial(PALETTE.SLATE_MID)
  );
  doorLeaf.position.set(islandX - 0.52, 1.36, -0.58);

  const doorHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.14, 0.04),
    getBrushedMetalMaterial()
  );
  doorHandle.position.set(islandX - 0.55, 1.26, -0.28);
  boothGroup.add(doorFrame, doorLeaf, doorHandle);

  // Full interior props
  const interiorRefs = buildBoothInterior(islandX, maxAnisotropy);
  boothGroup.add(interiorRefs.interior);

  // Extended roof overhang + fascia
  const cabinRoofOverhang = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.16, 2.96),
    flatMaterial(PALETTE.SLATE_DARK)
  );
  cabinRoofOverhang.position.set(islandX, 2.72, 0);

  const cabinRoofSoffit = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.06, 2.9),
    flatMaterial(PALETTE.SLATE_MUTED)
  );
  cabinRoofSoffit.position.set(islandX, 2.63, 0);
  boothGroup.add(cabinRoofOverhang, cabinRoofSoffit);

  // Rear exterior wall-mounted AC condenser unit
  const acBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.44, 0.34),
    flatMaterial(PALETTE.OFF_WHITE)
  );
  acBox.position.set(islandX, 2.08, -1.42);

  const acGrille = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.38),
    flatMaterial(PALETTE.OFF_WHITE, { map: getAcLouversTexture(maxAnisotropy) })
  );
  acGrille.rotation.y = Math.PI;
  acGrille.position.set(islandX, 2.08, -1.595);

  const acBracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.06, 0.28),
    flatMaterial(PALETTE.SLATE_DARK)
  );
  acBracket.position.set(islandX, 1.84, -1.38);
  boothGroup.add(acBox, acGrille, acBracket);

  // Canopy structural columns
  const leftPillar = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 3.65, 0.32),
    flatMaterial(PALETTE.CHARCOAL)
  );
  leftPillar.position.set(islandX, 1.82, -1.25);
  boothGroup.add(leftPillar);

  if (isRightmostLane) {
    const rightPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 3.65, 0.32),
      flatMaterial(PALETTE.CHARCOAL)
    );
    rightPillar.position.set(laneX + 2.5, 1.82, -1.25);
    boothGroup.add(rightPillar);
  }

  // Toll Canopy Roof & Trim
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(5.0, 0.58, 3.2),
    flatMaterial(PALETTE.CHARCOAL)
  );
  canopy.position.set(laneX, 3.74, 0);
  boothGroup.add(canopy);

  const canopyTrim = new THREE.Mesh(
    new THREE.BoxGeometry(4.96, 0.1, 0.08),
    flatMaterial(PALETTE.SLATE_DARK)
  );
  canopyTrim.position.set(laneX, 3.48, 1.58);
  boothGroup.add(canopyTrim);

  // Lane number plate on canopy front & cabin front corner
  const laneBadgeTex = getLaneBadgeTexture(laneNum, maxAnisotropy);
  const laneBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.38),
    new THREE.MeshLambertMaterial({
      map: laneBadgeTex,
      emissive: 0xffffff,
      emissiveMap: laneBadgeTex,
      emissiveIntensity: 0.25,
    })
  );
  laneBadge.position.set(laneX - 1.55, 3.76, 1.62);
  boothGroup.add(laneBadge);

  const cabinLanePlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.24),
    new THREE.MeshLambertMaterial({
      map: laneBadgeTex,
    })
  );
  cabinLanePlate.position.set(islandX, 2.46, 1.27);
  boothGroup.add(cabinLanePlate);

  // Sleek dark canopy-mounted traffic signal housing + compact status LED panel
  const signalHousing = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.46, 0.2),
    flatMaterial(PALETTE.GLASS_DARK)
  );
  signalHousing.position.set(laneX + 0.15, 3.76, 1.56);
  boothGroup.add(signalHousing);

  const indicatorMat = emissiveFlatMaterial(
    PALETTE.ASPHALT,
    PALETTE.ASPHALT,
    0.15
  );
  const indicatorBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.24, 0.14),
    indicatorMat
  );
  indicatorBox.position.set(laneX + 0.15, 3.76, 1.62);
  boothGroup.add(indicatorBox);

  enableShadows(boothGroup, true, true);
  frontGlass.castShadow = false;
  sideGlass.castShadow = false;

  // Merge all static booth geometry grouped by material (keep monitor, receipt, and signal dynamic)
  mergeStaticGroup(
    boothGroup,
    new Set([
      interiorRefs.monitorGroup,
      interiorRefs.receiptStrip,
      indicatorBox,
    ])
  );

  return {
    boothGroup,
    indicatorMat,
    monitorGroup: interiorRefs.monitorGroup,
    monitorScreenMat: interiorRefs.monitorScreenMat,
    receiptStrip: interiorRefs.receiptStrip,
  };
}
