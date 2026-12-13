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

function getFastagRoadDecalTexture(laneNum, maxAnisotropy) {
  return getOrCreateEnvTexture(
    `fastag_decal_${laneNum}`,
    maxAnisotropy,
    () => {
      const [c, ctx] = makeEnvCanvas(1024, 384);
      ctx.fillStyle = "#334155";
      ctx.fillRect(0, 0, c.width, c.height);

      ctx.strokeStyle = "#F8FAFC";
      ctx.lineWidth = 18;
      ctx.strokeRect(20, 20, c.width - 40, c.height - 40);

      ctx.fillStyle = "#EAB308";
      ctx.fillRect(48, 48, 56, c.height - 96);

      ctx.fillStyle = "#1E293B";
      ctx.fillRect(c.width - 190, 48, 142, c.height - 96);
      ctx.fillStyle = "#EAB308";
      ctx.font = "800 84px ui-monospace, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(laneNum, c.width - 119, c.height / 2 + 4);

      ctx.fillStyle = "#FFFFFF";
      ctx.font =
        "800 132px Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      ctx.fillText("FASTag", c.width / 2 - 42, c.height / 2 + 6);
      return [c, ctx];
    }
  );
}

export function buildBarrierAndLaneEquipment(
  laneX,
  laneNum,
  stopZ,
  maxAnisotropy
) {
  const group = new THREE.Group();
  const islandX = laneX - 2.5;

  // 1. Barrier Motor Housing Pedestal (clear of island curb at islandX + 0.56)
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.13, 0.46),
    flatMaterial(PALETTE.SLATE_DARK)
  );
  plinth.position.set(islandX + 0.78, 0.075, 0.9);

  const motorCabinet = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 1.06, 0.36),
    flatMaterial(PALETTE.HAZARD_YELLOW)
  );
  motorCabinet.position.set(islandX + 0.78, 0.67, 0.9);

  const motorDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.72, 0.38),
    flatMaterial(PALETTE.SLATE_DARK)
  );
  motorDoor.position.set(islandX + 0.78, 0.56, 0.9);

  const motorCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.1, 0.4),
    flatMaterial(PALETTE.CHARCOAL)
  );
  motorCap.position.set(islandX + 0.78, 1.24, 0.9);

  const motorBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.07, 16),
    emissiveFlatMaterial(PALETTE.GREEN_ACCENT, PALETTE.GREEN_ACCENT, 0.5)
  );
  motorBeacon.position.set(islandX + 0.78, 1.32, 0.9);

  const pivotCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.12, 16),
    flatMaterial(PALETTE.SLATE_MID)
  );
  pivotCollar.rotation.x = Math.PI / 2;
  pivotCollar.position.set(islandX + 0.78, 1.06, 1.08);

  group.add(
    plinth,
    motorCabinet,
    motorDoor,
    motorCap,
    motorBeacon,
    pivotCollar
  );

  // 2. Detailed Boom Arm with Reflective Stripes & Counterweight Tail
  const barrierPivot = new THREE.Group();
  barrierPivot.position.set(islandX + 0.78, 1.06, 0.9);

  const bracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.22, 0.22),
    flatMaterial(PALETTE.CHARCOAL)
  );
  bracket.position.set(0.06, 0, 0);
  barrierPivot.add(bracket);

  const counterweight = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.2, 0.16),
    flatMaterial(PALETTE.RED_DARK)
  );
  counterweight.position.set(-0.26, 0, 0);
  barrierPivot.add(counterweight);

  const segments = 8;
  const armLength = 3.1;
  const segLen = armLength / segments;
  for (let i = 0; i < segments; i += 1) {
    const isRed = i % 2 === 0;
    const segColor = isRed ? PALETTE.RED_ACCENT : PALETTE.OFF_WHITE;
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(segLen, 0.14, 0.12),
      flatMaterial(segColor)
    );
    seg.position.set(segLen * i + segLen / 2, 0.02, 0);
    barrierPivot.add(seg);
  }

  // Rubber safety edge strip along underside of boom arm
  const rubberStrip = new THREE.Mesh(
    new THREE.BoxGeometry(armLength, 0.04, 0.1),
    flatMaterial(PALETTE.CHARCOAL)
  );
  rubberStrip.position.set(armLength / 2, -0.07, 0);
  barrierPivot.add(rubberStrip);

  group.add(barrierPivot);

  // 3. Floor-Embedded Inductive Loop Sensors (ahead of stop line & under booth)
  const loopMat = flatMaterial(PALETTE.CHARCOAL);
  [stopZ - 0.72, -0.55].forEach((lz) => {
    const frontRail = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.018, 0.07),
      loopMat
    );
    frontRail.position.set(laneX, 0.012, lz + 0.65);

    const rearRail = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.018, 0.07),
      loopMat
    );
    rearRail.position.set(laneX, 0.012, lz - 0.65);

    const leftRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.018, 1.3),
      loopMat
    );
    leftRail.position.set(laneX - 1.4, 0.012, lz);

    const rightRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.018, 1.3),
      loopMat
    );
    rightRail.position.set(laneX + 1.4, 0.012, lz);

    // Saw-cut lead-in wire & roadside junction box
    const leadIn = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.016, 0.05),
      loopMat
    );
    leadIn.position.set(laneX - 1.68, 0.011, lz);

    group.add(frontRail, rearRail, leftRail, rightRail, leadIn);
  });

  // 4. FASTag Floor Marker at exact (laneX, 0.016, stopZ + 0.72) with raised chamfered edges
  const padZ = stopZ + 0.72;
  const fastagBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 1.12),
    flatMaterial(0xffffff, {
      map: getFastagRoadDecalTexture(laneNum, maxAnisotropy),
    })
  );
  fastagBadge.rotation.x = -Math.PI / 2;
  fastagBadge.position.set(laneX, 0.016, padZ);
  fastagBadge.receiveShadow = true;
  group.add(fastagBadge);

  // Subtle raised border edges framing the FASTag marker pad
  const borderMat = flatMaterial(PALETTE.SLATE_MID);
  const topEdge = new THREE.Mesh(
    new THREE.BoxGeometry(3.12, 0.036, 0.06),
    borderMat
  );
  topEdge.position.set(laneX, 0.018, padZ - 0.59);

  const bottomEdge = new THREE.Mesh(
    new THREE.BoxGeometry(3.12, 0.036, 0.06),
    borderMat
  );
  bottomEdge.position.set(laneX, 0.018, padZ + 0.59);

  const leftEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.036, 1.24),
    flatMaterial(PALETTE.HAZARD_YELLOW)
  );
  leftEdge.position.set(laneX - 1.53, 0.018, padZ);

  const rightEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.036, 1.24),
    borderMat
  );
  rightEdge.position.set(laneX + 1.53, 0.018, padZ);
  group.add(topEdge, bottomEdge, leftEdge, rightEdge);

  enableShadows(group, true, true);
  mergeStaticGroup(group, new Set([barrierPivot]));

  return {
    barrierGroup: group,
    barrierPivot,
  };
}
