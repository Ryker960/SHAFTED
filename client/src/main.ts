import * as CANNON from "cannon-es";
import * as THREE from "three";
import { VRButton } from "three/addons/webxr/VRButton.js";
import { type PlayerState, type ServerMessage } from "@shafted/shared";
import { ArmLocomotion } from "./player/ArmLocomotion";
import { DesktopControls } from "./player/DesktopControls";
import { buildPlayerAvatar, type PlayerAvatar } from "./player/PlayerAvatarBuilder";
import { SpatialAudio } from "./player/SpatialAudio";
import { createWardrobe } from "./player/Wardrobe";
import { createGameSystems } from "./player/GameSystems";
import "./style.css";

const app = document.querySelector<HTMLDivElement>("#app");
const connectionLabel = document.querySelector<HTMLParagraphElement>("#connection");
const enterVrButton = document.querySelector<HTMLButtonElement>("#enter-vr");
const microphoneButton = document.querySelector<HTMLButtonElement>("#enable-mic");
if (!app || !connectionLabel || !enterVrButton) throw new Error("The SHAFTED app shell is incomplete.");

const scene = new THREE.Scene();
scene.background = new THREE.Color("#11130f");
scene.fog = new THREE.FogExp2("#11130f", 0.055);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 120);
camera.position.set(0, 1.65, 0);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.prepend(renderer.domElement);
const vrButton = VRButton.createButton(renderer);
if (navigator.xr) {
  void navigator.xr.isSessionSupported("immersive-vr").then((supported) => {
    if (supported) enterVrButton.replaceWith(vrButton);
    else {
      enterVrButton.textContent = "VR unavailable";
      enterVrButton.disabled = true;
    }
  }).catch((error: unknown) => {
    console.error("Could not check WebXR support.", error);
    enterVrButton.textContent = "VR unavailable";
    enterVrButton.disabled = true;
  });
} else {
  enterVrButton.textContent = "VR unavailable";
  enterVrButton.disabled = true;
}

scene.add(new THREE.HemisphereLight("#a3a28c", "#2c241b", 1.1));
const lantern = new THREE.PointLight("#e9a84d", 36, 18, 2);
lantern.position.set(0, 3, -2);
lantern.castShadow = true;
scene.add(lantern);

const stoneMaterial = new THREE.MeshStandardMaterial({ color: "#49473d", roughness: 1 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), stoneMaterial);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.allowSleep = true;
const groundBody = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);
const playerBody = new CANNON.Body({
  mass: 70,
  shape: new CANNON.Sphere(0.35),
  position: new CANNON.Vec3(0, 0.35, 0),
  linearDamping: 0.25,
  fixedRotation: true
});
playerBody.updateMassProperties();
world.addBody(playerBody);

const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
const climbableSurfaces: THREE.Object3D[] = [ground];
for (let i = 0; i < 15; i += 1) {
  const rock = new THREE.Mesh(rockGeometry, stoneMaterial);
  const side = i % 2 === 0 ? -1 : 1;
  const depth = Math.floor(i / 2);
  rock.position.set(side * (4.8 + (depth % 3) * 0.3), 1.2 + (depth % 3) * 0.25, -2 - depth * 2.8);
  rock.scale.set(1.25 + (depth % 3) * 0.2, 2.4 + (depth % 2) * 0.6, 1.3);
  rock.castShadow = true;
  rock.receiveShadow = true;
  scene.add(rock);
  climbableSurfaces.push(rock);
}

const playerSpace = new THREE.Group();
playerSpace.name = "LocalPlayerSpace";
scene.add(playerSpace);
playerSpace.add(camera);
const localAvatar = buildPlayerAvatar({ localView: true });
playerSpace.add(localAvatar.root);
const wardrobe = createWardrobe(app, localAvatar, scene, playerSpace);
const gameSystems = createGameSystems(app, scene, world);
const leftController = renderer.xr.getController(0);
const rightController = renderer.xr.getController(1);
playerSpace.add(leftController, rightController);
for (const controller of [leftController, rightController]) {
  controller.addEventListener("connected", (event) => {
    const input = (event as unknown as { data: XRInputSource }).data;
    controller.userData.handedness = input.handedness;
    controller.userData.gamepad = input.gamepad;
  });
  controller.addEventListener("disconnected", () => {
    delete controller.userData.handedness;
    delete controller.userData.gamepad;
  });
}
const armLocomotion = new ArmLocomotion(playerBody, climbableSurfaces);
const desktopControls = new DesktopControls(renderer.domElement, playerBody, camera, playerSpace);
const spatialAudio = new SpatialAudio();

const remotePlayers = new Map<string, PlayerAvatar>();
const avatarColors = ["#817051", "#536a62", "#78544d", "#68617e", "#9b8054"];
function colorForId(id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return avatarColors[Math.abs(hash) % avatarColors.length]!;
}

