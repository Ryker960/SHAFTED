import * as CANNON from "cannon-es";
import * as THREE from "three";

const LEVELS = [
  "Fresh Miner", "Tunnel Scout", "Ore Finder", "Cave Runner", "Stone Shaper",
  "Deep Diver", "Crystal Seeker", "Lantern Keeper", "Mine Ranger", "Gem Guard",
  "Cavern Guide", "Rock Breaker", "Echo Hunter", "Vault Explorer", "Ore Master",
  "Abyss Walker", "Crystal Champion", "Deep Guardian", "Mine Legend", "SHAFTED Elite"
];
const XP_PER_LEVEL = 100;
const SAVE_KEY = "shafted-progress-v1";
interface SavedProgress { xp: number; oreNuts: number; streak: number; lastVisit: string; bestTower: number }

const todayKey = () => new Date().toISOString().slice(0, 10);
function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const value = JSON.parse(raw) as Partial<SavedProgress>;
      return {
        xp: Math.max(0, Number(value.xp) || 0),
        oreNuts: Math.max(0, Number(value.oreNuts) || 0),
        streak: Math.max(0, Number(value.streak) || 0),
        lastVisit: typeof value.lastVisit === "string" ? value.lastVisit : "",
        bestTower: Math.max(0, Number(value.bestTower) || 0)
      };
    }
  } catch { /* Recover from invalid local save data. */ }
  return { xp: 0, oreNuts: 0, streak: 0, lastVisit: "", bestTower: 0 };
}

export interface GameSystems {
  update(delta: number, elapsed: number, playerPosition: THREE.Vector3): void;
  dispose(): void;
}

