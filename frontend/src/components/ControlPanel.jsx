import { useState } from "react";

const PLAZAS = [
  { id: "PLAZA_ERODE", label: "Lane 1 — PLAZA_ERODE" },
  { id: "PLAZA_SALEM", label: "Lane 2 — PLAZA_SALEM" },
  { id: "PLAZA_COIMBATORE", label: "Lane 3 — PLAZA_COIMBATORE" },
];

const VEHICLES = [
  { id: "CAR", label: "CAR (Fee: 100)" },
  { id: "LCV", label: "LCV / Van (Fee: 150)" },
  { id: "BUS", label: "BUS (Fee: 200)" },
  { id: "TRUCK", label: "TRUCK (Fee: 250)" },
];

const STATUSES = [
  { id: "OK", label: "OK" },
  { id: "LOW_BALANCE", label: "LOW_BALANCE" },
  { id: "BLACKLISTED", label: "BLACKLISTED" },
];

const INTERVAL_OPTIONS = [
  { ms: 1000, label: "1s" },
  { ms: 2000, label: "2s" },
  { ms: 3000, label: "3s" },
];

const DENSITY_OPTIONS = [
  { id: "normal", label: "Normal (1 / tick)" },
  { id: "rush", label: "Rush Hour (1–3 / tick)" },
];

const VEHICLE_DOT_COLORS = {
  CAR: "var(--vehicle-car)",
  LCV: "var(--vehicle-lcv)",
  BUS: "var(--vehicle-bus)",
  TRUCK: "var(--vehicle-truck)",
};

const STATUS_DOT_COLORS = {
  OK: "var(--status-ok)",
  LOW_BALANCE: "var(--status-warn)",
  BLACKLISTED: "var(--status-error)",
};

function ChevronDownIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 6L8 10L12 6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DispatchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2.5 8H13.5M13.5 8L9.5 4M13.5 8L9.5 12"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CorruptIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 2.2L14.2 13H1.8L8 2.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8 6.4V9.4M8 11.4H8.01"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4.5 3L12.5 8L4.5 13V3Z"
        fill="currentColor"
      />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export default function ControlPanel({
  mode,
  onModeChange,
  autoRunActive,
  onToggleAutoRun,
  autoIntervalMs,
  onIntervalChange,
  autoDensity,
  onDensityChange,
  onManualDispatch,
  onCorruptDispatch,
  onPlazaChange,
  isSubmitting,
  errorMessage,
}) {
  const [plazaId, setPlazaId] = useState("PLAZA_ERODE");
  const [vehicleType, setVehicleType] = useState("TRUCK");
  const [fastagStatus, setFastagStatus] = useState("OK");

  const handlePlazaSelect = (nextPlaza) => {
    setPlazaId(nextPlaza);
    if (onPlazaChange) {
      onPlazaChange(nextPlaza);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    onManualDispatch({
      plaza_id: plazaId,
      vehicle_type: vehicleType,
      fastag_status: fastagStatus,
    });
  };

  return (
    <section className="control-panel" aria-label="Simulation Controls">
      <div className="section-header">
        <h2 className="section-title">Simulation Controls</h2>
      </div>

      <div className="mode-tabs" role="tablist" aria-label="Dispatch Mode">
        <div
          className={`mode-slider ${mode === "auto" ? "is-auto" : ""}`}
          aria-hidden="true"
        />
        <button
          type="button"
          role="tab"
          aria-selected={mode === "manual"}
          className={`mode-tab ${mode === "manual" ? "active" : ""}`}
          onClick={() => onModeChange("manual")}
        >
          Manual
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "auto"}
          className={`mode-tab ${mode === "auto" ? "active" : ""}`}
          onClick={() => onModeChange("auto")}
        >
          Auto-Run
        </button>
      </div>

      {mode === "manual" ? (
        <form className="form-grid" onSubmit={handleManualSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="plaza-select">
              Toll Plaza
            </label>
            <div className="select-wrapper">
              <span
                className="select-dot"
                style={{ backgroundColor: "var(--accent-primary)" }}
                aria-hidden="true"
              />
              <select
                id="plaza-select"
                className="field-select has-dot"
                value={plazaId}
                onChange={(e) => handlePlazaSelect(e.target.value)}
              >
                {PLAZAS.map((plaza) => (
                  <option key={plaza.id} value={plaza.id}>
                    {plaza.label}
                  </option>
                ))}
              </select>
              <span className="select-chevron">
                <ChevronDownIcon />
              </span>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="vehicle-select">
              Vehicle Type
            </label>
            <div className="select-wrapper">
              <span
                className="select-dot"
                style={{
                  backgroundColor:
                    VEHICLE_DOT_COLORS[vehicleType] ?? "var(--vehicle-car)",
                }}
                aria-hidden="true"
              />
              <select
                id="vehicle-select"
                className="field-select has-dot"
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
              >
                {VEHICLES.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.label}
                  </option>
                ))}
              </select>
              <span className="select-chevron">
                <ChevronDownIcon />
              </span>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="status-select">
              FASTag Status
            </label>
            <div className="select-wrapper">
              <span
                className="select-dot"
                style={{
                  backgroundColor:
                    STATUS_DOT_COLORS[fastagStatus] ?? "var(--status-ok)",
                }}
                aria-hidden="true"
              />
              <select
                id="status-select"
                className="field-select has-dot"
                value={fastagStatus}
                onChange={(e) => setFastagStatus(e.target.value)}
              >
                {STATUSES.map((status) => (
                  <option key={status.id} value={status.id}>
                    {status.label}
                  </option>
                ))}
              </select>
              <span className="select-chevron">
                <ChevronDownIcon />
              </span>
            </div>
          </div>

          <button
            type="submit"
            className="btn-action btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <span className="btn-spinner" aria-hidden="true" />
            ) : (
              <DispatchIcon />
            )}
            <span>{isSubmitting ? "Dispatching..." : "Dispatch Vehicle"}</span>
          </button>
        </form>
      ) : (
        <div className="form-grid">
          <div className="field-group">
            <span className="field-label">Dispatch Interval</span>
            <div className="interval-group">
              {INTERVAL_OPTIONS.map((opt) => (
                <button
                  key={opt.ms}
                  type="button"
                  className={`interval-btn ${autoIntervalMs === opt.ms ? "active" : ""}`}
                  onClick={() => onIntervalChange(opt.ms)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">Traffic Density</span>
            <div
              className="interval-group"
              style={{ gridTemplateColumns: "1fr 1fr" }}
            >
              {DENSITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`interval-btn ${autoDensity === opt.id ? "active" : ""}`}
                  onClick={() => onDensityChange(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <p className="helper-note">
            Generates randomized toll traffic across all 3 booths (~80% OK, 12%
            LOW_BALANCE, 8% BLACKLISTED).
          </p>

          <button
            type="button"
            className={`btn-action ${autoRunActive ? "btn-autorun-stop" : "btn-primary"}`}
            onClick={onToggleAutoRun}
          >
            {autoRunActive ? <StopIcon /> : <PlayIcon />}
            <span>{autoRunActive ? "Stop Auto-Run" : "Start Auto-Run"}</span>
          </button>
        </div>
      )}

      {errorMessage ? (
        <div className="error-banner" role="alert">
          {errorMessage}
        </div>
      ) : null}

      <div className="dlq-divider">
        <button
          type="button"
          className="btn-action btn-danger"
          onClick={onCorruptDispatch}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <span className="btn-spinner" aria-hidden="true" />
          ) : (
            <CorruptIcon />
          )}
          <span>Send Corrupted Slip (DLQ Test)</span>
        </button>
        <p className="helper-note">
          Publishes an invalid payload (negative toll fee, UNKNOWN vehicle) to verify
          dead-letter isolation in bad_events.jsonl.
        </p>
      </div>
    </section>
  );
}
