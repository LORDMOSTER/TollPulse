import * as THREE from "three";
import {
  getBrushedMetalMaterial,
  getGlassMaterial,
  getPaintMaterial,
  getSatinMaterial,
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

function getSpeedSignTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("road_sign_speed60", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 256);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, 256, 256);

    ctx.beginPath();
    ctx.arc(128, 128, 110, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 24;
    ctx.strokeStyle = "#DC2626";
    ctx.stroke();

    ctx.fillStyle = "#101828";
    ctx.font = "900 108px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("60", 128, 134);
    return [c, ctx];
  });
}

function getTollAheadSignTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("road_sign_toll_ahead", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(384, 192);
    ctx.fillStyle = "#1D4ED8";
    ctx.fillRect(0, 0, 384, 192);
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 364, 172);

    ctx.fillStyle = "#EAB308";
    ctx.fillRect(24, 24, 336, 44);
    ctx.fillStyle = "#101828";
    ctx.font = "900 28px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("FASTag LANES", 192, 46);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 38px Inter, Arial, sans-serif";
    ctx.fillText("TOLL PLAZA", 192, 124);
    return [c, ctx];
  });
}

function getControlTitleTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("admin_building_sign", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(512, 96);
    ctx.fillStyle = "#1D4ED8";
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 38px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TOLLPULSE CONTROL", 256, 48);
    return [c, ctx];
  });
}

function buildAdminBuilding(maxAnisotropy) {
  const building = new THREE.Group();
  const satinWhite = getSatinMaterial(PALETTE.OFF_WHITE);
  const satinMid = getSatinMaterial(PALETTE.SLATE_MID);
  const satinLight = getSatinMaterial(PALETTE.SLATE_LIGHT);
  const blueCladding = getPaintMaterial(PALETTE.BLUE_ACCENT);
  const plastic = getTrimPlasticMaterial();
  const metal = getBrushedMetalMaterial();
  const glassMat = getGlassMaterial(0.54);

  // Plinth + entrance steps
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.3, 9.2),
    satinMid
  );
  plinth.position.set(0, 0.15, 0);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 3.4, 8.2),
    satinWhite
  );
  body.position.set(0, 1.95, 0);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 0.35, 8.6),
    plastic
  );
  roof.position.set(0, 3.82, 0);

  // Glossy architectural blue cladding fascia band
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(6.64, 0.34, 8.64),
    blueCladding
  );
  fascia.position.set(0, 3.54, 0);

  // Architectural horizontal metal seam strips on facade
  [1.25, 2.85].forEach((sy) => {
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(6.24, 0.04, 8.24),
      metal
    );
    seam.position.set(0, sy, 0);
    building.add(seam);
  });

  // Admin sign board on highway-facing fascia
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 0.72),
    flatMaterial(0xffffff, { map: getControlTitleTexture(maxAnisotropy) })
  );
  signFace.rotation.y = Math.PI / 2;
  signFace.position.set(3.34, 3.54, 0);

  // Detailed framed reflective tinted windows with dark interior backing + sills
  [-2.4, 0, 2.4].forEach((wz) => {
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.32, 1.66),
      plastic
    );
    winFrame.position.set(3.12, 2.08, wz);

    // Dark interior room backing behind reflective glass
    const roomBacking = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.1, 1.44),
      flatMaterial(PALETTE.GLASS_DARK)
    );
    roomBacking.position.set(3.1, 2.08, wz);

    // Subtle interior ceiling glow bar visible behind glass
    const interiorGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.14, 0.96),
      emissiveFlatMaterial(PALETTE.OFF_WHITE, PALETTE.OFF_WHITE, 0.55)
    );
    interiorGlow.position.set(3.12, 2.46, wz);

    const winPane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.44, 1.1),
      glassMat
    );
    winPane.rotation.y = Math.PI / 2;
    winPane.position.set(3.195, 2.08, wz);
    winPane.renderOrder = 2;

    const mullion = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 1.12, 0.08),
      metal
    );
    mullion.position.set(3.14, 2.08, wz);

    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.08, 1.76),
      metal
    );
    sill.position.set(3.16, 1.4, wz);
    building.add(winFrame, roomBacking, interiorGlow, winPane, mullion, sill);
  });

  // Entrance door + brushed metal handle + canopy overhang on front (+Z) wall
  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.26, 2.18, 0.14),
    plastic
  );
  doorFrame.position.set(1.2, 1.39, 4.12);

  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 2.02, 0.16),
    satinMid
  );
  doorLeaf.position.set(1.2, 1.36, 4.13);

  const doorHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.32, 0.08),
    metal
  );
  doorHandle.position.set(1.56, 1.35, 4.24);

  const doorCanopy = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.14, 0.9),
    plastic
  );
  doorCanopy.position.set(1.2, 2.66, 4.52);

  // Rooftop HVAC / AC Unit + Roof Access Stair Penthouse
  const roofAccess = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.15, 2.3),
    satinLight
  );
  roofAccess.position.set(-1.3, 4.56, -2.0);

  const roofAccessCap = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.14, 2.5),
    plastic
  );
  roofAccessCap.position.set(-1.3, 5.2, -2.0);

  const roofAccessDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.92, 0.8),
    metal
  );
  roofAccessDoor.position.set(-0.24, 4.46, -2.0);

  const hvacUnit = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.72, 1.7),
    satinMid
  );
  hvacUnit.position.set(1.2, 4.34, 1.1);

  [-0.36, 0.36].forEach((fz) => {
    const fanRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12),
      metal
    );
    fanRing.position.set(1.2, 4.72, 1.1 + fz);
    building.add(fanRing);
  });

  building.add(
    plinth,
    body,
    roof,
    fascia,
    signFace,
    doorFrame,
    doorLeaf,
    doorHandle,
    doorCanopy,
    roofAccess,
    roofAccessCap,
    roofAccessDoor,
    hvacUnit
  );
  building.position.set(-16.2, 0, -2.5);
  enableShadows(building, true, true);
  return building;
}

