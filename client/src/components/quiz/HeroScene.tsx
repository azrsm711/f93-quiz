import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer,
  type Material,
} from "three";

/**
 * The WebGL hero: a glowing "knowledge core" with question cards orbiting it.
 * Plain three.js with named imports (tree-shaken) and loaded lazily by Hero3D,
 * so none of it lands in the main bundle. Renders only while `active`.
 */

type CardSpec = { label: string; color: string; radius: number; speed: number; height: number; phase: number; tilt: number };

const CARD_SPECS: CardSpec[] = [
  { label: "?", color: "#42e8ff", radius: 2.45, speed: 0.22, height: 0.55, phase: 0, tilt: 0.18 },
  { label: "A", color: "#ab8cff", radius: 2.75, speed: 0.18, height: -0.65, phase: 1.3, tilt: -0.22 },
  { label: "B", color: "#ff7cd9", radius: 2.35, speed: 0.2, height: 1.05, phase: 2.6, tilt: 0.12 },
  { label: "C", color: "#ffc25a", radius: 2.9, speed: 0.16, height: -0.15, phase: 3.9, tilt: -0.1 },
  { label: "✓", color: "#55e2ad", radius: 2.55, speed: 0.21, height: -1.05, phase: 5.1, tilt: 0.2 },
];

function drawCard(canvas: HTMLCanvasElement, label: string, color: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, "#1d2142");
  gradient.addColorStop(1, "#0b0d1d");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.font = "700 150px 'Space Grotesk', Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = color;
  ctx.shadowBlur = 28;
  ctx.fillText(label, w / 2, h / 2 - 12);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#c9d3f2";
  ctx.fillRect(48, h * 0.78, 160, 10);
  ctx.fillRect(48, h * 0.86, 110, 10);
  ctx.globalAlpha = 1;
}

/** Deterministic pseudo-random spread so the star field is stable between renders. */
function sparkPositions(count: number) {
  const array = new Float32Array(count * 3);
  const frac = (value: number) => value - Math.floor(value);
  for (let i = 0; i < count; i += 1) {
    const r = 3 + frac(Math.sin(i * 12.9898) * 43758.5453) * 2.2;
    const theta = frac(Math.sin(i * 78.233) * 12345.6789) * Math.PI * 2;
    array[i * 3] = Math.cos(theta) * r;
    array[i * 3 + 1] = (frac(Math.sin(i * 39.425) * 24634.6345) - 0.5) * 4;
    array[i * 3 + 2] = Math.sin(theta) * r * 0.6 - 1;
  }
  return array;
}

