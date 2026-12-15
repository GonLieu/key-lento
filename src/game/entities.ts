import * as THREE from 'three';
import {
  AmbientBoat,
  RivalNPC,
  TrafficCar,
  Vec2,
  VehicleState,
} from './types';
import {
  createIceCreamVanFrontTexture,
  createIceCreamVanSideTexture,
} from './textures';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  rod: THREE.Group;
  bobber: THREE.Mesh;
  line: THREE.Line;
  blaster: THREE.Mesh;
}

/**
 * Exact Slide 2 voxel-inspired protagonist:
 * orange hair (#E85D22), teal shirt (#1CA8BE), dark pants (#2B303A).
 */
export function buildPlayerRig(scene: THREE.Scene): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const hairMat = new THREE.MeshLambertMaterial({ color: '#e85d22' });
  const skinMat = new THREE.MeshLambertMaterial({ color: '#eab892' });
  const shirtMat = new THREE.MeshLambertMaterial({ color: '#1ca8be' });
  const pantsMat = new THREE.MeshLambertMaterial({ color: '#2b303a' });
  const shoeMat = new THREE.MeshLambertMaterial({ color: '#181a1f' });

  // Head + bright orange hair cap
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.46), skinMat);
  head.position.y = 1.56;
  head.castShadow = true;
  body.add(head);

  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.5), hairMat);
  hairTop.position.set(0, 1.78, -0.02);
  hairTop.castShadow = true;
  body.add(hairTop);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.2), hairMat);
  hairBack.position.set(0, 1.58, -0.18);
  body.add(hairBack);

  // Torso (teal shirt)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.64, 0.32), shirtMat);
  torso.position.y = 1.02;
  torso.castShadow = true;
  body.add(torso);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.2, 0.56, 0.22);
  armGeo.translate(0, -0.22, 0);
  const armL = new THREE.Mesh(armGeo, shirtMat);
  armL.position.set(-0.39, 1.24, 0);
  armL.castShadow = true;
  const armR = new THREE.Mesh(armGeo, shirtMat);
  armR.position.set(0.39, 1.24, 0);
  armR.castShadow = true;
  body.add(armL, armR);

  // Legs (dark pants + shoes)
  const legGeo = new THREE.BoxGeometry(0.23, 0.62, 0.25);
  legGeo.translate(0, -0.31, 0);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(-0.14, 0.68, 0);
  legL.castShadow = true;
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.3), shoeMat);
  shoeL.position.set(0, -0.58, 0.03);
  legL.add(shoeL);

  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(0.14, 0.68, 0);
  legR.castShadow = true;
  const shoeR = shoeL.clone();
  legR.add(shoeR);

  body.add(legL, legR);

  // Fishing rod (hidden unless fishing)
  const rod = new THREE.Group();
  const rodStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.04, 1.9, 6),
    new THREE.MeshLambertMaterial({ color: '#422c1b' })
  );
  rodStick.rotation.x = Math.PI / 3;
  rodStick.position.set(0, 0.2, 0.75);
  rod.add(rodStick);
  rod.position.set(0.35, 1.05, 0.1);
  rod.visible = false;
  body.add(rod);

  // Arcade blaster prop (visible when blaster equipped)
  const blaster = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.18, 0.48),
    new THREE.MeshLambertMaterial({ color: '#ff3870' })
  );
  blaster.position.set(0, -0.44, 0.22);
  blaster.visible = false;
  armR.add(blaster);

  // Bobber + Line in world space
  const bobber = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#ff3d3d' })
  );
  bobber.visible = false;
  scene.add(bobber);

  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]);
  const line = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({ color: '#eefaff', transparent: true, opacity: 0.75 })
  );
  line.visible = false;
  scene.add(line);

  scene.add(root);
  return { root, body, armL, armR, legL, legR, rod, bobber, line, blaster };
}

/**
 * Pastel Pink & White Ice Cream Van parked at Gull Landing (Slide 2 focal vehicle!)
 */
