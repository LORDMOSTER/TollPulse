import { disposeObject3D } from "../environment/sceneMaterials.js";
import { createVehicleAssembly } from "../vehicleModels.js";
import { Vehicle, VEHICLE_META } from "./Vehicle.js";

const VEHICLE_TYPES = ["CAR", "LCV", "BUS", "TRUCK"];

export class VehicleFactory {
  constructor(scene) {
    this.scene = scene;
    this.pools = {
      CAR: [],
      LCV: [],
      BUS: [],
      TRUCK: [],
    };
    this.plateCounters = {
      CAR: 0,
      LCV: 0,
      BUS: 0,
      TRUCK: 0,
    };

    // Pre-warm 2 pooled vehicles per category so dispatch is hitch-free
    VEHICLE_TYPES.forEach((type) => {
      for (let i = 0; i < 2; i += 1) {
        const vehicle = this._createPooledVehicle(type);
        vehicle.mesh.visible = false;
        this.scene.add(vehicle.mesh);
        this.pools[type].push(vehicle);
      }
    });
  }

  _createPooledVehicle(vehicleType) {
    const type = VEHICLE_META[vehicleType] ? vehicleType : "CAR";
    const plates = VEHICLE_META[type].plates;
    const idx = this.plateCounters[type] % plates.length;
    this.plateCounters[type] += 1;
    const plate = plates[idx];
    const assembly = createVehicleAssembly(type);
    return new Vehicle(type, assembly, plate);
  }

  acquire(vehicleType, x, z, fastagStatus) {
    const type = VEHICLE_META[vehicleType] ? vehicleType : "CAR";
    const pool = this.pools[type];
    let vehicle = pool.pop();
    if (!vehicle) {
      vehicle = this._createPooledVehicle(type);
      this.scene.add(vehicle.mesh);
    }
    vehicle.reset(x, z, fastagStatus);
    return vehicle;
  }

  release(vehicle) {
    if (!vehicle) return;
    vehicle.mesh.visible = false;
    vehicle.mesh.position.set(0, -20, 0);
    const pool = this.pools[vehicle.vehicleType];
    if (pool && pool.length < 8) {
      pool.push(vehicle);
    } else {
      this.scene.remove(vehicle.mesh);
      disposeObject3D(vehicle.mesh);
    }
  }

  disposeAll() {
    Object.values(this.pools).forEach((pool) => {
      pool.forEach((v) => {
        this.scene.remove(v.mesh);
        disposeObject3D(v.mesh);
      });
      pool.length = 0;
    });
  }
}