export function buildEnvironmentProps(maxAnisotropy) {
  const propsGroup = new THREE.Group();
  const roadLength = 260;
  const roadCenterZ = -30;
  const dummy = new THREE.Object3D();

  // 1. Continuous outer guardrails + Instanced guardrail posts
  const railMat = flatMaterial(PALETTE.SLATE_MID);
  const curbMat = flatMaterial(PALETTE.SLATE_MUTED);
  const railGeo = new THREE.BoxGeometry(0.24, 0.36, roadLength);
  const curbGeo = new THREE.BoxGeometry(0.44, 0.24, roadLength);

  [-10.35, 10.35].forEach((edgeX) => {
    const upperRail = new THREE.Mesh(railGeo, railMat);
    upperRail.position.set(edgeX, 0.56, roadCenterZ);
    upperRail.castShadow = true;
    upperRail.receiveShadow = true;

    const lowerCurb = new THREE.Mesh(curbGeo, curbMat);
    lowerCurb.position.set(edgeX, 0.12, roadCenterZ);
    lowerCurb.receiveShadow = true;
    propsGroup.add(upperRail, lowerCurb);
  });

  const postPositions = [];
  [-10.35, 10.35].forEach((edgeX) => {
    for (let z = -130; z <= 60; z += 5) {
      postPositions.push([edgeX, z]);
    }
  });
  const postInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 0.72, 0.18),
    flatMaterial(0x64748b),
    postPositions.length
  );
  postPositions.forEach(([px, pz], i) => {
    dummy.position.set(px, 0.36, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
  });
  postInst.instanceMatrix.needsUpdate = true;
  postInst.castShadow = true;
  propsGroup.add(postInst);

  // 2. Instanced Streetlights with proper cobra-head lamp housings & LED plates
  const lightPositions = [];
  [-11.15, 11.15].forEach((poleX) => {
    const dirSign = poleX < 0 ? 1 : -1;
    for (let z = -110; z <= 45; z += 18) {
      lightPositions.push([poleX, z, dirSign]);
    }
  });

  const poleInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.14, 5.5, 8),
    flatMaterial(PALETTE.SLATE_DARK),
    lightPositions.length
  );
  const armInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.75, 0.13, 0.13),
    flatMaterial(PALETTE.SLATE_DARK),
    lightPositions.length
  );
  const headInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.82, 0.16, 0.38),
    flatMaterial(PALETTE.ASPHALT),
    lightPositions.length
  );
  const lampInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.68, 0.06, 0.28),
    emissiveFlatMaterial(PALETTE.OFF_WHITE, PALETTE.OFF_WHITE, 0.7),
    lightPositions.length
  );

  lightPositions.forEach(([px, pz, dir], i) => {
    dummy.position.set(px, 2.75, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + dir * 0.88, 5.44, pz);
    dummy.rotation.set(0, 0, dir * 0.12);
    dummy.updateMatrix();
    armInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + dir * 1.56, 5.5, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + dir * 1.56, 5.41, pz);
    dummy.updateMatrix();
    lampInst.setMatrixAt(i, dummy.matrix);
  });
  [poleInst, armInst, headInst, lampInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = inst !== lampInst;
    propsGroup.add(inst);
  });

  // 3. Instanced Bollards (at bullnose tips + admin entrance) & Traffic Cones
  const bollardCoords = [
    [-7.5, 0.68, 4.8],
    [-2.5, 0.68, 4.8],
    [2.5, 0.68, 4.8],
    [7.5, 0.68, 4.8],
    [-12.2, 0.44, -0.5],
    [-12.2, 0.44, 1.5],
    [-12.2, 0.44, 3.5],
  ];
  const bollardPostInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.12, 0.85, 10),
    flatMaterial(PALETTE.CHARCOAL),
    bollardCoords.length
  );
  const bollardBandInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10),
    flatMaterial(PALETTE.HAZARD_YELLOW),
    bollardCoords.length
  );
  bollardCoords.forEach(([bx, by, bz], i) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bollardPostInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(bx, by + 0.24, bz);
    dummy.updateMatrix();
    bollardBandInst.setMatrixAt(i, dummy.matrix);
  });
  [bollardPostInst, bollardBandInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    propsGroup.add(inst);
  });

  // Traffic cones flanking toll plaza approaches & shoulders (InstancedMesh)
  const coneCoords = [
    [-7.5, 6.1],
    [-7.5, 7.6],
    [-2.5, 6.1],
    [-2.5, 7.6],
    [2.5, 6.1],
    [2.5, 7.6],
    [7.5, 6.1],
    [7.5, 7.6],
    [-8.6, 4.2],
    [-8.6, -4.5],
    [8.6, 4.2],
    [8.6, -4.5],
  ];
  const coneBaseInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.42, 0.05, 0.42),
    flatMaterial(PALETTE.CHARCOAL),
    coneCoords.length
  );
  const coneBodyInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.05, 0.18, 0.54, 10),
    flatMaterial(PALETTE.RED_ACCENT),
    coneCoords.length
  );
  const coneCollarInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.095, 0.135, 0.14, 10),
    flatMaterial(PALETTE.OFF_WHITE),
    coneCoords.length
  );
  coneCoords.forEach(([cx, cz], i) => {
    dummy.position.set(cx, 0.025, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    coneBaseInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, 0.31, cz);
    dummy.updateMatrix();
    coneBodyInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, 0.34, cz);
    dummy.updateMatrix();
    coneCollarInst.setMatrixAt(i, dummy.matrix);
  });
  [coneBaseInst, coneBodyInst, coneCollarInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    propsGroup.add(inst);
  });

  // 4. Roadside Traffic Signs (Speed Limit 60 & FASTag Toll Plaza Ahead)
  const buildPostSign = (x, z, w, h, tex) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 2.8, 8),
      flatMaterial(PALETTE.SLATE_MUTED)
    );
    pole.position.set(0, 1.4, 0);

    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.06),
      flatMaterial(PALETTE.CHARCOAL)
    );
    backing.position.set(0, 2.45, 0);

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      flatMaterial(0xffffff, { map: tex })
    );
    face.position.set(0, 2.45, 0.035);
    g.add(pole, backing, face);
    g.position.set(x, 0, z);
    g.rotation.y = -0.18;
    enableShadows(g, true, true);
    return g;
  };
  propsGroup.add(
    buildPostSign(9.3, 14.5, 1.15, 1.15, getSpeedSignTexture(maxAnisotropy)),
    buildPostSign(
      9.4,
      9.2,
      1.75,
      0.92,
      getTollAheadSignTexture(maxAnisotropy)
    )
  );

  // 5. Admin / Control Building
  propsGroup.add(buildAdminBuilding(maxAnisotropy));

  // 6. Instanced Low-Poly Trees & Bushes along visible highway corridor (distance-culled)
  const treeCoords = [
    [-14.5, 14, 1.05],
    [-16.0, 24, 0.9],
    [-14.8, -14, 1.1],
    [-15.6, -28, 0.95],
    [-14.8, -46, 1.15],
    [-15.8, -68, 1.0],
    [13.8, 12, 1.0],
    [15.2, 22, 1.15],
    [14.2, -4, 0.95],
    [14.8, -18, 1.1],
    [13.8, -34, 0.9],
    [15.4, -52, 1.15],
    [14.5, -72, 1.05],
  ];
  const trunkInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.45, 1.4, 0.45),
    flatMaterial(PALETTE.TRUNK_BROWN),
    treeCoords.length
  );
  const foliageLowInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.9, 1.3, 1.9),
    flatMaterial(PALETTE.FOLIAGE_LIGHT),
    treeCoords.length
  );
  const foliageTopInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.25, 1.0, 1.25),
    flatMaterial(PALETTE.FOLIAGE_DARK),
    treeCoords.length
  );
  treeCoords.forEach(([tx, tz, sc], i) => {
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.set(0, (i * 0.4) % Math.PI, 0);
    dummy.position.set(tx, 0.7 * sc, tz);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 1.95 * sc, tz);
    dummy.updateMatrix();
    foliageLowInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 2.95 * sc, tz);
    dummy.updateMatrix();
    foliageTopInst.setMatrixAt(i, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  [trunkInst, foliageLowInst, foliageTopInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    inst.receiveShadow = true;
    propsGroup.add(inst);
  });

  // Low-poly bushes (InstancedMesh)
  const bushCoords = [
    [-12.6, 5.8, 1.1],
    [-13.2, 8.2, 0.85],
    [-12.8, -9.2, 1.0],
    [-13.5, -18.5, 0.9],
    [12.4, 6.4, 1.0],
    [13.0, 16.5, 0.85],
    [12.6, -8.5, 1.05],
    [13.2, -24.0, 0.9],
    [12.5, -42.0, 1.0],
  ];
  const bushInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.65, 0),
    flatMaterial(PALETTE.FOLIAGE_DARK),
    bushCoords.length
  );
  bushCoords.forEach(([bx, bz, sc], i) => {
    dummy.scale.set(sc * 1.25, sc * 0.85, sc * 1.25);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.position.set(bx, 0.42 * sc, bz);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
  });
  dummy.scale.set(1, 1, 1);
  bushInst.instanceMatrix.needsUpdate = true;
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;
  propsGroup.add(bushInst);

  // Merge non-instanced static props (AdminBuilding, guardrails, signs) by material
  mergeStaticGroup(propsGroup);

  return propsGroup;
}
