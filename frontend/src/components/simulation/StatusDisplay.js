import * as THREE from "three";
import {
  getOrCreateEnvTexture,
  makeEnvCanvas,
  PALETTE,
} from "../environment/sceneMaterials.js";

const STATUS_COLORS = {
  IDLE: 0x334155,
  OK: 0x15803d,
  LOW_BALANCE: 0xb45309,
  BLACKLISTED: 0xb91c1c,
  CORRUPT: 0xb91c1c,
};

function getFeeTagTexture(fee, maxAnisotropy) {
  return getOrCreateEnvTexture(`float_fee_${fee}`, maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 96);
    ctx.fillStyle = "#101828";
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = "#EAB308";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 88);

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "900 48px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`₹${fee}`, 128, 50);
    return [c, ctx];
  });
}

function getBadgeTexture(kind, maxAnisotropy) {
  return getOrCreateEnvTexture(`float_badge_${kind}`, maxAnisotropy, () => {
    const [c, ctx] = makeEnvCanvas(256, 84);
    const bgMap = {
      PASS: "#15803D",
      DENIED_AMBER: "#B45309",
      DENIED_RED: "#B91C1C",
    };
    ctx.fillStyle = bgMap[kind] ?? "#15803D";
    ctx.fillRect(0, 0, 256, 84);
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 76);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 42px Inter, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(kind === "PASS" ? "PASS" : "DENIED", 128, 44);
    return [c, ctx];
  });
}

function drawMonitorCanvas(ctx, laneNum, state, plate, feeText) {
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, 256, 160);

  const isError = state === "CORRUPT" || state === "BLACKLISTED";
  const isWarn = state === "LOW_BALANCE";
  const isPass = state === "OK";

  const headerColor = isError ? "#B91C1C" : isWarn ? "#B45309" : "#1D4ED8";
  ctx.fillStyle = headerColor;
  ctx.fillRect(8, 8, 240, 28);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 16px ui-monospace, Menlo, Consolas, monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`GATE ${laneNum}`, 16, 23);

  ctx.textAlign = "right";
  ctx.fillText("TOLLPULSE", 240, 23);

  // Plate & Fee rows
  ctx.fillStyle = "#1E293B";
  ctx.fillRect(8, 44, 240, 56);

  ctx.fillStyle = "#F8FAFC";
  ctx.textAlign = "left";
  ctx.font = "800 18px ui-monospace, Menlo, Consolas, monospace";
  ctx.fillText(plate, 16, 62);

  ctx.fillStyle = "#EAB308";
  ctx.font = "800 17px ui-monospace, Menlo, Consolas, monospace";
  ctx.fillText(feeText, 16, 86);

  // Bottom Status Banner
  let bannerBg = "#334155";
  let bannerText = "READY";
  if (isPass) {
    bannerBg = "#15803D";
    bannerText = "PASS";
  } else if (isWarn) {
    bannerBg = "#B45309";
    bannerText = "DENIED • LOW BAL";
  } else if (state === "BLACKLISTED") {
    bannerBg = "#B91C1C";
    bannerText = "DENIED • BLACKLIST";
  } else if (state === "CORRUPT") {
    bannerBg = "#B91C1C";
    bannerText = "INVALID PAYLOAD";
  }

  ctx.fillStyle = bannerBg;
  ctx.fillRect(8, 108, 240, 42);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 19px Inter, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(bannerText, 128, 130);
}

export class BoothStatusController {
  constructor(
    laneNum,
    { indicatorMat, gantryLedMat, monitorGroup, monitorScreenMat, receiptStrip, boothLight }
  ) {
    this.laneNum = laneNum;
    this.indicatorMat = indicatorMat;
    this.gantryLedMat = gantryLedMat;
    this.monitorGroup = monitorGroup;
    this.monitorBaseX = monitorGroup.position.x;
    this.receiptStrip = receiptStrip;
    this.receiptBaseY = receiptStrip.position.y;
    this.boothLight = boothLight;

    // Dedicated canvas + CanvasTexture per booth (updated only on event change)
    this.canvas = document.createElement("canvas");
    this.canvas.width = 256;
    this.canvas.height = 160;
    this.ctx = this.canvas.getContext("2d");
    this.monitorTex = new THREE.CanvasTexture(this.canvas);
    this.monitorTex.colorSpace = THREE.SRGBColorSpace;

    monitorScreenMat.map = this.monitorTex;
    monitorScreenMat.emissiveMap = this.monitorTex;
    monitorScreenMat.needsUpdate = true;

    this.shakeMs = 0;
    this.receiptMs = 0;
    this.blinkMs = 0;
    this.blinkColor = 0xdc2626;
    this.ledResetMs = 0;

    this.setIdle();
  }

