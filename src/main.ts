import * as THREE from 'three';
import './styles.css';
import { sound } from './game/audio';
import {
  buildPlayerRig,
  spawnAmbientBoats,
  spawnDriveableVehicles,
  spawnRivalNPCs,
  spawnRoadTraffic,
} from './game/entities';
import { formatClock, HudManager, SHOP_CATALOG } from './game/hud';
import { CameraPreset, GameState, ModalType, Projectile, QuestDef } from './game/types';
import { buildKeyLentoWorld, WORLD_POIS } from './game/world';

const isTouchDevice =
  window.matchMedia('(pointer: coarse)').matches ||
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0;

function createInitialQuests(): QuestDef[] {
  return [
    {
      id: 'first_days',
      title: 'FIRST DAYS',
      rewardCash: 60,
      completed: false,
      steps: [
        { id: 'catch_fish', text: 'Catch a fish off the jetty', keyHint: 'E', done: false },
        { id: 'sell_fish', text: 'Sell it at the bait shop', keyHint: 'L', done: false },
      ],
    },
    {
      id: 'island_hustle',
      title: 'ISLAND HUSTLE',
      rewardCash: 150,
      completed: false,
      steps: [
        { id: 'visit_shop', text: 'Enter Mobile Shop', keyHint: 'F', done: false },
        { id: 'shoot_hoop', text: 'Score a deck hoop', keyHint: 'E', done: false },
        { id: 'drive_van', text: 'Drive the Ice Cream Van', keyHint: 'F', done: false },
      ],
    },
    {
      id: 'key_lento_boss',
      title: 'KEY LENTO LEGEND',
      rewardCash: 300,
      completed: false,
      steps: [
        { id: 'buy_blaster', text: 'Buy Arcade Blaster & blast a target', keyHint: 'Space', done: false },
        { id: 'board_boat', text: 'Cruise harbor in Speedboat', keyHint: 'F', done: false },
      ],
    },
  ];
}

function createInitialState(): GameState {
  return {
    day: 1,
    minutesOfDay: 791, // 13:11 (exact Slide 2 timestamp!)
    district: 'Gull Landing',
    cameraPreset: 'closeup',
    cameraZoomOffset: 0,
    activeModal: 'none',
    selectedGpsPoiId: 'pier',
    unreadMessages: 1,
    radioOn: false,
    soundOn: true,
    touchEnabled: isTouchDevice,
    isWasted: false,
    wastedReason: 'A HARD FALL',
    wastedTimestamp: 'DAY 1, 15:00',
    quests: createInitialQuests(),
    activeQuestIndex: 0,
    inventory: [],
    player: {
      x: -18,
      y: 0.56,
      z: 12.2,
      vx: 0,
      vy: 0,
      vz: 0,
      rotY: 0.35,
      onGround: true,
      inWater: false,
      health: 90,
      maxHealth: 100,
      stamina: 94,
      maxStamina: 100,
      hunger: 98,
      maxHunger: 100,
      cash: 180,
      bank: 0,
      level: 1,
      xp: 0,
      wantedLevel: 0,
      wantedTimer: 0,
      hasProRod: false,
      hasSneakers: false,
      hasBlaster: false,
      hasWatch: false,
      vehicleId: null,
      fallStartY: 0.56,
      hoopScore: 0,
      fishCaughtCount: 0,
    },
    fishing: {
      phase: 'idle',
      timer: 0,
      biteWindow: 0,
      reelProgress: 0,
      targetProgress: 4,
      bobberX: 0,
      bobberZ: 0,
      pierId: 'pier',
    },
    delivery: {
      active: false,
      targetPoiId: 'marina_pier',
      targetName: 'Marina Yacht Pier',
      timeLeft: 0,
      reward: 120,
    },
    contextPrompt: null,
  };
}

let state = createInitialState();

// ==========================================================
// THREE.JS SCENE, RENDERER & CAMERA SETUP
// ==========================================================
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 420);

const world = buildKeyLentoWorld(scene);
const playerRig = buildPlayerRig(scene);
const vehicles = spawnDriveableVehicles(scene);
const { cars: trafficCars, curve: trafficCurve } = spawnRoadTraffic(scene, world.roadLoop);
const ambientBoats = spawnAmbientBoats(scene);
const rivals = spawnRivalNPCs(scene);

// Active basketball animation & projectiles
const projectiles: Projectile[] = [];
const basketballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.24, 12, 12),
  new THREE.MeshLambertMaterial({ color: '#e86a24' })
);
basketballMesh.visible = false;
scene.add(basketballMesh);
let ballAnim = { active: false, t: 0, sx: 0, sy: 0, sz: 0 };

// Camera smoothing vector
const camTarget = new THREE.Vector3(state.player.x, state.player.y + 1.2, state.player.z);
const camPos = new THREE.Vector3(state.player.x + 15.5, state.player.y + 17.5, state.player.z + 17);
camera.position.copy(camPos);
camera.lookAt(camTarget);

