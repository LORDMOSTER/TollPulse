import { useEffect, useRef, useState } from "react";

function EmptyTelemetryIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 12H7L10 5L14 19L17 12H21"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="5.5"
        y="5.5"
        width="8"
        height="8"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M10.5 5.5V3.5C10.5 2.95 10.05 2.5 9.5 2.5H3.5C2.95 2.5 2.5 2.95 2.5 3.5V9.5C2.5 10.05 2.95 10.5 3.5 10.5H5.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 8.5L6.5 11.5L12.5 4.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function formatUtcTime(isoString) {
  if (!isoString) return "--:--:--";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toISOString().slice(11, 19) + "Z";
}

export default function TelemetryFeed({ entries, onCopyEntry }) {
  const listRef = useRef(null);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    if (listRef.current && entries.length > 0) {
      listRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [entries]);

  const handleCopy = async (entry) => {
    const payloadText = JSON.stringify(
      {
        txn_id: entry.txn_id,
        plaza_id: entry.plaza_id,
        topic: entry.topic || "toll_events",
        partition: entry.partition,
        offset: entry.offset,
        vehicle_type: entry.vehicle_type,
        toll_fee: entry.toll_fee,
        status: entry.status,
        timestamp: entry.timestamp,
      },
      null,
      2
    );
    try {
      await navigator.clipboard.writeText(payloadText);
      setCopiedId(entry.txn_id);
      if (onCopyEntry) onCopyEntry(entry.txn_id);
      setTimeout(() => {
        setCopiedId((curr) => (curr === entry.txn_id ? null : curr));
      }, 1800);
    } catch {
      // Clipboard unavailable in insecure context
    }
  };

  return (
    <section className="telemetry-section" aria-label="Live Kafka Telemetry">
      <div className="section-header">
        <h2 className="section-title">Live Kafka Telemetry</h2>
        <span className="telemetry-count">Latest {entries.length} / 20</span>
      </div>

      <div
        ref={listRef}
        className="telemetry-list"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {entries.length === 0 ? (
          <div className="telemetry-empty">
            <div className="telemetry-empty-icon">
              <EmptyTelemetryIcon />
            </div>
            <div className="telemetry-empty-title">No Kafka Events Yet</div>
            <div className="telemetry-empty-sub">
              Dispatch a vehicle or start Auto-Run to stream partition &amp;
              offset acknowledgements.
            </div>
          </div>
        ) : (
          entries.map((entry) => {
            const badgeClass = entry.status.toLowerCase();
            const isDlq = entry.isCorrupt || entry.status === "CORRUPT";
            const isCopied = copiedId === entry.txn_id;

            return (
              <div
                key={`${entry.txn_id}-${entry.partition}-${entry.offset}`}
                className="telemetry-row"
              >
                <div className="telemetry-row-top">
                  <div className="telemetry-txn-group">
                    <span className="telemetry-txn">{entry.txn_id}</span>
                  </div>
                  <div className="telemetry-badges">
                    <span className={`status-badge ${isDlq ? "dlq" : "ack"}`}>
                      {isDlq ? "DLQ" : "ACK"}
                    </span>
                    <span className={`status-badge ${badgeClass}`}>
                      {entry.status}
                    </span>
                    <button
                      type="button"
                      className={`copy-btn ${isCopied ? "copied" : ""}`}
                      onClick={() => handleCopy(entry)}
                      title="Copy event JSON"
                      aria-label={`Copy ${entry.txn_id} JSON`}
                    >
                      {isCopied ? <CheckIcon /> : <CopyIcon />}
                    </button>
                  </div>
                </div>

                <div className="telemetry-row-meta">
                  <span>
                    {entry.plaza_id} • {entry.topic || "toll_events"}
                  </span>
                  <span>
                    P{entry.partition} : Offset {entry.offset}
                  </span>
                </div>

                <div className="telemetry-row-sub">
                  <span>
                    {entry.vehicle_type || "UNKNOWN"}
                    {entry.toll_fee !== undefined
                      ? ` • ₹${entry.toll_fee}`
                      : ""}
                  </span>
                  <span>{formatUtcTime(entry.timestamp)}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
