import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Camera, CameraOff, ChevronLeft, Compass, Crosshair, Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import {
  BALL_CONFIGS,
  BALL_ORDER,
  BERRY_CONFIGS,
  BERRY_ORDER,
  HABITAT_MAP,
} from '../data/constants';
import { getPokemonById, getSpriteUrl } from '../data/pokemonData';
import { useGame, type CatchRewardSummary } from '../store/gameStore';
import type { BallType, BerryType, HabitatId, WildSpawn } from '../types/pokemon';
import {
  computeCatchProbability,
  computeFleeChance,
  getRingColor,
  type ThrowQuality,
} from '../utils/gameMath';
import { PokeballIcon } from './PokeballIcon';
import { TypeBadge } from './TypeBadge';

interface CatchSceneProps {
  spawn: WildSpawn;
  habitatId: HabitatId;
  onExit: (caught: boolean) => void;
  onOpenPokestopShortcut: () => void;
}

type EncounterPhase =
  | 'idle'
  | 'dragging'
  | 'throwing'
  | 'absorbing'
  | 'wobbling'
  | 'caught'
  | 'fled';

interface Particle3D {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

function createPokeballTexture(ballType: BallType): THREE.CanvasTexture {
  const cfg = BALL_CONFIGS[ballType];
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // White bottom half
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 128, 512, 128);

  // Colored top half
  ctx.fillStyle = cfg.topColor;
  ctx.fillRect(0, 0, 512, 128);

  if (ballType === 'greatball') {
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(85, 36, 56, 48);
    ctx.fillRect(371, 36, 56, 48);
  } else if (ballType === 'ultraball') {
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(100, 18, 40, 96);
    ctx.fillRect(372, 18, 40, 96);
    ctx.fillRect(100, 18, 312, 26);
  } else if (ballType === 'masterball') {
    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.arc(135, 62, 28, 0, Math.PI * 2);
    ctx.arc(377, 62, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(222, 84);
    ctx.lineTo(238, 42);
    ctx.lineTo(256, 68);
    ctx.lineTo(274, 42);
    ctx.lineTo(290, 84);
    ctx.stroke();
  }

  // Equator band
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 114, 512, 28);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPokeballGroup(ballType: BallType): {
  group: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const tex = createPokeballTexture(ballType);

  const sphereGeo = new THREE.SphereGeometry(0.24, 32, 24);
  const sphereMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.25,
    metalness: 0.12,
  });
  const sphere = new THREE.Mesh(sphereGeo, sphereMat);
  // Rotate so the painted front (u=0.5) faces +Z toward camera/player, then flip cleanly
  sphere.rotation.y = -Math.PI / 2;
  group.add(sphere);

  const rimGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.036, 24);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.z = 0.228;
  group.add(rim);

  const ledGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.044, 24);
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  const led = new THREE.Mesh(ledGeo, ledMat);
  led.rotation.x = Math.PI / 2;
  led.position.z = 0.233;
  group.add(led);

  return {
    group,
    ledMat,
    dispose: () => {
      tex.dispose();
      sphereGeo.dispose();
      sphereMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      ledGeo.dispose();
      ledMat.dispose();
    },
  };
}