// ==========================================================
// QUEST PROGRESSION HELPERS
// ==========================================================
function completeQuestStep(stepId: string): void {
  for (let qi = 0; qi < state.quests.length; qi++) {
    const q = state.quests[qi];
    const step = q.steps.find((s) => s.id === stepId);
    if (step && !step.done) {
      step.done = true;
      hud.showToast(`✔ ${step.text}`);
      if (q.steps.every((s) => s.done) && !q.completed) {
        q.completed = true;
        state.player.cash += q.rewardCash;
        state.player.level += 1;
        sound.playCatch();
        hud.showToast(`🏆 ${q.title} Complete! +$${q.rewardCash} · Lv ${state.player.level}`);
        if (state.activeQuestIndex < state.quests.length - 1) {
          state.activeQuestIndex++;
        }
      }
      // Update GPS hint automatically for FIRST DAYS
      if (stepId === 'catch_fish') state.selectedGpsPoiId = 'bait_shop';
      if (stepId === 'sell_fish') state.selectedGpsPoiId = 'mobile_shop';
      break;
    }
  }
}

function triggerWasted(reason: string): void {
  if (state.isWasted) return;
  state.isWasted = true;
  state.activeModal = 'none';
  state.fishing.phase = 'idle';
  playerRig.rod.visible = false;
  playerRig.bobber.visible = false;
  playerRig.line.visible = false;
  state.wastedReason = reason;
  state.wastedTimestamp = `DAY ${state.day}, ${formatClock(state.minutesOfDay)}`;
  sound.playWastedBoom();
}

function respawnFromWasted(): void {
  if (!state.isWasted) return;
  state.isWasted = false;
  state.player.vehicleId = null;
  state.player.x = -18;
  state.player.y = 0.56;
  state.player.z = 12.2;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.vz = 0;
  state.player.health = 90;
  state.player.stamina = 94;
  state.player.hunger = 95;
  state.player.wantedLevel = 0;
  state.player.fallStartY = 0.56;
  hud.showToast('Respawned at Juno Vale');
}

// ==========================================================
// GAMEPLAY ACTIONS (Fishing, Selling, Basketball, Blaster, Vehicles)
// ==========================================================
function startOrAdvanceFishing(pierId: string): void {
  if (state.fishing.phase === 'idle') {
    const fwdX = Math.sin(state.player.rotY);
    const fwdZ = Math.cos(state.player.rotY);
    state.fishing.phase = 'waiting';
    state.fishing.timer = state.player.hasProRod ? 1.4 : 2.3;
    state.fishing.biteWindow = 0;
    state.fishing.reelProgress = 0;
    state.fishing.targetProgress = state.player.hasProRod ? 3 : 4;
    state.fishing.bobberX = state.player.x + fwdX * 5.2;
    state.fishing.bobberZ = state.player.z + fwdZ * 5.2;
    state.fishing.pierId = pierId;
    sound.playCast();
    window.setTimeout(() => sound.playSplash(), 180);
  } else if (state.fishing.phase === 'bite' || state.fishing.phase === 'reeling') {
    state.fishing.phase = 'reeling';
    state.fishing.reelProgress += 1;
    sound.playClick();
    if (state.fishing.reelProgress >= state.fishing.targetProgress) {
      finishCatch();
    }
  }
}

function finishCatch(): void {
  state.fishing.phase = 'idle';
  playerRig.rod.visible = false;
  playerRig.bobber.visible = false;
  playerRig.line.visible = false;
  sound.playCatch();

  const pool = state.player.hasProRod
    ? [
        { id: 'fish_lobster', name: 'Golden Key Lobster', icon: '🦞', value: 85 },
        { id: 'fish_mahi', name: 'Emerald Mahi-Mahi', icon: '🐟', value: 55 },
        { id: 'fish_snapper', name: 'Red Coral Snapper', icon: '🐠', value: 40 },
      ]
    : [
        { id: 'fish_snapper', name: 'Red Coral Snapper', icon: '🐠', value: 40 },
        { id: 'fish_tarpon', name: 'Gull Harbor Tarpon', icon: '🐟', value: 32 },
      ];
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const existing = state.inventory.find((i) => i.id === pick.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.inventory.push({
      id: pick.id,
      name: pick.name,
      icon: pick.icon,
      category: 'fish',
      quantity: 1,
      value: pick.value,
      description: 'Fresh Key Lento catch. Sell at Bait Shop [L]!',
    });
  }
  state.player.fishCaughtCount += 1;
  hud.showToast(`🐟 Caught ${pick.name} ($${pick.value})!`);
  completeQuestStep('catch_fish');
}

function sellFishAtBaitShop(): void {
  const fishItems = state.inventory.filter((i) => i.category === 'fish');
  if (fishItems.length === 0) {
    hud.showToast('No fish to sell yet! Cast off the Pier [E].');
    return;
  }
  let earned = 0;
  for (const f of fishItems) {
    earned += f.quantity * f.value;
  }
  state.inventory = state.inventory.filter((i) => i.category !== 'fish');
  state.player.cash += earned;
  sound.playCash();
  hud.showToast(`💰 Sold catch at Bait Shop for +$${earned}!`);
  completeQuestStep('sell_fish');
}

function shootBasketball(): void {
  if (ballAnim.active) return;
  ballAnim = {
    active: true,
    t: 0,
    sx: state.player.x,
    sy: state.player.y + 1.35,
    sz: state.player.z,
  };
  basketballMesh.visible = true;
  sound.playCast();
}

