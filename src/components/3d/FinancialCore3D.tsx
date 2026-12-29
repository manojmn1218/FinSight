import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface FinancialCore3DProps {
  healthScore?: number;
  savingsRate?: number;
  interactive?: boolean;
}

export default function FinancialCore3D({
  healthScore = 75,
  savingsRate = 25,
  interactive = true,
}: FinancialCore3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 280;
    const height = container.clientHeight || 240;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1. Studio Scene Setup
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.z = 4.35;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      container.appendChild(renderer.domElement);
    } catch {
      return;
    }

    // Strict Single Accent Color (#f97316 Signal Orange) + Monochrome Slate/Titanium Metal
    const slateWire = 0x94a3b8;
    const machinedColor = 0xe2e8f0;
    const signalOrange = 0xf97316;

    // 2. Geometric Assembly
    const group = new THREE.Group();
    scene.add(group);

    // Outer architectural wireframe cage
    const coreGeo = new THREE.IcosahedronGeometry(1.24, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: slateWire,
      wireframe: true,
      roughness: 0.25,
      metalness: 0.85,
      transparent: true,
      opacity: 0.72,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    // Inner studio-lit machined titanium octahedron
    const innerGeo = new THREE.OctahedronGeometry(0.68, 0);
    const innerMat = new THREE.MeshStandardMaterial({
      color: machinedColor,
      roughness: 0.14,
      metalness: 0.94,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    group.add(innerMesh);

    // Precision Signal Orange meridian ring + architectural nodes
    const ringGeo = new THREE.TorusGeometry(1.58, 0.015, 16, 96);
    const ringMat = new THREE.MeshStandardMaterial({
      color: signalOrange,
      roughness: 0.2,
      metalness: 0.85,
      transparent: true,
      opacity: 0.88,
    });
    const meridianRing = new THREE.Mesh(ringGeo, ringMat);
    meridianRing.rotation.x = Math.PI * 0.36;
    meridianRing.rotation.y = -Math.PI * 0.12;
    group.add(meridianRing);

    const nodeCount = 32;
    const nodeGeo = new THREE.BufferGeometry();
    const nodePositions = new Float32Array(nodeCount * 3);
    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2;
      const radius = 1.58 + (i % 4 === 0 ? 0.1 : 0);
      nodePositions[i * 3] = Math.cos(angle) * radius;
      nodePositions[i * 3 + 1] = ((i % 5) - 2) * 0.035;
      nodePositions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
    const nodeMat = new THREE.PointsMaterial({
      color: signalOrange,
      size: 0.05,
      transparent: true,
      opacity: 0.9,
    });
    const nodeSystem = new THREE.Points(nodeGeo, nodeMat);
    group.add(nodeSystem);

    // 3. Directional Overhead Studio Lighting (Neutral White Key + Signal Orange Rim)
    const ambientFill = new THREE.AmbientLight(0xdbeafe, 0.55);
    scene.add(ambientFill);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const coolFill = new THREE.DirectionalLight(0x94a3b8, 1.2);
    coolFill.position.set(-5, -1, 3);
    scene.add(coolFill);

    const warmRim = new THREE.DirectionalLight(signalOrange, 1.15);
    warmRim.position.set(1, -4, -4);
    scene.add(warmRim);

    // 4. Cursor Parallax + Scroll-Linked 3D Response
    let targetRotX = 0.14;
    let targetRotY = -0.22;
    let scrollRotY = 0;
    let scrollRotX = 0;

    const scroller = document.getElementById('main-scroll-viewport');
    const onScroll = () => {
      if (!scroller) return;
      const ratio = Math.min(1, scroller.scrollTop / 600);
      scrollRotY = ratio * 1.45;
      scrollRotX = ratio * 0.48;
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const mouseY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      targetRotY = mouseX * 0.65 - 0.15;
      targetRotX = mouseY * 0.45 + 0.1;
    };

    if (scroller && !reducedMotion) {
      scroller.addEventListener('scroll', onScroll, { passive: true });
    }
    if (interactive && !reducedMotion) {
      container.addEventListener('mousemove', onMouseMove);
    }

    // 5. Kinetic Equilibrium Loop
    let animId: number;
    const startTime = performance.now();
    let prevTime = startTime;

    const renderFrame = () => renderer.render(scene, camera);

    if (reducedMotion) {
      coreMesh.rotation.set(0.28, -0.4, 0.1);
      innerMesh.rotation.set(0.18, 0.6, 0);
      group.rotation.set(0.14, -0.22, 0);
      renderFrame();
    }

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min((now - prevTime) / 1000, 0.1);
      prevTime = now;
      const time = (now - startTime) / 1000;

      coreMesh.rotation.y += delta * 0.22;
      coreMesh.rotation.x += delta * 0.08;

      innerMesh.rotation.y -= delta * 0.42;
      innerMesh.rotation.z += delta * 0.18;

      nodeSystem.rotation.y += delta * 0.28;
      nodeSystem.rotation.x = Math.sin(time * 0.45) * 0.14;

      group.rotation.y += (targetRotY + scrollRotY - group.rotation.y) * 0.07;
      group.rotation.x += (targetRotX + scrollRotX - group.rotation.x) * 0.07;

      renderFrame();
    };

    if (!reducedMotion) {
      animate();
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (reducedMotion) renderFrame();
    };

    window.addEventListener('resize', onResize);

    return () => {
      if (!reducedMotion) cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      if (scroller && !reducedMotion) {
        scroller.removeEventListener('scroll', onScroll);
      }
      if (interactive && !reducedMotion) {
        container.removeEventListener('mousemove', onMouseMove);
      }
      if (container && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      coreGeo.dispose();
      coreMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      renderer.dispose();
    };
  }, [healthScore, savingsRate, interactive]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: 220,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        ref={mountRef}
        style={{
          width: '100%',
          flex: 1,
          minHeight: 200,
          position: 'relative',
        }}
      />
      <div className="studio-contact-shadow" aria-hidden="true" />
    </div>
  );
}
