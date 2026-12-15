import * as THREE from 'three';
import { renderFullMap, renderMinimap } from './minimap';
import { CameraPreset, GameState, ModalType, ShopItem } from './types';
import { WORLD_POIS } from './world';

export const SHOP_CATALOG: ShopItem[] = [
  {
    id: 'coconut_snack',
    name: 'Coconut & Mango Snack',
    icon: '🥥',
    price: 25,
    description: 'Restores +35 Health and +45 Hunger immediately.',
    consumable: true,
  },
  {
    id: 'pro_rod',
    name: 'Pro Carbon Rod',
    icon: '🎣',
    price: 110,
    description: '2x faster bites and unlocks rare Golden Lobster catches.',
  },
  {
    id: 'turbo_sneakers',
    name: 'Turbo Sneakers',
    icon: '👟',
    price: 85,
    description: '+35% run & sprint speed around Key Lento.',
  },
  {
    id: 'arcade_blaster',
    name: 'Arcade Blaster (Bùm Chíu)',
    icon: '🔫',
    price: 120,
    description: 'Unlocks retro neon bolts + Island Rivals & Target Buoys!',
  },
  {
    id: 'golden_watch',
    name: 'Key Lento Gold Watch',
    icon: '⌚',
    price: 250,
    description: 'Pure island drip (+100% XP & VIP status).',
  },
];

export interface TouchInputState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  shootPressed: boolean;
}

export interface HudActions {
  onTriggerInteract: () => void;
  onTriggerSell: () => void;
  onOpenModal: (modal: ModalType) => void;
  onCloseModal: () => void;
  onSelectGps: (poiId: string) => void;
  onTeleportPoi: (poiId: string) => void;
  onBuyItem: (itemId: string) => void;
  onUseInventory: (itemId: string) => void;
  onBankTransfer: (dir: 'deposit' | 'withdraw', amount: number) => void;
  onToggleRadio: () => void;
  onToggleSound: () => void;
  onToggleTouch: () => void;
  onCycleCamera: () => void;
  onSetCameraPreset: (preset: CameraPreset) => void;
  onStartDelivery: () => void;
  onCraftBoost: () => void;
  onTriggerWastedDemo: () => void;
  onRespawnFromWasted: () => void;
  onReelTap: () => void;
  onResetGame: () => void;
}

export function formatClock(minutesOfDay: number): string {
  const m = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60)
    .toString()
    .padStart(2, '0');
  const mm = (m % 60).toString().padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatDayPill(day: number): string {
  return day.toString().padStart(4, '0');
}

export function getCompassDir(rotY: number): string {
  // World-space isometric compass label
  const dirs = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
  const deg = (((rotY * 180) / Math.PI) % 360 + 360) % 360;
  const idx = Math.round(deg / 45) % 8;
  return dirs[idx];
}

export class HudManager {
  private hudRoot = document.getElementById('hud-root')!;
  private touchRoot = document.getElementById('touch-root')!;
  private modalRoot = document.getElementById('modal-root')!;
  private wantedRoot = document.getElementById('wanted-root')!;
  private worldLabels = document.getElementById('world-labels')!;
  private toastRoot = document.getElementById('toast-root')!;
  private canvasEl = document.getElementById('game-canvas')!;

  private minimapCanvas: HTMLCanvasElement | null = null;
  private fullMapCanvas: HTMLCanvasElement | null = null;
  private lastModalKey = '';
  private lastTouchVisible = false;
  private lastWasted = false;