function fireBlaster(): void {
  if (!state.player.hasBlaster || state.player.vehicleId) return;
  sound.playPew();
  const dirX = Math.sin(state.player.rotY);
  const dirZ = Math.cos(state.player.rotY);
  const bolt = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ff4298' })
  );
  bolt.position.set(state.player.x + dirX * 0.8, state.player.y + 1.15, state.player.z + dirZ * 0.8);
  scene.add(bolt);
  projectiles.push({
    mesh: bolt,
    x: bolt.position.x,
    y: bolt.position.y,
    z: bolt.position.z,
    vx: dirX * 32,
    vy: 0,
    vz: dirZ * 32,
    life: 1.4,
    fromPlayer: true,
  });
}

function toggleVehicle(): void {
  if (state.player.vehicleId) {
    const v = vehicles.find((veh) => veh.id === state.player.vehicleId);
    state.player.vehicleId = null;
    if (v) {
      v.speed = 0;
      if (v.kind === 'boat') {
        // Disembark onto nearest pier/land
        state.player.x = 18.5;
        state.player.z = 27.5;
        state.player.y = world.getSurfaceHeight(state.player.x, state.player.z);
      } else {
        state.player.x = v.x - Math.cos(v.rotY) * 2.2;
        state.player.z = v.z + Math.sin(v.rotY) * 2.2;
        state.player.y = world.getSurfaceHeight(state.player.x, state.player.z);
      }
      state.player.fallStartY = state.player.y;
    }
    hud.showToast('Exited vehicle');
    return;
  }

  // Find closest vehicle within 4.6m
  let closest = null;
  let bestD = 4.6;
  for (const v of vehicles) {
    const d = Math.hypot(v.x - state.player.x, v.z - state.player.z);
    if (d < bestD) {
      bestD = d;
      closest = v;
    }
  }
  if (!closest) return;
  state.player.vehicleId = closest.id;
  sound.playClick();
  hud.showToast(`Driving ${closest.name}`);
  if (closest.id === 'icecream_van') {
    sound.playIceCreamHorn();
    completeQuestStep('drive_van');
  }
  if (closest.id === 'harbor_speedboat') {
    completeQuestStep('board_boat');
  }
}

