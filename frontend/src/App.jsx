import { useCallback, useEffect, useRef, useState } from "react";
import ControlPanel from "./components/ControlPanel.jsx";
import HighwayScene from "./components/HighwayScene.jsx";
import TelemetryFeed from "./components/TelemetryFeed.jsx";
import {
  checkHealth,
  dispatchCorruptEvent,
  dispatchTollEvent,
} from "./services/api.js";

const PLAZA_IDS = ["PLAZA_ERODE", "PLAZA_SALEM", "PLAZA_COIMBATORE"];
const VEHICLE_TYPES = ["CAR", "LCV", "BUS", "TRUCK"];

function pickRandomStatus() {
  const roll = Math.random();
  if (roll >= 0.92) return "BLACKLISTED";
  if (roll >= 0.8) return "LOW_BALANCE";
  return "OK";
}

function pickRandomVehicle() {
  return VEHICLE_TYPES[Math.floor(Math.random() * VEHICLE_TYPES.length)];
}

function pickRandomTrafficBatch(density) {
  if (density !== "rush") {
    return [
      {
        plaza_id: PLAZA_IDS[Math.floor(Math.random() * PLAZA_IDS.length)],
        vehicle_type: pickRandomVehicle(),
        fastag_status: pickRandomStatus(),
      },
    ];
  }

  // Rush Hour: 1 to 3 simultaneous vehicles across shuffled lanes per tick
  const count = 1 + Math.floor(Math.random() * 3);
  const shuffledPlazas = [...PLAZA_IDS].sort(() => Math.random() - 0.5);
  return shuffledPlazas.slice(0, count).map((plaza_id) => ({
    plaza_id,
    vehicle_type: pickRandomVehicle(),
    fastag_status: pickRandomStatus(),
  }));
}

function BrandLogoIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2.5 13.5L5.5 2.5M10.5 2.5L13.5 13.5M8 4.5V6.5M8 8.5V10.5M8 12.5V13.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function App() {
  const sceneRef = useRef(null);

  const [apiConnected, setApiConnected] = useState(false);
  const [totalDispatched, setTotalDispatched] = useState(0);
  const [displayCount, setDisplayCount] = useState(0);
  const [telemetry, setTelemetry] = useState([]);

  const [mode, setMode] = useState("manual");
  const [selectedPlaza, setSelectedPlaza] = useState("PLAZA_ERODE");
  const [autoRunActive, setAutoRunActive] = useState(false);
  const [autoIntervalMs, setAutoIntervalMs] = useState(2000);
  const [autoDensity, setAutoDensity] = useState("normal");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [toasts, setToasts] = useState([]);

  // Smooth flat tabular count-up animation for Events Dispatched
  const displayCountRef = useRef(0);
  useEffect(() => {
    const startVal = displayCountRef.current;
    const targetVal = totalDispatched;
    if (startVal === targetVal) return undefined;

    const startTime = performance.now();
    const duration = 180;
    let rafId = 0;

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const next = Math.round(startVal + (targetVal - startVal) * progress);
      displayCountRef.current = next;
      setDisplayCount(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [totalDispatched]);

  const pushToast = useCallback((kind, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, kind, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const pollHealth = async () => {
      try {
        const res = await checkHealth();
        if (!cancelled) {
          setApiConnected(res.status === "ok" && Boolean(res.kafka_connected));
        }
      } catch {
        if (!cancelled) {
          setApiConnected(false);
        }
      }
    };

    pollHealth();
    const timer = setInterval(pollHealth, 5000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const recordAck = useCallback((response, isCorrupt = false) => {
    const { event, kafka } = response;
    const entry = {
      txn_id: event.txn_id,
      plaza_id: event.plaza_id,
      topic: kafka.topic,
      partition: kafka.partition,
      offset: kafka.offset,
      vehicle_type: event.vehicle_type,
      toll_fee: event.toll_fee,
      timestamp: event.timestamp,
      status: isCorrupt ? "CORRUPT" : event.fastag_status,
      isCorrupt,
    };
    setTotalDispatched((prev) => prev + 1);
    setTelemetry((prev) => [entry, ...prev].slice(0, 20));
  }, []);

  const handleDispatchEvent = useCallback(
    async (payload, { trackLoading = true } = {}) => {
      if (trackLoading) {
        setIsSubmitting(true);
      }
      setErrorMessage("");

      sceneRef.current?.spawnVehicle(payload);

      try {
        const res = await dispatchTollEvent(payload);
        recordAck(res, false);
        if (trackLoading) {
          pushToast(
            "ok",
            `ACK • ${res.event.plaza_id} • P${res.kafka.partition}:Offset ${res.kafka.offset}`
          );
        }
      } catch (err) {
        setErrorMessage(err.message || "Failed to publish toll event.");
      } finally {
        if (trackLoading) {
          setIsSubmitting(false);
        }
      }
    },
    [recordAck, pushToast]
  );

  const handleCorruptDispatch = useCallback(async () => {
    setIsSubmitting(true);
    setErrorMessage("");
    sceneRef.current?.triggerCorruptSlip();
    try {
      const res = await dispatchCorruptEvent();
      recordAck(res, true);
      pushToast(
        "dlq",
        `DLQ • Isolated ${res.event.txn_id} to bad_events.jsonl`
      );
    } catch (err) {
      setErrorMessage(err.message || "Failed to publish corrupt event.");
    } finally {
      setIsSubmitting(false);
    }
  }, [recordAck, pushToast]);

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
    if (nextMode === "manual") {
      setAutoRunActive(false);
    }
  };

  useEffect(() => {
    if (!autoRunActive || mode !== "auto") {
      return undefined;
    }

    const dispatchTick = () => {
      const batch = pickRandomTrafficBatch(autoDensity);
      batch.forEach((payload) => {
        handleDispatchEvent(payload, { trackLoading: false });
      });
    };

    dispatchTick();
    const intervalId = setInterval(dispatchTick, autoIntervalMs);

    return () => clearInterval(intervalId);
  }, [autoRunActive, mode, autoIntervalMs, autoDensity, handleDispatchEvent]);

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="header-brand">
          <span className="brand-mark" aria-hidden="true">
            <BrandLogoIcon />
          </span>
          <h1 className="header-title">TollPulse</h1>
          <span className="header-divider" aria-hidden="true" />
          <span className="header-subtitle">Real-Time Highway Telemetry</span>
        </div>

        <div className="header-metrics">
          <div className="counter-pill">
            <span>Events Dispatched</span>
            <span className="counter-value">{displayCount}</span>
          </div>

          <div
            className={`health-pill ${apiConnected ? "connected" : "offline"}`}
            title={
              apiConnected
                ? "FastAPI & Kafka broker connected (localhost:8000)"
                : "Backend API or Kafka broker unreachable (localhost:8000)"
            }
            role="status"
          >
            <span className="health-dot" aria-hidden="true" />
            <span>{apiConnected ? "Online" : "Offline"}</span>
          </div>
        </div>
      </header>

      <main className="workspace">
        <div className="scene-column">
          <div className="lane-legend">
            <span className="lane-legend-title">Toll Plazas</span>
            <div className="lane-legend-items">
              <div
                className={`lane-legend-item ${
                  selectedPlaza === "PLAZA_ERODE" ? "is-active" : ""
                }`}
              >
                <span className="lane-tag">Lane 1</span>
                <span>PLAZA_ERODE</span>
              </div>
              <div
                className={`lane-legend-item ${
                  selectedPlaza === "PLAZA_SALEM" ? "is-active" : ""
                }`}
              >
                <span className="lane-tag">Lane 2</span>
                <span>PLAZA_SALEM</span>
              </div>
              <div
                className={`lane-legend-item ${
                  selectedPlaza === "PLAZA_COIMBATORE" ? "is-active" : ""
                }`}
              >
                <span className="lane-tag">Lane 3</span>
                <span>PLAZA_COIMBATORE</span>
              </div>
            </div>
          </div>

          <HighwayScene ref={sceneRef} />
        </div>

        <aside className="sidebar-column">
          <ControlPanel
            mode={mode}
            onModeChange={handleModeChange}
            autoRunActive={autoRunActive}
            onToggleAutoRun={() => setAutoRunActive((prev) => !prev)}
            autoIntervalMs={autoIntervalMs}
            onIntervalChange={setAutoIntervalMs}
            autoDensity={autoDensity}
            onDensityChange={setAutoDensity}
            onManualDispatch={(payload) =>
              handleDispatchEvent(payload, { trackLoading: true })
            }
            onCorruptDispatch={handleCorruptDispatch}
            onPlazaChange={setSelectedPlaza}
            isSubmitting={isSubmitting}
            errorMessage={errorMessage}
          />
          <TelemetryFeed
            entries={telemetry}
            onCopyEntry={(txnId) =>
              pushToast("ok", `Copied ${txnId} JSON to clipboard`)
            }
          />
        </aside>
      </main>

      {toasts.length > 0 ? (
        <div className="toast-container" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast-item ${toast.kind}`}>
              <span>{toast.message}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
