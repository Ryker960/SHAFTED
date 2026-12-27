import * as THREE from "three";
import type { PlayerAvatar } from "./PlayerAvatarBuilder";

const FUR_COLORS = [
  "#51493d", "#817051", "#536a62", "#78544d",
  "#68617e", "#9b8054", "#d8d0bd", "#292b31",
  "#a94e42", "#477d72", "#c28b42", "#76528c",
  "#3f6694", "#b66d91", "#6b8b45", "#e0e0dc"
];

export interface WardrobeController {
  update(delta: number, elapsed: number): void;
  dispose(): void;
}

export function createWardrobe(app: HTMLElement, avatar: PlayerAvatar, scene: THREE.Scene, playerSpace: THREE.Object3D): WardrobeController {
  const panel = document.createElement("section");
  panel.className = "wardrobe";
  panel.innerHTML = `
    <header><strong>THE GEAR ROOM</strong><button type="button" data-close aria-label="Close wardrobe">×</button></header>
    <p class="wardrobe-subtitle">Customize your miner</p>
    <div class="wardrobe-section"><span>FUR COLORS</span><div class="fur-grid"></div></div>
    <div class="wardrobe-section"><span>RGB FUR MIXER</span>
      <label>Red <input data-r type="range" min="0" max="255" value="81"></label>
      <label>Green <input data-g type="range" min="0" max="255" value="73"></label>
      <label>Blue <input data-b type="range" min="0" max="255" value="61"></label>
    </div>
    <div class="wardrobe-section"><span>HEAD GEAR</span><div class="gear-row">
      <button data-gear="cap">Miner cap</button><button data-gear="crown">Ore crown</button><button data-gear="none">Clear</button>
    </div></div>
    <div class="wardrobe-section"><span>CHEST BADGES</span><div class="gear-row">
      <button data-badge="star">Star</button><button data-badge="gem">Gem</button><button data-badge="none">Clear</button>
    </div></div>
    <div class="wardrobe-section"><span>COMPANION</span><div class="gear-row">
      <button data-pet="mole">Mole</button><button data-pet="orb">Glow orb</button><button data-pet="none">None</button><button data-pet-mode="perch">Perch</button><button data-pet-mode="follow">Follow</button><button data-pat>Pat</button><button data-pet-mode="perch">Perch</button><button data-pet-mode="follow">Follow</button><button data-pat>Pat</button>
    </div></div>
    <p class="wardrobe-note">Your choices apply to your current avatar.</p>`;
  app.append(panel);

  const colorTargets: THREE.Mesh[] = [];
  avatar.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.some((material) => "color" in material && material.color instanceof THREE.Color && material.color.getHexString() === "51493d")) {
      colorTargets.push(object);
    }
  });
  const furMaterials = colorTargets.map((mesh) => mesh.material);
  const applyColor = (color: THREE.ColorRepresentation) => {
    for (const material of furMaterials) {
      const mats = Array.isArray(material) ? material : [material];
      for (const mat of mats) {
        if ("color" in mat && mat.color instanceof THREE.Color) mat.color.set(color);
      }
    }
    for (const mesh of colorTargets) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) if ("color" in mat && mat.color instanceof THREE.Color) mat.color.set(color);
    }
  };

  const grid = panel.querySelector<HTMLDivElement>(".fur-grid")!;
  FUR_COLORS.forEach((color, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fur-swatch";
    button.style.background = color;
    button.title = `Fur color ${index + 1}`;
    button.setAttribute("aria-label", `Fur color ${index + 1}`);
    button.addEventListener("click", () => {
      applyColor(color);
      const rgb = new THREE.Color(color);
      setSlider("r", Math.round(rgb.r * 255));
      setSlider("g", Math.round(rgb.g * 255));
      setSlider("b", Math.round(rgb.b * 255));
    });
    grid.append(button);
  });

  const setSlider = (key: "r" | "g" | "b", value: number) => {
    const input = panel.querySelector<HTMLInputElement>(`[data-${key}]`);
    if (input) input.value = String(value);
  };
  const readRgb = () => {
    const channel = (key: string) => Number(panel.querySelector<HTMLInputElement>(`[data-${key}]`)?.value ?? 0) / 255;
    applyColor(new THREE.Color(channel("r"), channel("g"), channel("b")));
  };
  for (const key of ["r", "g", "b"]) panel.querySelector<HTMLInputElement>(`[data-${key}]`)?.addEventListener("input", readRgb);

  let headItem: THREE.Object3D | null = null;
  let badgeItem: THREE.Object3D | null = null;\n  let faceItem: THREE.Object3D | null = null;\n  let backItem: THREE.Object3D | null = null;
  let pet: THREE.Group | null = null;
  let petPerched = false;
  let patPulse = 0;
  const clearItem = (item: THREE.Object3D | null) => {
    if (item?.parent) item.parent.remove(item);
  };
  const makeGear = (kind: string): THREE.Object3D | null => {
    if (kind === "none") return null;
    const group = new THREE.Group();
    if (kind === "cap") {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.13, 10), new THREE.MeshStandardMaterial({ color: "#b88a42", roughness: 0.85 }));
      crown.position.y = 0.03;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.035, 12), new THREE.MeshStandardMaterial({ color: "#76502b" }));
      brim.position.y = -0.04;
      group.add(crown, brim);
    } else if (kind === "crown") {
      const material = new THREE.MeshStandardMaterial({ color: "#e2b84d", metalness: 0.55, roughness: 0.35 });
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 6, 12), material);
      band.rotation.x = Math.PI / 2;
      group.add(band);
      for (let i = 0; i < 5; i++) {
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 5), material);
        const angle = (i / 5) * Math.PI * 2;
        point.position.set(Math.cos(angle) * 0.17, 0.09, Math.sin(angle) * 0.17);
        group.add(point);
      }
    } else if (kind === "glasses") {\n      const frame = new THREE.MeshStandardMaterial({ color: "#27231d", metalness: 0.35, roughness: 0.35 });\n      const lens = new THREE.MeshStandardMaterial({ color: "#79b8c2", transparent: true, opacity: 0.45, metalness: 0.2, roughness: 0.2 });\n      for (const side of [-1, 1]) {\n        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 12), frame);\n        ring.position.set(side * 0.095, 0, 0);\n        group.add(ring);\n        const glass = new THREE.Mesh(new THREE.CircleGeometry(0.066, 12), lens);\n        glass.position.set(side * 0.095, 0, -0.008);\n        group.add(glass);\n      }\n      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.018), frame);\n      group.add(bridge);\n    } else if (kind === "plush") {\n      const fur = new THREE.MeshStandardMaterial({ color: "#bd8b62", roughness: 0.95 });\n      const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 7), fur);\n      body.scale.set(0.85, 1.1, 0.55);\n      group.add(body);\n      for (const side of [-1, 1]) {\n        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), fur);\n        ear.position.set(side * 0.09, 0.12, 0);\n        group.add(ear);\n      }\n    } else if (kind === "star" || kind === "gem") {
      const material = new THREE.MeshStandardMaterial({ color: kind === "star" ? "#e8bd55" : "#55b8c8", metalness: 0.3, roughness: 0.35 });
      const shape = new THREE.Mesh(kind === "star" ? new THREE.OctahedronGeometry(0.12) : new THREE.DodecahedronGeometry(0.12), material);
      group.add(shape);
    }
    return group;
  };

  panel.querySelectorAll<HTMLButtonElement>("[data-gear]").forEach((button) => button.addEventListener("click", () => {
    clearItem(headItem);
    headItem = makeGear(button.dataset.gear ?? "none");
    if (headItem) avatar.sockets.HeadHatSocket.add(headItem);
  }));
  panel.querySelectorAll<HTMLButtonElement>("[data-face]").forEach((button) => button.addEventListener("click", () => {\n    clearItem(faceItem);\n    faceItem = makeGear(button.dataset.face ?? "none");\n    if (faceItem) avatar.sockets.FaceSocket.add(faceItem);\n  }));\n  panel.querySelectorAll<HTMLButtonElement>("[data-back]").forEach((button) => button.addEventListener("click", () => {\n    clearItem(backItem);\n    backItem = makeGear(button.dataset.back ?? "none");\n    if (backItem) avatar.sockets.BackPackSocket.add(backItem);\n  }));\n  panel.querySelectorAll<HTMLButtonElement>("[data-badge]").forEach((button) => button.addEventListener("click", () => {
    clearItem(badgeItem);
    badgeItem = makeGear(button.dataset.badge ?? "none");
    if (badgeItem) avatar.sockets.ChestBadgeSocket.add(badgeItem);
  }));
  panel.querySelectorAll<HTMLButtonElement>("[data-pet]").forEach((button) => button.addEventListener("click", () => {
    if (pet) pet.parent?.remove(pet);
    pet = null;
    const kind = button.dataset.pet;
    if (kind === "none") return;
    pet = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: kind === "mole" ? "#80634a" : "#79d9e8", emissive: kind === "orb" ? "#277b91" : "#000000", emissiveIntensity: 1.4 });
    const body = new THREE.Mesh(kind === "mole" ? new THREE.SphereGeometry(0.16, 10, 8) : new THREE.IcosahedronGeometry(0.13, 1), bodyMaterial);
    body.scale.set(1.15, 0.85, 1);
    pet.add(body);
    if (kind === "mole") {
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshStandardMaterial({ color: "#d58c87" }));
      nose.position.set(0, 0, -0.14);
      pet.add(nose);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), bodyMaterial);
        ear.position.set(side * 0.13, 0.09, 0);
        pet.add(ear);
      }
    }
    scene.add(pet);
    petPerched = false;
  }));
  panel.querySelector<HTMLButtonElement>('[data-pet-mode="perch"]')?.addEventListener("click", () => {
    if (!pet) return;
    petPerched = true;
    pet.parent?.remove(pet);
    avatar.sockets.LeftForearmPerchSocket.add(pet);
    pet.position.set(0, 0.16, 0);
  });
  panel.querySelector<HTMLButtonElement>('[data-pet-mode="follow"]')?.addEventListener("click", () => {
    if (!pet) return;
    petPerched = false;
    pet.parent?.remove(pet);
    scene.add(pet);
  });
  panel.querySelector<HTMLButtonElement>("[data-pat]")?.addEventListener("click", () => {
    if (pet) patPulse = 0.45;
  });

  const toggle = document.createElement("button");
  toggle.className = "wardrobe-toggle";
  toggle.type = "button";
  toggle.textContent = "GEAR";
  toggle.addEventListener("click", () => panel.classList.toggle("open"));
  app.append(toggle);
  panel.querySelector("[data-close]")?.addEventListener("click", () => panel.classList.remove("open"));

  const mirror = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.5),
    new THREE.MeshStandardMaterial({ color: "#71818a", metalness: 0.65, roughness: 0.18, side: THREE.DoubleSide })
  );
  mirror.name = "LobbyMirror";
  mirror.position.set(0, 1.35, -3.8);
  scene.add(mirror);
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.25, 2.65, 0.09), new THREE.MeshStandardMaterial({ color: "#b28a48", metalness: 0.5, roughness: 0.5 }));
  mirrorFrame.position.set(0, 1.35, -3.87);
  scene.add(mirrorFrame);

  return {
    update(delta, elapsed) {
      if (!pet || petPerched) return;
      if (patPulse > 0) {
        patPulse = Math.max(0, patPulse - delta);
        pet.scale.setScalar(1 + Math.sin((0.45 - patPulse) * 18) * 0.12);
      } else {
        pet.scale.setScalar(1);
      }
      const playerPosition = playerSpace.getWorldPosition(new THREE.Vector3());
      pet.position.set(
        playerPosition.x + Math.sin(elapsed * 2.1) * 0.32 + 0.55,
        0.82 + Math.sin(elapsed * 3.2) * 0.08,
        playerPosition.z + 0.42 + Math.cos(elapsed * 2.1) * 0.22
      );
      pet.rotation.y = Math.sin(elapsed * 2.1) * 0.35;
    },
    dispose() {
      panel.remove();
      toggle.remove();
      scene.remove(mirror, mirrorFrame);
      if (pet) { pet.parent?.remove(pet); scene.remove(pet); }
    }
  };
}