const socketProtocol = location.protocol === "https:" ? "wss:" : "ws:";
const socket = new WebSocket(`${socketProtocol}//${location.host}/socket`);
let localId = "";
let currentPlayers: PlayerState[] = [];
socket.addEventListener("open", () => {
  connectionLabel.textContent = "Connected — the mine is open.";
  socket.send(JSON.stringify({ type: "join", displayName: "Miner" }));
});
socket.addEventListener("error", () => {
  connectionLabel.textContent = "Room offline — local testing is available.";
});
socket.addEventListener("close", () => {
  connectionLabel.textContent = "Disconnected from the mine — reload to reconnect.";
});
socket.addEventListener("message", (event: MessageEvent<string>) => {
  let message: ServerMessage;
  try {
    message = JSON.parse(event.data) as ServerMessage;
  } catch (error) {
    console.error("Could not decode a room update.", error);
    return;
  }
  if (message.type === "welcome") {
    localId = message.id;
    currentPlayers = message.players;
  } else if (message.type === "snapshot") {
    currentPlayers = message.players;
  } else if (message.type === "playerJoined") {
    currentPlayers = [...currentPlayers.filter(({ id }) => id !== message.player.id), message.player];
  } else if (message.type === "playerLeft") {
    currentPlayers = currentPlayers.filter(({ id }) => id !== message.id);
    const remote = remotePlayers.get(message.id);
    if (remote) scene.remove(remote.root);
    remotePlayers.delete(message.id);
  } else if (message.type === "error") {
    connectionLabel.textContent = message.message;
  }
});

function syncRemotePlayers(): void {
  for (const player of currentPlayers) {
    if (player.id === localId) continue;
    let avatar = remotePlayers.get(player.id);
    if (!avatar) {
      avatar = buildPlayerAvatar({ color: colorForId(player.id) });
      scene.add(avatar.root);
      remotePlayers.set(player.id, avatar);
    }
    avatar.root.position.set(player.position.x, player.position.y - 0.35, player.position.z);
    avatar.root.rotation.y = player.yaw;
    avatar.setMicVolume(player.jawOpen);
    avatar.updateArm("left", new THREE.Vector3(-0.65, 1.1, -0.25));
    avatar.updateArm("right", new THREE.Vector3(0.65, 1.1, -0.25));
  }
}

if (microphoneButton) {
  let microphoneReady = false;
  microphoneButton.addEventListener("click", async () => {
    try {
      if (!microphoneReady) {
        microphoneButton.disabled = true;
        await spatialAudio.enableMicrophone(camera);
        microphoneReady = true;
        microphoneButton.disabled = false;
        microphoneButton.textContent = "Mute mic";
      } else {
        const muted = !spatialAudio.isMicrophoneMuted();
        spatialAudio.setMicrophoneMuted(muted);
        microphoneButton.textContent = muted ? "Unmute mic" : "Mute mic";
      }
    } catch (error) {
      microphoneButton.disabled = false;
      connectionLabel.textContent = error instanceof Error ? error.message : "Microphone access failed.";
    }
  });
}

let previousTime = 0;
let sendAccumulator = 0;
renderer.setAnimationLoop((time) => {
  const delta = previousTime === 0 ? 1 / 60 : Math.min((time - previousTime) / 1000, 0.05);
  previousTime = time;
  world.step(1 / 60, delta, 3);
  playerSpace.position.set(playerBody.position.x, 0, playerBody.position.z);
  localAvatar.root.rotation.y = camera.rotation.y;
  wardrobe.update(delta, time / 1000);
  gameSystems.update(delta, time / 1000, new THREE.Vector3(playerBody.position.x, playerBody.position.y, playerBody.position.z));

  if (!renderer.xr.isPresenting) desktopControls.update(delta);
  const handControllers = [leftController, rightController].flatMap((object) => {
    const hand = object.userData.handedness;
    if (hand !== "left" && hand !== "right") return [];
    return [{
      hand,
      object,
      gamepad: object.userData.gamepad as Gamepad | undefined
    }];
  });
  if (renderer.xr.isPresenting) {
    armLocomotion.update(delta, handControllers);
    for (const hand of handControllers) {
      const target = hand.object.getWorldPosition(new THREE.Vector3());
      localAvatar.root.worldToLocal(target);
      localAvatar.updateArm(hand.hand, target);
    }
    if (!handControllers.some(({ hand }) => hand === "left")) {
      localAvatar.updateArm("left", new THREE.Vector3(-0.62, 1.02, -0.28));
    }
    if (!handControllers.some(({ hand }) => hand === "right")) {
      localAvatar.updateArm("right", new THREE.Vector3(0.62, 1.02, -0.28));
    }
  } else {
    localAvatar.updateArm("left", new THREE.Vector3(-0.62, 1.02, -0.28));
    localAvatar.updateArm("right", new THREE.Vector3(0.62, 1.02, -0.28));
  }

  const jawOpen = spatialAudio.getMicVolume();
  localAvatar.setMicVolume(jawOpen);
  spatialAudio.updateListener(camera);
  syncRemotePlayers();
  sendAccumulator += delta;
  if (sendAccumulator >= 1 / 20 && socket.readyState === WebSocket.OPEN && localId) {
    sendAccumulator = 0;
    socket.send(JSON.stringify({
      type: "input",
      position: { x: playerBody.position.x, y: playerBody.position.y, z: playerBody.position.z },
      yaw: camera.rotation.y,
      jawOpen
    }));
  }
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener("beforeunload", () => {
  socket.close();
  desktopControls.dispose();
  spatialAudio.dispose();
  wardrobe.dispose();
  gameSystems.dispose();
});
