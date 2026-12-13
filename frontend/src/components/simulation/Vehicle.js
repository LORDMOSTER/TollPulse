export const VEHICLE_META = {
  CAR: {
    fee: 100,
    halfLen: 1.55,
    plates: ["TN 33 AB 4108", "TN 33 CD 2290", "TN 38 EF 8814", "TN 33 TX 1094"],
  },
  LCV: {
    fee: 150,
    halfLen: 1.85,
    plates: ["TN 33 LG 5521", "TN 38 CC 7310", "TN 33 PK 1904", "TN 30 SH 6240"],
  },
  BUS: {
    fee: 200,
    halfLen: 2.65,
    plates: ["TN 33 N 4412", "TN 38 N 9021", "TN 01 N 3180", "TN 33 SL 7745"],
  },
  TRUCK: {
    fee: 250,
    halfLen: 2.95,
    plates: ["TN 33 H 8801", "TN 38 HZ 1203", "TN 30 DP 6490", "TN 33 FH 3952"],
  },
};

export class Vehicle {
  constructor(vehicleType, assembly, plate) {
    const meta = VEHICLE_META[vehicleType] ?? VEHICLE_META.CAR;
    this.vehicleType = vehicleType;
    this.mesh = assembly.root;
    this.suspensionGroup = assembly.suspensionGroup;
    this.wheels = assembly.wheels;
    this.wheelRadius = assembly.wheelRadius;
    this.lights = assembly.lights;
    this.exhaustOffset = assembly.exhaustOffset;
    this.plate = plate;
    this.fee = meta.fee;
    this.halfLen = meta.halfLen;

    this.status = "OK";
    this.phase = "approaching";
    this.elapsedMs = 0;
    this.speed = 14.5;
    this.prevSpeed = 14.5;
    this.pitchAngle = 0;
    this.scanned = false;
  }

  reset(x, z, fastagStatus) {
    this.mesh.position.set(x, 0, z);
    this.mesh.visible = true;
    this.suspensionGroup.rotation.x = 0;
    this.suspensionGroup.position.y = 0;
    this.status = fastagStatus;
    this.phase = "approaching";
    this.elapsedMs = 0;
    this.speed = 14.5;
    this.prevSpeed = 14.5;
    this.pitchAngle = 0;
    this.scanned = false;
    this.lights.updateLights(false, false, 0);
  }

  updateVisuals(dtSec, timeSec, isBraking, isStoppedAtBooth, isHazard) {
    // 1. Wheel rotation driven by exact distance travelled: angle = (speed * dt) / radius
    if (this.speed > 0.02) {
      const deltaAngle = (this.speed * dtSec) / this.wheelRadius;
      for (let i = 0; i < this.wheels.length; i += 1) {
        this.wheels[i].rotation.x -= deltaAngle;
      }
    }

    // 2. Suspension pitch dip on braking, lift on acceleration, and subtle idle vibration
    const accel = dtSec > 0.0001 ? (this.speed - this.prevSpeed) / dtSec : 0;
    this.prevSpeed = this.speed;

    let targetPitch = 0;
    if (isBraking && this.speed > 0.4) {
      targetPitch = 0.028; // nose dips slightly forward while decelerating
    } else if (accel > 1.8) {
      targetPitch = -0.022; // nose lifts slightly on pull-away
    }

    this.pitchAngle += (targetPitch - this.pitchAngle) * Math.min(1, dtSec * 8);
    this.suspensionGroup.rotation.x = this.pitchAngle;

    if (isStoppedAtBooth) {
      this.suspensionGroup.position.y = Math.sin(timeSec * 36) * 0.006;
    } else {
      this.suspensionGroup.position.y = 0;
    }

    // 3. Dynamic brake lights + hazard blinkers (zero allocations)
    this.lights.updateLights(isBraking, isHazard, timeSec);
  }
}
