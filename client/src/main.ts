import * as CANNON from "cannon-es";
import * as THREE from "three";
import { VRButton } from "three/addons/webxr/VRButton.js";
import { type PlayerState, type ServerMessage } from "@shafted/shared";
import "./style.css";

const app = document.querySelector<HTMLDivElement>("#app");
const connectionLabel = document.querySelector<HTMLParagraphElement>("#connection");
const enterVrButton = document.querySelector<HTMLButtonElement>("#enter-vr");
if (!app || !connectionLabel || !enterVrButton) throw new Error("The SHAFTED app shell is incomplete.");

const scene = new THREE.Scene();
scene.background = new THREE.Color("#11130f");
scene.fog = new THREE.FogExp2("#11130f", 0.055);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 120);
camera.position.set(0, 1.65, 3);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.prepend(renderer.domElement);
enterVrButton.replaceWith(VRButton.createButton(renderer));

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
  position: new CANNON.Vec3(0, 1.3, 3),
  linearDamping: 0.25,
  fixedRotation: true
});
playerBody.updateMassProperties();
world.addBody(playerBody);

const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
for (let i = 0; i < 15; i += 1) {
  const rock = new THREE.Mesh(rockGeometry, stoneMaterial);
  const angle = (i / 15) * Math.PI * 2;
  rock.position.set(Math.cos(angle) * 6, 1.1 + (i % 3) * 0.25, -2 + Math.sin(angle) * 6);
  rock.scale.set(1.2 + (i % 3) * 0.3, 2 + (i % 2) * 0.8, 1.1);
  rock.castShadow = true;
  rock.receiveShadow = true;
  scene.add(rock);
}

const remotePlayers = new Map<string, THREE.Mesh>();
const remoteMaterial = new THREE.MeshStandardMaterial({ color: "#b8763a", roughness: 0.7 });
const socketProtocol = location.protocol === "https:" ? "wss:" : "ws:";
const socket = new WebSocket(`${socketProtocol}//${location.host}/socket`);
let localId = "";
let currentPlayers: PlayerState[] = [];
socket.addEventListener("open", () => {
  connectionLabel.textContent = "Connected — entering the mine…";
  socket.send(JSON.stringify({ type: "join", displayName: "Miner" }));
});
socket.addEventListener("error", () => {
  connectionLabel.textContent = "Room offline — local testing is available.";
});
socket.addEventListener("close", () => {
  connectionLabel.textContent = "Disconnected from the mine — reload to reconnect.";
});
socket.addEventListener("message", (event: MessageEvent<string>) => {
  const message = JSON.parse(event.data) as ServerMessage;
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
    if (remote) scene.remove(remote);
    remotePlayers.delete(message.id);
  }
});

function syncRemotePlayers(): void {
  for (const player of currentPlayers) {
    if (player.id === localId) continue;
    let mesh = remotePlayers.get(player.id);
    if (!mesh) {
      mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.65, 3, 6), remoteMaterial);
      mesh.castShadow = true;
      scene.add(mesh);
      remotePlayers.set(player.id, mesh);
    }
    mesh.position.set(player.position.x, player.position.y, player.position.z);
    mesh.rotation.y = player.yaw;
  }
}

let previousTime = 0;
let sendAccumulator = 0;
renderer.setAnimationLoop((time) => {
  const delta = previousTime === 0 ? 1 / 60 : Math.min((time - previousTime) / 1000, 0.05);
  previousTime = time;
  world.step(1 / 60, delta, 3);
  syncRemotePlayers();
  sendAccumulator += delta;
  if (sendAccumulator >= 1 / 20 && socket.readyState === WebSocket.OPEN && localId) {
    sendAccumulator = 0;
    socket.send(JSON.stringify({
      type: "input",
      position: { x: playerBody.position.x, y: playerBody.position.y, z: playerBody.position.z },
      yaw: camera.rotation.y,
      jawOpen: 0
    }));
  }
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
