import * as THREE from 'three';

export type CameraPreset = 'closeup' | 'mid' | 'wide';

export type ModalType =
  | 'none'
  | 'map'
  | 'inventory'
  | 'journal'
  | 'shop'
  | 'workshop'
  | 'phone'
  | 'menu';

export interface Vec2 {
  x: number;
  z: number;
}

export interface POI {
  id: string;
  name: string;
  subtitle: string;
  district: string;
  x: number;
  z: number;
  kind: 'workshop' | 'pier' | 'bait' | 'shop' | 'boat' | 'boathouse' | 'hoop' | 'landmark';
  interactKey?: 'E' | 'F' | 'L';
  interactLabel?: string;
}

export interface QuestStep {
  id: string;
  text: string;
  keyHint?: string;
  done: boolean;
}

export interface QuestDef {
  id: string;
  title: string;
  steps: QuestStep[];
  rewardCash: number;
  completed: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  icon: string;
  category: 'fish' | 'gear' | 'consumable' | 'quest';
  quantity: number;
  value: number;
  description: string;
  usable?: boolean;
}

export interface ShopItem {
  id: string;
  name: string;
  icon: string;
  price: number;
  description: string;
  owned?: boolean;
  consumable?: boolean;
}

export interface VehicleState {
  id: string;
  name: string;
  kind: 'icecream' | 'car' | 'boat';
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  maxSpeed: number;
  radius: number;
  hornPlayedAt?: number;
}

export interface TrafficCar {
  mesh: THREE.Group;
  routeIndex: number;
  t: number;
  speed: number;
  laneOffset: number;
  x: number;
  z: number;
  rotY: number;
}

export interface AmbientBoat {
  mesh: THREE.Group;
  wakeMesh: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  phase: number;
  angularSpeed: number;
  x: number;
  z: number;
  rotY: number;
}

export interface RivalNPC {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  rotY: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  respawnTimer: number;
  isBuoy?: boolean;
}

export interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fromPlayer: boolean;
}

export interface FishingState {
  phase: 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling';
  timer: number;
  biteWindow: number;
  reelProgress: number;
  targetProgress: number;
  bobberX: number;
  bobberZ: number;
  pierId: string;
}

export interface DeliveryState {
  active: boolean;
  targetPoiId: string;
  targetName: string;
  timeLeft: number;
  reward: number;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  onGround: boolean;
  inWater: boolean;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  maxHunger: number;
  cash: number;
  bank: number;
  level: number;
  xp: number;
  wantedLevel: number;
  wantedTimer: number;
  hasProRod: boolean;
  hasSneakers: boolean;
  hasBlaster: boolean;
  hasWatch: boolean;
  vehicleId: string | null;
  fallStartY: number;
  hoopScore: number;
  fishCaughtCount: number;
}

export interface ContextPrompt {
  key: string;
  title: string;
  subtitle: string;
  action: () => void;
}

export interface GameState {
  day: number;
  minutesOfDay: number; // 791 = 13:11
  district: string;
  cameraPreset: CameraPreset;
  cameraZoomOffset: number;
  activeModal: ModalType;
  selectedGpsPoiId: string;
  unreadMessages: number;
  radioOn: boolean;
  soundOn: boolean;
  touchEnabled: boolean;
  isWasted: boolean;
  wastedReason: string;
  wastedTimestamp: string;
  quests: QuestDef[];
  activeQuestIndex: number;
  inventory: InventoryItem[];
  player: PlayerState;
  fishing: FishingState;
  delivery: DeliveryState;
  contextPrompt: ContextPrompt | null;
}
