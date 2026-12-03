import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EyeOff } from 'lucide-react';
import { ThunderHammer } from './ThunderHammer';
import { useHammerPet } from '../context/HammerPetContext';
import { playHammerSound } from '../utils/hammerSound';

interface Hammer3DSceneProps {
  height?: number;
  allowMinimize?: boolean;
}

function canUseWebGL(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function createForgedMetalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#7e7e7e';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const grain = 115 + Math.floor(Math.sin(y * 0.65) * 10 + (Math.random() - 0.5) * 22);
      ctx.fillStyle = `rgb(${grain},${grain},${grain})`;
      ctx.fillRect(0, y, 256, 1);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 48; i++) {
      const x1 = Math.random() * 256;
      const y1 = Math.random() * 256;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (Math.random() - 0.5) * 36, y1 + (Math.random() - 0.5) * 8);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090a0e);

  const overhead = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 7),
    new THREE.MeshBasicMaterial({ color: 0xf4f1ea, side: THREE.DoubleSide })
  );
  overhead.position.set(0, 6, 1.5);
  overhead.rotation.x = Math.PI / 2;

  const goldSide = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 10),
    new THREE.MeshBasicMaterial({ color: 0xd4b46a, side: THREE.DoubleSide })
  );
  goldSide.position.set(-6, 1, 2);
  goldSide.rotation.y = Math.PI / 2;

  const silverSide = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 10),
    new THREE.MeshBasicMaterial({ color: 0xa5abb8, side: THREE.DoubleSide })
  );
  silverSide.position.set(6, 0, 2);
  silverSide.rotation.y = -Math.PI / 2;

  envScene.add(overhead, goldSide, silverSide);
  const target = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  [overhead, goldSide, silverSide].forEach((m) => {
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
  return target;
}

function buildBoltPoints(radius: number, seed: number): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const segments = 14;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI * 1.45 + seed * 1.8;
    const jitter = i === 0 || i === segments ? 0 : Math.sin(i * 12.7 + seed * 6.3) * 0.14;
    const r = radius + jitter;
    const y = (t - 0.5) * 1.55 + Math.cos(i * 6.1 + seed) * 0.12;
    pts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }
  return pts;
}

