import * as THREE from "three";

export type ArmSide = "left" | "right";

export interface PlayerSockets {
  HeadHatSocket: THREE.Object3D;
  FaceSocket: THREE.Object3D;
  ChestBadgeSocket: THREE.Object3D;
  LeftHandSocket: THREE.Object3D;
  RightHandSocket: THREE.Object3D;
  LeftForearmPerchSocket: THREE.Object3D;
  RightForearmPerchSocket: THREE.Object3D;
  BackPackSocket: THREE.Object3D;
}

export interface PlayerAvatar {
  root: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  sockets: PlayerSockets;
  updateArm(side: ArmSide, target: THREE.Vector3): void;
  setMicVolume(volume: number): void;
}

interface ArmRig {
  side: ArmSide;
  shoulder: THREE.Vector3;
  upperLength: number;
  forearmLength: number;
  upperArm: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  forearm: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  hand: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
}

const cylinderBetweenPoints = (
  mesh: THREE.Mesh,
  start: THREE.Vector3,
  end: THREE.Vector3
): void => {
  const direction = new THREE.Vector3().subVectors(end, start);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  mesh.scale.set(1, direction.length(), 1);
};

const createSocket = (name: keyof PlayerSockets, parent: THREE.Object3D, position: THREE.Vector3): THREE.Object3D => {
  const socket = new THREE.Object3D();
  socket.name = name;
  socket.position.copy(position);
  parent.add(socket);
  return socket;
};

function solveArm(arm: ArmRig, target: THREE.Vector3): THREE.Vector3 {
  const sideSign = arm.side === "left" ? -1 : 1;
  const toTarget = new THREE.Vector3().subVectors(target, arm.shoulder);
  const distance = THREE.MathUtils.clamp(toTarget.length(), 0.025, arm.upperLength + arm.forearmLength - 0.005);
  const direction = toTarget.lengthSq() > 1e-8 ? toTarget.normalize() : new THREE.Vector3(sideSign, 0, 0);
  const along = (arm.upperLength ** 2 - arm.forearmLength ** 2 + distance ** 2) / (2 * distance);
  const height = Math.sqrt(Math.max(0, arm.upperLength ** 2 - along ** 2));
  const pole = new THREE.Vector3(sideSign * 0.4, -0.8, 0.7);
  pole.addScaledVector(direction, -pole.dot(direction)).normalize();
  const elbow = arm.shoulder.clone().addScaledVector(direction, along).addScaledVector(pole, height);
  const clampedTarget = arm.shoulder.clone().addScaledVector(direction, distance);

  cylinderBetweenPoints(arm.upperArm, arm.shoulder, elbow);
  cylinderBetweenPoints(arm.forearm, elbow, clampedTarget);
  arm.hand.position.copy(clampedTarget);
  return elbow;
}