  _setLedColor(hex, intensity = 0.65) {
    this.indicatorMat.color.setHex(hex);
    if (this.indicatorMat.emissive) {
      this.indicatorMat.emissive.setHex(hex);
      this.indicatorMat.emissiveIntensity = intensity;
    }
    if (this.gantryLedMat) {
      this.gantryLedMat.color.setHex(hex);
      if (this.gantryLedMat.emissive) this.gantryLedMat.emissive.setHex(hex);
    }
  }

  setIdle() {
    this._setLedColor(STATUS_COLORS.IDLE, 0.12);
    if (this.gantryLedMat) {
      this.gantryLedMat.color.setHex(STATUS_COLORS.OK);
      if (this.gantryLedMat.emissive) {
        this.gantryLedMat.emissive.setHex(STATUS_COLORS.OK);
      }
    }
    drawMonitorCanvas(this.ctx, this.laneNum, "IDLE", "SCANNER IDLE", "FEE: --");
    this.monitorTex.needsUpdate = true;
  }

  triggerScan(status, plate, fee) {
    if (status === "OK") {
      this._setLedColor(STATUS_COLORS.OK);
      drawMonitorCanvas(this.ctx, this.laneNum, "OK", plate, `FEE: ₹${fee}`);
      this.monitorTex.needsUpdate = true;
      this.receiptMs = 900;
      this.ledResetMs = 1400;
    } else if (status === "LOW_BALANCE") {
      this._setLedColor(STATUS_COLORS.LOW_BALANCE);
      drawMonitorCanvas(
        this.ctx,
        this.laneNum,
        "LOW_BALANCE",
        plate,
        `FEE: ₹${fee}`
      );
      this.monitorTex.needsUpdate = true;
      this.shakeMs = 480;
      this.blinkMs = 750;
      this.blinkColor = 0xd97706;
      this.ledResetMs = 1400;
    } else {
      this._setLedColor(STATUS_COLORS.BLACKLISTED);
      drawMonitorCanvas(
        this.ctx,
        this.laneNum,
        "BLACKLISTED",
        plate,
        `FEE: ₹${fee}`
      );
      this.monitorTex.needsUpdate = true;
      this.shakeMs = 520;
      this.blinkMs = 850;
      this.blinkColor = 0xdc2626;
      this.ledResetMs = 1400;
    }
  }

  triggerCorrupt() {
    this._setLedColor(STATUS_COLORS.CORRUPT);
    drawMonitorCanvas(
      this.ctx,
      this.laneNum,
      "CORRUPT",
      "VEHICLE: UNKNOWN",
      "FEE: -50.0 (ERR)"
    );
    this.monitorTex.needsUpdate = true;
    this.shakeMs = 650;
    this.blinkMs = 1100;
    this.blinkColor = 0xdc2626;
    this.ledResetMs = 2000;
  }

  update(dtMs) {
    // Monitor shake on DENIED / INVALID PAYLOAD
    if (this.shakeMs > 0) {
      this.shakeMs = Math.max(0, this.shakeMs - dtMs);
      const t = this.shakeMs * 0.085;
      this.monitorGroup.position.x = this.monitorBaseX + Math.sin(t) * 0.032;
      this.monitorGroup.rotation.z = Math.sin(t) * 0.065;
      if (this.shakeMs === 0) {
        this.monitorGroup.position.x = this.monitorBaseX;
        this.monitorGroup.rotation.z = 0;
      }
    }

    // Receipt printer animation on PASS
    if (this.receiptMs > 0) {
      this.receiptMs = Math.max(0, this.receiptMs - dtMs);
      const progress = 1 - this.receiptMs / 900;
      const lift = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
      this.receiptStrip.position.y = this.receiptBaseY + lift * 0.085;
      if (this.receiptMs === 0) {
        this.receiptStrip.position.y = this.receiptBaseY;
      }
    }

    // Booth interior light blink on error
    if (this.blinkMs > 0 && this.boothLight) {
      this.blinkMs = Math.max(0, this.blinkMs - dtMs);
      if (this.blinkMs === 0) {
        this.boothLight.color.setHex(0xfffbeb);
        this.boothLight.intensity = 2.4;
      } else {
        const on = Math.floor(this.blinkMs / 130) % 2 === 0;
        this.boothLight.color.setHex(on ? this.blinkColor : 0xfffbeb);
        this.boothLight.intensity = on ? 4.4 : 0.35;
      }
    }

    if (this.ledResetMs > 0) {
      this.ledResetMs = Math.max(0, this.ledResetMs - dtMs);
      if (this.ledResetMs === 0) {
        this.setIdle();
      }
    }
  }