export default function HeroScene({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  const startRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    activeRef.current = active;
    if (active) startRef.current();
  }, [active]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    element.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.3, 6.4);

    scene.add(new AmbientLight(0xffffff, 0.55));
    const cyanLight = new PointLight("#42e8ff", 40);
    cyanLight.position.set(4, 3, 4);
    const pinkLight = new PointLight("#ff7cd9", 30);
    pinkLight.position.set(-4, -2, 3);
    scene.add(cyanLight, pinkLight);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T) => { disposables.push(item); return item; };

    // Knowledge core
    const coreGroup = new Group();
    const core = new Mesh(track(new IcosahedronGeometry(1.05, 1)), track(new MeshStandardMaterial({ color: "#3b2f8f", emissive: "#6a5cff", emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.6, flatShading: true })));
    const shell = new Mesh(track(new IcosahedronGeometry(1.42, 1)), track(new MeshBasicMaterial({ color: "#42e8ff", wireframe: true, transparent: true, opacity: 0.22 })));
    const ringA = new Mesh(track(new TorusGeometry(1.85, 0.012, 8, 120)), track(new MeshBasicMaterial({ color: "#42e8ff", transparent: true, opacity: 0.55 })));
    ringA.rotation.set(Math.PI / 2.3, 0.2, 0);
    const ringB = new Mesh(track(new TorusGeometry(2.05, 0.01, 8, 120)), track(new MeshBasicMaterial({ color: "#ff7cd9", transparent: true, opacity: 0.4 })));
    ringB.rotation.set(Math.PI / 1.8, -0.4, 0);
    coreGroup.add(core, shell, ringA, ringB);
    scene.add(coreGroup);

    // Orbiting question cards
    const cardGeometry = track(new BoxGeometry(0.78, 1.02, 0.04));
    const edgeMaterial = track(new MeshStandardMaterial({ color: "#151832" }));
    const cards = CARD_SPECS.map((spec) => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 333;
      drawCard(canvas, spec.label, spec.color);
      const texture = track(new CanvasTexture(canvas));
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      const face = track(new MeshStandardMaterial({ map: texture, emissive: spec.color, emissiveIntensity: 0.08, roughness: 0.35, metalness: 0.2 }));
      const materials: Material[] = [edgeMaterial, edgeMaterial, edgeMaterial, edgeMaterial, face, face];
      const mesh = new Mesh(cardGeometry, materials);
      scene.add(mesh);
      return { mesh, spec, canvas, texture };
    });

    // Star field
    const sparkGeometry = track(new BufferGeometry());
    sparkGeometry.setAttribute("position", new BufferAttribute(sparkPositions(90), 3));
    const sparks = new Points(sparkGeometry, track(new PointsMaterial({ color: "#c9d6ff", size: 0.035, sizeAttenuation: true, transparent: true, opacity: 0.7 })));
    scene.add(sparks);

    // Redraw labels once the display font has loaded.
    let disposed = false;
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    fonts?.load?.("700 150px 'Space Grotesk'").catch(() => undefined).then(() => {
      if (disposed) return;
      cards.forEach(({ canvas, spec, texture }) => { drawCard(canvas, spec.label, spec.color); texture.needsUpdate = true; });
      if (!activeRef.current) renderer.render(scene, camera);
    });

    const pointer = { x: 0, y: 0 };
    const onPointer = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      pointer.x = Math.max(-1.5, Math.min(1.5, ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1));
      pointer.y = Math.max(-1.5, Math.min(1.5, -(((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1)));
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    let elapsed = 0;
    let last = 0;
    const update = (delta: number) => {
      elapsed += delta;
      const t = elapsed;
      core.rotation.y += delta * 0.25;
      core.rotation.x = Math.sin(t * 0.4) * 0.2;
      core.scale.setScalar(1 + Math.sin(t * 1.6) * 0.03);
      shell.rotation.y -= delta * 0.12;
      ringA.rotation.z += delta * 0.3;
      ringB.rotation.z -= delta * 0.22;
      sparks.rotation.y += delta * 0.03;
      cards.forEach(({ mesh, spec }) => {
        const a = t * spec.speed + spec.phase;
        mesh.position.set(Math.cos(a) * spec.radius, spec.height + Math.sin(a * 2.1) * 0.16, Math.sin(a) * spec.radius * 0.55);
        mesh.rotation.set(spec.tilt, -a + Math.PI / 2, Math.sin(a) * 0.1);
      });
      camera.position.x += (pointer.x * 0.7 - camera.position.x) * 0.04;
      camera.position.y += (pointer.y * 0.45 + 0.3 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);
    };

    const resize = () => {
      const width = Math.max(element.clientWidth, 1);
      const height = Math.max(element.clientHeight, 1);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (!activeRef.current) renderer.render(scene, camera);
    };
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(element);
    resize();

    let raf = 0;
    const tick = (now: number) => {
      if (!activeRef.current || disposed) { raf = 0; return; }
      const delta = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      update(delta);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    startRef.current = () => {
      if (raf || disposed) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    };

    update(0);
    renderer.render(scene, camera);
    if (activeRef.current) startRef.current();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      startRef.current = () => undefined;
      window.removeEventListener("pointermove", onPointer);
      resizeObserver?.disconnect();
      disposables.forEach((item) => item.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="hero-canvas" aria-hidden="true" />;
}
