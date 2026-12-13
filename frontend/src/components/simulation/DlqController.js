import * as THREE from "three";
import {
  enableShadows,
  flatMaterial,
  getOrCreateEnvTexture,
  makeEnvCanvas,
  PALETTE,
} from "../environment/sceneMaterials.js";

function getDlqLabelTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("dlq_bin_label", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 128);
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#DC2626";
    ctx.fillRect(10, 10, 236, 36);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 24px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("DEAD LETTER", 128, 29);

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "900 56px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillText("DLQ", 128, 88);
    return [c, ctx];
  });
}

function getWarningTriangleTexture(maxAnisotropy) {
  return getOrCreateEnvTexture("dlq_warning_triangle", maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 256);
    ctx.clearRect(0, 0, 256, 256);

    ctx.beginPath();
    ctx.moveTo(128, 18);
    ctx.lineTo(240, 224);
    ctx.lineTo(16, 224);
    ctx.closePath();
    ctx.fillStyle = "#DC2626";
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 132px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", 128, 154);
    return [c, ctx];
  });
}

const BIN_POS = { x: 9.2, z: 5.6 };
const START_POS = { x: -5.0, y: 2.2, z: 1.8 };

export class DlqController {
  constructor(scene, boothStatus, maxAnisotropy) {
    this.boothStatus = boothStatus;
    this.active = false;
    this.elapsedMs = 0;
    this.durationMs = 1250;

    // Roadside DLQ Bin placed cleanly on the right shoulder apron
    const binGroup = new THREE.Group();
    binGroup.position.set(BIN_POS.x, 0, BIN_POS.z);
    binGroup.rotation.y = -0.3;

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.08, 1.5),
      flatMaterial(PALETTE.SLATE_DARK)
    );
    pad.position.set(0, 0.04, 0);

    const binBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.24, 1.15, 1.24),
      flatMaterial(PALETTE.CHARCOAL)
    );
    binBody.position.set(0, 0.65, 0);

    const binRim = new THREE.Mesh(
      new THREE.BoxGeometry(1.34, 0.12, 1.34),
      flatMaterial(PALETTE.RED_ACCENT)
    );
    binRim.position.set(0, 1.25, 0);

    const labelPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.08, 0.56),
      flatMaterial(0xffffff, { map: getDlqLabelTexture(maxAnisotropy) })
    );
    labelPlane.position.set(0, 0.68, 0.63);

    // Hinged lid pivot on back edge of bin
    this.lidPivot = new THREE.Group();
    this.lidPivot.position.set(0, 1.31, -0.64);
    const lidMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.32, 0.1, 1.32),
      flatMaterial(PALETTE.RED_DARK)
    );
    lidMesh.position.set(0, 0.05, 0.64);
    this.lidPivot.add(lidMesh);

    binGroup.add(pad, binBody, binRim, labelPlane, this.lidPivot);
    enableShadows(binGroup, true, true);
    scene.add(binGroup);

    // Flat Red Warning Triangle that pops above Booth 1
    this.warningMat = new THREE.MeshBasicMaterial({
      map: getWarningTriangleTexture(maxAnisotropy),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.warningMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 1.55),
      this.warningMat
    );
    this.warningMesh.position.set(-7.5, 4.75, 1.65);
    this.warningMesh.visible = false;
    scene.add(this.warningMesh);

    // Flat Red Corrupt Crate/Envelope that arcs into the DLQ bin
    this.crate = new THREE.Group();
    const crateBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.42, 0.52),
      flatMaterial(PALETTE.RED_ACCENT)
    );
    const crateBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.1, 0.54),
      flatMaterial(PALETTE.OFF_WHITE)
    );
    this.crate.add(crateBox, crateBand);
    enableShadows(this.crate, true, false);
    this.crate.visible = false;
    scene.add(this.crate);
  }

  trigger() {
    this.active = true;
    this.elapsedMs = 0;
    this.crate.visible = true;
    this.crate.position.set(START_POS.x, START_POS.y, START_POS.z);
    this.crate.rotation.set(0, 0, 0);

    this.warningMesh.visible = true;
    this.warningMat.opacity = 1;
    this.boothStatus?.triggerCorrupt();
  }

  update(dtMs, camera) {
    if (!this.active) return;

    this.elapsedMs += dtMs;
    const t = Math.min(1, this.elapsedMs / this.durationMs);

    // Parabolic arc from Booth 1 scanner to DLQ bin
    const arcProgress = Math.min(1, t / 0.78);
    const x = START_POS.x + (BIN_POS.x - START_POS.x) * arcProgress;
    const z = START_POS.z + (BIN_POS.z - START_POS.z) * arcProgress;
    const baseY = START_POS.y + (0.95 - START_POS.y) * arcProgress;
    const parabolicLift = Math.sin(arcProgress * Math.PI) * 3.8;

    this.crate.position.set(x, baseY + parabolicLift, z);
    this.crate.rotation.z = arcProgress * Math.PI * 1.5;
    this.crate.visible = arcProgress < 0.98;

    // DLQ bin lid flips open while crate arrives, then closes
    const lidOpen = t > 0.35 && t < 0.85 ? -1.15 : 0;
    this.lidPivot.rotation.x += (lidOpen - this.lidPivot.rotation.x) * 0.25;

    // Warning triangle hovers, faces camera, and fades out at end
    this.warningMesh.quaternion.copy(camera.quaternion);
    const popScale = t < 0.15 ? 0.6 + (t / 0.15) * 0.45 : 1.0;
    this.warningMesh.scale.set(popScale, popScale, 1);
    this.warningMat.opacity = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);

    if (t >= 1) {
      this.active = false;
      this.crate.visible = false;
      this.warningMesh.visible = false;
      this.lidPivot.rotation.x = 0;
    }
  }
}