export const Hammer3DScene: React.FC<Hammer3DSceneProps> = ({
  height = 290,
  allowMinimize = true,
}) => {
  const { petVisible, setPetVisible, soundEnabled, volume, lastReaction } = useHammerPet();
  const stageRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState<boolean>(() => !canUseWebGL());

  // Live animation state (refs prevent React re-render overhead)
  const soundRef = useRef(soundEnabled);
  const volumeRef = useRef(volume);
  const rotTargetRef = useRef({ x: 0.16, y: 0.34 });
  const rotVelRef = useRef({ x: 0, y: 0 });
  const cursorTiltRef = useRef({ x: 0, y: 0 });
  const zoomTargetRef = useRef(5.3);
  const hoveredRef = useRef(false);
  const draggingRef = useRef(false);

  // Pet state timers & reaction amplitudes
  const lastActivityRef = useRef<number>(Date.now());
  const sleepingRef = useRef<boolean>(false);
  const clickPulseRef = useRef<number>(0);
  const awakenSpinRef = useRef<number>(0);
  const surgePulseRef = useRef<number>(0);
  const successPulseRef = useRef<number>(0);
  const errorShakeRef = useRef<number>(0);
  const shockScaleRef = useRef<number>(0);

  useEffect(() => {
    soundRef.current = soundEnabled;
    volumeRef.current = volume;
  }, [soundEnabled, volume]);

  // React to global application events (QR / Barcode success & validation errors)
  useEffect(() => {
    if (!lastReaction) return;
    lastActivityRef.current = Date.now();
    if (sleepingRef.current) {
      sleepingRef.current = false;
    }
    if (lastReaction.type === 'success') {
      successPulseRef.current = 1.0;
      awakenSpinRef.current = Math.PI * 2;
    } else if (lastReaction.type === 'error') {
      errorShakeRef.current = 1.0;
    } else if (lastReaction.type === 'awaken') {
      awakenSpinRef.current = Math.PI * 2;
      clickPulseRef.current = 0.8;
    } else if (lastReaction.type === 'surge') {
      surgePulseRef.current = 1.3;
      shockScaleRef.current = 0.06;
    }
  }, [lastReaction]);

  useEffect(() => {
    if (!petVisible || fallback) return;
    const stage = stageRef.current;
    const host = hostRef.current;
    if (!stage || !host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    const initW = host.clientWidth || 320;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTarget = createStudioEnvironment(renderer);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(34, initW / height, 0.1, 50);
    camera.position.set(0, 0.1, zoomTargetRef.current);

    // Subtle controlled lighting
    scene.add(new THREE.AmbientLight(0xa5abb8, 0.48));
    const keyLight = new THREE.DirectionalLight(0xf4f1ea, 2.1);
    keyLight.position.set(3, 5, 4);
    scene.add(keyLight);

    const goldRim = new THREE.PointLight(0xd4b46a, 4.8, 13);
    goldRim.position.set(-2.5, 1.4, 2.4);
    scene.add(goldRim);

    const violetRim = new THREE.PointLight(0x7c5cdb, 2.8, 11);
    violetRim.position.set(2.7, -1.2, 1.8);
    scene.add(violetRim);

    const root = new THREE.Group();
    root.rotation.z = -0.32;
    root.scale.setScalar(0.05);
    scene.add(root);

    const bumpTex = createForgedMetalTexture();

    // Realistic PBR Materials
    const forgedSteelMat = new THREE.MeshStandardMaterial({
      color: 0x262b36,
      metalness: 0.9,
      roughness: 0.28,
      bumpMap: bumpTex,
      bumpScale: 0.018,
      envMapIntensity: 1.45,
    });

    const silverEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xb8becb,
      metalness: 0.95,
      roughness: 0.18,
      envMapIntensity: 1.65,
    });

    const darkCoreMat = new THREE.MeshStandardMaterial({
      color: 0x0e1118,
      metalness: 0.78,
      roughness: 0.4,
      bumpMap: bumpTex,
      bumpScale: 0.02,
    });

    const wrapHandleMat = new THREE.MeshStandardMaterial({
      color: 0x151821,
      metalness: 0.35,
      roughness: 0.72,
      bumpMap: bumpTex,
      bumpScale: 0.025,
    });

    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xd4b46a,
      emissive: 0xd4b46a,
      emissiveIntensity: 1.15,
      metalness: 0.8,
      roughness: 0.2,
    });

    const pommelCrystalMat = new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      emissive: 0x7c5cdb,
      emissiveIntensity: 1.1,
      roughness: 0.15,
    });

    // Rectangular Forged Hammerhead with Beveled Chamfer Silhouette (matching reference image)
    const headShape = new THREE.Shape();
    headShape.moveTo(-0.88, -0.44);
    headShape.lineTo(0.88, -0.44);
    headShape.lineTo(0.98, -0.32);
    headShape.lineTo(0.98, 0.32);
    headShape.lineTo(0.88, 0.44);
    headShape.lineTo(-0.88, 0.44);
    headShape.lineTo(-0.98, 0.32);
    headShape.lineTo(-0.98, -0.32);
    headShape.closePath();

    const headGeo = new THREE.ExtrudeGeometry(headShape, {
      depth: 0.88,
      bevelEnabled: true,
      bevelThickness: 0.075,
      bevelSize: 0.06,
      bevelSegments: 3,
    });
    headGeo.center();
    const headMesh = new THREE.Mesh(headGeo, forgedSteelMat);
    headMesh.position.y = 0.76;
    root.add(headMesh);

    // Recessed Dark Core Plates
    const faceInset = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.56, 1.07), darkCoreMat);
    faceInset.position.y = 0.76;
    root.add(faceInset);

    // Silver Metallic Bevel Caps & Top Spine
    const capGeo = new THREE.BoxGeometry(0.14, 0.72, 0.86);
    const leftCap = new THREE.Mesh(capGeo, silverEdgeMat);
    leftCap.position.set(-1.05, 0.76, 0);
    const rightCap = new THREE.Mesh(capGeo, silverEdgeMat);
    rightCap.position.set(1.05, 0.76, 0);
    const topSpine = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.46), silverEdgeMat);
    topSpine.position.y = 1.29;
    root.add(leftCap, rightCap, topSpine);

    // Engraved Runic Symbols (front & back)
    const runeCenter = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 1.095), runeMat);
    runeCenter.position.set(0, 0.76, 0);
    const runeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.3, 1.095), runeMat);
    runeLeft.position.set(-0.38, 0.76, 0);
    runeLeft.rotation.z = 0.35;
    const runeRight = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.3, 1.095), runeMat);
    runeRight.position.set(0.38, 0.76, 0);
    runeRight.rotation.z = -0.35;
    root.add(runeCenter, runeLeft, runeRight);

    // Neck Collar + Detailed Wrapped Handle + Metallic Rings
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.22, 8), silverEdgeMat);
    collar.position.y = 0.22;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 1.72, 16), wrapHandleMat);
    handle.position.y = -0.7;
    root.add(collar, handle);

    [-0.18, -0.52, -0.86, -1.2, -1.46].forEach((ry) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.022, 10, 24), silverEdgeMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      root.add(ring);
    });

    // Pommel Guard & Crystal
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.22, 8), silverEdgeMat);
    pommel.position.y = -1.62;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), pommelCrystalMat);
    crystal.position.y = -1.82;
    root.add(pommel, crystal);

    // Subtle Controlled Lightning Arcs & Shockwave Ring
    const auraGroup = new THREE.Group();
    auraGroup.position.y = 0.76;
    root.add(auraGroup);

    const boltMat1 = new THREE.LineBasicMaterial({ color: 0xd4b46a, transparent: true, opacity: 0 });
    const boltMat2 = new THREE.LineBasicMaterial({ color: 0x7c5cdb, transparent: true, opacity: 0 });
    const boltGeo1 = new THREE.BufferGeometry().setFromPoints(buildBoltPoints(1.26, 1));
    const boltGeo2 = new THREE.BufferGeometry().setFromPoints(buildBoltPoints(1.34, 4));
    auraGroup.add(new THREE.Line(boltGeo1, boltMat1), new THREE.Line(boltGeo2, boltMat2));

    const shockMat = new THREE.MeshBasicMaterial({ color: 0xd4b46a, transparent: true, opacity: 0 });
    const shockwave = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.032, 8, 48), shockMat);
    shockwave.position.y = 0.76;
    root.add(shockwave);

    const floorShadowMat = new THREE.MeshBasicMaterial({ color: 0xd4b46a, transparent: true, opacity: 0.09 });
    const floorShadow = new THREE.Mesh(new THREE.CircleGeometry(1.05, 24), floorShadowMat);
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = -2.1;
    scene.add(floorShadow);

    // Direct Interaction Handlers
    const wakeIfSleeping = () => {
      lastActivityRef.current = Date.now();
      if (sleepingRef.current) {
        sleepingRef.current = false;
        clickPulseRef.current = 0.5;
        playHammerSound('wake', soundRef.current, volumeRef.current);
      }
    };

    const activePointers = new Map<number, { x: number; y: number }>();
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let prevPinch = 0;
    let clickTimer: number | null = null;

    const onPointerDown = (e: PointerEvent) => {
      wakeIfSleeping();
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      if (activePointers.size === 1) {
        draggingRef.current = true;
        downX = lastX = e.clientX;
        downY = lastY = e.clientY;
        rotVelRef.current = { x: 0, y: 0 };
      } else if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        prevPinch = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (prevPinch > 0) {
          zoomTargetRef.current = THREE.MathUtils.clamp(zoomTargetRef.current + (prevPinch - dist) * 0.014, 3.6, 7.2);
        }
        prevPinch = dist;
        return;
      }
      if (draggingRef.current) {
        wakeIfSleeping();
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        rotTargetRef.current.y += dx * 0.011;
        rotTargetRef.current.x = THREE.MathUtils.clamp(rotTargetRef.current.x + dy * 0.011, -1.1, 1.1);
        rotVelRef.current = { x: dy * 0.0022, y: dx * 0.0022 };
      }
    };

    // Global cursor proximity tracking (ROG OMNI-style natural tilt toward cursor)
    const onGlobalPointerMove = (e: PointerEvent) => {
      if (draggingRef.current) return;
      const rect = stage.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = THREE.MathUtils.clamp((e.clientX - cx) / 520, -1, 1);
      const ny = THREE.MathUtils.clamp((e.clientY - cy) / 420, -1, 1);
      cursorTiltRef.current = { x: ny * 0.22, y: nx * 0.36 };
      if (Math.hypot(e.clientX - cx, e.clientY - cy) < 260) {
        wakeIfSleeping();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) prevPinch = 0;
      if (activePointers.size === 0) {
        const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        draggingRef.current = false;
        if (moved < 6 && e.button === 0) {
          if (clickTimer !== null) {
            window.clearTimeout(clickTimer);
            clickTimer = null;
            // Double click: Lightning Surge + Awaken Spin
            surgePulseRef.current = 1.4;
            awakenSpinRef.current = Math.PI * 2;
            shockScaleRef.current = 0.06;
            playHammerSound('surge', soundRef.current, volumeRef.current);
          } else {
            clickTimer = window.setTimeout(() => {
              clickTimer = null;
              clickPulseRef.current = 1.0;
              playHammerSound('click', soundRef.current, volumeRef.current);
            }, 220);
          }
        }
      }
    };

    const onStageEnter = () => {
      hoveredRef.current = true;
      wakeIfSleeping();
      playHammerSound('hover', soundRef.current, volumeRef.current);
    };

    const onStageLeave = () => {
      hoveredRef.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.shiftKey) return;
      e.preventDefault();
      wakeIfSleeping();
      zoomTargetRef.current = THREE.MathUtils.clamp(zoomTargetRef.current + e.deltaY * 0.004, 3.6, 7.2);
    };

    const domEl = renderer.domElement;
    domEl.style.touchAction = 'none';
    domEl.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('mouseenter', onStageEnter);
    stage.addEventListener('mouseleave', onStageLeave);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointermove', onGlobalPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth || initW;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', onResize);

    let isVisible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(stage);

    let rafId = 0;
    const clock = new THREE.Clock();
    let frame = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden || !isVisible) return;

      const t = clock.getElapsedTime();
      frame++;

      // Check sleep transition (25s inactivity)
      if (!sleepingRef.current && Date.now() - lastActivityRef.current > 25000) {
        sleepingRef.current = true;
        playHammerSound('sleep', soundRef.current, volumeRef.current);
      }

      if (root.scale.x < 0.995) {
        root.scale.setScalar(THREE.MathUtils.lerp(root.scale.x, 1, 0.09));
      }

      if (!draggingRef.current) {
        rotTargetRef.current.y += rotVelRef.current.y;
        rotTargetRef.current.x = THREE.MathUtils.clamp(rotTargetRef.current.x + rotVelRef.current.x, -1.1, 1.1);
        rotVelRef.current.x *= 0.93;
        rotVelRef.current.y *= 0.93;
      }

      // Smoothly unwind spin animations
      if (awakenSpinRef.current > 0.01) {
        const step = awakenSpinRef.current * 0.14;
        rotTargetRef.current.y += step;
        awakenSpinRef.current -= step;
      }

      clickPulseRef.current = Math.max(0, clickPulseRef.current - 0.045);
      surgePulseRef.current = Math.max(0, surgePulseRef.current - 0.025);
      successPulseRef.current = Math.max(0, successPulseRef.current - 0.024);
      errorShakeRef.current = Math.max(0, errorShakeRef.current - 0.045);

      const isSleeping = sleepingRef.current;
      const idleFloat = isSleeping ? -0.18 + Math.sin(t * 0.9) * 0.03 : Math.sin(t * 1.9) * 0.085;
      const idleRot = isSleeping ? 0 : Math.sin(t * 0.7) * 0.12;
      const clickBounce = Math.sin(clickPulseRef.current * Math.PI) * 0.18;
      const successLift = Math.sin(successPulseRef.current * Math.PI) * 0.24;
      const errorShakeX = errorShakeRef.current > 0 ? Math.sin(t * 48) * errorShakeRef.current * 0.12 : 0;

      root.position.y = idleFloat + clickBounce + successLift;
      root.position.x = errorShakeX;
      root.rotation.y = THREE.MathUtils.lerp(
        root.rotation.y,
        rotTargetRef.current.y + idleRot + (isSleeping ? 0 : cursorTiltRef.current.y),
        0.1
      );
      root.rotation.x = THREE.MathUtils.lerp(
        root.rotation.x,
        (isSleeping ? 0.28 : rotTargetRef.current.x + cursorTiltRef.current.x),
        0.1
      );

      camera.position.z = THREE.MathUtils.lerp(camera.position.z, zoomTargetRef.current, 0.12);

      // Material & Energy states
      const hoverBoost = hoveredRef.current ? 0.5 : 0;
      const boost = clickPulseRef.current * 0.9 + surgePulseRef.current * 1.9 + successPulseRef.current * 1.4 + hoverBoost;

      if (errorShakeRef.current > 0.1) {
        runeMat.emissive.setHex(0xdc5252);
        runeMat.emissiveIntensity = 1.6 * errorShakeRef.current + 0.5;
      } else if (successPulseRef.current > 0.1) {
        runeMat.emissive.setHex(0x22a06b);
        runeMat.emissiveIntensity = 1.8;
      } else {
        runeMat.emissive.setHex(0xd4b46a);
        runeMat.emissiveIntensity = isSleeping ? 0.25 : 0.95 + Math.sin(t * 3.2) * 0.22 + boost;
      }

      pommelCrystalMat.emissiveIntensity = isSleeping ? 0.2 : 0.9 + boost;
      goldRim.intensity = isSleeping ? 2.2 : 4.6 + boost * 2.8;
      violetRim.intensity = isSleeping ? 1.0 : 2.6 + surgePulseRef.current * 3.5;

      // Occasional subtle idle lightning + active surge lightning
      const occasionalIdleSpark = !isSleeping && Math.sin(t * 1.7) > 0.96 ? 0.45 : 0;
      const boltOpacity = Math.min(0.92, surgePulseRef.current * 0.8 + hoverBoost * 0.35 + occasionalIdleSpark);
      boltMat1.opacity = boltOpacity;
      boltMat2.opacity = boltOpacity * 0.75;
      auraGroup.rotation.y = t * (0.8 + surgePulseRef.current * 2.2);
      if (boltOpacity > 0.05 && frame % 5 === 0) {
        boltGeo1.setFromPoints(buildBoltPoints(1.24 + surgePulseRef.current * 0.15, t * 2.5));
        boltGeo2.setFromPoints(buildBoltPoints(1.32 + surgePulseRef.current * 0.18, t * 3.3 + 4));
      }

      if (shockScaleRef.current > 0) {
        shockScaleRef.current += 0.1;
        shockwave.scale.setScalar(shockScaleRef.current);
        shockMat.opacity = Math.max(0, 0.9 - shockScaleRef.current / 3.0);
        if (shockScaleRef.current >= 3.0) {
          shockScaleRef.current = 0;
          shockMat.opacity = 0;
        }
      }

      floorShadowMat.opacity = isSleeping ? 0.04 : 0.08 + boost * 0.04;
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      if (clickTimer !== null) window.clearTimeout(clickTimer);
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      domEl.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('mouseenter', onStageEnter);
      stage.removeEventListener('mouseleave', onStageLeave);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointermove', onGlobalPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
      bumpTex.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [petVisible, fallback, height]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    lastActivityRef.current = Date.now();
    sleepingRef.current = false;
    if (e.key === 'ArrowLeft') { e.preventDefault(); rotTargetRef.current.y -= 0.25; }
    else if (e.key === 'ArrowRight') { e.preventDefault(); rotTargetRef.current.y += 0.25; }
    else if (e.key === 'ArrowUp') { e.preventDefault(); rotTargetRef.current.x = THREE.MathUtils.clamp(rotTargetRef.current.x - 0.18, -1.1, 1.1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); rotTargetRef.current.x = THREE.MathUtils.clamp(rotTargetRef.current.x + 0.18, -1.1, 1.1); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomTargetRef.current = THREE.MathUtils.clamp(zoomTargetRef.current - 0.4, 3.6, 7.2); }
    else if (e.key === '-') { e.preventDefault(); zoomTargetRef.current = THREE.MathUtils.clamp(zoomTargetRef.current + 0.4, 3.6, 7.2); }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      clickPulseRef.current = 1.0;
      playHammerSound('click', soundRef.current, volumeRef.current);
    } else if (e.key.toLowerCase() === 's') {
      surgePulseRef.current = 1.4;
      awakenSpinRef.current = Math.PI * 2;
      shockScaleRef.current = 0.06;
      playHammerSound('surge', soundRef.current, volumeRef.current);
    } else if (e.key.toLowerCase() === 'r') {
      rotTargetRef.current = { x: 0.16, y: 0.34 };
      zoomTargetRef.current = 5.3;
    }
  };

  if (!petVisible) return null;

  if (fallback) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height, position: 'relative' }}>
        <ThunderHammer size={Math.min(height - 20, 175)} interactive />
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      role="img"
      aria-label="Interactive THOR ARISE 3D Hammer Pet. Drag to rotate, click to interact, double-click to awaken, or use arrow keys."
      style={{
        position: 'relative',
        width: '100%',
        height,
        outline: 'none',
      }}
    >
      <div
        ref={hostRef}
        style={{
          width: '100%',
          height: '100%',
          cursor: 'grab',
        }}
      />
      {allowMinimize && (
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setPetVisible(false)}
          title="Hide 3D Hammer Pet (re-enable anytime in Settings)"
          aria-label="Hide 3D Hammer Pet"
          style={{
            position: 'absolute',
            top: '4px',
            right: '4px',
            padding: '6px',
            opacity: 0.45,
          }}
        >
          <EyeOff size={14} />
        </button>
      )}
    </div>
  );
};

export default Hammer3DScene;
