import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

/**
 * The WebGL hero: a glowing "knowledge core" with question cards orbiting it.
 * Loaded lazily (see Hero3D) so three.js never lands in the main bundle.
 */

type CardSpec = { label: string; color: string; radius: number; speed: number; height: number; phase: number; tilt: number };

const CARD_SPECS: CardSpec[] = [
  { label: "?", color: "#42e8ff", radius: 2.45, speed: 0.22, height: 0.55, phase: 0, tilt: 0.18 },
  { label: "A", color: "#ab8cff", radius: 2.75, speed: 0.18, height: -0.65, phase: 1.3, tilt: -0.22 },
  { label: "B", color: "#ff7cd9", radius: 2.35, speed: 0.2, height: 1.05, phase: 2.6, tilt: 0.12 },
  { label: "C", color: "#ffc25a", radius: 2.9, speed: 0.16, height: -0.15, phase: 3.9, tilt: -0.1 },
  { label: "✓", color: "#55e2ad", radius: 2.55, speed: 0.21, height: -1.05, phase: 5.1, tilt: 0.2 },
];

function makeCardTexture(label: string, color: string) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = Math.round(size * 1.3);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const h = canvas.height;
  const gradient = ctx.createLinearGradient(0, 0, size, h);
  gradient.addColorStop(0, "#1d2142");
  gradient.addColorStop(1, "#0b0d1d");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, h);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, size - 20, h - 20);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.font = "700 150px 'Space Grotesk', Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = color;
  ctx.shadowBlur = 28;
  ctx.fillText(label, size / 2, h / 2 - 12);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#c9d3f2";
  [0.78, 0.86].forEach((y, index) => ctx.fillRect(48, h * y, index ? 110 : 160, 10));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function QuestionCard({ spec, fontsReady }: { spec: CardSpec; fontsReady: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  // Re-draw once the display font is available so labels use Space Grotesk.
  const texture = useMemo(() => makeCardTexture(spec.label, spec.color), [spec.label, spec.color, fontsReady]);
  useEffect(() => () => texture?.dispose(), [texture]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.getElapsedTime() * spec.speed + spec.phase;
    mesh.position.set(Math.cos(t) * spec.radius, spec.height + Math.sin(t * 2.1) * 0.16, Math.sin(t) * spec.radius * 0.55);
    mesh.rotation.set(spec.tilt, -t + Math.PI / 2, Math.sin(t) * 0.1);
  });

  return (
    <mesh ref={ref}>
      <boxGeometry args={[0.78, 1.02, 0.04]} />
      <meshStandardMaterial attach="material-0" color="#151832" />
      <meshStandardMaterial attach="material-1" color="#151832" />
      <meshStandardMaterial attach="material-2" color="#151832" />
      <meshStandardMaterial attach="material-3" color="#151832" />
      <meshStandardMaterial attach="material-4" map={texture ?? undefined} emissive={spec.color} emissiveIntensity={0.08} roughness={0.35} metalness={0.2} />
      <meshStandardMaterial attach="material-5" map={texture ?? undefined} emissive={spec.color} emissiveIntensity={0.08} roughness={0.35} metalness={0.2} />
    </mesh>
  );
}

function KnowledgeCore() {
  const core = useRef<THREE.Mesh>(null);
  const shell = useRef<THREE.Mesh>(null);
  const ringA = useRef<THREE.Mesh>(null);
  const ringB = useRef<THREE.Mesh>(null);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (core.current) {
      core.current.rotation.y += delta * 0.25;
      core.current.rotation.x = Math.sin(t * 0.4) * 0.2;
      const pulse = 1 + Math.sin(t * 1.6) * 0.03;
      core.current.scale.setScalar(pulse);
    }
    if (shell.current) shell.current.rotation.y -= delta * 0.12;
    if (ringA.current) ringA.current.rotation.z += delta * 0.3;
    if (ringB.current) ringB.current.rotation.z -= delta * 0.22;
  });

  return (
    <group>
      <mesh ref={core}>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color="#3b2f8f" emissive="#6a5cff" emissiveIntensity={0.55} roughness={0.25} metalness={0.6} flatShading />
      </mesh>
      <mesh ref={shell}>
        <icosahedronGeometry args={[1.42, 1]} />
        <meshBasicMaterial color="#42e8ff" wireframe transparent opacity={0.22} />
      </mesh>
      <mesh ref={ringA} rotation={[Math.PI / 2.3, 0.2, 0]}>
        <torusGeometry args={[1.85, 0.012, 8, 120]} />
        <meshBasicMaterial color="#42e8ff" transparent opacity={0.55} />
      </mesh>
      <mesh ref={ringB} rotation={[Math.PI / 1.8, -0.4, 0]}>
        <torusGeometry args={[2.05, 0.01, 8, 120]} />
        <meshBasicMaterial color="#ff7cd9" transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

function Sparks({ count = 90 }: { count?: number }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      // Deterministic pseudo-random spread so renders are stable.
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const b = Math.sin(i * 78.233) * 12345.6789;
      const c = Math.sin(i * 39.425) * 24634.6345;
      const r = 3 + (a - Math.floor(a)) * 2.2;
      const theta = (b - Math.floor(b)) * Math.PI * 2;
      array[i * 3] = Math.cos(theta) * r;
      array[i * 3 + 1] = ((c - Math.floor(c)) - 0.5) * 4;
      array[i * 3 + 2] = Math.sin(theta) * r * 0.6 - 1;
    }
    return array;
  }, [count]);

  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.03;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#c9d6ff" size={0.035} sizeAttenuation transparent opacity={0.7} />
    </points>
  );
}

/** Gentle camera parallax that follows the pointer. */
function PointerRig() {
  const { camera, pointer } = useThree();
  useFrame(() => {
    camera.position.x += (pointer.x * 0.7 - camera.position.x) * 0.04;
    camera.position.y += (pointer.y * 0.45 + 0.3 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function HeroScene({ active }: { active: boolean }) {
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts?.load) { setFontsReady(true); return; }
    fonts.load("700 150px 'Space Grotesk'").catch(() => undefined).finally(() => { if (!cancelled) setFontsReady(true); });
    return () => { cancelled = true; };
  }, []);
  return (
    <Canvas
      className="hero-canvas"
      dpr={[1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0.3, 6.4], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      aria-hidden="true"
    >
      <ambientLight intensity={0.55} />
      <pointLight position={[4, 3, 4]} intensity={40} color="#42e8ff" />
      <pointLight position={[-4, -2, 3]} intensity={30} color="#ff7cd9" />
      <KnowledgeCore />
      {CARD_SPECS.map((spec) => <QuestionCard key={spec.label} spec={spec} fontsReady={fontsReady} />)}
      <Sparks />
      <PointerRig />
    </Canvas>
  );
}
