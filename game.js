// --- Core Three.js Variables ---
let camera, scene, renderer, controls, raycaster;
let prevTime = performance.now();

// --- Procedural Textures ---
let texAsphalt, texConcrete, texBrick, texWood;

// --- Physics & World Data ---
const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
let moveForward = false, moveBackward = false, moveLeft = false, moveRight = false, canJump = false;

let worldGeometry = [];
let entities = [];
let projectiles = [];
let particles = [];
let triggers = [];
let currentLevelLength = 200;

// --- Player Stats & Progression ---
let pStats = {
    level: 1,
    cash: 0,
    hp: 100,
    maxHp: 100,
    dmgMult: 1.0,
    fireRateMult: 1.0,
    moveSpeedMult: 1.0,
    hasRocket: false,
    currentWeapon: 0
};

const shopCosts = { heal: 50, hp: 100, dmg: 150, spd: 150, move: 100 };
let gameState = 'MENU';

// --- Weapons System ---
const WEAPONS = [
    { id: 'rifle', type: 'hitscan', baseDmg: 15, fireRate: 110 },
    { id: 'rocket', type: 'projectile', baseDmg: 150, fireRate: 800, speed: 45, aoe: 12 }
];
let lastFireTime = 0;
let playerWeapons = [];
let activeGunGroup = null;
let muzzleFlash;
let cameraShake = 0;
let bobTime = 0;
let gunRecoilOffset = 0;

// --- DOM Elements ---
const ui = {
    cash: document.getElementById('cash'),
    level: document.getElementById('level-display'),
    hpText: document.getElementById('health-text'),
    hpFill: document.getElementById('health-fill'),
    wep1: document.getElementById('wep-1'),
    wep2: document.getElementById('wep-2'),
    popup: document.getElementById('popup-text'),
    prompt: document.getElementById('interaction-prompt'),
    flash: document.getElementById('damage-flash'),
    hitmarker: document.getElementById('hitmarker'),
    screens: { main: document.getElementById('menu-main'), shop: document.getElementById('menu-shop'), gameover: document.getElementById('menu-gameover') }
};

// Initialize game
init();
animate();

function createProceduralTextures() {
    // Helper to create a canvas texture
    function createTex(w, h, drawFunc) {
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        drawFunc(ctx, w, h);
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    // 1. Asphalt (Dark grey with noise)
    texAsphalt = createTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#333333';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 5000; i++) {
            ctx.fillStyle = Math.random() > 0.5 ? '#222' : '#444';
            ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
    });

    // 2. Concrete Sidewalk (Light grey, noise, pavement lines)
    texConcrete = createTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#777777';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 3000; i++) {
            ctx.fillStyle = Math.random() > 0.5 ? '#666' : '#888';
            ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
        }
        // Pavement lines
        ctx.fillStyle = '#555';
        ctx.fillRect(0, 0, 4, h);
        ctx.fillRect(0, 0, w, 4);
    });

    // 3. Brick Wall (Reddish blocks with mortar)
    texBrick = createTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#cccccc'; // Mortar
        ctx.fillRect(0, 0, w, h);
        const brickW = 60, brickH = 28;
        for (let y = 0; y < h; y += 32) {
            let offset = (y / 32) % 2 === 0 ? 0 : 32;
            for (let x = -32; x < w; x += 64) {
                // Vary brick color slightly
                const r = 150 + Math.random() * 40;
                const g = 60 + Math.random() * 20;
                const b = 50 + Math.random() * 20;
                ctx.fillStyle = `rgb(${r},${g},${b})`;
                ctx.fillRect(x + offset + 2, y + 2, brickW, brickH);
            }
        }
    });

    // 4. Wood (for crates)
    texWood = createTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#8B5A2B';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#654321';
        for (let i = 0; i < 100; i++) {
            ctx.globalAlpha = Math.random() * 0.5;
            ctx.fillRect(Math.random() * w, 0, Math.random() * 4 + 1, h);
        }
        ctx.globalAlpha = 1.0;
        // Crate border
        ctx.strokeStyle = '#3e2723';
        ctx.lineWidth = 10;
        ctx.strokeRect(0, 0, w, h);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(w, h);
        ctx.moveTo(w, 0); ctx.lineTo(0, h);
        ctx.stroke();
    });
}

