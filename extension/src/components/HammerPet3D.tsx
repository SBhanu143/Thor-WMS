import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThunderHammer } from './ThunderHammer';
import { playHammerSound } from '../utils/hammerSound';

export type ExtHammerReaction = 'idle' | 'awaken' | 'surge' | 'success' | 'error';

interface HammerPet3DProps {
  soundEnabled: boolean;
  volume: number;
  reducedMotion?: 'auto' | 'on' | 'off';
  reaction?: { type: ExtHammerReaction; id: number } | null;
}

function createProceduralEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090b10);

  const warmPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ color: 0xf4e3b8 })
  );
  warmPanel.position.set(4, 5, 5);
  warmPanel.lookAt(0, 0, 0);
  envScene.add(warmPanel);

  const silverPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ color: 0x8d97ab })
  );
  silverPanel.position.set(-5, 2, 4);
  silverPanel.lookAt(0, 0, 0);
  envScene.add(silverPanel);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export const HammerPet3D: React.FC<HammerPet3DProps> = ({
  soundEnabled,
  volume,
  reducedMotion = 'auto',
  reaction,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const soundRef = useRef({ enabled: soundEnabled, volume });
  soundRef.current = { enabled: soundEnabled, volume };

  const animRef = useRef({
    dragSpinX: 0,
    dragSpinY: 0,
    pointerX: 0,
    pointerY: 0,
    hovered: false,
    surge: 0,
    flashColor: null as number | null,
    flashTimer: 0,
    sleeping: false,
    lastInteractTs: performance.now(),
  });

  useEffect(() => {
    if (!reaction) return;
    const s = animRef.current;
    s.lastInteractTs = performance.now();
    if (s.sleeping) {
      s.sleeping = false;
      playHammerSound('wake', soundRef.current.enabled, soundRef.current.volume);
    }
    if (reaction.type === 'awaken' || reaction.type === 'surge') {
      s.surge = 1;
      s.flashColor = 0xd4b46a;
      s.flashTimer = 0.7;
      playHammerSound(reaction.type, soundRef.current.enabled, soundRef.current.volume);
    } else if (reaction.type === 'success') {
      s.surge = 0.85;
      s.flashColor = 0x22a06b;
      s.flashTimer = 0.85;
      playHammerSound('success', soundRef.current.enabled, soundRef.current.volume);
    } else if (reaction.type === 'error') {
      s.surge = 0.65;
      s.flashColor = 0xdc5252;
      s.flashTimer = 0.85;
      playHammerSound('error', soundRef.current.enabled, soundRef.current.volume);
    }
  }, [reaction]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      reducedMotion === 'on' ||
      (reducedMotion === 'auto' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(container.clientWidth, 260);
    const height = 160;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 0.25, 6.2);

    const envTex = createProceduralEnv(renderer);
    scene.environment = envTex;

    const keyLight = new THREE.DirectionalLight(0xfff1d0, 2.2);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xaab4ca, 1.3);
    rimLight.position.set(-4, 2, -3);
    scene.add(rimLight);

    const runeLight = new THREE.PointLight(0xd4b46a, 0.9, 6);
    runeLight.position.set(0, 0.7, 1.4);
    scene.add(runeLight);

    const hammerGroup = new THREE.Group();
    scene.add(hammerGroup);

    const darkSteel = new THREE.MeshStandardMaterial({
      color: 0x202533,
      metalness: 0.9,
      roughness: 0.26,
    });
    const brightTrim = new THREE.MeshStandardMaterial({
      color: 0xbac2d0,
      metalness: 0.94,
      roughness: 0.18,
    });
    const goldRuneMat = new THREE.MeshStandardMaterial({
      color: 0xd4b46a,
      emissive: 0xd4b46a,
      emissiveIntensity: 0.95,
      metalness: 0.7,
      roughness: 0.25,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x0f121a,
      metalness: 0.35,
      roughness: 0.72,
    });

    // Hammer Head Core + Bevel Strike Plates
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.04, 1.06), darkSteel);
    headMesh.position.y = 0.75;
    hammerGroup.add(headMesh);

    [-1.08, 1.08].forEach((x) => {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.94), brightTrim);
      cap.position.set(x, 0.75, 0);
      hammerGroup.add(cap);
    });

    // Edge Trim Frames + Champagne Gold Runes
    [0.54, -0.54].forEach((zSide) => {
      const runeBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.04), goldRuneMat);
      runeBar.position.set(0, 0.75, zSide);
      hammerGroup.add(runeBar);

      [-0.45, 0.45].forEach((rx) => {
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.04), goldRuneMat);
        tick.position.set(rx, 0.75, zSide);
        hammerGroup.add(tick);
      });
    });

    // Handle + Pommel
    const handleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.17, 2.25, 18), gripMat);
    handleMesh.position.y = -0.82;
    hammerGroup.add(handleMesh);

    [-0.1, -0.58, -1.06, -1.54].forEach((ry) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.025, 10, 24), brightTrim);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      hammerGroup.add(ring);
    });

    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.24, 16), goldRuneMat);
    pommel.position.y = -1.98;
    hammerGroup.add(pommel);

    hammerGroup.rotation.set(0.12, -0.35, -0.22);

    let dragging = false;
    let lastPtrX = 0;
    let lastPtrY = 0;
    let rafId = 0;
    let inView = true;
    const baseGold = new THREE.Color(0xd4b46a);

    const canvas = renderer.domElement;
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';
    canvas.style.display = 'block';

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      canvas.style.cursor = 'grabbing';
      const s = animRef.current;
      s.lastInteractTs = performance.now();
      if (s.sleeping) {
        s.sleeping = false;
        playHammerSound('wake', soundRef.current.enabled, soundRef.current.volume);
      }
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const s = animRef.current;
      s.pointerX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      s.pointerY = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
      s.lastInteractTs = performance.now();
      if (dragging) {
        s.dragSpinY += (e.clientX - lastPtrX) * 0.014;
        s.dragSpinX += (e.clientY - lastPtrY) * 0.01;
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      dragging = false;
      canvas.style.cursor = 'grab';
      canvas.releasePointerCapture?.(e.pointerId);
    };

    const onPointerEnter = () => {
      const s = animRef.current;
      s.hovered = true;
      s.lastInteractTs = performance.now();
      if (s.sleeping) {
        s.sleeping = false;
        playHammerSound('wake', soundRef.current.enabled, soundRef.current.volume);
      } else {
        playHammerSound('hover', soundRef.current.enabled, soundRef.current.volume);
      }
    };

    const onPointerLeave = () => {
      animRef.current.hovered = false;
      dragging = false;
      canvas.style.cursor = 'grab';
    };

    const onClick = () => {
      const s = animRef.current;
      s.surge = 0.7;
      s.dragSpinY += 0.65;
      playHammerSound('click', soundRef.current.enabled, soundRef.current.volume);
    };

    const onDoubleClick = () => {
      const s = animRef.current;
      s.surge = 1;
      s.dragSpinY += Math.PI * 1.4;
      s.flashColor = 0xd4b46a;
      s.flashTimer = 0.7;
      playHammerSound('awaken', soundRef.current.enabled, soundRef.current.volume);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerenter', onPointerEnter);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('dblclick', onDoubleClick);

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    const onResize = () => {
      const w = Math.max(container.clientWidth, 260);
      renderer.setSize(w, height);
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    let prev = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (document.hidden || !inView) {
        prev = now;
        return;
      }

      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      const t = now * 0.001;
      const s = animRef.current;

      if (!s.sleeping && now - s.lastInteractTs > 25000) {
        s.sleeping = true;
        playHammerSound('sleep', soundRef.current.enabled, soundRef.current.volume);
      }

      if (!prefersReduced) {
        s.dragSpinX *= 0.94;
        s.dragSpinY *= 0.94;
        s.surge = Math.max(0, s.surge - dt * 1.35);

        const targetY = -0.35 + (s.hovered ? s.pointerX * 0.42 : Math.sin(t * 0.7) * 0.18) + s.dragSpinY;
        const targetX = (s.sleeping ? 0.32 : 0.1) + (s.hovered ? -s.pointerY * 0.25 : 0) + s.dragSpinX;
        const floatY = s.sleeping ? -0.18 : Math.sin(t * 1.9) * 0.09 + s.surge * 0.14;

        hammerGroup.rotation.y += (targetY - hammerGroup.rotation.y) * Math.min(1, dt * 6);
        hammerGroup.rotation.x += (targetX - hammerGroup.rotation.x) * Math.min(1, dt * 6);
        hammerGroup.position.y += (floatY - hammerGroup.position.y) * Math.min(1, dt * 6);
      }

      if (s.flashTimer > 0 && s.flashColor !== null) {
        s.flashTimer = Math.max(0, s.flashTimer - dt);
        goldRuneMat.emissive.setHex(s.flashColor);
        goldRuneMat.emissiveIntensity = 1.6;
      } else {
        goldRuneMat.emissive.copy(baseGold);
        goldRuneMat.emissiveIntensity = s.sleeping ? 0.25 : s.hovered ? 1.25 : 0.85;
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerenter', onPointerEnter);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('dblclick', onDoubleClick);
      envTex.dispose();
      darkSteel.dispose();
      brightTrim.dispose();
      goldRuneMat.dispose();
      gripMat.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [reducedMotion]);

  if (webglFailed) {
    return (
      <div className="ext-pet-stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '160px' }}>
        <ThunderHammer size={72} animate />
      </div>
    );
  }

  return (
    <div className="ext-pet-stage" aria-label="Interactive 3D Hammer Pet">
      <div ref={mountRef} style={{ width: '100%', height: '160px' }} />
      <div className="ext-pet-hint">
        <span>Drag to rotate • Click or double-click</span>
        <span>3D Hammer Pet</span>
      </div>
    </div>
  );
};