  dispose() {
    this.monitorTex.dispose();
  }
}

export class FloatingPopupPool {
  constructor(scene, maxAnisotropy) {
    this.scene = scene;
    this.maxAnisotropy = maxAnisotropy;
    this.feeItems = [];
    this.badgeItems = [];

    const feeGeo = new THREE.PlaneGeometry(1.38, 0.52);
    for (let i = 0; i < 8; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        map: getFeeTagTexture(100, maxAnisotropy),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(feeGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.feeItems.push({ mesh, mat, active: false, elapsedMs: 0, durationMs: 1150 });
    }

    const badgeGeo = new THREE.PlaneGeometry(1.48, 0.48);
    for (let i = 0; i < 6; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        map: getBadgeTexture("PASS", maxAnisotropy),
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(badgeGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.badgeItems.push({
        mesh,
        mat,
        active: false,
        elapsedMs: 0,
        durationMs: 950,
        baseX: 0,
        shake: false,
      });
    }
  }

  spawnFeeTag(x, y, z, fee) {
    const item = this.feeItems.find((entry) => !entry.active) ?? this.feeItems[0];
    item.mat.map = getFeeTagTexture(fee, this.maxAnisotropy);
    item.mat.opacity = 1;
    item.mat.needsUpdate = true;
    item.mesh.position.set(x, y, z);
    item.mesh.visible = true;
    item.active = true;
    item.elapsedMs = 0;
  }

  spawnStatusBadge(x, y, z, status) {
    const item =
      this.badgeItems.find((entry) => !entry.active) ?? this.badgeItems[0];
    let kind = "PASS";
    if (status === "LOW_BALANCE") kind = "DENIED_AMBER";
    else if (status === "BLACKLISTED") kind = "DENIED_RED";

    item.mat.map = getBadgeTexture(kind, this.maxAnisotropy);
    item.mat.opacity = 1;
    item.mat.needsUpdate = true;
    item.mesh.position.set(x, y, z);
    item.mesh.visible = true;
    item.active = true;
    item.elapsedMs = 0;
    item.baseX = x;
    item.shake = status !== "OK";
  }

  update(dtSec, dtMs, camera) {
    for (let i = 0; i < this.feeItems.length; i += 1) {
      const item = this.feeItems[i];
      if (!item.active) continue;
      item.elapsedMs += dtMs;
      const t = Math.min(1, item.elapsedMs / item.durationMs);
      item.mesh.position.y += 1.9 * dtSec;
      item.mesh.quaternion.copy(camera.quaternion);
      item.mat.opacity = t < 0.45 ? 1 : Math.max(0, 1 - (t - 0.45) / 0.55);
      if (t >= 1) {
        item.active = false;
        item.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.badgeItems.length; i += 1) {
      const item = this.badgeItems[i];
      if (!item.active) continue;
      item.elapsedMs += dtMs;
      const t = Math.min(1, item.elapsedMs / item.durationMs);
      item.mesh.position.y += 0.55 * dtSec;
      if (item.shake && t < 0.45) {
        item.mesh.position.x =
          item.baseX + Math.sin(item.elapsedMs * 0.08) * 0.14;
      } else {
        item.mesh.position.x = item.baseX;
      }
      item.mesh.quaternion.copy(camera.quaternion);
      item.mat.opacity = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
      if (t >= 1) {
        item.active = false;
        item.mesh.visible = false;
      }
    }
  }
}
