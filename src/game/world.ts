import * as THREE from 'three';
import { POI, Vec2 } from './types';
import {
  createAsphaltTexture,
  createBasketballBackboardTexture,
  createCoastalWallTexture,
  createCorrugatedRoofTexture,
  createCrosswalkTexture,
  createInkGrassTuftTexture,
  createInkPalmFrondTexture,
  createInkPuffyTreeTexture,
  createIslandTerrainTexture,
  createStripedAwningTexture,
  createWaterShaderMaterial,
  createWoodPlankTexture,
  pointInPolygon,
  sampleIslandHeight,
  ISLAND_POLYGON,
} from './textures';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY?: number;
}

export interface WalkableRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  heightFn: (x: number, z: number) => number;
}

export interface KeyLentoWorld {
  waterMaterial: THREE.ShaderMaterial;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  palmCrowns: THREE.Group[];
  seaplaneGroup: THREE.Group;
  yachtGroup: THREE.Group;
  buoyTargets: THREE.Mesh[];
  pois: POI[];
  roadLoop: Vec2[];
  roadBranch: Vec2[];
  getSurfaceHeight: (x: number, z: number) => number;
  isWaterAt: (x: number, z: number) => boolean;
  resolveCollision: (x: number, z: number, radius: number, playerY: number) => Vec2;
  getDistrictAt: (x: number, z: number) => string;
}

export const WORLD_POIS: POI[] = [
  {
    id: 'workshop',
    name: 'Juno Vale / Workshop',
    subtitle: 'Workshop · Safe House',
    district: 'Juno Vale',
    x: -20,
    z: -1,
    kind: 'workshop',
    interactKey: 'F',
    interactLabel: 'ENTER WORKSHOP',
  },
  {
    id: 'hoop',
    name: 'Deck Basketball Hoop',
    subtitle: 'Shoot Hoops ($15)',
    district: 'Gull Landing',
    x: -18,
    z: 5.5,
    kind: 'hoop',
    interactKey: 'E',
    interactLabel: 'SHOOT HOOP',
  },
  {
    id: 'pier',
    name: 'Pier',
    subtitle: 'Gull Landing Jetty',
    district: 'Gull Landing',
    x: 22.5,
    z: 14.5,
    kind: 'pier',
    interactKey: 'E',
    interactLabel: 'E to cast',
  },
  {
    id: 'bait_shop',
    name: 'Bait Shop',
    subtitle: 'Sell Fresh Catch',
    district: 'Gull Landing',
    x: 9.5,
    z: 10.5,
    kind: 'bait',
    interactKey: 'L',
    interactLabel: 'SELL CATCH AT BAIT SHOP',
  },
  {
    id: 'mobile_shop',
    name: 'Mobile Shop',
    subtitle: 'Gear, Snacks & Blaster',
    district: 'Harbor Piers',
    x: 5.5,
    z: -6.5,
    kind: 'shop',
    interactKey: 'F',
    interactLabel: 'ENTER MOBILE SHOP',
  },
  {
    id: 'boathouse',
    name: 'Harbor Boathouse',
    subtitle: 'Seaplane Dock',
    district: 'Harbor Piers',
    x: 24,
    z: -3,
    kind: 'boathouse',
    interactKey: 'E',
    interactLabel: 'FISH OFF SEAPLANE DOCK',
  },
  {
    id: 'marina_pier',
    name: 'Marina Yacht Pier',
    subtitle: 'Luxury Yacht Harbor',
    district: 'Marina Bay',
    x: 36,
    z: -21,
    kind: 'landmark',
  },
  {
    id: 'speedboat_dock',
    name: 'Speedboat Pier',
    subtitle: 'Harbor Patrol Boat',
    district: 'South Beach',
    x: 19,
    z: 28,
    kind: 'boat',
    interactKey: 'F',
    interactLabel: 'BOARD SPEEDBOAT',
  },
];

// Main curved island highway + town loop (used for 3D roads, minimap, and AI traffic)
export const MAIN_ROAD_LOOP: Vec2[] = [
  { x: -72, z: 54 },
  { x: -56, z: 42 },
  { x: -42, z: 30 },
  { x: -28, z: 24 },
  { x: -12, z: 22 },
  { x: 2, z: 16 },
  { x: 10, z: 4 },
  { x: 14, z: -12 },
  { x: 24, z: -26 },
  { x: 42, z: -38 },
  { x: 64, z: -46 },
  { x: 74, z: -42 },
  { x: 62, z: -32 },
  { x: 40, z: -26 },
  { x: 22, z: -18 },
  { x: 8, z: -20 },
  { x: -8, z: -24 },
  { x: -24, z: -18 },
  { x: -38, z: -4 },
  { x: -50, z: 12 },
  { x: -66, z: 32 },
  { x: -78, z: 48 },
];