// ==========================================================
// HUD INSTANCE & ACTIONS
// ==========================================================
const hud = new HudManager({
  onTriggerInteract: () => {
    sound.unlock();
    if (state.isWasted) {
      respawnFromWasted();
      return;
    }
    if (state.fishing.phase !== 'idle') {
      startOrAdvanceFishing(state.fishing.pierId);
      return;
    }
    if (state.contextPrompt) {
      state.contextPrompt.action();
      return;
    }
    if (state.player.vehicleId) {
      toggleVehicle();
    }
  },
  onTriggerSell: () => sellFishAtBaitShop(),
  onOpenModal: (modal: ModalType) => {
    sound.playClick();
    if (modal === 'phone') state.unreadMessages = 0;
    state.activeModal = state.activeModal === modal ? 'none' : modal;
  },
  onCloseModal: () => {
    sound.playClick();
    state.activeModal = 'none';
  },
  onSelectGps: (poiId: string) => {
    sound.playClick();
    state.selectedGpsPoiId = poiId;
    const p = WORLD_POIS.find((x) => x.id === poiId);
    if (p) hud.showToast(`GPS set: ${p.name}`);
  },
  onTeleportPoi: (poiId: string) => {
    const p = WORLD_POIS.find((x) => x.id === poiId);
    if (!p) return;
    state.player.vehicleId = null;
    if (p.id === 'pier') {
      state.player.x = 22.5;
      state.player.z = 14.3;
    } else if (p.id === 'boathouse') {
      state.player.x = 25.5;
      state.player.z = -3.8;
    } else if (p.id === 'speedboat_dock') {
      state.player.x = 17.5;
      state.player.z = 27.2;
    } else {
      state.player.x = p.x;
      state.player.z = p.z + (p.kind === 'workshop' ? 6 : 2.5);
    }
    state.player.y = world.getSurfaceHeight(state.player.x, state.player.z);
    state.player.fallStartY = state.player.y;
    state.activeModal = 'none';
    sound.playClick();
    hud.showToast(`Arrived at ${p.name}`);
  },
  onBuyItem: (itemId: string) => {
    const item = SHOP_CATALOG.find((x) => x.id === itemId);
    if (!item) return;
    if (state.player.cash < item.price) {
      hud.showToast(`Need $${item.price} cash!`);
      return;
    }
    state.player.cash -= item.price;
    sound.playCash();
    if (item.id === 'coconut_snack') {
      state.player.health = Math.min(state.player.maxHealth, state.player.health + 35);
      state.player.hunger = Math.min(state.player.maxHunger, state.player.hunger + 45);
      hud.showToast('🥥 Delicious Coconut Snack! +HP +Hunger');
    } else if (item.id === 'pro_rod') {
      state.player.hasProRod = true;
      hud.showToast('🎣 Equipped Pro Carbon Rod!');
    } else if (item.id === 'turbo_sneakers') {
      state.player.hasSneakers = true;
      hud.showToast('👟 Equipped Turbo Sneakers!');
    } else if (item.id === 'arcade_blaster') {
      state.player.hasBlaster = true;
      rivals.forEach((r) => (r.mesh.visible = true));
      hud.showToast('🔫 Arcade Blaster ready! Press Space / Blast!');
    } else if (item.id === 'golden_watch') {
      state.player.hasWatch = true;
      hud.showToast('⌚ Key Lento Gold Watch equipped!');
    }
  },
  onUseInventory: (itemId: string) => {
    const idx = state.inventory.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    state.inventory[idx].quantity--;
    if (state.inventory[idx].quantity <= 0) state.inventory.splice(idx, 1);
    state.player.health = Math.min(state.player.maxHealth, state.player.health + 25);
    sound.playClick();
  },
  onBankTransfer: (dir, amount) => {
    if (dir === 'deposit') {
      const amt = Math.min(amount, state.player.cash);
      if (amt <= 0) return;
      state.player.cash -= amt;
      state.player.bank += amt;
    } else {
      const amt = Math.min(amount, state.player.bank);
      if (amt <= 0) return;
      state.player.bank -= amt;
      state.player.cash += amt;
    }
    sound.playCash();
  },
  onToggleRadio: () => {
    state.radioOn = !state.radioOn;
    sound.setRadio(state.radioOn);
    hud.showToast(state.radioOn ? '📻 Key Lento FM ON' : '📻 Radio OFF');
  },
  onToggleSound: () => {
    state.soundOn = !state.soundOn;
    sound.setEnabled(state.soundOn);
  },
  onToggleTouch: () => {
    state.touchEnabled = !state.touchEnabled;
  },
  onCycleCamera: () => {
    const order: CameraPreset[] = ['closeup', 'mid', 'wide'];
    const next = order[(order.indexOf(state.cameraPreset) + 1) % order.length];
    state.cameraPreset = next;
    state.cameraZoomOffset = 0;
    hud.showToast(`View: ${next.toUpperCase()}`);
  },
  onSetCameraPreset: (preset: CameraPreset) => {
    state.cameraPreset = preset;
    state.cameraZoomOffset = 0;
    state.activeModal = 'none';
  },
  onStartDelivery: () => {
    state.delivery = {
      active: true,
      targetPoiId: 'marina_pier',
      targetName: 'Marina Yacht Pier',
      timeLeft: 65,
      reward: 120,
    };
    state.selectedGpsPoiId = 'marina_pier';
    state.activeModal = 'none';
    sound.playIceCreamHorn();
    hud.showToast('🍦 Drive Ice Cream Van to Marina Yacht Pier!');
  },
  onCraftBoost: () => {
    if (state.player.cash < 35) {
      hud.showToast('Need $35!');
      return;
    }
    state.player.cash -= 35;
    state.player.health = 100;
    state.player.stamina = 100;
    state.player.hunger = 100;
    sound.playCatch();
    hud.showToast('⚡ Full Tropical Boost crafted!');
  },
  onTriggerWastedDemo: () => {
    triggerWasted('A HARD FALL');
  },
  onRespawnFromWasted: () => respawnFromWasted(),
  onReelTap: () => startOrAdvanceFishing(state.fishing.pierId),
  onResetGame: () => {
    state = createInitialState();
    rivals.forEach((r) => (r.mesh.visible = false));
    hud.showToast('Island reset to Day 1 · 13:11');
  },
});

