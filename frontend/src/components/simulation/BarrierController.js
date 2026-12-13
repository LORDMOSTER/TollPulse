const LIFT_ANGLE_RAD = (75 * Math.PI) / 180;

export class BarrierController {
  constructor(barrierPivot) {
    this.pivot = barrierPivot;
    this.targetAngle = 0;
  }

  open() {
    this.targetAngle = LIFT_ANGLE_RAD;
  }

  close() {
    this.targetAngle = 0;
  }

  update(dtSec) {
    const diff = this.targetAngle - this.pivot.rotation.z;
    if (Math.abs(diff) > 0.001) {
      this.pivot.rotation.z += diff * Math.min(1, dtSec * 12);
    } else {
      this.pivot.rotation.z = this.targetAngle;
    }
  }
}