export const CatchScene: React.FC<CatchSceneProps> = ({
  spawn,
  habitatId,
  onExit,
  onOpenPokestopShortcut,
}) => {
  const {
    state,
    markSeen,
    consumeBall,
    consumeBerry,
    recordThrowStat,
    recordCatch,
    getBestAvailableBall,
  } = useGame();

  const species = useMemo(() => getPokemonById(spawn.speciesId), [spawn.speciesId]);
  const habitat = HABITAT_MAP[habitatId];

  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [selectedBall, setSelectedBall] = useState<BallType>(
    () => getBestAvailableBall('pokeball') ?? 'pokeball'
  );
  const [activeBerry, setActiveBerry] = useState<BerryType | null>(null);
  const [showBerryDrawer, setShowBerryDrawer] = useState(false);
  const [showBallDrawer, setShowBallDrawer] = useState(false);
  const [arEnabled, setArEnabled] = useState(false);
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [needsGyroPermission, setNeedsGyroPermission] = useState(false);
  const [offscreenDir, setOffscreenDir] = useState<'left' | 'right' | null>(null);
  const [callout, setCallout] = useState<string | null>(null);
  const [phase, setPhase] = useState<EncounterPhase>('idle');
  const [catchSummary, setCatchSummary] = useState<CatchRewardSummary | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string, ms = 2400) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), ms);
  }, []);

  // Mutable simulation state inside ref for 60fps Three.js loop
  const simRef = useRef({
    phase: 'idle' as EncounterPhase,
    ringProgress: 1.0,
    pokeHopY: 0,
    pokeHopVel: 0,
    nextHopAt: performance.now() + 2600,
    pokeScale: 1.0,
    pokeVisible: true,
    // Pokémon spatial angle around player (radians; 0 = straight ahead -Z)
    pokeYaw: 0,
    // Camera orientation from Gyroscope
    camYaw: 0,
    camPitch: 0,
    baseAlpha: null as number | null,
    baseBeta: null as number | null,
    // Ball physics in camera-relative space (or world space converted on throw)
    ballPos: new THREE.Vector3(0, -0.78, -2.1),
    ballVel: new THREE.Vector3(0, 0, 0),
    ballSpin: 0,
    isCurveThrow: false,
    throwBallType: 'pokeball' as BallType,
    // Pointer drag tracking
    dragX: 0,
    dragY: 0,
    curveAccum: 0,
    lastAngle: null as number | null,
    pointerHistory: [] as Array<{ x: number; y: number; t: number }>,
    // Wobble & absorb timers
    absorbTimer: 0,
    wobbleTimer: 0,
    wobbleCount: 0,
    wobbleMax: 3,
    wobbleSuccess: false,
    wobbleQuality: 'normal' as ThrowQuality,
    berryTimer: 0,
    particles: [] as Particle3D[],
    rebuildBallFlag: true,
  });

  const propsRef = useRef({
    selectedBall,
    activeBerry,
    species,
    spawn,
    arEnabled,
    gyroEnabled,
  });
  propsRef.current = {
    selectedBall,
    activeBerry,
    species,
    spawn,
    arEnabled,
    gyroEnabled,
  };

  useEffect(() => {
    markSeen(species.id);
    if (spawn.isShiny) {
      soundEngine.playShinySparkle();
      showToast('✨ 哇！出现了稀有的异色闪光宝可梦！', 3200);
    }
  }, [species.id, spawn.isShiny, markSeen, showToast]);

  // Camera stream helpers
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async (quietIfUnavailable = false) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      if (!quietIfUnavailable) {
        showToast('当前浏览器不支持摄像头 AR，已切换 3D 实景模式');
      }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setArEnabled(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setArEnabled(false);
      if (!quietIfUnavailable) {
        showToast('未获取到摄像头权限（需手机 HTTPS 环境），已切换 3D 场景');
      }
    }
  }, [showToast]);

  // Attempt AR camera automatically on encounter entry (graceful fallback if unavailable)
  useEffect(() => {
    startCamera(true);
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  // Gyroscope setup
  useEffect(() => {
    const devOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof window.DeviceOrientationEvent === 'undefined') return;

    if (typeof devOrient?.requestPermission === 'function') {
      setNeedsGyroPermission(true);
      return;
    }

    // Android / standard browsers: listen directly
    const onOrient = (ev: DeviceOrientationEvent) => {
      if (ev.alpha === null || ev.beta === null) return;
      const sim = simRef.current;
      if (sim.baseAlpha === null) {
        sim.baseAlpha = ev.alpha;
        sim.baseBeta = ev.beta;
        setGyroEnabled(true);
        // Slightly offset Pokémon angle in AR so turning phone feels alive
        if (propsRef.current.arEnabled && sim.pokeYaw === 0) {
          sim.pokeYaw = (Math.random() < 0.5 ? -1 : 1) * 0.28;
        }
      }
      let dAlpha = ev.alpha - (sim.baseAlpha ?? ev.alpha);
      if (dAlpha > 180) dAlpha -= 360;
      if (dAlpha < -180) dAlpha += 360;
      const dBeta = ev.beta - (sim.baseBeta ?? ev.beta);
      sim.camYaw = THREE.MathUtils.degToRad(dAlpha);
      sim.camPitch = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(dBeta) * 0.65, -0.5, 0.5);
    };

    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, []);

  const requestIosGyro = async () => {
    soundEngine.unlock();
    soundEngine.playTap();
    const devOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOrient?.requestPermission !== 'function') return;
    try {
      const res = await devOrient.requestPermission();
      if (res === 'granted') {
        setNeedsGyroPermission(false);
        setGyroEnabled(true);
        const onOrient = (ev: DeviceOrientationEvent) => {
          if (ev.alpha === null || ev.beta === null) return;
          const sim = simRef.current;
          if (sim.baseAlpha === null) {
            sim.baseAlpha = ev.alpha;
            sim.baseBeta = ev.beta;
            sim.pokeYaw = (Math.random() < 0.5 ? -1 : 1) * 0.28;
          }
          let dAlpha = ev.alpha - (sim.baseAlpha ?? ev.alpha);
          if (dAlpha > 180) dAlpha -= 360;
          if (dAlpha < -180) dAlpha += 360;
          const dBeta = ev.beta - (sim.baseBeta ?? ev.beta);
          sim.camYaw = THREE.MathUtils.degToRad(dAlpha);
          sim.camPitch = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(dBeta) * 0.65, -0.5, 0.5);
        };
        window.addEventListener('deviceorientation', onOrient);
        showToast('🧭 陀螺仪实景追踪已开启，左右转动手机找宝可梦吧！');
      } else {
        showToast('未开启陀螺仪权限，已保持居中视角');
      }
    } catch {
      showToast('无法开启陀螺仪，已保持居中视角');
    }
  };

  const recenterPokemon = () => {
    soundEngine.playTap();
    simRef.current.pokeYaw = simRef.current.camYaw;
  };

  // Auto-switch ball when depleted
  useEffect(() => {
    if ((state.inventory.balls[selectedBall] ?? 0) <= 0) {
      const next = getBestAvailableBall();
      if (next) setSelectedBall(next);
    }
    simRef.current.rebuildBallFlag = true;
  }, [state.inventory.balls, selectedBall, getBestAvailableBall]);

  const handleUseBerry = (berry: BerryType) => {
    soundEngine.unlock();
    if (simRef.current.phase !== 'idle') return;
    if (activeBerry) {
      showToast('本回合已经喂过树果啦～');
      return;
    }
    if (!consumeBerry(berry)) return;
    soundEngine.playBerryFeed();
    setActiveBerry(berry);
    setShowBerryDrawer(false);
    simRef.current.berryTimer = 0.7;
    showToast(`${BERRY_CONFIGS[berry].emoji} ${species.nameZh} 开心吃下了${BERRY_CONFIGS[berry].name}！`);
  };

  const handleTakePhoto = () => {
    soundEngine.unlock();
    soundEngine.playTap();
    const glCanvas = rendererRef.current?.domElement;
    if (!glCanvas) return;

    const out = document.createElement('canvas');
    out.width = glCanvas.width;
    out.height = glCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    if (arEnabled && videoRef.current && videoRef.current.readyState >= 2) {
      const v = videoRef.current;
      const vw = v.videoWidth || out.width;
      const vh = v.videoHeight || out.height;
      const scale = Math.max(out.width / vw, out.height / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx.drawImage(v, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, out.height);
      grad.addColorStop(0, habitat.skyTop);
      grad.addColorStop(0.55, habitat.skyBottom);
      grad.addColorStop(0.56, habitat.groundTop);
      grad.addColorStop(1, habitat.groundBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, out.width, out.height);
    }

    ctx.drawImage(glCanvas, 0, 0);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.save();
    ctx.scale(dpr, dpr);
    const h = out.height / dpr;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
    ctx.beginPath();
    ctx.roundRect(16, h - 46, 182, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#FFFDF7';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`📸 Lulu 的宝可梦 · ${species.nameZh}`, 28, h - 27);
    ctx.restore();

    const link = document.createElement('a');
    link.download = `lulu-pokemon-ar-${species.id}-${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    showToast('📸 AR 合影已保存！', 2000);
  };

  // Main Three.js Scene & 60fps Ballistic Simulation
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      52,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      60
    );
    camera.position.set(0, 1.35, 0);
    camera.rotation.order = 'YXZ';

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0x64748b, 1.35);
    scene.add(hemi);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.45);
    dirLight.position.set(3, 6, 4);
    scene.add(dirLight);

    // 3D Ground-anchored Pokémon group
    const pokeRadius = 5.4;
    const pokeAnchor = new THREE.Group();
    scene.add(pokeAnchor);

    // Ground contact shadow
    const shadowGeo = new THREE.CircleGeometry(0.95, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.01;
    pokeAnchor.add(shadowMesh);

    // Pokémon Sprite Plane
    const texLoader = new THREE.TextureLoader();
    const pokeTex = texLoader.load(getSpriteUrl(species.id, spawn.isShiny));
    pokeTex.colorSpace = THREE.SRGBColorSpace;
    const pokeGeo = new THREE.PlaneGeometry(2.35, 2.35);
    const pokeMat = new THREE.MeshBasicMaterial({
      map: pokeTex,
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    });
    const pokeMesh = new THREE.Mesh(pokeGeo, pokeMat);
    pokeMesh.position.y = 1.18;
    pokeAnchor.add(pokeMesh);

    // Target Catch Rings on Pokémon front
    const outerRingGeo = new THREE.RingGeometry(0.86, 0.91, 48);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.position.set(0, 1.15, 0.12);
    pokeAnchor.add(outerRing);

    const innerRingGeo = new THREE.RingGeometry(0.83, 0.9, 48);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.set(0, 1.15, 0.14);
    pokeAnchor.add(innerRing);

    // Dynamic 3D Pokéball mesh wrapper
    let ballHandle = createPokeballGroup(propsRef.current.selectedBall);
    scene.add(ballHandle.group);

    // Reusable particle geometry
    const ptGeo = new THREE.SphereGeometry(0.045, 8, 8);

    const spawnBurst3D = (origin: THREE.Vector3, colorHex: number, count = 20) => {
      for (let i = 0; i < count; i++) {
        const ptMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
        const m = new THREE.Mesh(ptGeo, ptMat);
        m.position.copy(origin);
        scene.add(m);
        const theta = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 3.2;
        simRef.current.particles.push({
          mesh: m,
          vel: new THREE.Vector3(
            Math.cos(theta) * speed,
            1.6 + Math.random() * 3.0,
            Math.sin(theta) * speed
          ),
          life: 0,
          maxLife: 0.7 + Math.random() * 0.45,
        });
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const sim = simRef.current;
      const { selectedBall: curBall, activeBerry: curBerry, species: curSpecies } = propsRef.current;

      // Rebuild 3D ball texture when ball type changes
      if (sim.rebuildBallFlag) {
        sim.rebuildBallFlag = false;
        scene.remove(ballHandle.group);
        ballHandle.dispose();
        ballHandle = createPokeballGroup(curBall);
        scene.add(ballHandle.group);
      }

      // Apply Gyroscope camera rotation
      camera.rotation.y = sim.camYaw;
      camera.rotation.x = sim.camPitch;

      // Position Pokémon on the ground plane at pokeYaw
      const pokeWorldX = -Math.sin(sim.pokeYaw) * pokeRadius;
      const pokeWorldZ = -Math.cos(sim.pokeYaw) * pokeRadius;
      pokeAnchor.position.set(pokeWorldX, 0, pokeWorldZ);
      pokeAnchor.lookAt(camera.position.x, 0, camera.position.z);

      // Compute yaw diff to show left/right finder arrows when offscreen
      let yawDiff = sim.pokeYaw - sim.camYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      if (Math.abs(yawDiff) > 0.42 && sim.phase === 'idle') {
        setOffscreenDir(yawDiff > 0 ? 'left' : 'right');
      } else {
        setOffscreenDir(null);
      }

      // Idle Pokémon breathing, hopping & ring shrinking
      if (sim.phase === 'idle' || sim.phase === 'dragging') {
        const calmFactor = curBerry === 'nanab' ? 0.15 : 1;
        if (now >= sim.nextHopAt && sim.pokeHopY === 0) {
          if (Math.random() < 0.65 * calmFactor) {
            sim.pokeHopVel = 4.6;
          }
          sim.nextHopAt = now + (curBerry === 'nanab' ? 6000 : 2500 + Math.random() * 2400);
        }
        if (sim.pokeHopY > 0 || sim.pokeHopVel !== 0) {
          sim.pokeHopVel -= 14 * dt;
          sim.pokeHopY += sim.pokeHopVel * dt;
          if (sim.pokeHopY <= 0) {
            sim.pokeHopY = 0;
            sim.pokeHopVel = 0;
          }
        }
        sim.ringProgress -= dt * (curBerry === 'nanab' ? 0.42 : 0.62);
        if (sim.ringProgress <= 0.14) sim.ringProgress = 1.0;

        const estProb = computeCatchProbability({
          species: curSpecies,
          ball: curBall,
          activeBerry: curBerry,
          quality: 'great',
          isCurve: Math.abs(sim.curveAccum) > 2.0,
        });
        innerRingMat.color.set(getRingColor(estProb));
        innerRing.scale.setScalar(sim.ringProgress);
        outerRing.visible = true;
        innerRing.visible = true;
      } else {
        outerRing.visible = false;
        innerRing.visible = false;
      }

      const breathe = 1 + Math.sin(now * 0.004) * 0.025;
      pokeMesh.visible = sim.pokeVisible;
      shadowMesh.visible = sim.pokeVisible;
      pokeMesh.position.y = 1.18 + sim.pokeHopY;
      pokeMesh.scale.set(sim.pokeScale * breathe, sim.pokeScale * (2 - breathe), 1);
      shadowMesh.scale.setScalar(Math.max(0.5, 1 - sim.pokeHopY * 0.35) * sim.pokeScale);

      // Helper to convert camera-space offset to world position
      const camForward = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
      const camRight = new THREE.Vector3(1, 0, 0).applyEuler(camera.rotation);
      const camUp = new THREE.Vector3(0, 1, 0).applyEuler(camera.rotation);

      const hasBalls = (state.inventory.balls[curBall] ?? 0) > 0;
      const ballGroup = ballHandle.group;

      if (sim.phase === 'idle') {
        ballGroup.visible = hasBalls;
        const restPos = camera.position
          .clone()
          .addScaledVector(camForward, 1.95)
          .addScaledVector(camUp, -0.62);
        ballGroup.position.copy(restPos);
        ballGroup.rotation.set(0, sim.camYaw, 0);
        ballGroup.scale.setScalar(1);
        ballHandle.ledMat.emissive.setHex(0x000000);
        ballHandle.ledMat.emissiveIntensity = 0;
      } else if (sim.phase === 'dragging') {
        ballGroup.visible = true;
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nx = (sim.dragX / w) * 2 - 1;
        const ny = -(sim.dragY / h) * 2 + 1;
        const dragWorld = camera.position
          .clone()
          .addScaledVector(camForward, 1.85)
          .addScaledVector(camRight, nx * 0.95)
          .addScaledVector(camUp, ny * 0.85);
        ballGroup.position.copy(dragWorld);
        const charged = Math.abs(sim.curveAccum) > 2.0;
        ballGroup.rotation.set(0, sim.camYaw + (charged ? now * 0.015 * Math.sign(sim.curveAccum) : 0), 0);
        if (charged && Math.random() < 0.35) {
          spawnBurst3D(dragWorld, 0xfde047, 1);
        }
      } else if (sim.phase === 'throwing') {
        ballGroup.visible = true;
        const targetCenter = new THREE.Vector3(pokeWorldX, 1.15 + sim.pokeHopY, pokeWorldZ);

        if (sim.throwBallType === 'masterball') {
          sim.ballPos.lerp(targetCenter, Math.min(1, dt * 8));
        } else {
          // Gravity + Magnus curve + friendly homing assist
          sim.ballVel.y -= 13.5 * dt;
          if (sim.isCurveThrow) {
            const curveDir = Math.sign(sim.curveAccum) || 1;
            sim.ballVel.addScaledVector(camRight, -curveDir * 1.4 * dt);
            if (Math.random() < 0.45) {
              spawnBurst3D(sim.ballPos, 0xfef08a, 1);
            }
          }
          // Gentle magnetic pull toward Pokémon when flying forward
          const toPoke = targetCenter.clone().sub(sim.ballPos);
          if (toPoke.length() < 3.4) {
            sim.ballVel.addScaledVector(toPoke.normalize(), 7.5 * dt);
          }
          sim.ballPos.addScaledVector(sim.ballVel, dt);
        }

        ballGroup.position.copy(sim.ballPos);
        ballGroup.rotation.x -= dt * 11;
        ballGroup.rotation.y += sim.ballSpin * dt;

        const distToPoke = sim.ballPos.distanceTo(targetCenter);
        if (distToPoke <= 1.05) {
          // HIT!
          soundEngine.playAbsorb();
          let quality: ThrowQuality = 'normal';
          if (sim.ringProgress <= 0.34) quality = 'excellent';
          else if (sim.ringProgress <= 0.64) quality = 'great';
          else if (sim.ringProgress <= 0.9) quality = 'nice';

          recordThrowStat(quality, sim.isCurveThrow);

          const bannerParts: string[] = [];
          if (quality === 'excellent') bannerParts.push('Excellent!');
          else if (quality === 'great') bannerParts.push('Great!');
          else if (quality === 'nice') bannerParts.push('Nice!');
          if (sim.isCurveThrow) bannerParts.push('旋转球!');
          if (bannerParts.length > 0) {
            setCallout(bannerParts.join(' · '));
            window.setTimeout(() => setCallout(null), 1500);
          }

          const prob = computeCatchProbability({
            species: curSpecies,
            ball: sim.throwBallType,
            activeBerry: curBerry,
            quality,
            isCurve: sim.isCurveThrow,
          });
          const success = Math.random() <= prob;

          sim.phase = 'absorbing';
          setPhase('absorbing');
          sim.absorbTimer = 0;
          sim.wobbleQuality = quality;
          sim.wobbleSuccess = success;
          sim.wobbleMax = success ? 3 : 1 + Math.floor(Math.random() * 2);
          sim.wobbleCount = 0;
          spawnBurst3D(targetCenter, 0xffffff, 22);
        } else if (sim.ballPos.y < -0.4 || sim.ballPos.distanceTo(camera.position) > 14) {
          soundEngine.playBounce();
          recordThrowStat('normal', sim.isCurveThrow);
          sim.phase = 'idle';
          setPhase('idle');
          setCallout('差一点！再瞄准丢一次～');
          window.setTimeout(() => setCallout(null), 1200);
        }
      } else if (sim.phase === 'absorbing') {
        sim.absorbTimer += dt;
        const p = Math.min(1, sim.absorbTimer / 0.45);
        sim.pokeScale = Math.max(0.05, 1 - p);
        ballGroup.position.set(
          pokeWorldX,
          THREE.MathUtils.lerp(1.1, 0.24, p * p),
          pokeWorldZ
        );
        ballGroup.rotation.set(0, sim.pokeYaw, 0);
        ballHandle.ledMat.emissive.setHex(0xef4444);
        ballHandle.ledMat.emissiveIntensity = 1.2;

        if (p >= 1) {
          soundEngine.playBounce();
          sim.pokeVisible = false;
          sim.phase = 'wobbling';
          setPhase('wobbling');
          sim.wobbleTimer = 0;
        }
      } else if (sim.phase === 'wobbling') {
        sim.wobbleTimer += dt;
        const cycle = 0.85;
        const curIdx = Math.floor(sim.wobbleTimer / cycle);
        const localT = (sim.wobbleTimer % cycle) / cycle;

        if (curIdx > sim.wobbleCount && curIdx <= sim.wobbleMax) {
          sim.wobbleCount = curIdx;
          if (curIdx < sim.wobbleMax) {
            soundEngine.playWobble();
          }
        }

        const tilt = localT < 0.45 ? Math.sin(localT * Math.PI * 2.2) * 0.42 : 0;
        ballGroup.position.set(pokeWorldX, 0.24 + Math.abs(tilt) * 0.08, pokeWorldZ);
        ballGroup.rotation.set(0, sim.pokeYaw, tilt);
        ballHandle.ledMat.emissive.setHex(localT < 0.45 ? 0xf59e0b : 0x000000);
        ballHandle.ledMat.emissiveIntensity = localT < 0.45 ? 1.5 : 0;

        if (sim.wobbleTimer >= sim.wobbleMax * cycle) {
          if (sim.wobbleSuccess) {
            soundEngine.playCatchSuccess();
            ballHandle.ledMat.emissive.setHex(0x22c55e);
            ballHandle.ledMat.emissiveIntensity = 1.6;
            spawnBurst3D(new THREE.Vector3(pokeWorldX, 0.4, pokeWorldZ), 0xfde047, 28);
            const summary = recordCatch({
              speciesId: curSpecies.id,
              isShiny: propsRef.current.spawn.isShiny,
              cp: propsRef.current.spawn.cp,
              ball: sim.throwBallType,
              habitat: habitatId,
              quality: sim.wobbleQuality,
              isCurve: sim.isCurveThrow,
              usedPinap: curBerry === 'pinap',
            });
            setCatchSummary(summary);
            sim.phase = 'caught';
            setPhase('caught');
          } else {
            soundEngine.playBreakFree();
            spawnBurst3D(new THREE.Vector3(pokeWorldX, 0.5, pokeWorldZ), 0xffffff, 16);
            if (Math.random() < computeFleeChance(curSpecies)) {
              sim.phase = 'fled';
              setPhase('fled');
            } else {
              sim.pokeVisible = true;
              sim.pokeScale = 1.0;
              sim.phase = 'idle';
              setPhase('idle');
              setActiveBerry(null);
              setCallout('挣脱啦！换个高级球或喂树果试试～');
              window.setTimeout(() => setCallout(null), 1600);
            }
          }
        }
      } else if (sim.phase === 'caught') {
        ballGroup.position.set(pokeWorldX, 0.24, pokeWorldZ);
        ballGroup.rotation.set(0, sim.pokeYaw, 0);
      } else {
        ballGroup.visible = false;
      }

      // Berry feeding flash effect
      if (sim.berryTimer > 0) {
        sim.berryTimer -= dt;
        if (sim.berryTimer <= 0) {
          spawnBurst3D(new THREE.Vector3(pokeWorldX, 1.15, pokeWorldZ), 0xfde047, 14);
        }
      }

      // Update 3D particles
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const pt = sim.particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          scene.remove(pt.mesh);
          (pt.mesh.material as THREE.Material).dispose();
          sim.particles.splice(i, 1);
          continue;
        }
        pt.vel.y -= 6.5 * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        (pt.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - pt.life / pt.maxLife;
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      simRef.current.particles.forEach((p) => {
        scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
      });
      simRef.current.particles = [];
      ballHandle.dispose();
      ptGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      pokeGeo.dispose();
      pokeMat.dispose();
      pokeTex.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
    };
  }, [habitatId, recordCatch, recordThrowStat, species.id, spawn.isShiny, state.inventory.balls]);

  // Pointer Throw Controls on the Three.js container
  const getLocalPt = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      w: rect.width,
      h: rect.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    soundEngine.unlock();
    const sim = simRef.current;
    if (sim.phase !== 'idle') return;
    if ((state.inventory.balls[selectedBall] ?? 0) <= 0) return;

    const pt = getLocalPt(e);
    if (pt.y < pt.h * 0.52) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setShowBerryDrawer(false);
    setShowBallDrawer(false);

    sim.phase = 'dragging';
    setPhase('dragging');
    sim.dragX = pt.x;
    sim.dragY = pt.y;
    sim.curveAccum = 0;
    sim.lastAngle = null;
    sim.pointerHistory = [{ x: pt.x, y: pt.y, t: performance.now() }];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sim = simRef.current;
    if (sim.phase !== 'dragging') return;
    const pt = getLocalPt(e);
    const now = performance.now();

    const dx = pt.x - sim.dragX;
    const dy = pt.y - sim.dragY;
    if (Math.hypot(dx, dy) > 4) {
      const ang = Math.atan2(dy, dx);
      if (sim.lastAngle !== null) {
        let diff = ang - sim.lastAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        sim.curveAccum += diff * 0.7;
      }
      sim.lastAngle = ang;
    }

    sim.dragX = pt.x;
    sim.dragY = pt.y;
    sim.pointerHistory.push({ x: pt.x, y: pt.y, t: now });
    if (sim.pointerHistory.length > 8) sim.pointerHistory.shift();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const sim = simRef.current;
    if (sim.phase !== 'dragging') return;

    const pt = getLocalPt(e);
    const hist = sim.pointerHistory;
    const oldest = hist[0] || { x: pt.x, y: pt.y, t: performance.now() - 40 };
    const dt = Math.max(0.016, (performance.now() - oldest.t) / 1000);
    const vxPx = (pt.x - oldest.x) / dt;
    const vyPx = (pt.y - oldest.y) / dt;

    if (vyPx > -150 && pt.y > pt.h * 0.7) {
      sim.phase = 'idle';
      setPhase('idle');
      return;
    }

    if (!consumeBall(selectedBall)) {
      sim.phase = 'idle';
      setPhase('idle');
      return;
    }

    soundEngine.playThrow();
    const isCurve = Math.abs(sim.curveAccum) > 2.0;
    const euler = new THREE.Euler(sim.camPitch, sim.camYaw, 0, 'YXZ');
    const camFwd = new THREE.Vector3(0, 0, -1).applyEuler(euler);
    const camRight = new THREE.Vector3(1, 0, 0).applyEuler(euler);
    const camUp = new THREE.Vector3(0, 1, 0).applyEuler(euler);

    const nx = (pt.x / pt.w) * 2 - 1;
    const ny = -(pt.y / pt.h) * 2 + 1;
    sim.ballPos
      .set(0, 1.35, 0)
      .addScaledVector(camFwd, 1.85)
      .addScaledVector(camRight, nx * 0.95)
      .addScaledVector(camUp, ny * 0.85);

    const fwdSpeed = THREE.MathUtils.clamp(Math.abs(vyPx) / 160, 4.6, 8.6);
    const upSpeed = THREE.MathUtils.clamp(Math.abs(vyPx) / 210, 3.6, 6.2);
    const sideSpeed = THREE.MathUtils.clamp(vxPx / 260, -2.8, 2.8);

    sim.ballVel
      .set(0, 0, 0)
      .addScaledVector(camFwd, fwdSpeed)
      .addScaledVector(camUp, upSpeed)
      .addScaledVector(camRight, sideSpeed);

    sim.throwBallType = selectedBall;
    sim.isCurveThrow = isCurve;
    sim.ballSpin = isCurve ? 16 * Math.sign(sim.curveAccum) : 4;
    sim.phase = 'throwing';
    setPhase('throwing');
  };

  const totalBalls =
    state.inventory.balls.pokeball +
    state.inventory.balls.greatball +
    state.inventory.balls.ultraball +
    state.inventory.balls.masterball;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900">
      <div
        className="relative w-full max-w-[430px] h-[100dvh] overflow-hidden shadow-2xl"
        style={{
          background: arEnabled
            ? '#0F172A'
            : `linear-gradient(180deg, ${habitat.skyTop} 0%, ${habitat.skyBottom} 52%, ${habitat.groundTop} 53%, ${habitat.groundBottom} 100%)`,
        }}
      >
        {/* Live AR Video Backdrop */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 w-full h-full object-cover z-0 ${arEnabled ? 'block' : 'hidden'}`}
        />

        {/* Three.js 3D WebGL Layer */}
        <div
          ref={mountRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="absolute inset-0 w-full h-full z-10 touch-none"
        />

        {/* Top HUD */}
        <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              stopCamera();
              onExit(false);
            }}
            className="pointer-events-auto flex items-center gap-1 px-3 py-2 rounded-full bg-white/85 backdrop-blur-md text-slate-700 text-xs font-bold shadow-md border border-white cursor-pointer active:scale-95"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>逃跑</span>
          </button>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            {gyroEnabled && (
              <button
                type="button"
                onClick={recenterPokemon}
                className="flex items-center gap-1 px-2.5 py-2 rounded-full bg-white/85 backdrop-blur-md text-slate-700 text-xs font-bold shadow-md border border-white cursor-pointer active:scale-95"
                title="居中宝可梦"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>居中</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleTakePhoto}
              className="px-3 py-2 rounded-full bg-white/85 backdrop-blur-md text-slate-700 text-xs font-bold shadow-md border border-white cursor-pointer active:scale-95"
            >
              📸 合影
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playTap();
                if (arEnabled) {
                  stopCamera();
                  setArEnabled(false);
                } else {
                  startCamera(false);
                }
              }}
              className={`flex items-center gap-1 px-3 py-2 rounded-full text-xs font-bold shadow-md border cursor-pointer active:scale-95 transition-colors ${
                arEnabled
                  ? 'bg-emerald-500 text-white border-emerald-300'
                  : 'bg-white/85 backdrop-blur-md text-slate-700 border-white'
              }`}
            >
              {arEnabled ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
              <span>AR 实景</span>
            </button>
          </div>
        </div>

        {/* Nameplate */}
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center">
          <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/85 backdrop-blur-md shadow-md border border-white">
            {spawn.isShiny && <Sparkles className="w-3.5 h-3.5 text-amber-500" />}
            <span className="text-sm font-extrabold text-slate-800">{species.nameZh}</span>
            <span className="text-xs font-bold text-amber-600">CP {spawn.cp}</span>
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            {species.types.map((t) => (
              <TypeBadge key={t} type={t} />
            ))}
            {activeBerry && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/90 text-slate-700 shadow-sm">
                {BERRY_CONFIGS[activeBerry].emoji} {BERRY_CONFIGS[activeBerry].shortEffect}
              </span>
            )}
          </div>
        </div>

        {/* iOS Gyroscope permission button */}
        {needsGyroPermission && !gyroEnabled && (
          <button
            type="button"
            onClick={requestIosGyro}
            className="absolute top-32 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-sky-500 text-white text-xs font-bold shadow-lg cursor-pointer animate-pulse"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>开启陀螺仪环视找怪</span>
          </button>
        )}

        {/* Offscreen Finder Arrows when Pokémon is outside FOV */}
        {offscreenDir === 'left' && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 z-20 px-3 py-2 rounded-full bg-amber-400/95 text-slate-900 text-xs font-extrabold shadow-lg animate-pulse pointer-events-none">
            ◀ 往左转找找看
          </div>
        )}
        {offscreenDir === 'right' && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 px-3 py-2 rounded-full bg-amber-400/95 text-slate-900 text-xs font-extrabold shadow-lg animate-pulse pointer-events-none">
            往右转找找看 ▶
          </div>
        )}

        {/* Callout Banner */}
        {callout && (
          <div className="absolute top-40 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-white font-extrabold text-sm shadow-lg whitespace-nowrap animate-bounce">
            {callout}
          </div>
        )}

        {/* Toast */}
        {toastMsg && (
          <div className="absolute top-28 left-4 right-4 z-30 pointer-events-none flex justify-center">
            <div className="px-3.5 py-2 rounded-2xl bg-slate-900/85 text-white text-xs font-semibold text-center shadow-lg backdrop-blur-md">
              {toastMsg}
            </div>
          </div>
        )}

        {/* Empty balls prompt */}
        {totalBalls === 0 && phase === 'idle' && (
          <div className="absolute bottom-28 left-4 right-4 z-30 flex flex-col items-center">
            <div className="bg-white/95 rounded-2xl p-4 shadow-xl border border-rose-100 text-center max-w-[300px]">
              <p className="text-xs font-bold text-slate-700">背包里没有精灵球啦！</p>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onOpenPokestopShortcut();
                }}
                className="mt-2.5 px-4 py-2 rounded-xl bg-sky-500 text-white text-xs font-bold shadow-md cursor-pointer"
              >
                返回去补给站免费领球
              </button>
            </div>
          </div>
        )}

        {/* Bottom Trays */}
        {phase !== 'caught' && phase !== 'fled' && (
          <div className="absolute bottom-5 left-4 right-4 z-20 flex items-end justify-between pointer-events-none">
            <div className="relative pointer-events-auto">
              {showBerryDrawer && (
                <div className="absolute bottom-16 left-0 bg-white/95 backdrop-blur-md rounded-2xl p-2 shadow-xl border border-white flex flex-col gap-1.5 w-44">
                  {BERRY_ORDER.map((bId) => {
                    const cfg = BERRY_CONFIGS[bId];
                    const count = state.inventory.berries[bId] ?? 0;
                    return (
                      <button
                        key={bId}
                        type="button"
                        disabled={count <= 0}
                        onClick={() => handleUseBerry(bId)}
                        className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors ${
                          count > 0
                            ? 'hover:bg-amber-50 active:scale-95 cursor-pointer'
                            : 'opacity-40 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{cfg.emoji}</span>
                          <div>
                            <div className="text-xs font-bold text-slate-800">{cfg.name}</div>
                            <div className="text-[10px] text-slate-500">{cfg.shortEffect}</div>
                          </div>
                        </div>
                        <span className="text-xs font-extrabold text-slate-600">×{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setShowBallDrawer(false);
                  setShowBerryDrawer((v) => !v);
                }}
                className="w-13 h-13 rounded-2xl bg-white/90 backdrop-blur-md shadow-lg border-2 border-white flex flex-col items-center justify-center cursor-pointer active:scale-95"
              >
                <span className="text-xl leading-none">
                  {activeBerry ? BERRY_CONFIGS[activeBerry].emoji : '🍓'}
                </span>
                <span className="text-[10px] font-bold text-slate-600 mt-0.5">树果</span>
              </button>
            </div>

            {phase === 'idle' && totalBalls > 0 && (
              <div className="mb-1 px-3 py-1 rounded-full bg-slate-900/50 text-white text-[11px] font-semibold backdrop-blur-sm">
                按住 3D 精灵球上滑丢出 · 画圈旋转球
              </div>
            )}

            <div className="relative pointer-events-auto">
              {showBallDrawer && (
                <div className="absolute bottom-16 right-0 bg-white/95 backdrop-blur-md rounded-2xl p-2 shadow-xl border border-white flex flex-col gap-1.5 w-44">
                  {BALL_ORDER.map((bId) => {
                    const cfg = BALL_CONFIGS[bId];
                    const count = state.inventory.balls[bId] ?? 0;
                    const active = selectedBall === bId;
                    return (
                      <button
                        key={bId}
                        type="button"
                        disabled={count <= 0}
                        onClick={() => {
                          soundEngine.playTap();
                          setSelectedBall(bId);
                          setShowBallDrawer(false);
                        }}
                        className={`flex items-center justify-between px-2.5 py-2 rounded-xl transition-colors ${
                          active ? 'bg-sky-50 border border-sky-200' : ''
                        } ${count > 0 ? 'hover:bg-slate-50 cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}
                      >
                        <div className="flex items-center gap-2">
                          <PokeballIcon type={bId} size={22} />
                          <span className="text-xs font-bold text-slate-800">{cfg.name}</span>
                        </div>
                        <span className="text-xs font-extrabold text-sky-600">×{count}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setShowBerryDrawer(false);
                  setShowBallDrawer((v) => !v);
                }}
                className="w-13 h-13 rounded-2xl bg-white/90 backdrop-blur-md shadow-lg border-2 border-white flex flex-col items-center justify-center cursor-pointer active:scale-95 relative"
              >
                <PokeballIcon type={selectedBall} size={26} />
                <span className="text-[10px] font-extrabold text-slate-700">
                  ×{state.inventory.balls[selectedBall] ?? 0}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Catch Summary Modal */}
        {phase === 'caught' && catchSummary && (
          <div className="absolute inset-0 z-40 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-5">
            <div className="w-full max-w-[340px] bg-[#FFFDF7] rounded-[32px] p-6 shadow-2xl border-2 border-white text-center flex flex-col items-center">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-extrabold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>收服成功！</span>
              </div>

              <div className="relative my-3">
                <img
                  src={getSpriteUrl(species.id, spawn.isShiny)}
                  alt={species.nameZh}
                  className="w-28 h-28 object-contain drop-shadow-md animate-float-slow"
                />
                {spawn.isShiny && (
                  <span className="absolute top-0 right-0 px-2 py-0.5 rounded-full bg-amber-300 text-amber-950 text-[10px] font-extrabold shadow">
                    ★ 闪光
                  </span>
                )}
              </div>

              <h3 className="text-xl font-extrabold text-slate-800">{species.nameZh}</h3>
              <p className="text-xs font-bold text-amber-600 mt-0.5">CP {catchSummary.caught.cp}</p>

              {catchSummary.isNewPokedex && (
                <div className="mt-2 px-3 py-1 rounded-xl bg-sky-100 text-sky-700 text-xs font-bold">
                  📖 新登录关都图鉴 #{String(species.id).padStart(3, '0')}！
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 w-full mt-4 bg-amber-50/80 rounded-2xl p-3 border border-amber-100">
                <div>
                  <div className="text-[11px] text-slate-500">经验值</div>
                  <div className="text-sm font-extrabold text-sky-600">+{catchSummary.xpEarned}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">糖果</div>
                  <div className="text-sm font-extrabold text-amber-600">+{catchSummary.candiesEarned}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">星尘</div>
                  <div className="text-sm font-extrabold text-purple-600">+{catchSummary.stardustEarned}</div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  stopCamera();
                  onExit(true);
                }}
                className="w-full mt-5 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white font-bold text-sm shadow-lg cursor-pointer active:scale-[0.98]"
              >
                太棒了！继续探索街道
              </button>
            </div>
          </div>
        )}

        {/* Fled Modal */}
        {phase === 'fled' && (
          <div className="absolute inset-0 z-40 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-5">
            <div className="w-full max-w-[320px] bg-[#FFFDF7] rounded-[28px] p-6 shadow-2xl border-2 border-white text-center">
              <div className="text-3xl mb-2">💨</div>
              <h3 className="text-lg font-extrabold text-slate-800">{species.nameZh} 溜走了...</h3>
              <p className="text-xs text-slate-500 mt-1.5">别灰心，沿着街道继续走还会再遇到的！</p>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onExit(true);
                }}
                className="w-full mt-5 py-3 rounded-2xl bg-slate-800 text-white font-bold text-sm cursor-pointer"
              >
                返回地图
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