function init() {
    createProceduralTextures();

    scene = new THREE.Scene();
    // Daytime suburban sky
    scene.background = new THREE.Color(0x87CEEB);
    scene.fog = new THREE.FogExp2(0x87CEEB, 0.006); // Lighter fog for better visibility

    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.y = 2;

    // Brighter daytime lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffeedd, 0.9); // Warm sunlight
    dirLight.position.set(-30, 60, 40);
    dirLight.castShadow = true;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 250;
    dirLight.shadow.camera.left = -50;
    dirLight.shadow.camera.right = 50;
    dirLight.shadow.camera.top = 50;
    dirLight.shadow.camera.bottom = -150;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    controls = new THREE.PointerLockControls(camera, document.body);
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI - 0.05;
    scene.add(controls.getObject());

    document.getElementById('btn-start').addEventListener('click', () => { startGame(); controls.lock(); });
    document.getElementById('btn-next-level').addEventListener('click', () => { buildLevel(pStats.level); controls.lock(); });
    document.getElementById('btn-restart').addEventListener('click', () => { resetProgression(); startGame(); controls.lock(); });

    controls.addEventListener('lock', () => {
        if(gameState !== 'GAMEOVER') {
            gameState = 'PLAYING';
            hideAllMenus();
        }
    });
    controls.addEventListener('unlock', () => {
        if (gameState === 'PLAYING') {
            gameState = 'PAUSED';
            ui.screens.main.classList.remove('hidden');
            document.getElementById('btn-start').innerText = "RESUME";
        }
    });

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('mousedown', onMouseDown);

    raycaster = new THREE.Raycaster();

    createPlayerWeapons();

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    window.addEventListener('resize', onWindowResize);
    setupShopUI();
}

// --- World Generation ---
function clearWorld() {
    worldGeometry.forEach(obj => scene.remove(obj));
    entities.forEach(ent => scene.remove(ent));
    projectiles.forEach(p => scene.remove(p));
    triggers.forEach(t => scene.remove(t.mesh));
    particles.forEach(p => scene.remove(p.mesh));

    worldGeometry = [];
    entities = [];
    projectiles = [];
    triggers = [];
    particles = [];
}

function buildLevel(levelNum) {
    clearWorld();
    gameState = 'PLAYING';
    hideAllMenus();

    currentLevelLength = 100 + (levelNum * 50);

    // 1. Central Road (Asphalt)
    const roadW = 20;
    const roadGeo = new THREE.PlaneGeometry(roadW, currentLevelLength + 20);
    roadGeo.rotateX(-Math.PI / 2);
    roadGeo.translate(0, 0, -currentLevelLength/2 + 10);

    const roadTex = texAsphalt.clone();
    roadTex.needsUpdate = true;
    roadTex.repeat.set(roadW / 4, (currentLevelLength + 20) / 4);
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9 });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.receiveShadow = true;
    scene.add(road);

    // 2. Sidewalks (Concrete)
    const swW = 6;
    const swGeo = new THREE.BoxGeometry(swW, 0.4, currentLevelLength + 20);
    const swTex = texConcrete.clone();
    swTex.needsUpdate = true;
    swTex.repeat.set(swW / 2, (currentLevelLength + 20) / 2);
    const swMat = new THREE.MeshStandardMaterial({ map: swTex, roughness: 1.0 });

    // Left Sidewalk
    const swLeft = new THREE.Mesh(swGeo, swMat);
    swLeft.position.set(-roadW/2 - swW/2, 0.2, -currentLevelLength/2 + 10);
    swLeft.receiveShadow = true;
    scene.add(swLeft);
    worldGeometry.push(swLeft);

    // Right Sidewalk
    const swRight = new THREE.Mesh(swGeo, swMat);
    swRight.position.set(roadW/2 + swW/2, 0.2, -currentLevelLength/2 + 10);
    swRight.receiveShadow = true;
    scene.add(swRight);
    worldGeometry.push(swRight);

    // 3. Buildings (Brick)
    for(let z = 20; z > -currentLevelLength; z -= 15 + Math.random() * 10) {
        [-1, 1].forEach(side => {
            const width = 10 + Math.random() * 15;
            const height = 15 + Math.random() * 25;
            const depth = 10 + Math.random() * 15;

            const geo = new THREE.BoxGeometry(width, height, depth);

            // Create specific material instance so we can tile texture based on size
            const bTex = texBrick.clone();
            bTex.needsUpdate = true;
            bTex.repeat.set(width / 4, height / 4);

            // Randomize building tint slightly (red brick vs brown brick)
            const tint = new THREE.Color().setHSL(Math.random() * 0.1, 0.5 + Math.random()*0.5, 0.3 + Math.random()*0.4);
            const bldgMat = new THREE.MeshStandardMaterial({ map: bTex, color: tint, roughness: 1.0 });

            const mesh = new THREE.Mesh(geo, bldgMat);

            const xPos = side * (roadW/2 + swW + width/2);
            mesh.position.set(xPos, height/2, z);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            scene.add(mesh);
            mesh.geometry.computeBoundingBox();
            worldGeometry.push(mesh);
        });
    }

    // 4. Cover Objects (Wooden Crates on street)
    const crateGeo = new THREE.BoxGeometry(2.5, 2.5, 2.5);
    const crateMat = new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.8 });

    for(let i=0; i<levelNum * 4 + 8; i++) {
        const zPos = -10 - Math.random() * (currentLevelLength - 30);
        const xPos = (Math.random() - 0.5) * (roadW - 2); // Keep on road mostly
        const cover = new THREE.Mesh(crateGeo, crateMat);
        cover.position.set(xPos, 1.25, zPos);
        cover.rotation.y = Math.random() * Math.PI;
        cover.castShadow = true;
        cover.receiveShadow = true;
        scene.add(cover);
        cover.geometry.computeBoundingBox();
        worldGeometry.push(cover);
    }

    // Spawn Entities
    spawnEnemiesForLevel(levelNum, roadW + swW*2);

    if (levelNum === 2 && !pStats.hasRocket) {
        createWeaponPickup(0, -100);
        spawnVehicle(0, -140);
    }

    // Extraction Goal (Green Zone)
    const goalGeo = new THREE.CylinderGeometry(6, 6, 0.5, 32);
    const goalMat = new THREE.MeshBasicMaterial({ color: 0x00ff44, transparent: true, opacity: 0.5 });
    const goal = new THREE.Mesh(goalGeo, goalMat);
    goal.position.set(0, 0.25, -currentLevelLength + 10);
    scene.add(goal);

    const pillarGeo = new THREE.CylinderGeometry(5.5, 5.5, 30, 32);
    const pillarMat = new THREE.MeshBasicMaterial({ color: 0x00ff44, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(0, 15, -currentLevelLength + 10);
    scene.add(pillar);

    triggers.push({ type: 'goal', pos: goal.position.clone(), radius: 6 });

    controls.getObject().position.set(0, 2, 0);
    velocity.set(0,0,0);
    ui.level.innerText = pStats.level;
    updateUI();
}

function spawnEnemiesForLevel(level, width) {
    const numGrunts = 5 + (level * 3);
    for(let i=0; i<numGrunts; i++) {
        const zPos = -30 - Math.random() * (currentLevelLength - 50);
        const xPos = (Math.random() - 0.5) * (width - 4);
        spawnGrunt(xPos, zPos, level);
    }
    if (level >= 3) {
        const numVehicles = Math.floor(level / 2);
        for(let i=0; i<numVehicles; i++) {
            const zPos = -60 - Math.random() * (currentLevelLength - 80);
            spawnVehicle(0, zPos, level);
        }
    }
}

function createWeaponPickup(x, z) {
    const geo = new THREE.BoxGeometry(2, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xff4400, emissiveIntensity: 0.5 });
    const pickup = new THREE.Mesh(geo, mat);
    pickup.position.set(x, 1, z);
    scene.add(pickup);

    const light = new THREE.PointLight(0xffaa00, 1, 10);
    pickup.add(light);

    triggers.push({ type: 'weapon_rocket', mesh: pickup, pos: pickup.position.clone(), radius: 3 });
}

