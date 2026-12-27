import * as CANNON from "cannon-es";
import * as THREE from "three";

export class DesktopControls {
  private readonly keys = new Set<string>();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly impulse = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private locked = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly body: CANNON.Body,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly playerSpace: THREE.Group
  ) {
    canvas.addEventListener("click", this.requestPointerLock);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    document.addEventListener("mousemove", this.onMouseMove);
    document.addEventListener("keydown", this.onKeyDown);
    document.addEventListener("keyup", this.onKeyUp);
  }

  update(delta: number): void {
    if (!this.locked) return;
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const forwardAxis = Number(this.keys.has("KeyW")) - Number(this.keys.has("KeyS"));
    const strafeAxis = Number(this.keys.has("KeyD")) - Number(this.keys.has("KeyA"));
    this.impulse.copy(this.forward).multiplyScalar(forwardAxis).addScaledVector(this.right, strafeAxis);
    if (this.impulse.lengthSq() > 0) {
      this.impulse.normalize().multiplyScalar(850 * Math.min(delta, 0.05));
      this.body.applyForce(new CANNON.Vec3(this.impulse.x, 0, this.impulse.z), this.body.position);
    }
    this.playerSpace.position.set(this.body.position.x, 0, this.body.position.z);
    this.camera.position.set(0, this.body.position.y + 1.3, 0);
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  dispose(): void {
    this.canvas.removeEventListener("click", this.requestPointerLock);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    document.removeEventListener("mousemove", this.onMouseMove);
    document.removeEventListener("keydown", this.onKeyDown);
    document.removeEventListener("keyup", this.onKeyUp);
  }

  private readonly requestPointerLock = (): void => {
    void this.canvas.requestPointerLock();
  };

  private readonly onPointerLockChange = (): void => {
    this.locked = document.pointerLockElement === this.canvas;
    document.querySelector("#crosshair")?.setAttribute("style", this.locked ? "display:block" : "display:none");
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    if (!this.locked) return;
    this.yaw -= event.movementX * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - event.movementY * 0.0022, -1.45, 1.45);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    this.keys.add(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };
}