export function buildPlayerAvatar(options: { color?: THREE.ColorRepresentation; localView?: boolean } = {}): PlayerAvatar {
  const root = new THREE.Group();
  root.name = "PlayerAvatar";

  const fur = new THREE.MeshStandardMaterial({ color: options.color ?? "#51493d", roughness: 0.92, flatShading: true });
  const darkFur = new THREE.MeshStandardMaterial({ color: "#292820", roughness: 1, flatShading: true });
  const faceMaterial = new THREE.MeshStandardMaterial({ color: "#b17a5a", roughness: 0.8, flatShading: true });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.48, 3, 7), fur);
  torso.name = "UpperTorso";
  torso.position.y = 1.18;
  torso.scale.set(1.05, 0.92, 0.8);
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Group();
  head.name = "Head";
  head.position.set(0, 1.72, -0.015);
  if (options.localView) head.layers.set(1);
  root.add(head);

  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.29, 1), fur);
  skull.scale.set(1, 1.08, 0.92);
  skull.castShadow = true;
  head.add(skull);

  // Add gorilla facial structure and ear details.
  const earMaterial = new THREE.MeshStandardMaterial({ color: "#443b32", roughness: 0.95, flatShading: true });
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), fur);
    ear.position.set(side * 0.275, -0.005, -0.005);
    ear.scale.set(0.72, 1.05, 0.48);
    head.add(ear);
    const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.038, 7, 5), earMaterial);
    innerEar.position.set(side * 0.294, -0.005, -0.027);
    innerEar.scale.set(0.7, 1, 0.45);
    head.add(innerEar);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), darkFur);
    nostril.position.set(side * 0.045, -0.065, -0.365);
    nostril.scale.set(1, 0.7, 0.55);
    head.add(nostril);
  }
  const chestPatch = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 9, 7),
    new THREE.MeshStandardMaterial({ color: "#777064", roughness: 1, flatShading: true })
  );
  chestPatch.name = "ChestFur";
  chestPatch.position.set(0, 1.17, -0.275);
  chestPatch.scale.set(1.08, 0.78, 0.22);
  chestPatch.castShadow = true;
  root.add(chestPatch);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), faceMaterial);
  muzzle.position.set(0, -0.07, -0.235);
  muzzle.scale.set(1.1, 0.72, 0.8);
  head.add(muzzle);

  const eyeMaterial = new THREE.MeshStandardMaterial({ color: "#161512", roughness: 0.32 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), eyeMaterial);
    eye.position.set(side * 0.105, 0.035, -0.253);
    head.add(eye);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.065), darkFur);
    brow.position.set(side * 0.105, 0.102, -0.245);
    brow.rotation.z = side * -0.12;
    head.add(brow);
  }

  const jaw = new THREE.Group();
  jaw.name = "Jaw";
  jaw.position.set(0, -0.17, -0.19);
  head.add(jaw);
  const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.19), faceMaterial);
  jawMesh.position.set(0, -0.035, -0.01);
  jaw.add(jawMesh);
  if (options.localView) head.traverse((part) => part.layers.set(1));

  const leftUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 1, 7), fur);
  const rightUpper = leftUpper.clone();
  const leftLower = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1, 7), fur);
  const rightLower = leftLower.clone();
  const handGeometry = new THREE.SphereGeometry(0.105, 7, 6);
  const leftHand = new THREE.Mesh(handGeometry, darkFur);
  const rightHand = new THREE.Mesh(handGeometry, darkFur);
  leftUpper.name = "LeftUpperArm";
  rightUpper.name = "RightUpperArm";
  leftLower.name = "LeftForearm";
  rightLower.name = "RightForearm";
  leftHand.name = "LeftHand";
  rightHand.name = "RightHand";
  const arms: Record<ArmSide, ArmRig> = {
    left: {
      side: "left",
      shoulder: new THREE.Vector3(-0.33, 1.38, 0),
      upperLength: 0.48,
      forearmLength: 0.43,
      upperArm: leftUpper,
      forearm: leftLower,
      hand: leftHand
    },
    right: {
      side: "right",
      shoulder: new THREE.Vector3(0.33, 1.38, 0),
      upperLength: 0.48,
      forearmLength: 0.43,
      upperArm: rightUpper,
      forearm: rightLower,
      hand: rightHand
    }
  };
  root.add(leftUpper, leftLower, leftHand, rightUpper, rightLower, rightHand);

  // Three rounded fingers and a thumb on each hand for a clearer gorilla silhouette.
  for (const hand of [leftHand, rightHand]) {
    for (let finger = 0; finger < 3; finger += 1) {
      const digit = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.075, 2, 5), darkFur);
      digit.name = `Finger${finger + 1}`;
      digit.rotation.z = (finger - 1) * 0.18;
      digit.position.set((finger - 1) * 0.052, -0.075, -0.045);
      hand.add(digit);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.027, 0.065, 2, 5), darkFur);
    thumb.name = "Thumb";
    thumb.rotation.z = -0.85;
    thumb.position.set(-0.09, -0.015, -0.015);
    hand.add(thumb);
  }

  const headHatSocket = createSocket("HeadHatSocket", head, new THREE.Vector3(0, 0.28, 0));
  const faceSocket = createSocket("FaceSocket", head, new THREE.Vector3(0, 0, -0.34));
  const chestSocket = createSocket("ChestBadgeSocket", torso, new THREE.Vector3(0, 0.03, -0.3));
  const leftHandSocket = createSocket("LeftHandSocket", leftHand, new THREE.Vector3(0, 0, 0));
  const rightHandSocket = createSocket("RightHandSocket", rightHand, new THREE.Vector3(0, 0, 0));
  const leftPerchSocket = createSocket("LeftForearmPerchSocket", leftLower, new THREE.Vector3(0, 0.1, 0));
  const rightPerchSocket = createSocket("RightForearmPerchSocket", rightLower, new THREE.Vector3(0, 0.1, 0));
  const backpackSocket = createSocket("BackPackSocket", torso, new THREE.Vector3(0, 0.08, 0.29));

  return {
    root,
    head,
    jaw,
    sockets: {
      HeadHatSocket: headHatSocket,
      FaceSocket: faceSocket,
      ChestBadgeSocket: chestSocket,
      LeftHandSocket: leftHandSocket,
      RightHandSocket: rightHandSocket,
      LeftForearmPerchSocket: leftPerchSocket,
      RightForearmPerchSocket: rightPerchSocket,
      BackPackSocket: backpackSocket
    },
    updateArm(side, target) {
      const arm = arms[side];
      const elbow = solveArm(arm, target);
      const forearmSocket = side === "left" ? leftPerchSocket : rightPerchSocket;
      forearmSocket.position.y = 0.1;
      forearmSocket.updateMatrix();
      return elbow;
    },
    setMicVolume(volume) {
      jaw.rotation.x = -THREE.MathUtils.clamp(volume, 0, 1) * 0.62;
    }
  };
}