// --- Improved Enemy Visuals (Tactical Gear) ---
function spawnGrunt(x, z, level) {
    const group = new THREE.Group();

    // Colors chosen to stand out in a suburban environment
    const uniformMat = new THREE.MeshStandardMaterial({ color: 0x8B7355 }); // Khaki/Tan
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xFF6600 }); // Bright Orange Tactical Vest
    const limbMat = new THREE.MeshStandardMaterial({ color: 0x555555 }); // Dark grey boots/gloves
    const headMat = new THREE.MeshStandardMaterial({ color: 0xffccaa }); // Skin tone
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 }); // Dark sunglasses/goggles

    // Torso (Uniform + Vest)
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.4), uniformMat);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.8, 0.45), vestMat);
    vest.position.y = 0.1;
    body.add(vest);

    body.position.y = 1.0;
    body.castShadow = true;
    body.userData = { part: 'body' };

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), headMat);
    head.position.y = 1.7;
    head.castShadow = true;
    head.userData = { part: 'head' };

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.42), eyeMat);
    visor.position.y = 1.75;

    // Limbs
    const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), uniformMat);
    lArm.position.set(-0.45, 1.0, 0);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), uniformMat);
    rArm.position.set(0.45, 1.0, 0);

    // Gun
    const gunGeo = new THREE.BoxGeometry(0.1, 0.1, 0.6);
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const eGun = new THREE.Mesh(gunGeo, gunMat);
    eGun.position.set(0, -0.3, 0.2);
    rArm.add(eGun);
    rArm.rotation.x = Math.PI / 4;

    const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.6, 0.25), limbMat);
    lLeg.position.set(-0.2, 0.3, 0);
    const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.6, 0.25), limbMat);
    rLeg.position.set(0.2, 0.3, 0);

    group.add(body, head, visor, lArm, rArm, lLeg, rLeg);
    group.position.set(x, 0, z);

    group.userData = {
        type: 'grunt',
        hp: 40 + (level * 15),
        speed: 5 + (level * 0.5),
        dmg: 8 + (level * 2),
        lastFire: performance.now() + Math.random() * 2000,
        fireRate: Math.max(700, 2000 - (level * 100)),
        cashValue: 15 + (level * 5),
        animTime: Math.random() * 10,
        lLeg: lLeg, rLeg: rLeg, lArm: lArm
    };

    scene.add(group);
    entities.push(group);
}