function buildIceCreamVanMesh(): THREE.Group {
  const g = new THREE.Group();
  const sideMat = new THREE.MeshLambertMaterial({ map: createIceCreamVanSideTexture() });
  const frontMat = new THREE.MeshLambertMaterial({ map: createIceCreamVanFrontTexture() });
  const topMat = new THREE.MeshLambertMaterial({ color: '#fcf5f8' });
  const pinkMat = new THREE.MeshLambertMaterial({ color: '#eb89bc' });
  const wheelMat = new THREE.MeshLambertMaterial({ color: '#22252b' });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.9, 4.7), [
    sideMat,
    sideMat,
    topMat,
    pinkMat,
    frontMat,
    frontMat,
  ]);
  body.position.y = 1.2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Roof soft-serve cone prop
  const coneBase = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.72, 10),
    new THREE.MeshLambertMaterial({ color: '#d79e5b' })
  );
  coneBase.rotation.x = Math.PI;
  coneBase.position.set(0, 2.48, -0.35);
  g.add(coneBase);

  const scoop1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 10, 10),
    new THREE.MeshLambertMaterial({ color: '#ff96c8' })
  );
  scoop1.position.set(0, 2.86, -0.35);
  scoop1.castShadow = true;
  g.add(scoop1);

  const scoop2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 10),
    new THREE.MeshLambertMaterial({ color: '#fff3f8' })
  );
  scoop2.position.set(0, 3.18, -0.35);
  g.add(scoop2);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-1.12, 1.4],
    [1.12, 1.4],
    [-1.12, -1.4],
    [1.12, -1.4],
  ]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.42, wz);
    w.castShadow = true;
    g.add(w);
  }
  return g;
}

export function buildLowPolyCarMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: colorHex });
  const cabinMat = new THREE.MeshLambertMaterial({ color: '#27343e' });
  const wheelMat = new THREE.MeshLambertMaterial({ color: '#1b1d22' });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 3.9), bodyMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  g.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.64, 2.0), cabinMat);
  cabin.position.set(0, 1.24, -0.15);
  cabin.castShadow = true;
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 1.85), bodyMat);
  roof.position.set(0, 1.58, -0.15);
  g.add(roof);

  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.25, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-0.92, 1.2],
    [0.92, 1.2],
    [-0.92, -1.2],
    [0.92, -1.2],
  ]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.36, wz);
    g.add(w);
  }
  return g;
}

function buildSpeedboatMesh(hullHex = '#f7f8fb', stripeHex = '#1ba6b8'): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshLambertMaterial({ color: hullHex });
  const stripeMat = new THREE.MeshLambertMaterial({ color: stripeHex });
  const darkMat = new THREE.MeshLambertMaterial({ color: '#243038' });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.9), hullMat);
  hull.position.y = 0.35;
  hull.castShadow = true;
  g.add(hull);

  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.6, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.38, 1, 0.55);
  bow.position.set(0, 0.38, 3.2);
  g.add(bow);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.18, 4.7), stripeMat);
  stripe.position.y = 0.55;
  g.add(stripe);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 0.9), darkMat);
  windshield.position.set(0, 0.95, 0.75);
  g.add(windshield);

  return g;
}

export function spawnDriveableVehicles(scene: THREE.Scene): VehicleState[] {
  const vehicles: VehicleState[] = [];

  // 1. Hero Pink Ice Cream Van at Gull Landing (Slide 2 exact spot!)
  const iceCreamMesh = buildIceCreamVanMesh();
  iceCreamMesh.position.set(-13.5, 0.56, 15.2);
  iceCreamMesh.rotation.y = -0.44;
  scene.add(iceCreamMesh);
  vehicles.push({
    id: 'icecream_van',
    name: 'Pink Ice Cream Van',
    kind: 'icecream',
    mesh: iceCreamMesh,
    x: -13.5,
    y: 0.56,
    z: 15.2,
    rotY: -0.44,
    speed: 0,
    maxSpeed: 15.5,
    radius: 2.2,
  });

  // 2. Yellow Coupe parked near Mobile Shop
  const coupeMesh = buildLowPolyCarMesh('#f0be3d');
  coupeMesh.position.set(0.5, 0.56, -15.5);
  coupeMesh.rotation.y = 1.25;
  scene.add(coupeMesh);
  vehicles.push({
    id: 'yellow_coupe',
    name: 'Key Lento Yellow Coupe',
    kind: 'car',
    mesh: coupeMesh,
    x: 0.5,
    y: 0.56,
    z: -15.5,
    rotY: 1.25,
    speed: 0,
    maxSpeed: 18.5,
    radius: 1.85,
  });

  // 3. Harbor Speedboat moored at Pier 4
  const boatMesh = buildSpeedboatMesh('#fafbfd', '#1ba6b8');
  boatMesh.position.set(22.5, 0.16, 29.5);
  boatMesh.rotation.y = 1.3;
  scene.add(boatMesh);
  vehicles.push({
    id: 'harbor_speedboat',
    name: 'Harbor Speedboat',
    kind: 'boat',
    mesh: boatMesh,
    x: 22.5,
    y: 0.16,
    z: 29.5,
    rotY: 1.3,
    speed: 0,
    maxSpeed: 20,
    radius: 2.1,
  });

  return vehicles;
}