export function createGameSystems(app: HTMLElement, scene: THREE.Scene, world: CANNON.World): GameSystems {
  const progress = loadProgress();
  const today = todayKey();
  if (progress.lastVisit !== today) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    progress.streak = progress.lastVisit === yesterday ? progress.streak + 1 : 1;
    progress.lastVisit = today;
  }
  const save = () => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch { /* Storage may be disabled. */ }
  };
  save();

  const panel = document.createElement("section");
  panel.className = "game-panel";
  panel.innerHTML = `
    <header><b>MINER WATCH</b><button data-close aria-label="Close watch">×</button></header>
    <div class="progress-stats"></div>
    <div class="game-panel-actions">
      <button data-tab="levels">LEVEL LADDER</button>
      <button data-tab="board">STREAK BOARD</button>
      <button data-tab="leaderboard">LEADERBOARD</button>
      <button data-tab="events">HOLIDAY EVENTS</button>
      <button data-tab="settings">COMFORT</button>
      <button data-buy-level>BUY LEVEL · 50</button>
    </div>
    <p class="terminal-hint">Visit the Ore-Nuts terminal to spend currency.</p>
    <div class="game-panel-content"></div>`;
  app.append(panel);
  const watch = document.createElement("button");
  watch.className = "watch-toggle";
  watch.textContent = "WATCH";
  watch.type = "button";
  app.append(watch);
  const stats = panel.querySelector<HTMLDivElement>(".progress-stats")!;
  const content = panel.querySelector<HTMLDivElement>(".game-panel-content")!;
  const hint = panel.querySelector<HTMLParagraphElement>(".terminal-hint")!;
  const currentLevel = () => Math.min(19, Math.floor(progress.xp / XP_PER_LEVEL));
  const renderStats = () => {
    stats.innerHTML = `<strong>Level ${currentLevel() + 1}/20 · ${LEVELS[currentLevel()]}</strong><span>${progress.xp % XP_PER_LEVEL}/${XP_PER_LEVEL} XP</span><span>${progress.oreNuts} Ore-Nuts</span>`;
  };
  const renderTab = (tab: string) => {
    if (tab === "levels") {
      content.innerHTML = "<h3>20-level ladder</h3>" + LEVELS.map((name, index) =>
        `<div class="ladder-row ${index === currentLevel() ? "current" : ""}"><span>${index + 1}. ${name}</span><small>${index * XP_PER_LEVEL} XP</small></div>`
      ).join("");
    } else if (tab === "board") {
      content.innerHTML = `<h3>Daily streak</h3><p class="big-stat">${progress.streak} days</p><p>Best parkour tower: floor ${progress.bestTower}</p><p class="muted">Progress is currently saved on this device.</p>`;
    } else if (tab === "leaderboard") {
      content.innerHTML = `<h3>Mine leaderboard</h3><div class="ladder-row current"><span>1. You · Level ${currentLevel() + 1}</span><small>${progress.xp} XP</small></div><p class="muted">This is a local leaderboard. Online rankings require player accounts and shared profile storage.</p>`;
    } else if (tab === "events") {
      const month = new Date().getMonth();
      const event = month === 11 ? "Winter Mine Festival" : month === 9 ? "Harvest Caverns" : month === 1 ? "Crystal Hearts Week" : "Daily Mine Challenge";
      content.innerHTML = `<h3>${event}</h3><p>Today's calendar event is active. Explore the mine and climb the tower.</p><p class="muted">The event theme changes automatically with the calendar.</p>`;
    } else {
      content.innerHTML = `<h3>Comfort settings</h3><label class="setting-row"><input type="checkbox" data-comfort> Reduce screen shake</label><label class="setting-row"><input type="checkbox" data-motion> Reduce menu motion</label><p class="muted">These options affect your local view only.</p>`;
      const comfort = content.querySelector<HTMLInputElement>("[data-comfort]")!;
      const motion = content.querySelector<HTMLInputElement>("[data-motion]")!;
      comfort.checked = localStorage.getItem("shafted-comfort-shake") === "1";
      motion.checked = localStorage.getItem("shafted-comfort-motion") === "1";
      comfort.addEventListener("change", () => localStorage.setItem("shafted-comfort-shake", comfort.checked ? "1" : "0"));
      motion.addEventListener("change", () => localStorage.setItem("shafted-comfort-motion", motion.checked ? "1" : "0"));
    }
  };
  renderStats();
  renderTab("levels");
  watch.addEventListener("click", () => panel.classList.toggle("open"));
  panel.querySelector("[data-close]")?.addEventListener("click", () => panel.classList.remove("open"));
  panel.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((button) =>
    button.addEventListener("click", () => renderTab(button.dataset.tab ?? "levels"))
  );
  panel.querySelector<HTMLButtonElement>("[data-buy-level]")?.addEventListener("click", () => {
    if (progress.oreNuts < 50 || currentLevel() >= 19) {
      content.innerHTML = "<p>You need 50 Ore-Nuts and an available level.</p>";
      return;
    }
    progress.oreNuts -= 50;
    progress.xp = Math.max(progress.xp, (currentLevel() + 1) * XP_PER_LEVEL);
    save();
    renderStats();
    renderTab("levels");
  });

  const terminal = new THREE.Group();
  terminal.name = "OreNutsTerminal";
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.25, 0.48), new THREE.MeshStandardMaterial({ color: "#33352f", metalness: 0.55, roughness: 0.45 }));
  body.position.y = 0.7;
  terminal.add(body);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42), new THREE.MeshBasicMaterial({ color: "#72c9b1" }));
  screen.position.set(0, 0.88, -0.246);
  terminal.add(screen);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.12), new THREE.MeshBasicMaterial({ color: "#dca747" }));
  label.position.set(0, 1.18, -0.247);
  terminal.add(label);
  terminal.position.set(2.5, 0, -2.2);
  scene.add(terminal);

  const tower = new THREE.Group();
  tower.name = "ParkourTower";
  const towerBodies: CANNON.Body[] = [];
  const stone = new THREE.MeshStandardMaterial({ color: "#625a49", roughness: 0.95 });
  const accent = new THREE.MeshStandardMaterial({ color: "#d6a74f", metalness: 0.35, roughness: 0.5 });
  for (let i = 0; i < 12; i++) {
    const angle = i * 0.78;
    const x = Math.cos(angle) * 2.1;
    const y = 0.4 + i * 1.15;
    const z = Math.sin(angle) * 2.1 - 8;
    const platform = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 2.2), i % 3 === 0 ? accent : stone);
    platform.position.set(x, y, z);
    platform.rotation.y = -angle;
    platform.castShadow = true;
    platform.receiveShadow = true;
    tower.add(platform);
    const platformBody = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(1.1, 0.14, 1.1)), position: new CANNON.Vec3(x, y, z) });
    platformBody.quaternion.setFromEuler(0, -angle, 0);
    world.addBody(platformBody);
    towerBodies.push(platformBody);
  }
  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 0.6, 8), accent);
  towerBase.position.set(0, 0.3, -8);
  tower.add(towerBase);
  scene.add(tower);

  let lastTowerFloor = 0;
  return {
    update(_delta, elapsed, playerPosition) {
      terminal.rotation.y = Math.sin(elapsed * 0.35) * 0.04;
      const nearTerminal = Math.hypot(playerPosition.x - terminal.position.x, playerPosition.z - terminal.position.z) < 2.2;
      hint.classList.toggle("visible", nearTerminal);
      if (nearTerminal) panel.classList.add("open");
      const towerDistance = Math.hypot(playerPosition.x, playerPosition.z + 8);
      if (towerDistance < 3.2 && playerPosition.y > 0.5) {
        const floor = Math.min(12, Math.max(1, Math.floor(playerPosition.y / 1.15) + 1));
        if (floor > lastTowerFloor) {
          lastTowerFloor = floor;
          progress.bestTower = Math.max(progress.bestTower, floor);
          progress.xp += 15;
          progress.oreNuts += 10;
          save();
          renderStats();
        }
      } else if (playerPosition.y < 0.8) {
        lastTowerFloor = 0;
      }
    },
    dispose() {
      panel.remove();
      watch.remove();
      scene.remove(terminal, tower);
      for (const body of towerBodies) world.removeBody(body);
    }
  };
}