  public touchState: TouchInputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpPressed: false,
    interactPressed: false,
    shootPressed: false,
  };

  private actions: HudActions;

  constructor(actions: HudActions) {
    this.actions = actions;
    this.buildStaticHud();
    this.buildTouchControls();
  }

  private buildStaticHud(): void {
    this.hudRoot.innerHTML = `
      <!-- Top-Left Quest Card -->
      <div class="hud-quest-card" id="hud-quest-card" role="button" tabindex="0">
        <div class="quest-title" id="quest-title">FIRST DAYS - 0/2</div>
        <div class="quest-steps" id="quest-steps"></div>
        <div class="delivery-banner hidden" id="delivery-banner"></div>
      </div>

      <!-- Top-Center Contextual Prompt Banner ([F] ENTER MOBILE SHOP) -->
      <button class="hud-context-pill hidden" id="hud-context-pill" type="button">
        <span class="keycap" id="ctx-key">F</span>
        <span class="ctx-copy">
          <span class="ctx-title" id="ctx-title">ENTER MOBILE SHOP</span>
          <span class="ctx-sub" id="ctx-sub">Press [F] to continue</span>
        </span>
      </button>

      <!-- Fishing Reel Bar -->
      <div class="fishing-overlay hidden" id="fishing-overlay">
        <div class="fishing-title" id="fishing-title">WAIT FOR BITE...</div>
        <div class="fishing-track"><div class="fishing-fill" id="fishing-fill"></div></div>
        <button class="fishing-tap-btn" id="fishing-tap-btn" type="button">TAP / PRESS E TO REEL</button>
      </div>

      <!-- Top-Right Header: KEY LENTO | DAY 0001 | 13:11 -->
      <div class="hud-top-right">
        <div class="brand-stack">
          <div class="brand-title">KEY LENTO</div>
          <div class="brand-sub" id="brand-sub">ISLAND · LV 1</div>
        </div>
        <div class="top-divider"></div>
        <div class="day-clock-stack">
          <div class="day-row">
            <span class="day-label">DAY</span>
            <span class="day-pill" id="day-pill">0001</span>
          </div>
          <div class="clock-row">
            <span class="sun-icon" id="sun-icon">☀</span>
            <span class="clock-text" id="clock-text">13:11</span>
          </div>
          <div class="wanted-stars hidden" id="wanted-stars">★</div>
        </div>
      </div>

      <!-- Bottom-Left Cluster: Compass + Location + Minimap + Bank/Cash + Vitals -->
      <div class="hud-bottom-left">
        <div class="location-row">
          <span class="compass-box" id="compass-box">W</span>
          <div class="loc-names">
            <div class="loc-district" id="loc-district"><span>📍</span> <span id="district-text">Gull Landing</span></div>
            <div class="loc-island">Key Lento</div>
          </div>
        </div>

        <div class="minimap-cash-row">
          <button class="minimap-wrap" id="minimap-btn" type="button" title="Open Island Map (M)">
            <canvas id="minimap-canvas" width="204" height="122"></canvas>
          </button>
          <div class="cash-stack">
            <div class="bank-text" id="bank-text">Bank $0</div>
            <div class="cash-text" id="cash-text">$180</div>
          </div>
        </div>

        <div class="vitals-row">
          <div class="heart-badge">♥</div>
          <div class="vitals-bars">
            <div class="vitals-numbers">
              <span>♥ <b id="hp-val">90</b></span>
              <span>⚡ <b id="stam-val">94</b></span>
              <span>🍗 <b id="hung-val">98</b></span>
            </div>
            <div class="hp-bar-track"><div class="hp-bar-fill" id="hp-bar-fill"></div></div>
            <div class="stamina-pips" id="stamina-pips"></div>
          </div>
        </div>
        <div class="hud-corner-line"></div>
      </div>

      <!-- Mid-Right Controls Rail (M, Tab, J, Esc) -->
      <div class="hud-right-rail">
        <button class="rail-btn" data-modal="map" type="button"><span class="rail-key">M</span><span class="rail-ico">🗺</span></button>
        <button class="rail-btn" data-modal="inventory" type="button"><span class="rail-key">Tab</span><span class="rail-ico">🎒</span></button>
        <button class="rail-btn" data-modal="journal" type="button"><span class="rail-key">J</span><span class="rail-ico">📓</span></button>
        <button class="rail-btn" data-modal="menu" type="button"><span class="rail-key">Esc</span><span class="rail-ico">⏸</span></button>
      </div>

      <!-- Bottom-Right Smartphone Button -->
      <button class="phone-fab" id="phone-fab" type="button" title="Open Phone (I)">
        <span class="phone-screen">📱</span>
        <span class="phone-key">I</span>
        <span class="phone-badge" id="phone-badge">1</span>
      </button>
    `;

    this.minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;

    document.getElementById('hud-quest-card')?.addEventListener('click', () => {
      this.actions.onOpenModal('journal');
    });
    document.getElementById('hud-context-pill')?.addEventListener('click', () => {
      this.actions.onTriggerInteract();
    });
    document.getElementById('minimap-btn')?.addEventListener('click', () => {
      this.actions.onOpenModal('map');
    });
    document.getElementById('phone-fab')?.addEventListener('click', () => {
      this.actions.onOpenModal('phone');
    });
    document.getElementById('fishing-tap-btn')?.addEventListener('click', () => {
      this.actions.onReelTap();
    });

    this.hudRoot.querySelectorAll<HTMLButtonElement>('.rail-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = btn.dataset.modal as ModalType;
        if (modal) this.actions.onOpenModal(modal);
      });
    });

    // World labels DOM elements
    this.worldLabels.innerHTML = `
      <div class="world-tag world-tag-workshop" id="wl-workshop">
        <span class="wt-dot">🏠</span>
        <span id="wl-workshop-text">Juno Vale / Workshop · 12 m</span>
      </div>
      <button class="world-tag world-tag-pier" id="wl-pier" type="button">
        <span class="wt-title">Pier · E to cast</span>
        <span class="wt-dist" id="wl-pier-dist">40 m 🧭</span>
      </button>
    `;
    document.getElementById('wl-pier')?.addEventListener('click', () => {
      this.actions.onSelectGps('pier');
      this.showToast('GPS routed to Gull Landing Pier');
    });
  }

  private buildTouchControls(): void {
    this.touchRoot.innerHTML = `
      <div class="touch-joystick-zone" id="touch-joystick-zone">
        <div class="joystick-ring" id="joystick-ring">
          <div class="joystick-knob" id="joystick-knob"></div>
        </div>
      </div>

      <div class="touch-action-pad">
        <button class="touch-btn touch-zoom" id="tbtn-zoom" type="button">🔍 ZOOM</button>
        <button class="touch-btn touch-sprint" id="tbtn-sprint" type="button">⚡ RUN</button>
        <button class="touch-btn touch-jump" id="tbtn-jump" type="button">⬆ JUMP</button>
        <button class="touch-btn touch-interact" id="tbtn-interact" type="button">E · ACT</button>
      </div>
    `;

    // Isolated multi-touch joystick pointer handler
    const zone = document.getElementById('touch-joystick-zone')!;
    const knob = document.getElementById('joystick-knob')!;
    const ring = document.getElementById('joystick-ring')!;
    let joyPointerId: number | null = null;
    let originX = 0;
    let originY = 0;
    const maxRadius = 42;

    const resetJoy = () => {
      joyPointerId = null;
      this.touchState.moveX = 0;
      this.touchState.moveY = 0;
      knob.style.transform = 'translate(0px, 0px)';
      ring.classList.remove('active');
    };

    zone.addEventListener('pointerdown', (e) => {
      if (joyPointerId !== null) return;
      e.preventDefault();
      joyPointerId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const rect = ring.getBoundingClientRect();
      originX = rect.left + rect.width / 2;
      originY = rect.top + rect.height / 2;
      ring.classList.add('active');
      updateJoy(e.clientX, e.clientY);
    });

    const updateJoy = (cx: number, cy: number) => {
      const dx = cx - originX;
      const dy = cy - originY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxRadius, dist);
      const ang = Math.atan2(dy, dx);
      const nx = Math.cos(ang) * clamped;
      const ny = Math.sin(ang) * clamped;
      knob.style.transform = `translate(${nx}px, ${ny}px)`;
      this.touchState.moveX = dist > 6 ? nx / maxRadius : 0;
      this.touchState.moveY = dist > 6 ? ny / maxRadius : 0;
    };

    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });

    zone.addEventListener('pointerup', (e) => {
      if (e.pointerId === joyPointerId) resetJoy();
    });
    zone.addEventListener('pointercancel', (e) => {
      if (e.pointerId === joyPointerId) resetJoy();
    });

    // Action buttons
    const sprintBtn = document.getElementById('tbtn-sprint')!;
    sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.touchState.sprint = !this.touchState.sprint;
      sprintBtn.classList.toggle('active', this.touchState.sprint);
    });

    const jumpBtn = document.getElementById('tbtn-jump')!;
    jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.touchState.jumpPressed = true;
      this.touchState.shootPressed = true;
    });
    jumpBtn.addEventListener('pointerup', () => {
      this.touchState.jumpPressed = false;
      this.touchState.shootPressed = false;
    });

    const interactBtn = document.getElementById('tbtn-interact')!;
    interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.touchState.interactPressed = true;
      this.actions.onTriggerInteract();
    });
    interactBtn.addEventListener('pointerup', () => {
      this.touchState.interactPressed = false;
    });

    document.getElementById('tbtn-zoom')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.actions.onCycleCamera();
    });
  }

  public showToast(msg: string): void {
    const el = document.createElement('div');
    el.className = 'toast-chip';
    el.textContent = msg;
    this.toastRoot.appendChild(el);
    window.setTimeout(() => {
      el.classList.add('fade');
      window.setTimeout(() => el.remove(), 350);
    }, 2400);
  }

  public update(state: GameState, camera: THREE.PerspectiveCamera): void {
    // Top-left quest
    const quest = state.quests[state.activeQuestIndex] ?? state.quests[state.quests.length - 1];
    const doneCount = quest.steps.filter((s) => s.done).length;
    document.getElementById('quest-title')!.textContent = `${quest.title} - ${doneCount}/${quest.steps.length}`;
    const stepsHtml = quest.steps
      .map((s) => {
        const cls = s.done ? 'q-step done' : 'q-step';
        const suffix = s.keyHint ? ` - ${s.keyHint}` : '';
        return `<div class="${cls}">• ${s.text}${suffix}</div>`;
      })
      .join('');
    document.getElementById('quest-steps')!.innerHTML = stepsHtml;

    const delivEl = document.getElementById('delivery-banner')!;
    if (state.delivery.active) {
      delivEl.classList.remove('hidden');
      delivEl.textContent = `🍦 Deliver to ${state.delivery.targetName} · ${Math.ceil(state.delivery.timeLeft)}s`;
    } else {
      delivEl.classList.add('hidden');
    }

    // Context pill
    const ctxPill = document.getElementById('hud-context-pill')!;
    if (state.contextPrompt && !state.isWasted && state.activeModal === 'none') {
      ctxPill.classList.remove('hidden');
      document.getElementById('ctx-key')!.textContent = state.contextPrompt.key;
      document.getElementById('ctx-title')!.textContent = state.contextPrompt.title;
      document.getElementById('ctx-sub')!.textContent = state.contextPrompt.subtitle;
    } else {
      ctxPill.classList.add('hidden');
    }

    // Fishing bar
    const fishEl = document.getElementById('fishing-overlay')!;
    if (state.fishing.phase !== 'idle') {
      fishEl.classList.remove('hidden');
      const title =
        state.fishing.phase === 'bite'
          ? '🐟 BITE! TAP / PRESS E NOW!'
          : state.fishing.phase === 'reeling'
          ? '🎣 REELING IN! KEEP TAPPING E!'
          : '🌊 CASTING LINE... WAIT FOR BITE';
      document.getElementById('fishing-title')!.textContent = title;
      const fillPct =
        state.fishing.phase === 'reeling'
          ? Math.min(100, (state.fishing.reelProgress / state.fishing.targetProgress) * 100)
          : state.fishing.phase === 'bite'
          ? 100
          : 28;
      (document.getElementById('fishing-fill') as HTMLElement).style.width = `${fillPct}%`;
    } else {
      fishEl.classList.add('hidden');
    }

    // Top-right header
    document.getElementById('brand-sub')!.textContent = `ISLAND · LV ${state.player.level}`;
    document.getElementById('day-pill')!.textContent = formatDayPill(state.day);
    document.getElementById('clock-text')!.textContent = formatClock(state.minutesOfDay);
    const isNight = state.minutesOfDay >= 1140 || state.minutesOfDay < 360;
    document.getElementById('sun-icon')!.textContent = isNight ? '🌙' : '☀';

    const wantedStars = document.getElementById('wanted-stars')!;
    if (state.player.wantedLevel > 0) {
      wantedStars.classList.remove('hidden');
      wantedStars.textContent = '★'.repeat(state.player.wantedLevel);
    } else {
      wantedStars.classList.add('hidden');
    }

    // Bottom-left cluster
    document.getElementById('compass-box')!.textContent = getCompassDir(state.player.rotY);
    document.getElementById('district-text')!.textContent = state.district;
    document.getElementById('bank-text')!.textContent = `Bank $${state.player.bank.toLocaleString()}`;
    document.getElementById('cash-text')!.textContent = `$${state.player.cash.toLocaleString()}`;

    document.getElementById('hp-val')!.textContent = Math.round(state.player.health).toString();
    document.getElementById('stam-val')!.textContent = Math.round(state.player.stamina).toString();
    document.getElementById('hung-val')!.textContent = Math.round(state.player.hunger).toString();

    (document.getElementById('hp-bar-fill') as HTMLElement).style.width = `${
      (state.player.health / state.player.maxHealth) * 100
    }%`;

    const pipsCount = 8;
    const activePips = Math.round((state.player.stamina / state.player.maxStamina) * pipsCount);
    const pipsEl = document.getElementById('stamina-pips')!;
    if (pipsEl.children.length !== pipsCount) {
      pipsEl.innerHTML = Array.from({ length: pipsCount }, () => '<span class="pip"></span>').join('');
    }
    Array.from(pipsEl.children).forEach((el, i) => {
      el.classList.toggle('filled', i < activePips);
    });

    // Phone badge
    const badgeEl = document.getElementById('phone-badge')!;
    badgeEl.textContent = state.unreadMessages.toString();
    badgeEl.classList.toggle('hidden', state.unreadMessages <= 0);

    // Minimap render
    if (this.minimapCanvas) {
      renderMinimap(this.minimapCanvas, state);
    }

    // Full map refresh when open
    if (state.activeModal === 'map' && this.fullMapCanvas) {
      renderFullMap(this.fullMapCanvas, state);
    }

    // World-projected floating tags
    this.updateWorldTag('wl-workshop', -20, 6.9, -1.5, camera, (dist) => {
      document.getElementById('wl-workshop-text')!.textContent = `Juno Vale / Workshop · ${Math.round(dist)} m`;
    }, state);

    this.updateWorldTag('wl-pier', 25.5, 2.2, 13.5, camera, (dist) => {
      document.getElementById('wl-pier-dist')!.textContent = `${Math.round(dist)} m 🧭`;
    }, state);

    // Touch controls visibility & dynamic labels
    const showTouch = state.touchEnabled && !state.isWasted && state.activeModal === 'none';
    if (showTouch !== this.lastTouchVisible) {
      this.touchRoot.classList.toggle('visible', showTouch);
      this.lastTouchVisible = showTouch;
    }
    if (showTouch) {
      const interactBtn = document.getElementById('tbtn-interact')!;
      if (state.fishing.phase !== 'idle') {
        interactBtn.textContent = '🎣 REEL';
      } else if (state.contextPrompt) {
        interactBtn.textContent = `${state.contextPrompt.key} · ${state.contextPrompt.title.split(' ')[0]}`;
      } else if (state.player.vehicleId) {
        interactBtn.textContent = '🚪 EXIT';
      } else {
        interactBtn.textContent = 'E · ACT';
      }

      const jumpBtn = document.getElementById('tbtn-jump')!;
      if (state.player.vehicleId === 'icecream_van') {
        jumpBtn.textContent = '🍦 HORN';
      } else if (state.player.hasBlaster && !state.player.vehicleId) {
        jumpBtn.textContent = '🔫 BLAST';
      } else {
        jumpBtn.textContent = '⬆ JUMP';
      }
    }

    // Modal sync (only rebuild when modal changes or inventory/shop open needs refresh)
    const modalKey = `${state.activeModal}|${state.player.cash}|${state.player.bank}|${state.inventory.length}|${state.player.hasProRod}|${state.player.hasSneakers}|${state.player.hasBlaster}|${state.player.hasWatch}|${state.radioOn}|${state.soundOn}|${state.touchEnabled}|${state.cameraPreset}|${state.selectedGpsPoiId}`;
    if (modalKey !== this.lastModalKey) {
      this.lastModalKey = modalKey;
      this.renderModal(state);
    }

    // WAnStED overlay sync
    if (state.isWasted !== this.lastWasted) {
      this.lastWasted = state.isWasted;
      this.canvasEl.classList.toggle('wasted-filter', state.isWasted);
      if (state.isWasted) {
        this.wantedRoot.classList.remove('hidden');
        this.wantedRoot.innerHTML = `
          <div class="wasted-vignette"></div>
          <div class="wasted-center">
            <svg class="wasted-svg" viewBox="0 0 640 165" aria-label="WAnStED">
              <defs>
                <filter id="wastedShadow" x="-10%" y="-10%" width="120%" height="120%">
                  <feDropShadow dx="0" dy="6" stdDeviation="4" flood-color="#000000" flood-opacity="0.72"/>
                </filter>
              </defs>
              <!-- Signature GTA-style crimson wordmark WAnStED with hooked underline under n/S -->
              <g filter="url(#wastedShadow)" fill="#a61c24">
                <text x="320" y="106" text-anchor="middle" font-family="'Barlow Condensed', Impact, sans-serif" font-weight="900" font-size="122" letter-spacing="4">WAnStED</text>
                <path d="M236 104 L236 132 L322 132 L322 117 L254 117 L254 104 Z" />
              </g>
            </svg>
          </div>
          <div class="wasted-bottom">
            <div class="wasted-reason">${state.wastedReason} • ${state.wastedTimestamp}</div>
            <div class="wasted-prompt">${state.touchEnabled ? 'Tap anywhere to continue' : 'Press E to continue'}</div>
          </div>
        `;
        this.wantedRoot.onclick = () => this.actions.onRespawnFromWasted();
      } else {
        this.wantedRoot.classList.add('hidden');
        this.wantedRoot.innerHTML = '';
        this.wantedRoot.onclick = null;
      }
    }
  }

  private updateWorldTag(
    elId: string,
    wx: number,
    wy: number,
    wz: number,
    camera: THREE.PerspectiveCamera,
    onDist: (d: number) => void,
    state: GameState
  ): void {
    const el = document.getElementById(elId);
    if (!el) return;
    if (state.isWasted || state.activeModal !== 'none') {
      el.style.display = 'none';
      return;
    }

    const v = new THREE.Vector3(wx, wy, wz);
    v.project(camera);
    if (v.z > 1) {
      el.style.display = 'none';
      return;
    }
    const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
    if (sx < 30 || sx > window.innerWidth - 30 || sy < 50 || sy > window.innerHeight - 60) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'inline-flex';
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    const dist = Math.hypot(state.player.x - wx, state.player.z - wz);
    onDist(dist);
  }

  private renderModal(state: GameState): void {
    if (state.activeModal === 'none') {
      this.modalRoot.innerHTML = '';
      this.fullMapCanvas = null;
      return;
    }

    let bodyHtml = '';
    let title = '';

    if (state.activeModal === 'map') {
      title = 'KEY LENTO — ISLAND MAP';
      const poiButtons = WORLD_POIS.map(
        (p) => `
        <div class="poi-row ${p.id === state.selectedGpsPoiId ? 'active' : ''}">
          <div>
            <div class="poi-name">${p.name}</div>
            <div class="poi-sub">${p.district} · ${p.subtitle}</div>
          </div>
          <div class="poi-actions">
            <button class="btn-mini" data-gps="${p.id}" type="button">GPS</button>
            <button class="btn-mini accent" data-tp="${p.id}" type="button">GO</button>
          </div>
        </div>`
      ).join('');
      bodyHtml = `
        <div class="map-modal-grid">
          <canvas id="full-map-canvas" width="540" height="400"></canvas>
          <div class="poi-list">${poiButtons}</div>
        </div>
      `;
    } else if (state.activeModal === 'shop') {
      title = 'MOBILE SHOP · KEY LENTO';
      bodyHtml = `
        <div class="modal-balance">Pocket: <b>$${state.player.cash}</b> · Bank: <b>$${state.player.bank}</b></div>
        <div class="shop-grid">
          ${SHOP_CATALOG.map((item) => {
            const owned =
              (item.id === 'pro_rod' && state.player.hasProRod) ||
              (item.id === 'turbo_sneakers' && state.player.hasSneakers) ||
              (item.id === 'arcade_blaster' && state.player.hasBlaster) ||
              (item.id === 'golden_watch' && state.player.hasWatch);
            return `
              <div class="shop-card">
                <div class="shop-ico">${item.icon}</div>
                <div class="shop-info">
                  <div class="shop-name">${item.name}</div>
                  <div class="shop-desc">${item.description}</div>
                </div>
                <button class="btn-mini ${owned ? 'disabled' : 'accent'}" data-buy="${item.id}" ${
              owned ? 'disabled' : ''
            } type="button">${owned ? 'OWNED' : `$${item.price}`}</button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (state.activeModal === 'workshop') {
      title = 'JUNO VALE / WORKSHOP';
      bodyHtml = `
        <div class="workshop-list">
          <div class="shop-card">
            <div class="shop-ico">🍦</div>
            <div class="shop-info">
              <div class="shop-name">Ice Cream Van Harbor Delivery</div>
              <div class="shop-desc">Deliver frozen cones to Marina Yacht Pier within 65s for +$120!</div>
            </div>
            <button class="btn-mini accent" id="btn-start-delivery" type="button">START</button>
          </div>
          <div class="shop-card">
            <div class="shop-ico">⚡</div>
            <div class="shop-info">
              <div class="shop-name">Craft Tropical Boost Pack</div>
              <div class="shop-desc">Mix island herbs for full Health + Stamina + Hunger ($35).</div>
            </div>
            <button class="btn-mini accent" id="btn-craft-boost" type="button">$35</button>
          </div>
          <div class="shop-card">
            <div class="shop-ico">🏀</div>
            <div class="shop-info">
              <div class="shop-name">Deck Basketball Challenge</div>
              <div class="shop-desc">Total Hoops Scored: <b>${state.player.hoopScore}</b>. Stand under the deck hoop & press E!</div>
            </div>
          </div>
        </div>
      `;
    } else if (state.activeModal === 'inventory') {
      title = 'BACKPACK & GEAR';
      const itemsHtml = state.inventory.length
        ? state.inventory
            .map(
              (it) => `
            <div class="shop-card">
              <div class="shop-ico">${it.icon}</div>
              <div class="shop-info">
                <div class="shop-name">${it.name} ×${it.quantity}</div>
                <div class="shop-desc">${it.description}</div>
              </div>
              ${
                it.usable
                  ? `<button class="btn-mini accent" data-use="${it.id}" type="button">USE</button>`
                  : `<span class="val-tag">$${it.value}</span>`
              }
            </div>`
            )
            .join('')
        : '<div class="empty-note">Your bag is empty. Catch fish off the Pier or visit Mobile Shop!</div>';
      bodyHtml = `
        <div class="gear-badges">
          <span>🎣 ${state.player.hasProRod ? 'Pro Carbon Rod' : 'Starter Rod'}</span>
          <span>👟 ${state.player.hasSneakers ? 'Turbo Sneakers' : 'Sandals'}</span>
          <span>🔫 ${state.player.hasBlaster ? 'Arcade Blaster Ready' : 'No Blaster'}</span>
        </div>
        <div class="shop-grid">${itemsHtml}</div>
      `;
    } else if (state.activeModal === 'journal') {
      title = 'ISLAND JOURNAL & QUESTS';
      bodyHtml = state.quests
        .map(
          (q, idx) => `
          <div class="journal-card ${idx === state.activeQuestIndex ? 'active' : ''}">
            <div class="journal-head">
              <span>${q.title}</span>
              <span>${q.completed ? '✅ COMPLETED' : `Reward $${q.rewardCash}`}</span>
            </div>
            ${q.steps
              .map(
                (s) =>
                  `<div class="journal-step ${s.done ? 'done' : ''}">${s.done ? '☑' : '☐'} ${
                    s.text
                  } ${s.keyHint ? `[${s.keyHint}]` : ''}</div>`
              )
              .join('')}
          </div>`
        )
        .join('');
    } else if (state.activeModal === 'phone') {
      title = 'KEY LENTO SMARTPHONE';
      bodyHtml = `
        <div class="phone-panel">
          <div class="phone-msg">
            <div class="pm-from">📩 Juno Vale · 13:09</div>
            <div class="pm-body">Yo! Welcome to Key Lento. Grab your rod and catch a fish off Gull Landing Pier [E], then sell it at the Bait Shop [L]. Ice Cream Van keys are in the yard!</div>
          </div>
          <div class="phone-bank-box">
            <div>Pocket: <b>$${state.player.cash}</b> · Bank: <b>$${state.player.bank}</b></div>
            <div class="bank-btns">
              <button class="btn-mini accent" data-bank="deposit" type="button">Deposit $50</button>
              <button class="btn-mini" data-bank="withdraw" type="button">Withdraw $50</button>
            </div>
          </div>
          <div class="phone-controls-grid">
            <button class="btn-mini ${state.radioOn ? 'accent' : ''}" id="btn-phone-radio" type="button">📻 Radio: ${
        state.radioOn ? 'ON' : 'OFF'
      }</button>
            <button class="btn-mini" id="btn-phone-zoom" type="button">📷 View: ${state.cameraPreset.toUpperCase()}</button>
            <button class="btn-mini" data-tp="pier" type="button">🎣 Pier Fast Travel</button>
            <button class="btn-mini" data-tp="mobile_shop" type="button">📱 Mobile Shop</button>
            <button class="btn-mini danger" id="btn-wasted-demo" type="button">💀 Trigger WAnStED</button>
          </div>
        </div>
      `;
    } else if (state.activeModal === 'menu') {
      title = 'KEY LENTO — SETTINGS & CONTROLS';
      bodyHtml = `
        <div class="menu-grid">
          <button class="btn-mini ${state.soundOn ? 'accent' : ''}" id="btn-sound" type="button">🔊 Sound: ${
        state.soundOn ? 'ON' : 'OFF'
      }</button>
          <button class="btn-mini ${state.touchEnabled ? 'accent' : ''}" id="btn-touch" type="button">📱 Touch Controls: ${
        state.touchEnabled ? 'ON' : 'OFF'
      }</button>
          <button class="btn-mini" data-preset="closeup" type="button">🔍 Close-Up (Slide 2)</button>
          <button class="btn-mini" data-preset="wide" type="button">🏝 Wide Harbor (Slides 3–4)</button>
          <button class="btn-mini danger" id="btn-reset" type="button">↺ Reset Island Day 1</button>
        </div>
        <div class="controls-help">
          <b>Desktop:</b> WASD / Arrows move · Shift sprint · Space jump/shoot · E fish/hoop · F shop/vehicle · L bait shop · M map · Tab bag · J journal · I phone · Scroll zoom<br/>
          <b>iPhone:</b> Left Thumb Joystick move · Right Buttons Act/Jump/Sprint/Zoom · Pinch canvas to zoom
        </div>
      `;
    }

    this.modalRoot.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-card">
          <div class="modal-header">
            <span>${title}</span>
            <button class="modal-close" id="modal-close" type="button">✕</button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
        </div>
      </div>
    `;

    document.getElementById('modal-close')?.addEventListener('click', () => this.actions.onCloseModal());
    document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.actions.onCloseModal();
    });

    this.fullMapCanvas = document.getElementById('full-map-canvas') as HTMLCanvasElement | null;
    if (this.fullMapCanvas) {
      renderFullMap(this.fullMapCanvas, state);
    }

    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-gps]').forEach((b) =>
      b.addEventListener('click', () => this.actions.onSelectGps(b.dataset.gps!))
    );
    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-tp]').forEach((b) =>
      b.addEventListener('click', () => this.actions.onTeleportPoi(b.dataset.tp!))
    );
    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) =>
      b.addEventListener('click', () => this.actions.onBuyItem(b.dataset.buy!))
    );
    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-use]').forEach((b) =>
      b.addEventListener('click', () => this.actions.onUseInventory(b.dataset.use!))
    );
    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-bank]').forEach((b) =>
      b.addEventListener('click', () =>
        this.actions.onBankTransfer(b.dataset.bank as 'deposit' | 'withdraw', 50)
      )
    );
    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) =>
      b.addEventListener('click', () =>
        this.actions.onSetCameraPreset(b.dataset.preset as CameraPreset)
      )
    );

    document.getElementById('btn-start-delivery')?.addEventListener('click', () =>
      this.actions.onStartDelivery()
    );
    document.getElementById('btn-craft-boost')?.addEventListener('click', () =>
      this.actions.onCraftBoost()
    );
    document.getElementById('btn-phone-radio')?.addEventListener('click', () =>
      this.actions.onToggleRadio()
    );
    document.getElementById('btn-phone-zoom')?.addEventListener('click', () =>
      this.actions.onCycleCamera()
    );
    document.getElementById('btn-wasted-demo')?.addEventListener('click', () =>
      this.actions.onTriggerWastedDemo()
    );
    document.getElementById('btn-sound')?.addEventListener('click', () =>
      this.actions.onToggleSound()
    );
    document.getElementById('btn-touch')?.addEventListener('click', () =>
      this.actions.onToggleTouch()
    );
    document.getElementById('btn-reset')?.addEventListener('click', () =>
      this.actions.onResetGame()
    );
  }
}
