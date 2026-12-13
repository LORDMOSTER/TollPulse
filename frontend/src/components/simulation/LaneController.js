const ENTRY_Z = 30;
const STOP_Z = 3.8;
const EXIT_Z = -34;
const SAFE_FOLLOW_GAP = 1.65;
const MAX_LANE_QUEUE = 6;

export class LaneController {
  constructor({
    plazaId,
    laneX,
    vehicleFactory,
    barrierController,
    boothStatus,
    popupPool,
    exhaustPool,
  }) {
    this.plazaId = plazaId;
    this.laneX = laneX;
    this.vehicleFactory = vehicleFactory;
    this.barrier = barrierController;
    this.status = boothStatus;
    this.popupPool = popupPool;
    this.exhaustPool = exhaustPool;
    this.vehicles = [];
  }

  spawn(vehicleType, fastagStatus) {
    if (this.vehicles.length >= MAX_LANE_QUEUE) {
      return;
    }
    let spawnZ = ENTRY_Z;
    if (this.vehicles.length > 0) {
      const tail = this.vehicles[this.vehicles.length - 1];
      const nextHalf =
        vehicleType === "TRUCK"
          ? 2.95
          : vehicleType === "BUS"
            ? 2.65
            : vehicleType === "LCV"
              ? 1.85
              : 1.55;
      spawnZ = Math.max(
        ENTRY_Z,
        tail.mesh.position.z + tail.halfLen + nextHalf + SAFE_FOLLOW_GAP
      );
    }

    const vehicle = this.vehicleFactory.acquire(
      vehicleType,
      this.laneX,
      spawnZ,
      fastagStatus
    );
    this.vehicles.push(vehicle);
  }

  update(dtSec, dtMs, timeSec) {
    this.barrier.update(dtSec);
    this.status.update(dtMs);

    if (this.vehicles.length === 0) {
      this.barrier.close();
      return;
    }

    const maxSpeed = 15.5;
    const lead = this.vehicles[0];

    if (lead.phase === "approaching") {
      this.barrier.close();
      const dist = lead.mesh.position.z - STOP_Z;
      const desiredSpeed = Math.min(maxSpeed, Math.max(3.6, dist * 3.4));
      const isBraking = dist < 10.5 || lead.speed > desiredSpeed + 0.5;
      lead.speed += (desiredSpeed - lead.speed) * Math.min(1, dtSec * 8);
      lead.mesh.position.z -= lead.speed * dtSec;

      if (lead.mesh.position.z <= STOP_Z) {
        lead.mesh.position.z = STOP_Z;
        lead.speed = 0;
        lead.phase = "scanning";
        lead.elapsedMs = 0;
      }

      lead.updateVisuals(dtSec, timeSec, isBraking, false, false);
    } else if (lead.phase === "scanning") {
      if (!lead.scanned) {
        lead.scanned = true;
        this.status.triggerScan(lead.status, lead.plate, lead.fee);
        this.popupPool.spawnFeeTag(this.laneX, 2.85, STOP_Z, lead.fee);
        this.popupPool.spawnStatusBadge(this.laneX, 3.65, STOP_Z, lead.status);
      }

      lead.elapsedMs += dtMs;
      const isHazard = lead.status !== "OK";

      if (lead.status === "OK") {
        this.barrier.open();
        if (lead.elapsedMs >= 340) {
          lead.phase = "exiting";
          if (lead.exhaustOffset && this.exhaustPool) {
            this.exhaustPool.emitBurst(
              this.laneX + lead.exhaustOffset[0],
              lead.exhaustOffset[1],
              lead.mesh.position.z + lead.exhaustOffset[2]
            );
          }
        }
      } else {
        this.barrier.close();
        if (lead.elapsedMs >= 640) {
          this.barrier.open();
          lead.phase = "exiting";
          if (lead.exhaustOffset && this.exhaustPool) {
            this.exhaustPool.emitBurst(
              this.laneX + lead.exhaustOffset[0],
              lead.exhaustOffset[1],
              lead.mesh.position.z + lead.exhaustOffset[2]
            );
          }
        }
      }

      lead.updateVisuals(dtSec, timeSec, true, true, isHazard);
    } else if (lead.phase === "exiting") {
      lead.speed += (maxSpeed - lead.speed) * Math.min(1, dtSec * 6.5);
      lead.mesh.position.z -= lead.speed * dtSec;

      if (lead.mesh.position.z < -2.4) {
        this.barrier.close();
      }

      lead.updateVisuals(
        dtSec,
        timeSec,
        false,
        false,
        lead.status !== "OK" && lead.mesh.position.z > -6
      );

      if (lead.mesh.position.z <= EXIT_Z) {
        this.vehicles.shift();
        this.vehicleFactory.release(lead);
        if (this.vehicles.length === 0) {
          this.barrier.close();
        }
      }
    }

    // Queue trailing vehicles smoothly with safe separation
    for (let i = 1; i < this.vehicles.length; i += 1) {
      const prev = this.vehicles[i - 1];
      const curr = this.vehicles[i];
      const safeGapZ =
        prev.mesh.position.z + prev.halfLen + curr.halfLen + SAFE_FOLLOW_GAP;
      const minZ = Math.max(STOP_Z, safeGapZ);
      const gapRemaining = curr.mesh.position.z - minZ;

      let isBraking = false;
      let isStopped = false;
      if (gapRemaining > 0.02) {
        const desiredSpeed = Math.min(maxSpeed, gapRemaining * 3.4);
        isBraking = curr.speed > desiredSpeed + 0.6 || gapRemaining < 4.5;
        curr.speed += (desiredSpeed - curr.speed) * Math.min(1, dtSec * 7);
        curr.mesh.position.z = Math.max(
          minZ,
          curr.mesh.position.z - curr.speed * dtSec
        );
      } else {
        curr.speed = 0;
        curr.mesh.position.z = minZ;
        isBraking = true;
        isStopped = true;
      }

      curr.updateVisuals(dtSec, timeSec, isBraking, isStopped, false);
    }
  }

  dispose() {
    for (let i = 0; i < this.vehicles.length; i += 1) {
      this.vehicleFactory.release(this.vehicles[i]);
    }
    this.vehicles.length = 0;
    this.status.dispose();
  }
}