function spawnVehicle(x, z, level=2) {
    const group = new THREE.Group();

    // Military Green/Brown look for vehicles
    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x4A5D23, metalness: 0.3, roughness: 0.8 });
    const detailMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xFFaa00 }); // Headlights

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.8, 7), chassisMat);
    chassis.position.y = 1.2;
    chassis.castShadow = true;
    chassis.userData = { part: 'body' };

    // Headlights
    const hL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.1), lightMat);
    hL.position.set(-1.5, 0.5, 3.51);
    const hR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.1), lightMat);
    hR.position.set(1.5, 0.5, 3.51);
    chassis.add(hL, hR);

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.9, 0.9, 1.2, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const positions = [[-2.5, 0.9, 2.5], [2.5, 0.9, 2.5], [-2.5, 0.9, -2.5], [2.5, 0.9, -2.5]];
    positions.forEach(pos => {
        const wheel = new THREE.Mesh(wheelGeo, detailMat);
        wheel.position.set(...pos);
        group.add(wheel);
    });

    // Turret Base
    const turret = new THREE.Group();
    turret.position.set(0, 2.5, 0);
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.2, 2.5), chassisMat);
    tBase.userData = { part: 'head' };

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 3.5), detailMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 1.8);

    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5), detailMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0, 3.5);

    turret.add(tBase, barrel, muzzle);
    group.add(chassis, turret);

    group.position.set(x, 0, z);

    group.userData = {
        type: 'vehicle',
        turret: turret,
        hp: 250 + (level * 100),
        speed: 2,
        dmg: 20 + (level * 5),
        lastFire: performance.now(),
        fireRate: Math.max(1000, 2500 - (level * 200)),
        cashValue: 100 + (level * 25)
    };

    scene.add(group);
    entities.push(group);
}

// --- Weapon Models ---
function createPlayerWeapons() {
    // 1. Assault Rifle
    const rifleGroup = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.6, roughness: 0.4 });
    const greyMat = new THREE.MeshStandardMaterial({ color: 0x444444 });
    const sightMat = new THREE.MeshBasicMaterial({ color: 0x00ffcc, transparent: true, opacity: 0.8 });

    const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.35), darkMat);
    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3), greyMat);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.03, -0.3);
    const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.08), darkMat);
    rMag.position.set(0, -0.1, 0.05);
    rMag.rotation.x = 0.2;
    const rSight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), sightMat);
    rSight.position.set(0, 0.08, 0.05);

    rifleGroup.add(rBody, rBarrel, rMag, rSight);
    rifleGroup.position.set(0.25, -0.25, -0.4);

    // 2. Rocket Launcher
    const rocketGroup = new THREE.Group();
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x4A5D23, metalness: 0.3 }); // Olive Green
    const rTube = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 12), tubeMat);
    rTube.rotation.x = Math.PI / 2;
    const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.08), darkMat);
    rGrip.position.set(0, -0.15, 0.1);
    const rBack = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.15, 12), greyMat);
    rBack.rotation.x = Math.PI / 2;
    rBack.position.set(0, 0, 0.35);

    rocketGroup.add(rTube, rGrip, rBack);
    rocketGroup.position.set(0.3, -0.25, -0.3);
    rocketGroup.visible = false;

    // Universal Muzzle Flash attached to Camera
    muzzleFlash = new THREE.PointLight(0xffcc00, 0, 10);
    muzzleFlash.position.set(0.25, -0.2, -0.8);
    camera.add(muzzleFlash);

    camera.add(rifleGroup);
    camera.add(rocketGroup);
    playerWeapons = [rifleGroup, rocketGroup];
    activeGunGroup = rifleGroup;
}

function switchWeapon(index) {
    if (index === 1 && !pStats.hasRocket) return;
    pStats.currentWeapon = index;
    playerWeapons.forEach((wep, i) => { wep.visible = (i === index); });
    activeGunGroup = playerWeapons[index];

    if(index === 0) muzzleFlash.position.set(0.25, -0.2, -0.8);
    if(index === 1) muzzleFlash.position.set(0.3, -0.2, -0.8);

    updateUI();
}

