import * as THREE from "three";
import {
  enableShadows,
  flatMaterial,
  getOrCreateEnvTexture,
  makeEnvCanvas,
  mergeStaticGroup,
  PALETTE,
} from "./sceneMaterials.js";

function getHazardStripeTexture(maxAnisotropy) {
  return getOrCreateEnvTexture(
    "island_hazard_stripes",
    maxAnisotropy,
    () => {
      const [c, ctx] = makeEnvCanvas(512, 512);
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = "#1E293B";
      for (let i = -512; i < 1024; i += 128) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 64, 0);
        ctx.lineTo(i - 448, 512);
        ctx.lineTo(i - 512, 512);
        ctx.closePath();
        ctx.fill();
      }
      return [c, ctx];
    },
    [1, 2]
  );
}

function getRoadChevronTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("road_lane_arrow", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 256);
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#E2E8F0";
    ctx.beginPath();
    ctx.moveTo(128, 32);
    ctx.lineTo(222, 148);
    ctx.lineTo(176, 148);
    ctx.lineTo(176, 224);
    ctx.lineTo(80, 224);
    ctx.lineTo(80, 148);
    ctx.lineTo(34, 148);
    ctx.closePath();
    ctx.fill();
    return [c, ctx];
  });
}

function getSpeedMarkingTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("road_speed_60", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 256);
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "900 108px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("60", 128, 134);
    return [c, ctx];
  });
}

function getDrainageGrateTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("drainage_grate", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(128, 256);
    ctx.fillStyle = "#475469";
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = "#0F172A";
    for (let y = 16; y < 240; y += 26) {
      ctx.fillRect(14, y, 100, 14);
    }
    return [c, ctx];
  });
}

function buildDistantHillsSilhouette() {
  const hillsGroup = new THREE.Group();

  // Back ridge & mid ridge in flat muted solid colors (strictly no gradient)
  const farHillShape = new THREE.Shape();
  farHillShape.moveTo(-160, 0);
  farHillShape.lineTo(-130, 11);
  farHillShape.lineTo(-92, 7);
  farHillShape.lineTo(-48, 16);
  farHillShape.lineTo(-10, 9);
  farHillShape.lineTo(38, 18);
  farHillShape.lineTo(86, 10);
  farHillShape.lineTo(132, 14);
  farHillShape.lineTo(160, 0);
  farHillShape.closePath();

  const farHills = new THREE.Mesh(
    new THREE.ShapeGeometry(farHillShape),
    new THREE.MeshBasicMaterial({ color: 0x9fb1c4 })
  );
  farHills.position.set(0, -0.2, -152);

  const midHillShape = new THREE.Shape();
  midHillShape.moveTo(-150, 0);
  midHillShape.lineTo(-110, 7);
  midHillShape.lineTo(-65, 11);
  midHillShape.lineTo(-22, 5);
  midHillShape.lineTo(18, 9);
  midHillShape.lineTo(72, 6);
  midHillShape.lineTo(118, 10);
  midHillShape.lineTo(150, 0);
  midHillShape.closePath();

  const midHills = new THREE.Mesh(
    new THREE.ShapeGeometry(midHillShape),
    new THREE.MeshBasicMaterial({ color: 0x879bb2 })
  );
  midHills.position.set(0, -0.2, -138);

  hillsGroup.add(farHills, midHills);
  return hillsGroup;
}

function buildBullnoseIsland(islandX, hazardMat) {
  const islandGroup = new THREE.Group();

  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(1.12, 0.31, 4.9),
    flatMaterial(PALETTE.SLATE_MID)
  );
  curb.position.set(islandX, 0.165, 0);

  const bullnoseBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.57, 2.2),
    hazardMat
  );
  bullnoseBase.position.set(islandX, 0.295, 3.56);

  const frontTip = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.43, 0.7),
    hazardMat
  );
  frontTip.position.set(islandX, 0.225, 5.02);

  const exitCurb = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.27, 1.9),
    flatMaterial(PALETTE.SLATE_MUTED)
  );
  exitCurb.position.set(islandX, 0.145, -3.41);

  islandGroup.add(curb, bullnoseBase, frontTip, exitCurb);
  enableShadows(islandGroup, true, true);
  return islandGroup;
}

