import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { buildBarrierAndLaneEquipment } from "./environment/Barrier.js";
import { buildGantryAndSigns } from "./environment/Gantry.js";
import { setupLighting } from "./environment/Lighting.js";
import { buildEnvironmentProps } from "./environment/Props.js";
import { buildRoadAndMarkings } from "./environment/Road.js";
import {
  disposeEnvTextures,
  disposeObject3D,
  PALETTE,
} from "./environment/sceneMaterials.js";
import { buildTollBooth } from "./environment/TollBooth.js";
import { BarrierController } from "./simulation/BarrierController.js";
import { DlqController } from "./simulation/DlqController.js";
import { LaneController } from "./simulation/LaneController.js";
import {
  BoothStatusController,
  FloatingPopupPool,
} from "./simulation/StatusDisplay.js";
import { VehicleFactory } from "./simulation/VehicleFactory.js";
import { disposeAllSharedVehicleResources } from "./vehicleModels.js";
import { ExhaustPuffPool } from "./vehicles/VehicleLights.js";
import {
  getQualityTier,
  initVehicleEnvironmentMap,
  setVehicleQualityTier,
} from "./vehicles/VehicleMaterials.js";

const LANE_CONFIG = {
  PLAZA_ERODE: { x: -5, laneNum: "01", signText: "LANE 1  |  ERODE" },
  PLAZA_SALEM: { x: 0, laneNum: "02", signText: "LANE 2  |  SALEM" },
  PLAZA_COIMBATORE: { x: 5, laneNum: "03", signText: "LANE 3  |  COIMBATORE" },
};

const STOP_Z = 3.8;
const BASE_CAM_POS = { x: 6.4, y: 10.6, z: 21.8 };
const CAM_LOOK_AT = { x: -0.4, y: 1.85, z: 0.4 };

function createDebugHud(container) {
  const hud = document.createElement("div");
  hud.style.cssText = [
    "position:absolute",
    "bottom:12px",
    "right:12px",
    "z-index:20",
    "background:#101828",
    "color:#F8FAFC",
    "border:1px solid #475469",
    "border-radius:6px",
    "padding:8px 10px",
    "font:600 11px/1.45 ui-monospace,Menlo,Consolas,monospace",
    "pointer-events:none",
    "white-space:pre",
  ].join(";");
  container.appendChild(hud);
  return hud;
}

