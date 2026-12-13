import * as THREE from "three";

const TEXTURE_CACHE = new Map();

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext("2d")];
}

function registerTexture(key, canvas, anisotropy = 4) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.userData.shared = true;
  TEXTURE_CACHE.set(key, tex);
  return tex;
}

export function disposeSharedVehicleTextures() {
  TEXTURE_CACHE.forEach((tex) => {
    tex.dispose();
  });
  TEXTURE_CACHE.clear();
}

export function getVehicleTexture(key, anisotropy = 4) {
  if (TEXTURE_CACHE.has(key)) {
    return TEXTURE_CACHE.get(key);
  }

  switch (key) {
    case "alloy_rim": {
      const [c, ctx] = makeCanvas(256, 256);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 0, 256, 256);

      // Outer tire sidewall & rim lip
      ctx.beginPath();
      ctx.arc(128, 128, 118, 0, Math.PI * 2);
      ctx.fillStyle = "#334155";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(128, 128, 86, 0, Math.PI * 2);
      ctx.fillStyle = "#CBD5E1";
      ctx.fill();

      // Dark inner brake rotor shadow
      ctx.beginPath();
      ctx.arc(128, 128, 68, 0, Math.PI * 2);
      ctx.fillStyle = "#1E293B";
      ctx.fill();

      // 5 crisp alloy spokes
      ctx.save();
      ctx.translate(128, 128);
      for (let i = 0; i < 5; i += 1) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.fillStyle = "#E2E8F0";
        ctx.fillRect(-10, -76, 20, 76);
      }
      ctx.restore();

      // Center cap & lug bolts
      ctx.beginPath();
      ctx.arc(128, 128, 22, 0, Math.PI * 2);
      ctx.fillStyle = "#475469";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(128, 128, 10, 0, Math.PI * 2);
      ctx.fillStyle = "#94A3B8";
      ctx.fill();

      return registerTexture(key, c, anisotropy);
    }

    case "steel_rim": {
      const [c, ctx] = makeCanvas(256, 256);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 0, 256, 256);

      ctx.beginPath();
      ctx.arc(128, 128, 90, 0, Math.PI * 2);
      ctx.fillStyle = "#94A3B8";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(128, 128, 66, 0, Math.PI * 2);
      ctx.fillStyle = "#CBD5E1";
      ctx.fill();

      // 8 lug nuts + ventilation holes
      ctx.save();
      ctx.translate(128, 128);
      for (let i = 0; i < 8; i += 1) {
        ctx.rotate((Math.PI * 2) / 8);
        ctx.beginPath();
        ctx.arc(0, -52, 7, 0, Math.PI * 2);
        ctx.fillStyle = "#334155";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, -32, 4, 0, Math.PI * 2);
        ctx.fillStyle = "#1E293B";
        ctx.fill();
      }
      ctx.restore();

      ctx.beginPath();
      ctx.arc(128, 128, 18, 0, Math.PI * 2);
      ctx.fillStyle = "#334155";
      ctx.fill();

      return registerTexture(key, c, anisotropy);
    }

    case "front_fascia_car": {
      const [c, ctx] = makeCanvas(512, 160);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 0, 512, 160);

      // Slatted grille mesh
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(140, 24, 232, 80);
      ctx.fillStyle = "#64748B";
      for (let y = 36; y < 100; y += 16) {
        ctx.fillRect(148, y, 216, 5);
      }

      // Dual LED headlights + amber turn strip
      [
        [16, 24],
        [384, 24],
      ].forEach(([hx, hy]) => {
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(hx, hy, 112, 52);
        ctx.fillStyle = "#CBD5E1";
        ctx.fillRect(hx + 8, hy + 8, 42, 34);
        ctx.fillRect(hx + 60, hy + 8, 42, 34);
        ctx.fillStyle = "#F59E0B";
        ctx.fillRect(hx, hy + 56, 112, 12);
      });

      // HSRP Indian License Plate
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(186, 112, 140, 36);
      ctx.fillStyle = "#1D4ED8";
      ctx.fillRect(186, 112, 18, 36);
      ctx.fillStyle = "#101828";
      ctx.font = "800 20px ui-monospace, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TN 33 TP", 264, 131);

      return registerTexture(key, c, anisotropy);
    }

    case "rear_fascia_car": {
      const [c, ctx] = makeCanvas(512, 160);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 0, 512, 160);

      // Segmented LED taillights + reverse + amber indicators
      [
        [16, 20],
        [376, 20],
      ].forEach(([tx, ty]) => {
        ctx.fillStyle = "#DC2626";
        ctx.fillRect(tx, ty, 120, 56);
        ctx.fillStyle = "#FCA5A5";
        ctx.fillRect(tx + 10, ty + 10, 100, 12);
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(tx + 12, ty + 32, 46, 14);
        ctx.fillStyle = "#F59E0B";
        ctx.fillRect(tx + 64, ty + 32, 44, 14);
      });

      // Center reflector strip + HSRP plate
      ctx.fillStyle = "#991B1B";
      ctx.fillRect(144, 38, 224, 16);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(186, 94, 140, 40);
      ctx.fillStyle = "#1D4ED8";
      ctx.fillRect(186, 94, 18, 40);
      ctx.fillStyle = "#101828";
      ctx.font = "800 20px ui-monospace, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TN 33 TP", 264, 115);

      return registerTexture(key, c, anisotropy);
    }

    case "taxi_door_graphics": {
      const [c, ctx] = makeCanvas(512, 128);
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(0, 0, 512, 128);

      // Black & white checkered taxi band
      for (let x = 0; x < 512; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? "#101828" : "#F8FAFC";
        ctx.fillRect(x, 22, 32, 24);
        ctx.fillStyle = (x / 32) % 2 === 1 ? "#101828" : "#F8FAFC";
        ctx.fillRect(x, 46, 32, 24);
      }

      ctx.fillStyle = "#101828";
      ctx.font = "800 28px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("HIGHWAY CAB • FASTag", 256, 100);

      return registerTexture(key, c, anisotropy);
    }

    case "sport_side_stripe": {
      const [c, ctx] = makeCanvas(512, 128);
      ctx.fillStyle = "#0284C7";
      ctx.fillRect(0, 0, 512, 128);

      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 38, 512, 34);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 76, 512, 10);
      ctx.fillStyle = "#F8FAFC";
      ctx.font = "900 26px Inter, Arial, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText("GT-SPORT", 470, 56);

      return registerTexture(key, c, anisotropy);
    }

    case "lcv_parcel_side": {
      const [c, ctx] = makeCanvas(1024, 384);
      ctx.fillStyle = "#0D9488";
      ctx.fillRect(0, 0, 1024, 384);

      // Corrugated panel seams
      ctx.fillStyle = "#0F766E";
      for (let x = 32; x < 1024; x += 64) {
        ctx.fillRect(x, 12, 6, 360);
      }

      // Crisp white brand band
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(48, 120, 928, 136);
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(48, 120, 36, 136);

      ctx.fillStyle = "#101828";
      ctx.font = "800 66px Inter, Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("SWIFT PARCEL", 112, 174);

      ctx.fillStyle = "#475467";
      ctx.font = "700 32px Inter, Arial, sans-serif";
      ctx.fillText("EXPRESS LOGISTICS  •  TN-SOUTH", 114, 226);

      return registerTexture(key, c, anisotropy);
    }

    case "lcv_reefer_side": {
      const [c, ctx] = makeCanvas(1024, 384);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, 1024, 384);

      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 10;
      ctx.strokeRect(12, 12, 1000, 360);

      // Cold-chain accent bands
      ctx.fillStyle = "#0284C7";
      ctx.fillRect(18, 250, 988, 44);
      ctx.fillStyle = "#0D9488";
      ctx.fillRect(18, 294, 988, 28);

      // Snowflake emblem block + text
      ctx.fillStyle = "#0284C7";
      ctx.fillRect(68, 76, 124, 124);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 84px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("*", 130, 152);

      ctx.fillStyle = "#0F172A";
      ctx.font = "800 62px Inter, Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("COOLCHAIN -18°C", 224, 122);

      ctx.fillStyle = "#0284C7";
      ctx.font = "700 32px Inter, Arial, sans-serif";
      ctx.fillText("REFRIGERATED FREIGHT", 226, 176);

      return registerTexture(key, c, anisotropy);
    }

    case "bus_intercity_side": {
      const [c, ctx] = makeCanvas(1024, 256);
      ctx.fillStyle = "#D97706";
      ctx.fillRect(0, 0, 1024, 256);

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 44, 1024, 28);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 180, 1024, 76);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 56px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("KPN INTERCITY  •  AC VOLVO", 512, 126);

      return registerTexture(key, c, anisotropy);
    }

    case "bus_transit_side": {
      const [c, ctx] = makeCanvas(1024, 256);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, 1024, 256);

      ctx.fillStyle = "#1D4ED8";
      ctx.fillRect(0, 104, 1024, 152);
      ctx.fillStyle = "#EAB308";
      ctx.fillRect(0, 88, 1024, 16);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 54px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("HIGHWAY TRANSIT  •  ROUTE 104", 512, 178);

      return registerTexture(key, c, anisotropy);
    }

    case "bus_dest_board": {
      const [c, ctx] = makeCanvas(512, 96);
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(0, 0, 512, 96);
      ctx.fillStyle = "#FACC15";
      ctx.font = "800 42px ui-monospace, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("ERODE > SALEM > CBE", 256, 48);
      return registerTexture(key, c, anisotropy);
    }

    case "truck_container_side": {
      const [c, ctx] = makeCanvas(1024, 384);
      ctx.fillStyle = "#64748B";
      ctx.fillRect(0, 0, 1024, 384);

      // Corrugated steel vertical ribs
      for (let x = 0; x < 1024; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? "#64748B" : "#475569";
        ctx.fillRect(x, 0, 16, 384);
      }

      // Center container logo plate
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(140, 96, 744, 184);
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 8;
      ctx.strokeRect(140, 96, 744, 184);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 64px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TOLLPULSE CARGO", 512, 162);

      ctx.fillStyle = "#EAB308";
      ctx.font = "700 32px ui-monospace, Menlo, Consolas, monospace";
      ctx.fillText("TPLU 409281 4  •  45G1", 512, 228);

      return registerTexture(key, c, anisotropy);
    }

    case "truck_tanker_placard": {
      const [c, ctx] = makeCanvas(512, 256);
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(0, 0, 512, 256);

      ctx.fillStyle = "#DC2626";
      ctx.fillRect(0, 92, 512, 72);

      // Crisp red & white hazmat diamond on left
      ctx.save();
      ctx.translate(64, 128);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#B91C1C";
      ctx.fillRect(-32, -32, 64, 64);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 4;
      ctx.strokeRect(-32, -32, 64, 64);
      ctx.restore();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 34px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("FLAMMABLE • 1203", 286, 128);

      ctx.fillStyle = "#101828";
      ctx.font = "800 28px Inter, Arial, sans-serif";
      ctx.fillText("HIGHWAY FUEL LOGISTICS", 256, 46);
      ctx.fillText("KEEP SAFE DISTANCE", 256, 210);

      return registerTexture(key, c, anisotropy);
    }

    case "plate_white":
    case "plate_yellow": {
      const isYellow = key === "plate_yellow";
      const [c, ctx] = makeCanvas(256, 72);
      ctx.fillStyle = isYellow ? "#EAB308" : "#F8FAFC";
      ctx.fillRect(0, 0, 256, 72);
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, 250, 66);

      ctx.fillStyle = "#1D4ED8";
      ctx.fillRect(6, 6, 26, 60);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 10px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("IND", 19, 36);

      ctx.fillStyle = "#101828";
      ctx.font = "900 28px ui-monospace, Menlo, Consolas, monospace";
      ctx.fillText(isYellow ? "TN 33 TX" : "TN 33 TP", 142, 37);
      return registerTexture(key, c, anisotropy);
    }

    case "rear_dot_chevron": {
      const [c, ctx] = makeCanvas(512, 64);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 0, 512, 64);
      for (let x = 0; x < 512; x += 48) {
        ctx.fillStyle = (x / 48) % 2 === 0 ? "#DC2626" : "#F8FAFC";
        ctx.fillRect(x, 8, 48, 48);
      }
      return registerTexture(key, c, anisotropy);
    }

    default:
      return null;
  }
}