// ==========================================================
// KEYBOARD & CANVAS PINCH/WHEEL INPUT
// ==========================================================
const keys = new Set<string>();
window.addEventListener('keydown', (e) => {
  sound.unlock();
  const k = e.key.toLowerCase();
  keys.add(k);

  if (state.isWasted) {
    if (k === 'e' || k === 'enter' || k === ' ') respawnFromWasted();
    return;
  }

  if (k === 'm') {
    e.preventDefault();
    state.activeModal = state.activeModal === 'map' ? 'none' : 'map';
  } else if (k === 'tab') {
    e.preventDefault();
    state.activeModal = state.activeModal === 'inventory' ? 'none' : 'inventory';
  } else if (k === 'j') {
    state.activeModal = state.activeModal === 'journal' ? 'none' : 'journal';
  } else if (k === 'i') {
    state.unreadMessages = 0;
    state.activeModal = state.activeModal === 'phone' ? 'none' : 'phone';
  } else if (k === 'escape') {
    state.activeModal = state.activeModal === 'none' ? 'menu' : 'none';
  } else if (k === 'c') {
    const order: CameraPreset[] = ['closeup', 'mid', 'wide'];
    state.cameraPreset = order[(order.indexOf(state.cameraPreset) + 1) % order.length];
    state.cameraZoomOffset = 0;
  } else if (state.activeModal === 'none') {
    if (k === 'e') {
      if (state.fishing.phase !== 'idle') {
        startOrAdvanceFishing(state.fishing.pierId);
      } else if (state.contextPrompt && state.contextPrompt.key === 'E') {
        state.contextPrompt.action();
      }
    } else if (k === 'f') {
      if (state.contextPrompt && state.contextPrompt.key === 'F') {
        state.contextPrompt.action();
      } else if (state.player.vehicleId) {
        toggleVehicle();
      }
    } else if (k === 'l') {
      if (state.contextPrompt && state.contextPrompt.key === 'L') {
        state.contextPrompt.action();
      } else {
        const baitPoi = WORLD_POIS.find((p) => p.id === 'bait_shop')!;
        if (Math.hypot(state.player.x - baitPoi.x, state.player.z - baitPoi.z) < 8) {
          sellFishAtBaitShop();
        }
      }
    } else if (k === ' ') {
      if (state.player.vehicleId === 'icecream_van') {
        sound.playIceCreamHorn();
      } else if (state.player.hasBlaster && !state.player.vehicleId) {
        fireBlaster();
      } else if (state.player.onGround) {
        state.player.vy = 8.4;
        state.player.onGround = false;
        state.player.fallStartY = state.player.y;
      }
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

// Mouse wheel zoom
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    state.cameraZoomOffset = Math.max(-4, Math.min(26, state.cameraZoomOffset + e.deltaY * 0.018));
  },
  { passive: false }
);

// Two-finger pinch zoom on iPhone Safari
let pinchDist0 = 0;
canvas.addEventListener(
  'touchstart',
  (e) => {
    sound.unlock();
    if (e.touches.length === 2) {
      pinchDist0 = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  },
  { passive: true }
);
canvas.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length === 2 && pinchDist0 > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const delta = (pinchDist0 - dist) * 0.06;
      state.cameraZoomOffset = Math.max(-4, Math.min(26, state.cameraZoomOffset + delta));
      pinchDist0 = dist;
    }
  },
  { passive: true }
);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ==========================================================
// MAIN UPDATE & RENDER LOOP
// ==========================================================
let lastTime = performance.now();
let clockTickAccum = 0;
let prevTouchJump = false;

function updateContextPrompt(): void {
  if (state.player.vehicleId) {
    state.contextPrompt = {
      key: 'F',
      title: 'EXIT VEHICLE',
      subtitle: 'Press [F] to exit',
      action: toggleVehicle,
    };
    return;
  }

  // Check nearby driveable vehicle
  for (const v of vehicles) {
    if (Math.hypot(v.x - state.player.x, v.z - state.player.z) < 4.4) {
      state.contextPrompt = {
        key: 'F',
        title: `DRIVE ${v.name.toUpperCase()}`,
        subtitle: 'Press [F] to board',
        action: toggleVehicle,
      };
      return;
    }
  }

  // Check nearby POIs
  const px = state.player.x;
  const pz = state.player.z;

  const shop = WORLD_POIS.find((p) => p.id === 'mobile_shop')!;
  if (Math.hypot(px - shop.x, pz - shop.z) < 6.4) {
    state.contextPrompt = {
      key: 'F',
      title: 'ENTER MOBILE SHOP',
      subtitle: 'Press [F] to continue',
      action: () => {
        sound.playClick();
        state.activeModal = 'shop';
        completeQuestStep('visit_shop');
      },
    };
    return;
  }

  const workshop = WORLD_POIS.find((p) => p.id === 'workshop')!;
  if (Math.hypot(px - workshop.x, pz - workshop.z) < 7.0) {
    state.contextPrompt = {
      key: 'F',
      title: 'ENTER JUNO VALE WORKSHOP',
      subtitle: 'Press [F] to open',
      action: () => {
        sound.playClick();
        state.activeModal = 'workshop';
      },
    };
    return;
  }

  const bait = WORLD_POIS.find((p) => p.id === 'bait_shop')!;
  if (Math.hypot(px - bait.x, pz - bait.z) < 6.2) {
    state.contextPrompt = {
      key: 'L',
      title: 'SELL CATCH AT BAIT SHOP',
      subtitle: 'Press [L] to sell fish',
      action: sellFishAtBaitShop,
    };
    return;
  }

  const pier = WORLD_POIS.find((p) => p.id === 'pier')!;
  const boathouse = WORLD_POIS.find((p) => p.id === 'boathouse')!;
  if (Math.hypot(px - pier.x, pz - pier.z) < 10.5 || Math.hypot(px - boathouse.x, pz - boathouse.z) < 9.5) {
    state.contextPrompt = {
      key: 'E',
      title: 'CAST FISHING LINE',
      subtitle: 'Press [E] to cast',
      action: () => startOrAdvanceFishing('pier'),
    };
    return;
  }

  const hoop = WORLD_POIS.find((p) => p.id === 'hoop')!;
  if (Math.hypot(px - hoop.x, pz - hoop.z) < 5.0 && state.player.y < 1.5) {
    state.contextPrompt = {
      key: 'E',
      title: 'SHOOT BASKETBALL HOOP',
      subtitle: 'Press [E] to shoot (+$15)',
      action: shootBasketball,
    };
    return;
  }

  state.contextPrompt = null;
}