// --- Combat Mechanics ---
function shootPlayer() {
    const time = performance.now();
    const wep = WEAPONS[pStats.currentWeapon];
    const actualFireRate = wep.fireRate / pStats.fireRateMult;

    if (time - lastFireTime < actualFireRate) return;
    lastFireTime = time;

    muzzleFlash.intensity = 2;
    gunRecoilOffset = 0.15;

    // Safe Pitch Recoil (Gimbal lock fixed)
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    euler.setFromQuaternion(camera.quaternion);
    euler.x += (Math.random() * 0.02) + 0.01;
    const PI_2 = Math.PI / 2;
    euler.x = Math.max( PI_2 - controls.maxPolarAngle, Math.min( PI_2 - controls.minPolarAngle, euler.x ) );
    camera.quaternion.setFromEuler(euler);

    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    const dmg = wep.baseDmg * pStats.dmgMult;

    if (wep.type === 'hitscan') {
        let targets = [...worldGeometry];
        entities.forEach(e => targets.push(...e.children));
        const intersects = raycaster.intersectObjects(targets, true);

        if (intersects.length > 0) {
            const hit = intersects[0];
            const obj = hit.object;

            if (obj.parent && entities.includes(obj.parent)) {
                let finalDmg = dmg;
                let isHeadshot = obj.userData.part === 'head';

                if (isHeadshot) {
                    finalDmg *= 3;
                    showPopup("HEADSHOT!", 0xffcc00);
                    showHitmarker(true);
                    createParticles(hit.point, 0xffcc00, 10);
                } else {
                    showHitmarker(false);
                    createParticles(hit.point, 0xff0000, 5);
                }
                damageEntity(obj.parent, finalDmg);
            } else {
                createParticles(hit.point, 0xaaaaaa, 3);
            }
        }
    } else if (wep.type === 'projectile') {
        const geo = new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8);
        geo.rotateX(Math.PI/2);
        const mat = new THREE.MeshStandardMaterial({ color: 0x555555, emissive: 0xff5500, emissiveIntensity: 0.5 });
        const rocket = new THREE.Mesh(geo, mat);

        rocket.position.copy(camera.position);
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        rocket.lookAt(rocket.position.clone().add(dir));

        rocket.userData = { velocity: dir.multiplyScalar(wep.speed), damage: dmg, aoe: wep.aoe, isPlayerProj: true, life: 5.0 };
        scene.add(rocket);
        projectiles.push(rocket);
    }
}

function showHitmarker(isHeadshot) {
    ui.hitmarker.className = isHeadshot ? 'hit-head' : 'hit-normal';
    ui.hitmarker.style.opacity = 1;
    setTimeout(() => { ui.hitmarker.style.opacity = 0; }, 150);
}

function damageEntity(entity, amount) {
    entity.userData.hp -= amount;
    if (entity.userData.hp <= 0) {
        pStats.cash += entity.userData.cashValue;
        updateUI();
        createParticles(entity.position.clone().setY(1), 0xffaa00, 20);
        scene.remove(entity);
        entities.splice(entities.indexOf(entity), 1);
    } else {
        entity.children.forEach(c => {
            if(c.material && c.material.emissive) {
                const old = c.material.emissive.getHex();
                c.material.emissive.setHex(0xffffff);
                setTimeout(() => { if(c.parent) c.material.emissive.setHex(old); }, 50);
            }
        });
    }
}

function createExplosion(pos, radius, damage) {
    const geo = new THREE.SphereGeometry(radius, 16, 16);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending });
    const sphere = new THREE.Mesh(geo, mat);
    sphere.position.copy(pos);
    scene.add(sphere);

    cameraShake = 0.6;

    const expand = setInterval(() => {
        sphere.scale.multiplyScalar(1.2);
        sphere.material.opacity -= 0.1;
        if (sphere.material.opacity <= 0) {
            clearInterval(expand);
            scene.remove(sphere);
        }
    }, 30);

    for(let i = entities.length - 1; i >= 0; i--) {
        const ent = entities[i];
        const dist = ent.position.distanceTo(pos);
        if (dist < radius) {
            const falloff = 1 - (dist / radius);
            damageEntity(ent, damage * falloff);
        }
    }

    const pDist = camera.position.distanceTo(pos);
    if (pDist < radius) {
        takeDamage(damage * 0.5 * (1 - pDist/radius));
    }
}