export const TOWN_BRANCH_ROAD: Vec2[] = [
  { x: -28, z: 24 },
  { x: -28, z: 8 },
  { x: -12, z: -8 },
  { x: 8, z: -12 },
  { x: 18, z: -22 },
];

function buildRoadRibbon(
  points: Vec2[],
  width: number,
  closed: boolean,
  mat: THREE.Material
): THREE.Mesh {
  const curvePts = points.map((p) => new THREE.Vector3(p.x, 0.59, p.z));
  const curve = new THREE.CatmullRomCurve3(curvePts, closed, 'catmullrom', 0.45);
  const segs = closed ? 160 : 64;
  const sampled = curve.getPoints(segs);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let accumLen = 0;
  for (let i = 0; i < sampled.length; i++) {
    const curr = sampled[i];
    const next = sampled[Math.min(sampled.length - 1, i + 1)];
    const prev = sampled[Math.max(0, i - 1)];
    if (i > 0) accumLen += curr.distanceTo(prev);

    const dir = new THREE.Vector3().subVectors(next, prev).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(width * 0.5);

    positions.push(curr.x - side.x, curr.y, curr.z - side.z);
    positions.push(curr.x + side.x, curr.y, curr.z + side.z);
    uvs.push(0, accumLen * 0.12);
    uvs.push(1, accumLen * 0.12);

    if (i < sampled.length - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildKeyLentoWorld(scene: THREE.Scene): KeyLentoWorld {
  const colliders: BoxCollider[] = [];
  const walkables: WalkableRect[] = [];
  const palmCrowns: THREE.Group[] = [];
  const buoyTargets: THREE.Mesh[] = [];

  // Lighting — Warm golden tropical afternoon (Slides 2–4)
  const hemiLight = new THREE.HemisphereLight('#8ceee9', '#3f6b39', 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffe4b5', 1.85);
  sunLight.position.set(-48, 72, 42);
  sunLight.castShadow = true;
  const isMobileLike = window.innerWidth <= 900 || 'ontouchstart' in window;
  const shadowSize = isMobileLike ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 210;
  const d = 58;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle tropical horizon haze
  scene.background = new THREE.Color('#0f6b67');
  scene.fog = new THREE.FogExp2('#157e77', 0.0022);

  // 1. Ocean Water Plane
  const waterMaterial = createWaterShaderMaterial();
  const waterGeo = new THREE.PlaneGeometry(520, 520, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
  waterMesh.position.y = 0;
  scene.add(waterMesh);

  // 2. Sculpted Island Terrain Plane [-120, 120] x [-120, 120]
  const terrainTex = createIslandTerrainTexture();
  const terrainGeo = new THREE.PlaneGeometry(240, 240, 110, 110);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, sampleIslandHeight(vx, vz));
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshLambertMaterial({ map: terrainTex });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Left Gull Landing Creek (the shallow turquoise stream seen on far left of Slide 2!)
  const creekGeo = new THREE.PlaneGeometry(14, 46);
  creekGeo.rotateX(-Math.PI / 2);
  const creekMesh = new THREE.Mesh(creekGeo, waterMaterial);
  creekMesh.position.set(-40, 0.28, 12);
  creekMesh.rotation.y = 0.25;
  scene.add(creekMesh);

  // 3. Roads & Crosswalks
  const asphaltTex = createAsphaltTexture();
  asphaltTex.wrapS = THREE.RepeatWrapping;
  asphaltTex.wrapT = THREE.RepeatWrapping;
  const roadMat = new THREE.MeshLambertMaterial({ map: asphaltTex });

  scene.add(buildRoadRibbon(MAIN_ROAD_LOOP, 5.2, true, roadMat));
  scene.add(buildRoadRibbon(TOWN_BRANCH_ROAD, 4.4, false, roadMat));

  const crosswalkTex = createCrosswalkTexture();
  const crosswalkMat = new THREE.MeshLambertMaterial({ map: crosswalkTex });
  const crosswalkPositions: Array<[number, number, number]> = [
    [-12, 22, 0.25],
    [7, 9, -1.15],
    [13, -10, -1.35],
    [24, -25, -0.75],
  ];
  for (const [cx, cz, rot] of crosswalkPositions) {
    const cw = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.6), crosswalkMat);
    cw.rotation.x = -Math.PI / 2;
    cw.rotation.z = rot;
    cw.position.set(cx, 0.61, cz);
    cw.receiveShadow = true;
    scene.add(cw);
  }

  // Shared materials
  const woodDeckTex = createWoodPlankTexture('#9a643b', '#563419');
  const pierWoodTex = createWoodPlankTexture('#8c5933', '#492b15');
  const woodDeckMat = new THREE.MeshLambertMaterial({ map: woodDeckTex });
  const pierMat = new THREE.MeshLambertMaterial({ map: pierWoodTex });
  const darkWoodMat = new THREE.MeshLambertMaterial({ color: '#4d2e18' });
  const pilingMat = new THREE.MeshLambertMaterial({ color: '#3b2b20' });
  const tireMat = new THREE.MeshLambertMaterial({ color: '#1b1d21' });
  const barrelBlueMat = new THREE.MeshLambertMaterial({ color: '#27578f' });
  const crateMat = new THREE.MeshLambertMaterial({ color: '#aa7743' });

  // ==========================================================
  // 4. HERO LANDMARK: JUNO VALE / WORKSHOP (Slide 2 Exact Match)
  // ==========================================================
  const junoGroup = new THREE.Group();
  const deckY = 2.65;
  const deckCx = -20;
  const deckCz = -1.5;
  const deckW = 14.5;
  const deckD = 8.4;

  // Main upper wooden deck
  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.35, deckD), woodDeckMat);
  deckSlab.position.set(deckCx, deckY - 0.17, deckCz);
  deckSlab.castShadow = true;
  deckSlab.receiveShadow = true;
  junoGroup.add(deckSlab);

  walkables.push({
    minX: deckCx - deckW / 2 + 0.3,
    maxX: deckCx + deckW / 2 - 0.3,
    minZ: deckCz - deckD / 2 + 0.3,
    maxZ: deckCz + deckD / 2 - 0.3,
    heightFn: () => deckY,
  });

  // Supporting stilt posts
  const postXs = [-26.5, -22, -17.5, -13.3];
  const postZs = [-5.2, 2.2];
  for (const px of postXs) {
    for (const pz of postZs) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.38, deckY - 0.3, 0.38), darkWoodMat);
      post.position.set(px, (deckY - 0.3) / 2 + 0.3, pz);
      post.castShadow = true;
      junoGroup.add(post);
    }
  }

  // Slatted deck railings (with stair opening on front-right & small jump gap by hoop!)
  const addRailing = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const midX = (x1 + x2) / 2;
    const midZ = (z1 + z2) / 2;
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const railGroup = new THREE.Group();
    railGroup.position.set(midX, deckY + 0.45, midZ);
    railGroup.rotation.y = ang + Math.PI / 2;

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.14), darkWoodMat);
    topBar.position.y = 0.45;
    topBar.castShadow = true;
    railGroup.add(topBar);

    const midBar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.1), darkWoodMat);
    midBar.position.y = 0.1;
    railGroup.add(midBar);

    const postsCount = Math.max(2, Math.floor(len / 0.85));
    for (let i = 0; i <= postsCount; i++) {
      const px = -len / 2 + (i / postsCount) * len;
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), darkWoodMat);
      p.position.x = px;
      p.castShadow = true;
      railGroup.add(p);
    }
    junoGroup.add(railGroup);
  };

  addRailing(-27.1, 2.5, -20.2, 2.5); // Front left railing
  addRailing(-16.2, 2.5, -14.8, 2.5); // Front mid-right short railing (leaving gap at -19..-16.2 & stairs)
  addRailing(-27.1, -5.5, -27.1, 2.5); // Left railing
  addRailing(-13.0, -5.5, -13.0, 2.5); // Right railing

  // Exterior staircase up to Juno Vale deck (x from -11.2 to -14.8, z around 3.2)
  const stairSteps = 8;
  for (let s = 0; s < stairSteps; s++) {
    const t = s / (stairSteps - 1);
    const sx = -10.8 - t * 3.8;
    const sy = 0.65 + t * (deckY - 0.65);
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 2.2), woodDeckMat);
    step.position.set(sx, sy, 3.6);
    step.castShadow = true;
    step.receiveShadow = true;
    junoGroup.add(step);
  }
  walkables.push({
    minX: -14.8,
    maxX: -10.4,
    minZ: 2.3,
    maxZ: 4.9,
    heightFn: (x: number) => {
      const t = Math.max(0, Math.min(1, (-10.6 - x) / 4.0));
      return 0.56 + t * (deckY - 0.56);
    },
  });

  // Dark blue-gray diamond lattice panel under stairs (exact Slide 2 detail!)
  const latticeMat = new THREE.MeshLambertMaterial({ color: '#394152' });
  const latticePanel = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.55, 0.14), latticeMat);
  latticePanel.position.set(-12.9, 1.4, 4.5);
  latticePanel.castShadow = true;
  junoGroup.add(latticePanel);

  // Coastal Workshop cabin sitting on the deck
  const cabinWallMat = new THREE.MeshLambertMaterial({
    map: createCoastalWallTexture('#d9c8aa', '#f5f1e6', true),
  });
  const cabinRoofMat = new THREE.MeshLambertMaterial({
    map: createCorrugatedRoofTexture('#697c88'),
  });
  const cabinBody = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.1, 5.2), cabinWallMat);
  cabinBody.position.set(-21.6, deckY + 1.55, -2.4);
  cabinBody.castShadow = true;
  cabinBody.receiveShadow = true;
  junoGroup.add(cabinBody);

  colliders.push({ minX: -26.1, maxX: -17.1, minZ: -5.1, maxZ: 0.3, maxY: deckY + 3.5 });

  // Slanted corrugated roof + satellite dish on roof
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 6.0), cabinRoofMat);
  cabinRoof.position.set(-21.6, deckY + 3.25, -2.4);
  cabinRoof.rotation.x = 0.14;
  cabinRoof.castShadow = true;
  junoGroup.add(cabinRoof);

  const dishPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8), latticeMat);
  dishPost.position.set(-18.4, deckY + 3.6, -2.2);
  junoGroup.add(dishPost);
  const dishBowl = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 0.25, 14),
    new THREE.MeshLambertMaterial({ color: '#d7dde3' })
  );
  dishBowl.position.set(-18.4, deckY + 4.1, -2.2);
  dishBowl.rotation.x = 0.85;
  junoGroup.add(dishBowl);

  // Basketball hoop & backboard mounted on front deck railing (exact Slide 2 focal prop!)
  const hoopPole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, 0.14), darkWoodMat);
  hoopPole.position.set(-18.0, deckY + 1.3, 2.48);
  junoGroup.add(hoopPole);

  const backboardMat = new THREE.MeshLambertMaterial({
    map: createBasketballBackboardTexture(),
  });
  const backboard = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 0.1), backboardMat);
  backboard.position.set(-18.0, deckY + 1.85, 2.65);
  backboard.castShadow = true;
  junoGroup.add(backboard);

  const hoopRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.045, 8, 16),
    new THREE.MeshLambertMaterial({ color: '#e24628' })
  );
  hoopRim.rotation.x = Math.PI / 2;
  hoopRim.position.set(-18.0, deckY + 1.58, 3.05);
  junoGroup.add(hoopRim);

  // Blue barrels & crates tucked underneath Juno Vale deck
  const barrelPositions: Array<[number, number]> = [
    [-19.2, 0.9],
    [-18.1, 1.1],
    [-23.5, 0.8],
  ];
  for (const [bx, bz] of barrelPositions) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.05, 12), barrelBlueMat);
    barrel.position.set(bx, 1.08, bz);
    barrel.castShadow = true;
    junoGroup.add(barrel);
    colliders.push({ minX: bx - 0.45, maxX: bx + 0.45, minZ: bz - 0.45, maxZ: bz + 0.45, maxY: 2.0 });
  }

  // Potted terracotta plants on deck & courtyard
  const potMat = new THREE.MeshLambertMaterial({ color: '#b45a38' });
  const leafBushMat = new THREE.MeshLambertMaterial({ color: '#4ea93b' });
  const potCoords: Array<[number, number, number]> = [
    [-16.4, 0.56, 3.1],
    [-14.6, 0.56, 5.2],
    [-25.8, deckY, 1.7],
  ];
  for (const [px, py, pz] of potCoords) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.44, 10), potMat);
    pot.position.set(px, py + 0.22, pz);
    pot.castShadow = true;
    junoGroup.add(pot);
    const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), leafBushMat);
    plant.position.set(px, py + 0.62, pz);
    plant.castShadow = true;
    junoGroup.add(plant);
  }

  // Clothesline with colorful laundry shirts in sandy yard (Slide 2 foreground detail!)
  const clPost1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 6), darkWoodMat);
  clPost1.position.set(-19.5, 1.4, 21.2);
  const clPost2 = clPost1.clone();
  clPost2.position.set(-14.2, 1.4, 21.8);
  junoGroup.add(clPost1, clPost2);
  const lineWire = new THREE.Mesh(
    new THREE.BoxGeometry(5.3, 0.04, 0.04),
    new THREE.MeshBasicMaterial({ color: '#d8d5cc' })
  );
  lineWire.position.set(-16.85, 2.15, 21.5);
  lineWire.rotation.y = -0.11;
  junoGroup.add(lineWire);

  const shirtColors = ['#f6f2e8', '#41a6d9', '#f2a43b', '#ec6c8e'];
  shirtColors.forEach((col, idx) => {
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.68, 0.08),
      new THREE.MeshLambertMaterial({ color: col })
    );
    shirt.position.set(-18.6 + idx * 1.15, 1.78, 21.35 + idx * 0.12);
    shirt.rotation.y = -0.11;
    shirt.castShadow = true;
    junoGroup.add(shirt);
  });

  // Red kayak / surfboard leaning near courtyard
  const surfboard = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 2.3, 4, 8),
    new THREE.MeshLambertMaterial({ color: '#d9382c' })
  );
  surfboard.rotation.z = Math.PI / 2;
  surfboard.rotation.y = 0.25;
  surfboard.position.set(-9.4, 0.85, 10.6);
  surfboard.castShadow = true;
  junoGroup.add(surfboard);

  // Orange-and-white striped market canopies (left side of Slide 2 courtyard!)
  const awningMat = new THREE.MeshLambertMaterial({ map: createStripedAwningTexture() });
  const buildMarketStall = (sx: number, sz: number, rot: number) => {
    const g = new THREE.Group();
    g.position.set(sx, 0.56, sz);
    g.rotation.y = rot;
    for (const [px, pz] of [
      [-1.7, -1.2],
      [1.7, -1.2],
      [-1.7, 1.2],
      [1.7, 1.2],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), darkWoodMat);
      pole.position.set(px, 1.2, pz);
      g.add(pole);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.2, 2.9), awningMat);
    roof.position.y = 2.42;
    roof.rotation.x = 0.12;
    roof.castShadow = true;
    g.add(roof);
    const table = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.8, 1.0), woodDeckMat);
    table.position.set(0, 0.4, 0.3);
    table.castShadow = true;
    g.add(table);
    junoGroup.add(g);
    colliders.push({ minX: sx - 1.9, maxX: sx + 1.9, minZ: sz - 1.5, maxZ: sz + 1.5 });
  };
  buildMarketStall(-29.5, 12.5, 0.32);
  buildMarketStall(-27.8, 20.5, -0.2);

  scene.add(junoGroup);

  // ==========================================================
  // 5. HARBOR TOWN BUILDINGS (Slides 3–5 Waterfront Town)
  // ==========================================================
  const addCoastalBuilding = (opts: {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    wallHex: string;
    roofHex: string;
    rotY?: number;
    withSign?: { text: string; color: string };
    elevateY?: number;
  }) => {
    const baseY = opts.elevateY ?? 0.56;
    const g = new THREE.Group();
    g.position.set(opts.x, baseY, opts.z);
    g.rotation.y = opts.rotY ?? 0;

    const wallMat = new THREE.MeshLambertMaterial({
      map: createCoastalWallTexture(opts.wallHex, '#f6f2e9', true),
    });
    const roofMat = new THREE.MeshLambertMaterial({
      map: createCorrugatedRoofTexture(opts.roofHex),
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(opts.w, opts.h, opts.d), wallMat);
    body.position.y = opts.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Gabled / pitched roof overhang
    const roofH = 1.25;
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, opts.w * 0.72, roofH, 4),
      roofMat
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, opts.d / opts.w);
    roof.position.y = opts.h + roofH * 0.42;
    roof.castShadow = true;
    g.add(roof);

    if (opts.withSign) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(opts.w * 0.62, 0.65, 0.2),
        new THREE.MeshBasicMaterial({ color: opts.withSign.color })
      );
      sign.position.set(0, opts.h - 0.4, opts.d / 2 + 0.14);
      g.add(sign);
    }

    scene.add(g);
    const halfW = Math.max(opts.w, opts.d) * 0.48;
    colliders.push({
      minX: opts.x - halfW,
      maxX: opts.x + halfW,
      minZ: opts.z - halfW,
      maxZ: opts.z + halfW,
    });
  };

  // Key town shops & coastal cottages (Slides 3 & 4 palette)
  // Mobile Shop ([F] ENTER MOBILE SHOP)
  addCoastalBuilding({
    x: 4.5,
    z: -10.5,
    w: 7.4,
    h: 3.3,
    d: 5.4,
    wallHex: '#f1d278',
    roofHex: '#2596be',
    rotY: 0.25,
    withSign: { text: 'MOBILE SHOP', color: '#f54ba0' },
  });

  // Bait Shop ([L] sell fish) near Pier 1
  addCoastalBuilding({
    x: 10.5,
    z: 10.5,
    w: 5.8,
    h: 2.9,
    d: 4.6,
    wallHex: '#59b7c8',
    roofHex: '#d45a3a',
    rotY: -0.35,
    withSign: { text: 'BAIT SHOP', color: '#f2c94c' },
  });

  // Slide 5 Waterfront Boathouse right on Pier 2 base
  addCoastalBuilding({
    x: 23.5,
    z: -5.5,
    w: 7.2,
    h: 3.2,
    d: 5.8,
    wallHex: '#5c4b3c',
    roofHex: '#5e6b74',
    rotY: -0.18,
  });

  // Waterfront & avenue cottages
  const townHouses: Array<[number, number, number, number, string, string, number]> = [
    [-4, 29, 6.2, 4.8, '#e87f6f', '#3d7963', 0.15],
    [-19, 31, 5.8, 4.6, '#f4e3c1', '#c7503c', -0.2],
    [-34, 34, 6.6, 5.0, '#72c2a8', '#4b5a68', 0.42],
    [-48, 22, 6.0, 4.8, '#eb9dc3', '#7f4d70', 0.3],
    [-42, 4, 6.4, 5.0, '#f3ce6c', '#b44835', -0.15],
    [-28, -14, 6.5, 5.0, '#85b9df', '#345874', 0.22],
    [-8, -32, 6.8, 5.2, '#e89364', '#4a7d52', 0.1],
    [10, -28, 6.0, 4.6, '#f2e8cf', '#d65b45', -0.25],
    [28, -35, 6.6, 4.8, '#81d0b6', '#335d6e', -0.45],
    [46, -48, 6.2, 4.6, '#f4c76b', '#bf4b3a', -0.35],
    [60, -52, 6.0, 4.8, '#f08fa8', '#52606e', -0.5],
    [-58, 50, 6.4, 5.0, '#f2e0b6', '#3a7a6d', 0.5],
    [16, 17, 5.2, 4.4, '#d97a54', '#506470', -0.35],
  ];
  for (const [hx, hz, hw, hd, wh, rh, rot] of townHouses) {
    addCoastalBuilding({
      x: hx,
      z: hz,
      w: hw,
      h: 2.8,
      d: hd,
      wallHex: wh,
      roofHex: rh,
      rotY: rot,
    });
  }

  // ==========================================================
  // 6. 5 WOODEN PIERS + SEAPLANE + LUXURY YACHT (Slides 3–5)
  // ==========================================================
  const buildPier = (startX: number, startZ: number, length: number, width: number, angleY: number) => {
    const g = new THREE.Group();
    g.position.set(startX, 0.72, startZ);
    g.rotation.y = angleY;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(length, 0.24, width), pierMat);
    deck.position.set(length / 2, 0, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);

    // Wooden pilings with black tire bumpers (Slide 5 exact detail!)
    const pilingSteps = Math.max(3, Math.floor(length / 4));
    for (let i = 1; i <= pilingSteps; i++) {
      const px = (i / pilingSteps) * length - 0.6;
      for (const pz of [-width * 0.48, width * 0.48]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.2, 8), pilingMat);
        piling.position.set(px, -0.45, pz);
        piling.castShadow = true;
        g.add(piling);

        if (i % 2 === 0) {
          const tire = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 6, 12), tireMat);
          tire.rotation.x = Math.PI / 2;
          tire.position.set(px, -0.35, pz);
          g.add(tire);
        }
      }
    }

    // Crates & barrels on pier
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, 0.9), crateMat);
    crate.position.set(length * 0.3, 0.5, width * 0.28);
    crate.castShadow = true;
    g.add(crate);

    scene.add(g);

    // Register walkable deck bounding rectangle (axis-aligned approximation for smooth walking)
    const cos = Math.cos(-angleY);
    const sin = Math.sin(-angleY);
    walkables.push({
      minX: Math.min(startX, startX + cos * length) - width,
      maxX: Math.max(startX, startX + cos * length) + width,
      minZ: Math.min(startZ, startZ + sin * length) - width,
      maxZ: Math.max(startZ, startZ + sin * length) + width,
      heightFn: (wx: number, wz: number) => {
        const dx = wx - startX;
        const dz = wz - startZ;
        const localX = dx * Math.cos(angleY) - dz * Math.sin(angleY);
        const localZ = dx * Math.sin(angleY) + dz * Math.cos(angleY);
        if (localX >= -0.6 && localX <= length + 0.4 && Math.abs(localZ) <= width * 0.55) {
          return 0.84;
        }
        return sampleIslandHeight(wx, wz);
      },
    });
  };

  // 5 harbor piers extending into the emerald bay
  buildPier(16.5, 13.0, 15.0, 3.0, -0.22); // Pier 1: Gull Landing Jetty (~40m from spawn)
  buildPier(22.0, -3.5, 16.0, 3.2, -0.08); // Pier 2: Boathouse & Seaplane Pier
  buildPier(33.5, -21.0, 21.0, 3.4, 0.14); // Pier 3: Marina Yacht Pier
  buildPier(11.0, 25.5, 13.0, 2.8, -0.26); // Pier 4: Speedboat Pier
  buildPier(-8.0, 36.5, 12.0, 2.8, -0.95); // Pier 5: South Cove Pier

  // Moored Red-and-White Seaplane / Floatplane (Slides 3 & 4 iconic harbor detail!)
  const seaplaneGroup = new THREE.Group();
  seaplaneGroup.position.set(34, 0.35, -9.5);
  seaplaneGroup.rotation.y = -0.35;
  const spRed = new THREE.MeshLambertMaterial({ color: '#d93d34' });
  const spWhite = new THREE.MeshLambertMaterial({ color: '#f7f8fa' });
  const spDark = new THREE.MeshLambertMaterial({ color: '#27323b' });

  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 1.25), spWhite);
  fuselage.position.y = 0.75;
  fuselage.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.15), spRed);
  nose.position.set(2.5, 0.75, 0);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 6.8), spRed);
  wing.position.set(0.3, 1.45, 0);
  wing.castShadow = true;
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.2), spRed);
  tailFin.position.set(-1.9, 1.45, 0);
  const floatL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.38, 0.48), spWhite);
  floatL.position.set(0.2, 0.05, 0.85);
  const floatR = floatL.clone();
  floatR.position.z = -0.85;
  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.16), spDark);
  prop.position.set(3.2, 0.75, 0);
  seaplaneGroup.add(fuselage, nose, wing, tailFin, floatL, floatR, prop);
  scene.add(seaplaneGroup);

  // Moored White Luxury Yacht (Slides 3 & 4 Pier 3!)
  const yachtGroup = new THREE.Group();
  yachtGroup.position.set(52.5, 0.3, -24.5);
  yachtGroup.rotation.y = 0.42;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.4, 2.8), spWhite);
  hull.position.y = 0.4;
  hull.castShadow = true;
  const cabin1 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.1, 2.2), spWhite);
  cabin1.position.set(-0.6, 1.5, 0);
  cabin1.castShadow = true;
  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.48, 2.26), spDark);
  glassBand.position.set(-0.6, 1.6, 0);
  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.65, 1.8), spWhite);
  upperDeck.position.set(-0.8, 2.3, 0);
  yachtGroup.add(hull, cabin1, glassBand, upperDeck);
  scene.add(yachtGroup);

  // ==========================================================
  // 7. INK-OUTLINED PALM TREES, PUFFY TREES & GRASS TUFTS
  // ==========================================================
  const palmFrondMat = new THREE.MeshLambertMaterial({
    map: createInkPalmFrondTexture(),
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  });
  const puffyMat = new THREE.MeshLambertMaterial({
    map: createInkPuffyTreeTexture(),
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  });
  const grassMat = new THREE.MeshLambertMaterial({
    map: createInkGrassTuftTexture(),
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  });
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#785032' });
  const frondGeo = new THREE.PlaneGeometry(3.4, 1.7);
  const puffyGeo = new THREE.PlaneGeometry(4.6, 4.6);
  const grassGeo = new THREE.PlaneGeometry(1.2, 1.2);

  const spawnPalm = (px: number, pz: number, scale = 1, lean = 0.22) => {
    const py = sampleIslandHeight(px, pz);
    if (py < 0.25) return;
    const g = new THREE.Group();
    g.position.set(px, py, pz);
    g.scale.setScalar(scale);

    // 3-segment curved trunk
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.6, 6), trunkMat);
    seg1.position.set(0, 0.8, 0);
    seg1.rotation.z = lean * 0.4;
    seg1.castShadow = true;
    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 1.6, 6), trunkMat);
    seg2.position.set(-lean * 0.5, 2.3, 0);
    seg2.rotation.z = lean;
    seg2.castShadow = true;
    const seg3 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 1.4, 6), trunkMat);
    seg3.position.set(-lean * 1.4, 3.6, 0);
    seg3.rotation.z = lean * 1.3;
    seg3.castShadow = true;
    g.add(seg1, seg2, seg3);

    const crown = new THREE.Group();
    crown.position.set(-lean * 1.85, 4.25, 0);
    for (let f = 0; f < 6; f++) {
      const frond = new THREE.Mesh(frondGeo, palmFrondMat);
      const ang = (f / 6) * Math.PI * 2;
      frond.position.set(Math.cos(ang) * 1.3, -0.1, Math.sin(ang) * 1.3);
      frond.rotation.y = -ang;
      frond.rotation.z = -0.38;
      frond.rotation.x = 0.28;
      frond.castShadow = true;
      crown.add(frond);
    }
    g.add(crown);
    palmCrowns.push(crown);
    scene.add(g);
  };

  const spawnPuffyTree = (tx: number, tz: number, scale = 1) => {
    const ty = sampleIslandHeight(tx, tz);
    if (ty < 0.3) return;
    const g = new THREE.Group();
    g.position.set(tx, ty, tz);
    g.scale.setScalar(scale);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 2.0, 6), trunkMat);
    trunk.position.y = 1.0;
    trunk.castShadow = true;
    g.add(trunk);

    // Crossed billboard/foliage planes so puffy canopy reads lush from all isometric angles
    for (const [ry, rx] of [
      [0.4, 0.25],
      [Math.PI / 2 + 0.4, -0.25],
      [Math.PI / 4, 0.85],
    ]) {
      const leaf = new THREE.Mesh(puffyGeo, puffyMat);
      leaf.position.y = 3.1;
      leaf.rotation.y = ry;
      leaf.rotation.x = rx;
      leaf.castShadow = true;
      g.add(leaf);
    }
    scene.add(g);
  };

  // Hero Slide 2 Foreground Palms framing Gull Landing courtyard
  spawnPalm(-24.5, 22.5, 1.15, 0.24);
  spawnPalm(-19.5, 24.0, 1.05, -0.2);
  spawnPalm(-6.8, 19.5, 1.15, 0.22);
  spawnPalm(-3.5, 14.5, 1.05, -0.24);
  spawnPuffyTree(-5.2, 11.2, 1.15); // Hero green puffy tree on right side of Slide 2!

  // Deterministic scatter across entire Key Lento peninsula (keeping clear of roads & buildings)
  const isNearRoad = (x: number, z: number): boolean => {
    for (const p of MAIN_ROAD_LOOP) {
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < 24) return true;
    }
    for (const p of TOWN_BRANCH_ROAD) {
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < 20) return true;
    }
    // Keep Gull Landing courtyard open
    if (x > -27 && x < -8 && z > 3 && z < 21) return true;
    return false;
  };

  let seed = 1601;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 110; i++) {
    const x = -84 + rand() * 164;
    const z = -62 + rand() * 130;
    if (!pointInPolygon(x, z, ISLAND_POLYGON) || isNearRoad(x, z)) continue;
    // Skip if inside building collider
    const blocked = colliders.some(
      (c) => x > c.minX - 2 && x < c.maxX + 2 && z > c.minZ - 2 && z < c.maxZ + 2
    );
    if (blocked) continue;
    if (i % 2 === 0) {
      spawnPalm(x, z, 0.85 + rand() * 0.4, (rand() - 0.5) * 0.45);
    } else {
      spawnPuffyTree(x, z, 0.85 + rand() * 0.42);
    }
  }

  // Ink-outlined grass tufts along sandy yard & shores
  const tuftMat2 = grassMat;
  for (let i = 0; i < 95; i++) {
    const x = -72 + rand() * 140;
    const z = -54 + rand() * 116;
    const h = sampleIslandHeight(x, z);
    if (h < 0.35 || isNearRoad(x, z)) continue;
    const tuft = new THREE.Mesh(grassGeo, tuftMat2);
    tuft.position.set(x, h + 0.45, z);
    tuft.rotation.y = rand() * Math.PI;
    scene.add(tuft);
  }

  // Practice target buoys in the south harbor cove for Arcade Blaster ("Bùm Chíu")
  const buoyMat = new THREE.MeshLambertMaterial({ color: '#ff4f5e' });
  const buoyCoords: Array<[number, number]> = [
    [25, 22],
    [31, 25],
    [16, 36],
  ];
  for (const [bx, bz] of buoyCoords) {
    const buoy = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.4, 10), buoyMat);
    buoy.position.set(bx, 0.55, bz);
    buoy.castShadow = true;
    scene.add(buoy);
    buoyTargets.push(buoy);
  }

  // Surface height resolver (Juno Vale stairs + deck, piers, terrain)
  const getSurfaceHeight = (x: number, z: number): number => {
    let best = sampleIslandHeight(x, z);
    for (const w of walkables) {
      if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) {
        best = Math.max(best, w.heightFn(x, z));
      }
    }
    return best;
  };

  const isWaterAt = (x: number, z: number): boolean => {
    // Check if on any pier first
    for (const w of walkables) {
      if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) {
        if (w.heightFn(x, z) > 0.4) return false;
      }
    }
    // Check Gull Landing creek
    if (x > -46 && x < -34 && z > -8 && z < 34) return true;
    return sampleIslandHeight(x, z) < 0.12;
  };

  const resolveCollision = (x: number, z: number, radius: number, playerY: number): Vec2 => {
    let rx = Math.max(-105, Math.min(105, x));
    let rz = Math.max(-105, Math.min(105, z));

    for (const c of colliders) {
      if (c.maxY !== undefined && playerY > c.maxY) continue;
      const cx = Math.max(c.minX, Math.min(rx, c.maxX));
      const cz = Math.max(c.minZ, Math.min(rz, c.maxZ));
      const dx = rx - cx;
      const dz = rz - cz;
      const dist2 = dx * dx + dz * dz;
      if (dist2 < radius * radius) {
        const dist = Math.sqrt(dist2) || 0.001;
        const push = radius - dist;
        if (dist > 0.001) {
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          rx += radius;
        }
      }
    }
    return { x: rx, z: rz };
  };

  const getDistrictAt = (x: number, z: number): string => {
    if (x < -11 && z > -8 && z < 26) return 'Gull Landing';
    if (x >= -29 && x <= -12 && z <= 2 && z >= -10) return 'Juno Vale';
    if (x > 16 && z > -28 && z < 20) return 'Harbor Piers';
    if (x > 25 && z < -15) return 'Marina Bay';
    if (z > 24) return 'South Beach';
    return 'Key Lento Blvd';
  };

  return {
    waterMaterial,
    sunLight,
    hemiLight,
    palmCrowns,
    seaplaneGroup,
    yachtGroup,
    buoyTargets,
    pois: WORLD_POIS,
    roadLoop: MAIN_ROAD_LOOP,
    roadBranch: TOWN_BRANCH_ROAD,
    getSurfaceHeight,
    isWaterAt,
    resolveCollision,
    getDistrictAt,
  };
}