export function buildRoadAndMarkings(laneConfig, stopZ, maxAnisotropy) {
  const roadGroup = new THREE.Group();
  const roadLength = 260;
  const roadCenterZ = -30;
  const dummy = new THREE.Object3D();

  // Flat surrounding ground plane + green highway verges + distant flat hill silhouettes
  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 420),
    flatMaterial(PALETTE.SKY_BG)
  );
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.set(0, -0.06, roadCenterZ);
  groundPlane.receiveShadow = true;
  roadGroup.add(groundPlane);

  const vergeGeo = new THREE.PlaneGeometry(55, roadLength);
  const vergeMat = flatMaterial(PALETTE.VERGE_GREEN);
  const leftVerge = new THREE.Mesh(vergeGeo, vergeMat);
  leftVerge.rotation.x = -Math.PI / 2;
  leftVerge.position.set(-38, -0.02, roadCenterZ);
  leftVerge.receiveShadow = true;

  const rightVerge = new THREE.Mesh(vergeGeo.clone(), vergeMat.clone());
  rightVerge.rotation.x = -Math.PI / 2;
  rightVerge.position.set(38, -0.02, roadCenterZ);
  rightVerge.receiveShadow = true;
  roadGroup.add(leftVerge, rightVerge, buildDistantHillsSilhouette());

  // Main 3-lane asphalt surface
  const roadMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(16.0, roadLength),
    flatMaterial(PALETTE.ASPHALT)
  );
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0, roadCenterZ);
  roadMesh.receiveShadow = true;
  roadGroup.add(roadMesh);

  // Tire-track flat wear variation strips along each lane
  const wearMat = flatMaterial(PALETTE.ASPHALT_WEAR);
  const wearGeo = new THREE.PlaneGeometry(0.7, roadLength);
  Object.values(laneConfig).forEach(({ x }) => {
    [-0.78, 0.78].forEach((offset) => {
      const track = new THREE.Mesh(wearGeo, wearMat);
      track.rotation.x = -Math.PI / 2;
      track.position.set(x + offset, 0.005, roadCenterZ);
      track.receiveShadow = true;
      roadGroup.add(track);
    });
  });

  // Concrete expansion joints across the highway (InstancedMesh)
  const jointCoords = [];
  for (let z = -140; z <= 80; z += 12) {
    if (Math.abs(z) < 6) continue;
    jointCoords.push(z);
  }
  const jointInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(15.6, 0.012, 0.08),
    flatMaterial(PALETTE.CHARCOAL),
    jointCoords.length
  );
  jointCoords.forEach((jz, i) => {
    dummy.position.set(0, 0.006, jz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    jointInst.setMatrixAt(i, dummy.matrix);
  });
  jointInst.instanceMatrix.needsUpdate = true;
  jointInst.receiveShadow = true;
  roadGroup.add(jointInst);

  // Raised concrete curbs & solid-color road shoulders
  const shoulderGeo = new THREE.BoxGeometry(2.5, 0.04, roadLength);
  const shoulderMat = flatMaterial(PALETTE.SLATE_MUTED);
  const leftShoulder = new THREE.Mesh(shoulderGeo, shoulderMat);
  leftShoulder.position.set(-9.25, 0.01, roadCenterZ);
  leftShoulder.receiveShadow = true;

  const rightShoulder = new THREE.Mesh(shoulderGeo.clone(), shoulderMat.clone());
  rightShoulder.position.set(9.25, 0.01, roadCenterZ);
  rightShoulder.receiveShadow = true;
  roadGroup.add(leftShoulder, rightShoulder);

  [-8.05, 8.05].forEach((cx) => {
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.12, roadLength),
      flatMaterial(PALETTE.SLATE_MID)
    );
    curb.position.set(cx, 0.06, roadCenterZ);
    curb.receiveShadow = true;
    roadGroup.add(curb);
  });

  // Instanced cast-iron drainage grates along both outer asphalt gutter edges
  const gratePositions = [];
  for (let z = -108; z <= 54; z += 18) {
    gratePositions.push([-7.55, z]);
    gratePositions.push([7.55, z]);
  }
  const grateInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.46, 0.018, 0.96),
    flatMaterial(0xffffff, { map: getDrainageGrateTexture(maxAnisotropy) }),
    gratePositions.length
  );
  gratePositions.forEach(([gx, gz], idx) => {
    dummy.position.set(gx, 0.011, gz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    grateInst.setMatrixAt(idx, dummy.matrix);
  });
  grateInst.instanceMatrix.needsUpdate = true;
  roadGroup.add(grateInst);

  // Outer lane solid edge lines + Instanced dashed lane dividers with wear variation
  const edgeLineGeo = new THREE.BoxGeometry(0.18, 0.02, roadLength);
  const whiteMat = flatMaterial(0xffffff);
  [-7.8, 7.8].forEach((lx) => {
    const edgeLine = new THREE.Mesh(edgeLineGeo.clone(), whiteMat.clone());
    edgeLine.position.set(lx, 0.015, roadCenterZ);
    roadGroup.add(edgeLine);
  });
  edgeLineGeo.dispose();

  const dashCoords = [];
  [-2.5, 2.5].forEach((dx) => {
    for (let z = -135; z <= 60; z += 4.6) {
      if (Math.abs(z) < 5.4) continue;
      dashCoords.push([dx, z]);
    }
  });
  const dashInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 0.02, 2.3),
    flatMaterial(0xffffff),
    dashCoords.length
  );
  const crispColor = new THREE.Color(0xffffff);
  const wornColor = new THREE.Color(0xcbd5e1);
  dashCoords.forEach(([dx, dz], i) => {
    dummy.position.set(dx, 0.015, dz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    dashInst.setMatrixAt(i, dummy.matrix);
    dashInst.setColorAt(i, i % 4 === 0 ? wornColor : crispColor);
  });
  dashInst.instanceMatrix.needsUpdate = true;
  if (dashInst.instanceColor) dashInst.instanceColor.needsUpdate = true;
  roadGroup.add(dashInst);

  // Yellow-and-black striped bullnose splitter islands (all 4 plaza dividers)
  const hazardMat = new THREE.MeshLambertMaterial({
    map: getHazardStripeTexture(maxAnisotropy),
  });
  [-7.5, -2.5, 2.5, 7.5].forEach((islandX) => {
    roadGroup.add(buildBullnoseIsland(islandX, hazardMat));
  });

  // Stop lines, lane-direction arrows & speed-limit (60) road markings
  const chevronMat = flatMaterial(0xffffff, {
    map: getRoadChevronTexture(maxAnisotropy),
  });
  const speedMat = flatMaterial(0xffffff, {
    map: getSpeedMarkingTexture(maxAnisotropy),
  });

  Object.values(laneConfig).forEach(({ x }) => {
    const stopLine = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.02, 0.3),
      whiteMat
    );
    stopLine.position.set(x, 0.016, stopZ - 1.3);
    roadGroup.add(stopLine);

    [11.5, -14.0].forEach((cz) => {
      const arrow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.45, 1.45),
        chevronMat
      );
      arrow.rotation.x = -Math.PI / 2;
      arrow.position.set(x, 0.016, cz);
      roadGroup.add(arrow);
    });

    const speedMark = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      speedMat
    );
    speedMark.rotation.x = -Math.PI / 2;
    speedMark.position.set(x, 0.016, 16.5);
    roadGroup.add(speedMark);
  });

  // Merge all non-instanced static road geometry by material
  mergeStaticGroup(roadGroup);

  return roadGroup;
}