export function spawnRoadTraffic(scene: THREE.Scene, loop: Vec2[]): {
  cars: TrafficCar[];
  curve: THREE.CatmullRomCurve3;
} {
  const curve = new THREE.CatmullRomCurve3(
    loop.map((p) => new THREE.Vector3(p.x, 0.6, p.z)),
    true,
    'catmullrom',
    0.45
  );
  const colors = ['#f3bd38', '#3c89c9', '#ea5850', '#ecf0f5', '#f3bd38', '#52b483'];
  const cars: TrafficCar[] = [];

  for (let i = 0; i < 6; i++) {
    const mesh = buildLowPolyCarMesh(colors[i]);
    const t = i / 6;
    const pt = curve.getPointAt(t);
    mesh.position.copy(pt);
    scene.add(mesh);
    cars.push({
      mesh,
      routeIndex: i,
      t,
      speed: 0.02 + (i % 2) * 0.005,
      laneOffset: i % 2 === 0 ? 1.15 : -1.15,
      x: pt.x,
      z: pt.z,
      rotY: 0,
    });
  }
  return { cars, curve };
}

/**
 * Animated harbor boats cruising across the bay with crisp white V-shaped foam wakes
 * (exact Slide 3 & 4 detail!).
 */
export function spawnAmbientBoats(scene: THREE.Scene): AmbientBoat[] {
  const specs: Array<[number, number, number, number, number, number]> = [
    [48, 8, 22, 16, 0.0, 0.24],
    [66, -12, 18, 22, 2.2, -0.2],
    [32, 46, 20, 14, 4.1, 0.22],
  ];

  // V-wake texture
  const wakeCanvas = document.createElement('canvas');
  wakeCanvas.width = 128;
  wakeCanvas.height = 128;
  const wctx = wakeCanvas.getContext('2d')!;
  wctx.clearRect(0, 0, 128, 128);
  const grad = wctx.createLinearGradient(0, 10, 0, 124);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  wctx.strokeStyle = grad;
  wctx.lineWidth = 10;
  wctx.lineCap = 'round';
  wctx.beginPath();
  wctx.moveTo(64, 12);
  wctx.lineTo(18, 122);
  wctx.moveTo(64, 12);
  wctx.lineTo(110, 122);
  wctx.stroke();

  const wakeTex = new THREE.CanvasTexture(wakeCanvas);
  wakeTex.colorSpace = THREE.SRGBColorSpace;
  const wakeMat = new THREE.MeshBasicMaterial({
    map: wakeTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  const boats: AmbientBoat[] = [];
  specs.forEach(([cx, cz, rx, rz, phase, angSpeed], idx) => {
    const mesh = buildSpeedboatMesh(idx === 1 ? '#f5dca8' : '#ffffff', '#d6453a');
    mesh.scale.setScalar(0.82);
    const wakeMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 11.5), wakeMat);
    wakeMesh.rotation.x = -Math.PI / 2;
    wakeMesh.position.set(0, 0.14, -5.8);
    mesh.add(wakeMesh);
    scene.add(mesh);

    boats.push({
      mesh,
      wakeMesh,
      centerX: cx,
      centerZ: cz,
      radiusX: rx,
      radiusZ: rz,
      phase,
      angularSpeed: angSpeed,
      x: cx,
      z: cz,
      rotY: 0,
    });
  });

  return boats;
}

export function spawnRivalNPCs(scene: THREE.Scene): RivalNPC[] {
  const spots: Array<[number, number]> = [
    [-2, 34],
    [12, 22],
    [18, 6],
  ];
  const rivals: RivalNPC[] = [];

  spots.forEach(([rx, rz], idx) => {
    const g = new THREE.Group();
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.65, 0.34),
      new THREE.MeshLambertMaterial({ color: '#d83848' })
    );
    shirt.position.y = 1.02;
    shirt.castShadow = true;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.44, 0.45),
      new THREE.MeshLambertMaterial({ color: '#dcb08b' })
    );
    head.position.y = 1.56;
    const bandana = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.16, 0.48),
      new THREE.MeshLambertMaterial({ color: '#222429' })
    );
    bandana.position.y = 1.72;
    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.65, 0.28),
      new THREE.MeshLambertMaterial({ color: '#2b303a' })
    );
    legs.position.y = 0.34;
    g.add(shirt, head, bandana, legs);
    g.position.set(rx, 0.56, rz);
    g.visible = false; // Activated when player buys Arcade Blaster ("Bùm Chíu")
    scene.add(g);

    rivals.push({
      id: `rival_${idx}`,
      mesh: g,
      x: rx,
      y: 0.56,
      z: rz,
      homeX: rx,
      homeZ: rz,
      rotY: 0,
      hp: 3,
      maxHp: 3,
      cooldown: 1.5,
      respawnTimer: 0,
    });
  });

  return rivals;
}