function shootEnemyProjectile(enemy, dir) {
    const isVeh = enemy.userData.type === 'vehicle';
    const geo = new THREE.CylinderGeometry(isVeh?0.1:0.04, isVeh?0.1:0.04, isVeh?2.0:1.0, 8);
    geo.rotateX(Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({ color: isVeh ? 0xff0055 : 0xffaa00, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
    const proj = new THREE.Mesh(geo, mat);

    proj.position.copy(enemy.position);
    proj.position.y += isVeh ? 2.5 : 1.5;

    const spread = isVeh ? 0.02 : 0.05;
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    proj.lookAt(proj.position.clone().add(dir));

    proj.userData = {
        velocity: dir.multiplyScalar(isVeh ? 45 : 35),
        damage: enemy.userData.dmg,
        isPlayerProj: false,
        life: 3.0
    };

    scene.add(proj);
    projectiles.push(proj);
}

function takeDamage(amount) {
    pStats.hp -= amount;
    ui.flash.style.opacity = 1;
    setTimeout(() => { ui.flash.style.opacity = 0; }, 100);
    updateUI();

    cameraShake = 0.3;

    if (pStats.hp <= 0) {
        gameState = 'GAMEOVER';
        controls.unlock();
        hideAllMenus();
        ui.screens.gameover.classList.remove('hidden');
    }
}

function createParticles(pos, color, count) {
    const geo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    const mat = new THREE.MeshBasicMaterial({ color: color });
    for(let i=0; i<count; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        const vel = new THREE.Vector3((Math.random()-0.5)*15, (Math.random()-0.5)*15, (Math.random()-0.5)*15);
        scene.add(mesh);
        particles.push({ mesh: mesh, velocity: vel, life: 1.0 });
    }
}

// --- Game Progression & Shop ---
function levelComplete() {
    gameState = 'SHOP';
    controls.unlock();
    hideAllMenus();
    ui.screens.shop.classList.remove('hidden');

    pStats.level++;
    updateShopUI();
}

function setupShopUI() {
    document.getElementById('buy-heal').addEventListener('click', () => {
        if(pStats.cash >= shopCosts.heal && pStats.hp < pStats.maxHp) {
            pStats.cash -= shopCosts.heal;
            pStats.hp = Math.min(pStats.maxHp, pStats.hp + pStats.maxHp * 0.5);
            updateShopUI();
        }
    });
    document.getElementById('buy-hp').addEventListener('click', () => {
        if(pStats.cash >= shopCosts.hp) {
            pStats.cash -= shopCosts.hp;
            pStats.maxHp += 25; pStats.hp += 25;
            shopCosts.hp = Math.floor(shopCosts.hp * 1.5);
            updateShopUI();
        }
    });
    document.getElementById('buy-dmg').addEventListener('click', () => {
        if(pStats.cash >= shopCosts.dmg) {
            pStats.cash -= shopCosts.dmg;
            pStats.dmgMult += 0.2;
            shopCosts.dmg = Math.floor(shopCosts.dmg * 1.5);
            updateShopUI();
        }
    });
    document.getElementById('buy-spd').addEventListener('click', () => {
        if(pStats.cash >= shopCosts.spd) {
            pStats.cash -= shopCosts.spd;
            pStats.fireRateMult += 0.15;
            shopCosts.spd = Math.floor(shopCosts.spd * 1.5);
            updateShopUI();
        }
    });
    document.getElementById('buy-move').addEventListener('click', () => {
        if(pStats.cash >= shopCosts.move) {
            pStats.cash -= shopCosts.move;
            pStats.moveSpeedMult += 0.15;
            shopCosts.move = Math.floor(shopCosts.move * 1.5);
            updateShopUI();
        }
    });
}

function updateShopUI() {
    document.getElementById('shop-cash').innerText = Math.floor(pStats.cash);

    document.getElementById('buy-heal').disabled = pStats.cash < shopCosts.heal || pStats.hp >= pStats.maxHp;

    document.getElementById('stat-hp').innerText = `Current: ${Math.floor(pStats.maxHp)}`;
    document.getElementById('buy-hp').innerText = `UPGRADE ($${shopCosts.hp})`;
    document.getElementById('buy-hp').disabled = pStats.cash < shopCosts.hp;

    document.getElementById('stat-dmg').innerText = `Current: x${pStats.dmgMult.toFixed(1)}`;
    document.getElementById('buy-dmg').innerText = `UPGRADE ($${shopCosts.dmg})`;
    document.getElementById('buy-dmg').disabled = pStats.cash < shopCosts.dmg;

    document.getElementById('stat-spd').innerText = `Current: x${pStats.fireRateMult.toFixed(2)}`;
    document.getElementById('buy-spd').innerText = `UPGRADE ($${shopCosts.spd})`;
    document.getElementById('buy-spd').disabled = pStats.cash < shopCosts.spd;

    document.getElementById('stat-move').innerText = `Current: x${pStats.moveSpeedMult.toFixed(2)}`;
    document.getElementById('buy-move').innerText = `UPGRADE ($${shopCosts.move})`;
    document.getElementById('buy-move').disabled = pStats.cash < shopCosts.move;

    updateUI();
}

function resetProgression() {
    pStats = { level: 1, cash: 0, hp: 100, maxHp: 100, dmgMult: 1.0, fireRateMult: 1.0, moveSpeedMult: 1.0, hasRocket: false, currentWeapon: 0 };
    shopCosts.heal = 50; shopCosts.hp = 100; shopCosts.dmg = 150; shopCosts.spd = 150; shopCosts.move = 100;
    switchWeapon(0);
}

function startGame() {
    if(gameState === 'MENU' || gameState === 'GAMEOVER') {
        buildLevel(pStats.level);
    }
}

function updateUI() {
    ui.cash.innerText = Math.floor(pStats.cash);
    ui.hpText.innerText = `${Math.floor(pStats.hp)} / ${Math.floor(pStats.maxHp)}`;
    const pct = Math.max(0, (pStats.hp / pStats.maxHp) * 100);
    ui.hpFill.style.width = pct + '%';
    ui.hpFill.style.backgroundColor = pct < 30 ? '#ff0000' : '#00ff44';

    ui.wep1.className = `weapon-slot ${pStats.currentWeapon === 0 ? 'active' : ''}`;
    ui.wep2.className = `weapon-slot ${pStats.currentWeapon === 1 ? 'active' : ''} ${!pStats.hasRocket ? 'hidden' : ''}`;
}

let popupTimer;
function showPopup(text, color) {
    ui.popup.innerText = text;
    ui.popup.style.color = '#' + color.toString(16).padStart(6, '0');
    ui.popup.style.opacity = 1;
    clearTimeout(popupTimer);
    popupTimer = setTimeout(() => { ui.popup.style.opacity = 0; }, 1000);
}

function hideAllMenus() {
    Object.values(ui.screens).forEach(s => s.classList.add('hidden'));
}

// --- Inputs ---
function onKeyDown(event) {
    if(gameState !== 'PLAYING') return;
    switch (event.code) {
        case 'KeyW': moveForward = true; break;
        case 'KeyA': moveLeft = true; break;
        case 'KeyS': moveBackward = true; break;
        case 'KeyD': moveRight = true; break;
        case 'Space': if (canJump) velocity.y += 350; canJump = false; break;
        case 'Digit1': switchWeapon(0); break;
        case 'Digit2': switchWeapon(1); break;
        case 'KeyE': interact(); break;
    }
}
function onKeyUp(event) {
    switch (event.code) {
        case 'KeyW': moveForward = false; break;
        case 'KeyA': moveLeft = false; break;
        case 'KeyS': moveBackward = false; break;
        case 'KeyD': moveRight = false; break;
    }
}
function onMouseDown(event) {
    if (gameState === 'PLAYING' && event.button === 0) {
        shootPlayer();
    }
}

function interact() {
    const pPos = controls.getObject().position;
    for(let i=triggers.length-1; i>=0; i--) {
        const t = triggers[i];
        if(t.type === 'weapon_rocket' && pPos.distanceTo(t.pos) < t.radius) {
            pStats.hasRocket = true;
            switchWeapon(1);
            showPopup("ROCKET LAUNCHER ACQUIRED", 0xff0055);
            scene.remove(t.mesh);
            triggers.splice(i, 1);
            ui.prompt.style.opacity = 0;
        }
    }
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Main Loop ---
function animate() {
    requestAnimationFrame(animate);
    const time = performance.now();
    const delta = Math.min((time - prevTime) / 1000, 0.1);
    prevTime = time;

    if (gameState === 'PLAYING') {
        const playerPos = controls.getObject().position;

        // --- Player Movement ---
        velocity.x -= velocity.x * 12.0 * delta;
        velocity.z -= velocity.z * 12.0 * delta;
        velocity.y -= 9.8 * 100.0 * delta;

        direction.z = Number(moveForward) - Number(moveBackward);
        direction.x = Number(moveRight) - Number(moveLeft);
        direction.normalize();

        const baseSpeed = 300.0 * pStats.moveSpeedMult;
        if (moveForward || moveBackward) velocity.z -= direction.z * baseSpeed * delta;
        if (moveLeft || moveRight) velocity.x -= direction.x * baseSpeed * delta;

        controls.moveRight(-velocity.x * delta);
        controls.moveForward(-velocity.z * delta);
        playerPos.y += (velocity.y * delta);

        if (playerPos.y < 2) {
            velocity.y = 0;
            playerPos.y = 2;
            canJump = true;
        }

        // Keep player within the main street bounds
        if (playerPos.x > 18) playerPos.x = 18;
        if (playerPos.x < -18) playerPos.x = -18;
        if (playerPos.z > 5) playerPos.z = 5;

        // --- UI Camera Shake (Avoids Gimbal Lock) ---
        if (cameraShake > 0) {
            const shakeX = (Math.random() - 0.5) * cameraShake * 15;
            const shakeY = (Math.random() - 0.5) * cameraShake * 15;
            document.getElementById('game-ui').style.transform = `translate(${shakeX}px, ${shakeY}px)`;

            const euler = new THREE.Euler(0, 0, 0, 'YXZ');
            euler.setFromQuaternion(camera.quaternion);
            euler.x += (Math.random() - 0.5) * cameraShake * 0.05;
            const PI_2 = Math.PI / 2;
            euler.x = Math.max( PI_2 - controls.maxPolarAngle, Math.min( PI_2 - controls.minPolarAngle, euler.x ) );
            camera.quaternion.setFromEuler(euler);

            cameraShake -= delta * 2;
            if(cameraShake <= 0) {
                cameraShake = 0;
                document.getElementById('game-ui').style.transform = `translate(0px, 0px)`;
            }
        }

        // --- Weapon Sway & Bobbing ---
        if(activeGunGroup) {
            const speedSq = velocity.x*velocity.x + velocity.z*velocity.z;
            const basePos = pStats.currentWeapon === 0 ? new THREE.Vector3(0.25, -0.25, -0.4) : new THREE.Vector3(0.3, -0.25, -0.3);

            if(speedSq > 50 && canJump) {
                bobTime += delta * 15;
                activeGunGroup.position.y = basePos.y + Math.sin(bobTime) * 0.015;
                activeGunGroup.position.x = basePos.x + Math.cos(bobTime * 0.5) * 0.015;
            } else {
                activeGunGroup.position.lerp(basePos, delta * 10);
            }

            if(gunRecoilOffset > 0) {
                activeGunGroup.position.z += gunRecoilOffset;
                gunRecoilOffset -= delta * 2;
                if(gunRecoilOffset < 0) gunRecoilOffset = 0;
            }

            if(muzzleFlash.intensity > 0) muzzleFlash.intensity -= delta * 20;
        }

        // --- Triggers Check ---
        let canInteract = false;
        for(let t of triggers) {
            const dist = playerPos.distanceTo(t.pos);
            if (t.type === 'goal' && dist < t.radius) {
                levelComplete();
                return;
            }
            if (t.type === 'weapon_rocket' && dist < t.radius) {
                canInteract = true;
                ui.prompt.innerText = "[E] Pick up Rocket Launcher";
            }
        }
        ui.prompt.style.opacity = canInteract ? 1 : 0;

        // --- Enemy AI & Animation ---
        entities.forEach(enemy => {
            const distToPlayer = enemy.position.distanceTo(playerPos);

            if (enemy.userData.type === 'vehicle') {
                const t = enemy.userData.turret;
                const target = playerPos.clone().setY(t.position.y + enemy.position.y);
                const dx = target.x - enemy.position.x;
                const dz = target.z - enemy.position.z;
                t.rotation.y = Math.atan2(dx, dz);
            } else {
                const dx = playerPos.x - enemy.position.x;
                const dz = playerPos.z - enemy.position.z;
                enemy.rotation.y = Math.atan2(dx, dz);

                if(distToPlayer > 12 && distToPlayer < 75) { // increased aggro range
                    enemy.position.x += Math.sin(enemy.rotation.y) * enemy.userData.speed * delta;
                    enemy.position.z += Math.cos(enemy.rotation.y) * enemy.userData.speed * delta;

                    // Walk Animation
                    enemy.userData.animTime += delta * 15;
                    const swing = Math.sin(enemy.userData.animTime);
                    enemy.userData.lLeg.rotation.x = swing * 0.5;
                    enemy.userData.rLeg.rotation.x = -swing * 0.5;
                    enemy.userData.lArm.rotation.x = -swing * 0.5;
                } else {
                    enemy.userData.lLeg.rotation.x = 0;
                    enemy.userData.rLeg.rotation.x = 0;
                    enemy.userData.lArm.rotation.x = 0;
                }
            }

            // Shooting
            if (distToPlayer < 80) {
                const dir = new THREE.Vector3().subVectors(camera.position, enemy.position.clone().setY(2)).normalize();
                raycaster.set(enemy.position.clone().setY(2), dir);
                const hits = raycaster.intersectObjects(worldGeometry);

                let hasLoS = true;
                if(hits.length > 0 && hits[0].distance < distToPlayer) hasLoS = false;

                if (hasLoS && time > enemy.userData.lastFire) {
                    shootEnemyProjectile(enemy, dir);
                    enemy.userData.lastFire = time + enemy.userData.fireRate + Math.random() * 300;
                }
            }
        });

        // --- Projectiles ---
        for (let i = projectiles.length - 1; i >= 0; i--) {
            const p = projectiles[i];
            p.position.addScaledVector(p.userData.velocity, delta);
            p.userData.life -= delta;

            let hit = false;

            if (!p.userData.isPlayerProj && p.position.distanceTo(playerPos) < 2.0) {
                takeDamage(p.userData.damage);
                hit = true;
            }
            else if (p.userData.isPlayerProj) {
                for(let e of entities) {
                    if (p.position.distanceTo(e.position) < 3) { hit = true; break; }
                }
            }

            if(!hit) {
                const pBox = new THREE.Box3().setFromCenterAndSize(p.position, new THREE.Vector3(0.5, 0.5, 0.5));
                for (let obj of worldGeometry) {
                    if (obj.geometry.boundingBox) {
                        const box = obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld);
                        if (box.intersectsBox(pBox)) { hit = true; break; }
                    }
                }
            }

            if (hit || p.userData.life <= 0) {
                if (p.userData.isPlayerProj && hit) {
                    createExplosion(p.position, p.userData.aoe, p.userData.damage);
                } else if (hit) {
                    createParticles(p.position, 0xffaa00, 3);
                }
                scene.remove(p);
                projectiles.splice(i, 1);
            }
        }

        // --- Particles ---
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.mesh.position.addScaledVector(p.velocity, delta);
            p.velocity.y -= 9.8 * 2 * delta;
            p.mesh.rotation.x += p.velocity.y * 0.1 * delta;
            p.mesh.rotation.y += p.velocity.x * 0.1 * delta;

            p.life -= delta * 1.5;
            if (p.life > 0) {
                p.mesh.scale.setScalar(p.life);
            } else {
                scene.remove(p.mesh);
                particles.splice(i, 1);
            }
        }
    }

    renderer.render(scene, camera);
}
