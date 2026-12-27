import * as CANNON from "cannon-es";
import * as THREE from "three";

interface HandController {
  hand: "left" | "right";
  object: THREE.Object3D;
  gamepad?: Gamepad;
}

interface HapticActuator {
  pulse(value: number, duration: number): Promise<boolean>;
}

type GamepadWithHaptics = Gamepad & { hapticActuators?: HapticActuator[] };

export class ArmLocomotion {
  private readonly previousHands = new Map<"left" | "right", THREE.Vector3>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly bounds = new THREE.Box3();
  private readonly movement = new THREE.Vector3();
  private readonly contactRadius = 0.14;

  constructor(
    private readonly body: CANNON.Body,
    private readonly surfaces: THREE.Object3D[],
    private readonly mass = 70
  ) {}

  update(deltaSeconds: number, controllers: HandController[]): void {
    const delta = Math.max(deltaSeconds, 1 / 240);
    for (const hand of controllers) {
      const position = hand.object.getWorldPosition(new THREE.Vector3());
      const previous = this.previousHands.get(hand.hand);
      this.previousHands.set(hand.hand, position.clone());
      if (!previous) continue;

      this.movement.subVectors(position, previous);
      const distance = this.movement.length();
      if (distance < 0.005) continue;

      const nearSurface = this.isTouchingSurface(position) || this.sweptSurfaceContact(previous, distance);
      if (!nearSurface) continue;

      const velocity = Math.min(distance / delta, 8);
      const impulse = this.movement.clone().normalize().multiplyScalar(-this.mass * velocity * 0.075);
      if (impulse.length() > 150) impulse.setLength(150);
      this.body.applyImpulse(new CANNON.Vec3(impulse.x, impulse.y, impulse.z), this.body.position);
      this.pulse(hand.gamepad);
    }
  }

  reset(): void {
    this.previousHands.clear();
  }

  private isTouchingSurface(position: THREE.Vector3): boolean {
    for (const surface of this.surfaces) {
      this.bounds.setFromObject(surface).expandByScalar(this.contactRadius);
      if (this.bounds.containsPoint(position)) return true;
    }
    return false;
  }

  private sweptSurfaceContact(previous: THREE.Vector3, distance: number): boolean {
    this.raycaster.set(previous, this.movement.clone().normalize());
    this.raycaster.near = 0;
    this.raycaster.far = distance + this.contactRadius;
    return this.raycaster.intersectObjects(this.surfaces, true).length > 0;
  }

  private pulse(gamepad?: Gamepad): void {
    const actuators = (gamepad as GamepadWithHaptics | undefined)?.hapticActuators;
    void actuators?.[0]?.pulse(0.45, 35).catch((error: unknown) => {
      console.debug("Controller haptics unavailable.", error);
    });
  }
}