const HighwayScene = forwardRef(function HighwayScene(_, ref) {
  const containerRef = useRef(null);
  const sceneStateRef = useRef(null);

  useImperativeHandle(ref, () => ({
    spawnVehicle({
      plaza_id: plazaId,
      vehicle_type: vehicleType,
      fastag_status: fastagStatus,
    }) {
      const state = sceneStateRef.current;
      const laneController = state?.laneControllers?.[plazaId];
      if (!laneController) return;
      laneController.spawn(vehicleType, fastagStatus);
    },
    triggerCorruptSlip() {
      sceneStateRef.current?.dlqController?.trigger();
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return undefined;
    }

    const debugEnabled = window.location.search.includes("debug");
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PALETTE.SKY_BG);

    // Camera angle & framing preserved identically
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 220);
    camera.position.set(BASE_CAM_POS.x, BASE_CAM_POS.y, BASE_CAM_POS.z);
    camera.lookAt(CAM_LOOK_AT.x, CAM_LOOK_AT.y, CAM_LOOK_AT.z);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    container.appendChild(renderer.domElement);

    // Scoped RoomEnvironment map applied ONLY to vehicle/booth/admin materials
    initVehicleEnvironmentMap(renderer);
    setVehicleQualityTier("high");

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const { boothLights } = setupLighting(scene, LANE_CONFIG);
    scene.add(buildRoadAndMarkings(LANE_CONFIG, STOP_Z, maxAnisotropy));
    scene.add(buildEnvironmentProps(maxAnisotropy));
    const { gantryGroup, laneLedMats } = buildGantryAndSigns(
      LANE_CONFIG,
      maxAnisotropy
    );
    scene.add(gantryGroup);

    const vehicleFactory = new VehicleFactory(scene);
    const popupPool = new FloatingPopupPool(scene, maxAnisotropy);
    const exhaustPool = new ExhaustPuffPool(scene);

    const laneControllers = {};
    const entries = Object.entries(LANE_CONFIG);
    entries.forEach(([plazaId, { x, laneNum }], idx) => {
      const booth = buildTollBooth(
        x,
        laneNum,
        idx === entries.length - 1,
        maxAnisotropy
      );
      const barrier = buildBarrierAndLaneEquipment(
        x,
        laneNum,
        STOP_Z,
        maxAnisotropy
      );
      scene.add(booth.boothGroup, barrier.barrierGroup);

      const boothStatus = new BoothStatusController(laneNum, {
        indicatorMat: booth.indicatorMat,
        gantryLedMat: laneLedMats[plazaId],
        monitorGroup: booth.monitorGroup,
        monitorScreenMat: booth.monitorScreenMat,
        receiptStrip: booth.receiptStrip,
        boothLight: boothLights[plazaId],
      });

      laneControllers[plazaId] = new LaneController({
        plazaId,
        laneX: x,
        vehicleFactory,
        barrierController: new BarrierController(barrier.barrierPivot),
        boothStatus,
        popupPool,
        exhaustPool,
      });
    });

    const dlqController = new DlqController(
      scene,
      laneControllers.PLAZA_ERODE.status,
      maxAnisotropy
    );

    // Bake static shadows once on startup (zero per-frame shadow-map cost)
    renderer.shadowMap.needsUpdate = true;

    sceneStateRef.current = { laneControllers, dlqController };

    const debugHud = debugEnabled ? createDebugHud(container) : null;
    let loggedIdleInfo = false;
    let idleBaseCalls = 0;
    let idleBaseTris = 0;

    const handleResize = () => {
      if (!container) return;
      const nextWidth = container.clientWidth || 1;
      const nextHeight = container.clientHeight || 1;
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(nextWidth, nextHeight);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener("resize", handleResize);

    let animationFrameId = 0;
    let lastTime = performance.now();
    let totalTimeSec = 0;
    let fpsFrames = 0;
    let fpsAccumMs = 0;
    let currentFps = 60;
    let currentFrameMs = 16.7;
    let slowIntervals = 0;
    let fastIntervals = 0;

    const controllerList = Object.values(laneControllers);

    const animate = (now) => {
      animationFrameId = requestAnimationFrame(animate);
      const rawDtMs = now - lastTime;
      const dtSec = Math.min(rawDtMs / 1000, 0.05);
      const dtMs = dtSec * 1000;
      lastTime = now;
      totalTimeSec += dtSec;

      // Subtle idle camera sway preserving exact framing
      camera.position.x =
        BASE_CAM_POS.x + Math.sin(totalTimeSec * 0.25) * 0.14;
      camera.position.y =
        BASE_CAM_POS.y + Math.cos(totalTimeSec * 0.18) * 0.05;
      camera.lookAt(CAM_LOOK_AT.x, CAM_LOOK_AT.y, CAM_LOOK_AT.z);

      for (let i = 0; i < controllerList.length; i += 1) {
        controllerList[i].update(dtSec, dtMs, totalTimeSec);
      }
      popupPool.update(dtSec, dtMs, camera);
      exhaustPool.update(dtSec, dtMs);
      dlqController.update(dtMs, camera);

      renderer.render(scene, camera);

      // Measure frame time for auto quality tier (high vs low) and ?debug HUD
      fpsFrames += 1;
      fpsAccumMs += rawDtMs;
      if (fpsAccumMs >= 450) {
        const avgMs = fpsAccumMs / fpsFrames;
        currentFps = Math.round((fpsFrames * 1000) / fpsAccumMs);
        currentFrameMs = avgMs.toFixed(1);

        if (avgMs > 24) {
          slowIntervals += 1;
          fastIntervals = 0;
          if (slowIntervals >= 3 && getQualityTier() === "high") {
            setVehicleQualityTier("low");
          }
        } else if (avgMs < 14) {
          fastIntervals += 1;
          slowIntervals = 0;
          if (fastIntervals >= 6 && getQualityTier() === "low") {
            setVehicleQualityTier("high");
          }
        } else {
          slowIntervals = 0;
          fastIntervals = 0;
        }

        fpsFrames = 0;
        fpsAccumMs = 0;
      }

      if (debugEnabled && debugHud) {
        const { calls, triangles } = renderer.info.render;
        const { geometries, textures } = renderer.info.memory;
        if (!loggedIdleInfo) {
          loggedIdleInfo = true;
          idleBaseCalls = calls;
          idleBaseTris = triangles;
          console.info("[TollPulse ?debug] renderer.info:", {
            calls,
            triangles,
            geometries,
            textures,
            dpr,
            tier: getQualityTier(),
          });
        }

        let activeVeh = 0;
        for (let i = 0; i < controllerList.length; i += 1) {
          activeVeh += controllerList[i].vehicles.length;
        }
        const vehCalls = Math.max(0, calls - idleBaseCalls);
        const vehTris = Math.max(0, triangles - idleBaseTris);

        debugHud.textContent =
          `FPS: ${currentFps} (${currentFrameMs} ms) | Tier: ${getQualityTier().toUpperCase()} | DPR: ${dpr}\n` +
          `Calls: ${calls} (Veh: +${vehCalls}) | Tris: ${triangles} (Veh: +${vehTris})\n` +
          `Active Veh: ${activeVeh} | Geos: ${geometries} | Tex: ${textures}`;
      }
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);

      if (debugHud && debugHud.parentNode === container) {
        container.removeChild(debugHud);
      }

      controllerList.forEach((lc) => lc.dispose());
      vehicleFactory.disposeAll();
      disposeObject3D(scene);
      disposeEnvTextures();
      disposeAllSharedVehicleResources();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneStateRef.current = null;
    };
  }, []);

  return <div ref={containerRef} className="scene-canvas-host" />;
});

export default HighwayScene;