function animate(now: number): void {
  requestAnimationFrame(animate);
  const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
  lastTime = now;
  const elapsed = now * 0.001;

  // Water shader & swaying tropical flora
  world.waterMaterial.uniforms.uTime.value = elapsed;
  world.palmCrowns.forEach((c, idx) => {
    c.rotation.z = Math.sin(elapsed * 1.4 + idx) * 0.045;
  });
  world.seaplaneGroup.position.y = 0.32 + Math.sin(elapsed * 1.8) * 0.08;
  world.yachtGroup.position.y = 0.28 + Math.cos(elapsed * 1.5) * 0.06;

  // Road traffic loop update
  for (const car of trafficCars) {
    car.t = (((car.t + car.speed * dt) % 1) + 1) % 1;
    const pt = trafficCurve.getPointAt(car.t);
    const tangent = trafficCurve.getTangentAt(car.t).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x);
    car.x = pt.x + right.x * car.laneOffset;
    car.z = pt.z + right.z * car.laneOffset;
    car.rotY = Math.atan2(tangent.x, tangent.z);
    car.mesh.position.set(car.x, 0.6, car.z);
    car.mesh.rotation.y = car.rotY;

    // Gentle traffic collision check when player is on foot
    if (!state.isWasted && !state.player.vehicleId && state.player.y < 1.4) {
      if (Math.hypot(car.x - state.player.x, car.z - state.player.z) < 2.2) {
        state.player.health = Math.max(0, state.player.health - 22 * dt * 10);
        sound.playHit();
        state.player.x += right.x * 2.5;
        state.player.z += right.z * 2.5;
        if (state.player.health <= 0) {
          triggerWasted('WIPED OUT');
        }
      }
    }
  }

  // Ambient harbor boats with white foam V-wakes (Slides 3 & 4!)
  for (const boat of ambientBoats) {
    boat.phase += boat.angularSpeed * dt;
    const nx = boat.centerX + Math.cos(boat.phase) * boat.radiusX;
    const nz = boat.centerZ + Math.sin(boat.phase) * boat.radiusZ;
    const dx = nx - boat.x;
    const dz = nz - boat.z;
    if (Math.hypot(dx, dz) > 0.001) {
      boat.rotY = Math.atan2(dx, dz);
    }
    boat.x = nx;
    boat.z = nz;
    boat.mesh.position.set(nx, 0.14 + Math.sin(elapsed * 3 + boat.phase) * 0.05, nz);
    boat.mesh.rotation.y = boat.rotY;
  }

  if (!state.isWasted && state.activeModal === 'none') {
    // Advance in-game clock gently (~1 game minute per 2.2 real seconds)
    clockTickAccum += dt;
    if (clockTickAccum >= 2.2) {
      clockTickAccum -= 2.2;
      state.minutesOfDay += 1;
      if (state.minutesOfDay >= 1440) {
        state.minutesOfDay = 0;
        state.day += 1;
      }
    }

    // Subtle day/evening sunlight warmth shift
    const hour = state.minutesOfDay / 60;
    const dayFactor = Math.max(0.32, Math.sin(((hour - 5) / 14) * Math.PI));
    world.sunLight.intensity = 0.75 + dayFactor * 1.25;

    // Fishing timer update
    if (state.fishing.phase === 'waiting') {
      state.fishing.timer -= dt;
      if (state.fishing.timer <= 0) {
        state.fishing.phase = 'bite';
        state.fishing.biteWindow = 4.2;
        sound.playBite();
      }
    } else if (state.fishing.phase === 'bite') {
      state.fishing.biteWindow -= dt;
      if (state.fishing.biteWindow <= 0) {
        state.fishing.phase = 'idle';
        hud.showToast('Fish got away! Cast again [E].');
      }
    }

    // Delivery timer
    if (state.delivery.active) {
      state.delivery.timeLeft -= dt;
      const target = WORLD_POIS.find((p) => p.id === state.delivery.targetPoiId)!;
      if (Math.hypot(state.player.x - target.x, state.player.z - target.z) < 9.5) {
        state.delivery.active = false;
        state.player.cash += state.delivery.reward;
        sound.playCash();
        hud.showToast(`🍦 Delivery Complete! +$${state.delivery.reward}`);
      } else if (state.delivery.timeLeft <= 0) {
        state.delivery.active = false;
        hud.showToast('Delivery time expired!');
      }
    }

    // Input aggregation (Keyboard + iPhone Touch)
    let ix = hud.touchState.moveX;
    let iy = hud.touchState.moveY;
    if (keys.has('w') || keys.has('arrowup')) iy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) iy += 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
    if (keys.has('d') || keys.has('arrowright')) ix += 1;

    // Touch jump/shoot edge detection
    if (hud.touchState.jumpPressed && !prevTouchJump) {
      if (state.player.vehicleId === 'icecream_van') {
        sound.playIceCreamHorn();
      } else if (state.player.hasBlaster && !state.player.vehicleId) {
        fireBlaster();
      } else if (state.player.onGround && !state.player.vehicleId) {
        state.player.vy = 8.4;
        state.player.onGround = false;
        state.player.fallStartY = state.player.y;
      }
    }
    prevTouchJump = hud.touchState.jumpPressed;

    // Map screen input to isometric camera axes (camera looks from +X, +Z toward origin)
    const len = Math.hypot(ix, iy);
    const normX = len > 1 ? ix / len : ix;
    const normY = len > 1 ? iy / len : iy;
    const worldMoveX = normX * 0.707 + normY * 0.707;
    const worldMoveZ = normY * 0.707 - normX * 0.707;

    if (state.player.vehicleId) {
      const veh = vehicles.find((v) => v.id === state.player.vehicleId)!;
      const throttle = -normY;
      const steer = -normX;
      veh.speed += throttle * 18 * dt;
      veh.speed *= Math.pow(0.25, dt);
      veh.speed = Math.max(-6, Math.min(veh.maxSpeed, veh.speed));

      if (Math.abs(veh.speed) > 0.3) {
        veh.rotY += steer * 2.4 * dt * Math.sign(veh.speed);
      }

      const nextX = veh.x + Math.sin(veh.rotY) * veh.speed * dt;
      const nextZ = veh.z + Math.cos(veh.rotY) * veh.speed * dt;
      const inWater = world.isWaterAt(nextX, nextZ);

      if (veh.kind === 'boat') {
        if (inWater || Math.hypot(nextX, nextZ) > 35) {
          veh.x = Math.max(-115, Math.min(115, nextX));
          veh.z = Math.max(-115, Math.min(115, nextZ));
        } else {
          veh.speed *= -0.2;
        }
        veh.y = 0.16 + Math.sin(elapsed * 3) * 0.05;
      } else {
        if (!inWater) {
          const resolved = world.resolveCollision(nextX, nextZ, veh.radius, veh.y);
          veh.x = resolved.x;
          veh.z = resolved.z;
          veh.y = Math.max(0.56, world.getSurfaceHeight(veh.x, veh.z));
        } else {
          veh.speed *= 0.65;
        }
      }

      veh.mesh.position.set(veh.x, veh.y, veh.z);
      veh.mesh.rotation.y = veh.rotY;
      state.player.x = veh.x;
      state.player.y = veh.y;
      state.player.z = veh.z;
      state.player.rotY = veh.rotY;
      playerRig.root.visible = false;
    } else {
      playerRig.root.visible = true;
      const sprinting = (keys.has('shift') || hud.touchState.sprint) && state.player.stamina > 3;
      const baseSpeed = state.player.hasSneakers ? 9.4 : 7.0;
      const moveSpeed = sprinting ? baseSpeed * 1.48 : baseSpeed;

      if (state.fishing.phase === 'idle' && (Math.abs(worldMoveX) > 0.04 || Math.abs(worldMoveZ) > 0.04)) {
        const nextX = state.player.x + worldMoveX * moveSpeed * dt;
        const nextZ = state.player.z + worldMoveZ * moveSpeed * dt;
        const resolved = world.resolveCollision(nextX, nextZ, 0.45, state.player.y);
        state.player.x = resolved.x;
        state.player.z = resolved.z;
        state.player.rotY = Math.atan2(worldMoveX, worldMoveZ);

        if (sprinting) {
          state.player.stamina = Math.max(0, state.player.stamina - 14 * dt);
        }
      } else {
        state.player.stamina = Math.min(state.player.maxStamina, state.player.stamina + 11 * dt);
      }

      // Gravity & Juno Vale Fall Detection (Slide 5 "A HARD FALL"!)
      const groundH = world.getSurfaceHeight(state.player.x, state.player.z);
      const waterHere = world.isWaterAt(state.player.x, state.player.z);
      state.player.inWater = waterHere && state.player.y < 0.35;

      if (!state.player.onGround || state.player.y > groundH + 0.08) {
        state.player.vy -= 22 * dt;
        state.player.y += state.player.vy * dt;
        if (state.player.y <= groundH) {
          const dropHeight = state.player.fallStartY - groundH;
          state.player.y = groundH;
          state.player.vy = 0;
          state.player.onGround = true;
          if (dropHeight > 1.85) {
            state.player.health = 0;
            triggerWasted('A HARD FALL');
          }
          state.player.fallStartY = groundH;
        }
      } else {
        state.player.y = groundH;
        state.player.fallStartY = groundH;
      }

      // Swimming stamina drain if venturing into deep water
      if (state.player.inWater) {
        state.player.stamina = Math.max(0, state.player.stamina - 18 * dt);
        if (state.player.stamina <= 0) {
          triggerWasted('LOST AT SEA');
        }
      }

      // Player animation
      const moving = Math.hypot(worldMoveX, worldMoveZ) > 0.08 && state.fishing.phase === 'idle';
      const walkSwing = moving ? Math.sin(elapsed * (sprinting ? 15 : 10)) * 0.65 : 0;
      playerRig.legL.rotation.x = walkSwing;
      playerRig.legR.rotation.x = -walkSwing;
      playerRig.armL.rotation.x = -walkSwing;
      playerRig.armR.rotation.x = state.player.hasBlaster ? -0.45 : walkSwing;
      playerRig.blaster.visible = state.player.hasBlaster;

      playerRig.root.position.set(state.player.x, state.player.y, state.player.z);
      playerRig.root.rotation.y = state.player.rotY;

      // Fishing rod & bobber visuals
      const isFishing = state.fishing.phase !== 'idle';
      playerRig.rod.visible = isFishing;
      playerRig.bobber.visible = isFishing;
      playerRig.line.visible = isFishing;
      if (isFishing) {
        const bobY = 0.05 + Math.sin(elapsed * (state.fishing.phase === 'bite' ? 18 : 3.5)) * 0.09;
        playerRig.bobber.position.set(state.fishing.bobberX, bobY, state.fishing.bobberZ);
        const pos = playerRig.line.geometry.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(0, state.player.x + Math.sin(state.player.rotY) * 1.1, state.player.y + 1.5, state.player.z + Math.cos(state.player.rotY) * 1.1);
        pos.setXYZ(1, state.fishing.bobberX, bobY, state.fishing.bobberZ);
        pos.needsUpdate = true;
      }
    }

    // Basketball shot arc animation
    if (ballAnim.active) {
      ballAnim.t += dt * 1.45;
      const t = Math.min(1, ballAnim.t);
      const hx = -18.0;
      const hy = 4.25;
      const hz = 3.05;
      const bx = THREE.MathUtils.lerp(ballAnim.sx, hx, t);
      const bz = THREE.MathUtils.lerp(ballAnim.sz, hz, t);
      const arc = Math.sin(t * Math.PI) * 3.2;
      const by = THREE.MathUtils.lerp(ballAnim.sy, hy, t) + arc;
      basketballMesh.position.set(bx, by, bz);
      if (t >= 1) {
        ballAnim.active = false;
        basketballMesh.visible = false;
        state.player.hoopScore += 1;
        state.player.cash += 15;
        sound.playHoopSwish();
        hud.showToast(`🏀 SWISH! +$15 (Hoops: ${state.player.hoopScore})`);
        completeQuestStep('shoot_hoop');
      }
    }

    // Projectiles & Rivals / Target Buoys
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let hit = false;
      if (p.fromPlayer) {
        for (const r of rivals) {
          if (!r.mesh.visible) continue;
          if (Math.hypot(p.x - r.x, p.z - r.z) < 1.1) {
            r.hp -= 1;
            hit = true;
            sound.playPop();
            if (r.hp <= 0) {
              r.mesh.visible = false;
              r.respawnTimer = 10;
              state.player.cash += 25;
              state.player.wantedLevel = Math.min(3, state.player.wantedLevel + 1);
              state.player.wantedTimer = 18;
              hud.showToast('💥 Bùm Chíu! +$25 Bounty');
              completeQuestStep('buy_blaster');
            }
            break;
          }
        }
        for (const buoy of world.buoyTargets) {
          if (Math.hypot(p.x - buoy.position.x, p.z - buoy.position.z) < 1.2) {
            hit = true;
            sound.playPop();
            state.player.cash += 15;
            hud.showToast('🎯 Buoy Hit! +$15');
            completeQuestStep('buy_blaster');
            break;
          }
        }
      }
      if (hit || p.life <= 0) {
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
      }
    }

    // Rival AI patrol & wanted timer
    if (state.player.hasBlaster) {
      for (const r of rivals) {
        if (!r.mesh.visible) {
          r.respawnTimer -= dt;
          if (r.respawnTimer <= 0) {
            r.hp = r.maxHp;
            r.x = r.homeX;
            r.z = r.homeZ;
            r.mesh.position.set(r.x, 0.56, r.z);
            r.mesh.visible = true;
          }
          continue;
        }
        r.x = r.homeX + Math.sin(elapsed * 0.9 + r.homeZ) * 2.5;
        r.mesh.position.set(r.x, 0.56, r.z);
      }
    }

    if (state.player.wantedTimer > 0) {
      state.player.wantedTimer -= dt;
      if (state.player.wantedTimer <= 0) state.player.wantedLevel = 0;
    }

    state.district = world.getDistrictAt(state.player.x, state.player.z);
    updateContextPrompt();
  }

  // Camera tracking (Close-up Slide 2 vs Mid vs Wide Harbor Slides 3–4)
  const baseDist =
    state.cameraPreset === 'closeup'
      ? 16.5
      : state.cameraPreset === 'mid'
      ? 24.5
      : 35.5;
  const vehExtra = state.player.vehicleId ? 7.5 : 0;
  const effectiveDist = Math.max(11, baseDist + state.cameraZoomOffset + vehExtra);

  const desiredTarget = new THREE.Vector3(
    state.player.x + (state.cameraPreset === 'closeup' ? -1.2 : 4.5),
    state.player.y + 1.1,
    state.player.z + (state.cameraPreset === 'closeup' ? -2.2 : -1.5)
  );
  const desiredCam = new THREE.Vector3(
    desiredTarget.x + effectiveDist * 0.92,
    desiredTarget.y + effectiveDist * 1.06,
    desiredTarget.z + effectiveDist * 0.98
  );

  camTarget.lerp(desiredTarget, 1 - Math.exp(-7.5 * dt));
  camPos.lerp(desiredCam, 1 - Math.exp(-7.5 * dt));
  camera.position.copy(camPos);
  camera.lookAt(camTarget);

  // Keep directional shadow frustum centered near player
  world.sunLight.position.set(state.player.x - 42, 68, state.player.z + 38);
  world.sunLight.target.position.set(state.player.x, 0, state.player.z);

  hud.update(state, camera);
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
