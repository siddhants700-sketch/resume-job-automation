"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

function roundedRectShape(width: number, height: number, radius: number) {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new THREE.Shape();

  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);

  return shape;
}

function createPanel({
  width,
  height,
  color,
  accent,
  label,
  sublabel
}: {
  width: number;
  height: number;
  color: string;
  accent: string;
  label: string;
  sublabel: string;
}) {
  const group = new THREE.Group();
  const card = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedRectShape(width, height, 0.18), {
      depth: 0.05,
      bevelEnabled: true,
      bevelSize: 0.025,
      bevelThickness: 0.025,
      bevelSegments: 4
    }),
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.34,
      metalness: 0.12,
      clearcoat: 0.72,
      clearcoatRoughness: 0.22,
      transmission: 0.04,
      transparent: true,
      opacity: 0.98
    })
  );

  const accentBar = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.84, 0.045, 0.06),
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.28, emissive: accent, emissiveIntensity: 0.22 })
  );
  accentBar.position.set(0, height * 0.28, 0.07);

  const texture = new THREE.CanvasTexture(makeLabelCanvas(label, sublabel, accent));
  texture.colorSpace = THREE.SRGBColorSpace;
  const labelPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.78, height * 0.46),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true })
  );
  labelPlane.position.set(0, -height * 0.08, 0.09);

  group.add(card, accentBar, labelPlane);
  return group;
}

function makeLabelCanvas(label: string, sublabel: string, accent: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 448;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0e1717";
  ctx.font = "700 58px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.fillText(label, 52, 120);
  ctx.fillStyle = "#566263";
  ctx.font = "500 34px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  wrapText(ctx, sublabel, 52, 182, 650, 46);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(52, 336, 196, 52, 26);
  ctx.fill();
  ctx.fillStyle = "#061111";
  ctx.font = "700 24px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.fillText("Verified", 82, 370);

  return canvas;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(" ");
  let line = "";
  for (const word of words) {
    const next = `${line}${word} `;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = `${word} `;
      y += lineHeight;
    } else {
      line = next;
    }
  }
  ctx.fillText(line, x, y);
}

function createArc(start: THREE.Vector3, end: THREE.Vector3, color: string) {
  const mid = start.clone().lerp(end, 0.5);
  mid.z += 0.75;
  mid.y += 0.25;
  const curve = new THREE.CatmullRomCurve3([start, mid, end]);
  return new THREE.Mesh(
    new THREE.TubeGeometry(curve, 42, 0.018, 6, false),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 })
  );
}

export function CareerOrbitScene() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!desktopQuery.matches) return;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xf7fbf8, 0.028);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.18, 6.9);

    const root = new THREE.Group();
    scene.add(root);

    const panels = [
      createPanel({
        width: 2.35,
        height: 1.45,
        color: "#f7faf7",
        accent: "#70f0c7",
        label: "Profile",
        sublabel: "Private career record with reusable answers"
      }),
      createPanel({
        width: 2.55,
        height: 1.55,
        color: "#eff4f8",
        accent: "#7bd3ff",
        label: "Resume",
        sublabel: "ATS-focused draft tuned to the role"
      }),
      createPanel({
        width: 2.35,
        height: 1.45,
        color: "#fbf5ed",
        accent: "#ffbf72",
        label: "Review",
        sublabel: "Human approval before submission"
      })
    ];

    panels[0].position.set(-2.45, 0.48, 0.15);
    panels[0].rotation.set(0.05, 0.36, -0.05);
    panels[1].position.set(0.18, 0.02, 0.72);
    panels[1].rotation.set(-0.03, -0.08, 0.03);
    panels[2].position.set(2.46, 0.38, -0.08);
    panels[2].rotation.set(0.04, -0.38, 0.06);
    root.add(...panels);

    root.add(
      createArc(new THREE.Vector3(-1.2, 0.38, 0.38), new THREE.Vector3(-0.54, 0.04, 0.7), "#70f0c7"),
      createArc(new THREE.Vector3(1.2, 0.04, 0.7), new THREE.Vector3(1.6, 0.28, 0.06), "#ffbf72")
    );

    const orbit = new THREE.Group();
    for (let i = 0; i < 20; i += 1) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(i % 5 === 0 ? 0.045 : 0.026, 10, 10),
        new THREE.MeshStandardMaterial({
          color: i % 5 === 0 ? "#70f0c7" : "#dde7e2",
          roughness: 0.34,
          emissive: i % 5 === 0 ? "#2ed7aa" : "#000000",
          emissiveIntensity: i % 5 === 0 ? 0.2 : 0
        })
      );
      const angle = (i / 20) * Math.PI * 2;
      dot.position.set(Math.cos(angle) * 3.15, Math.sin(angle) * 0.76 - 0.1, Math.sin(angle) * 0.85 - 0.25);
      orbit.add(dot);
    }
    orbit.rotation.set(0.35, 0.05, -0.12);
    root.add(orbit);

    const glassRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.85, 0.012, 16, 180),
      new THREE.MeshBasicMaterial({ color: "#b7c9c1", transparent: true, opacity: 0.34 })
    );
    glassRing.rotation.set(1.25, 0.04, -0.1);
    root.add(glassRing);

    const keyLight = new THREE.DirectionalLight(0xffffff, 3.8);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);
    scene.add(new THREE.AmbientLight(0xffffff, 1.9));

    let frame = 0;
    let scrollProgress = 0;
    let active = true;

    const resize = () => {
      const rect = host.getBoundingClientRect();
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / Math.max(rect.height, 1);
      camera.position.z = rect.width < 720 ? 8.8 : 6.9;
      root.scale.setScalar(rect.width < 720 ? 0.62 : 1.08);
      camera.updateProjectionMatrix();
    };

    const updateScroll = () => {
      scrollProgress = Math.min(1, Math.max(0, window.scrollY / Math.max(window.innerHeight * 0.92, 1)));
    };

    const renderFrame = () => {
      const time = performance.now() * 0.001;
      root.rotation.y = -0.62 + scrollProgress * 1.72 + Math.sin(time * 0.32) * 0.04;
      root.rotation.x = -0.2 + scrollProgress * 0.42;
      root.rotation.z = -0.08 + scrollProgress * 0.18;
      root.position.x = 0.95 - scrollProgress * 0.72;
      root.position.y = -0.18 + scrollProgress * 0.22;
      panels[0].position.z = 0.15 + scrollProgress * 0.48;
      panels[1].position.z = 0.72 - scrollProgress * 0.28;
      panels[2].position.z = -0.08 + scrollProgress * 0.72;
      orbit.rotation.z = -0.12 + time * 0.09 + scrollProgress * 1.7;
      glassRing.rotation.z = time * 0.045;
      panels.forEach((panel, index) => {
        panel.position.y += Math.sin(time * 0.9 + index * 1.3) * 0.0018;
      });
      camera.position.x = (scrollProgress - 0.5) * 1.05;
      camera.position.y = 0.18 + scrollProgress * 0.22;
      camera.lookAt(0, 0.05, 0);
      renderer.render(scene, camera);
    };

    const animate = () => {
      frame = requestAnimationFrame(animate);
      if (!active) return;
      updateScroll();
      renderFrame();
    };

    const observer = new IntersectionObserver(([entry]) => {
      active = Boolean(entry?.isIntersecting);
    });
    observer.observe(host);

    resize();
    updateScroll();
    renderFrame();
    if (!reducedMotionQuery.matches) animate();
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", updateScroll, { passive: true });

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", updateScroll);
      observer.disconnect();
      cancelAnimationFrame(frame);
      renderer.dispose();
      scene.traverse((object) => {
        if ("geometry" in object && object.geometry instanceof THREE.BufferGeometry) object.geometry.dispose();
        if ("material" in object) {
          const material = object.material;
          if (Array.isArray(material)) material.forEach((item) => item.dispose());
          else if (material instanceof THREE.Material) material.dispose();
        }
      });
    };
  }, []);

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-20 top-80 z-[4] overflow-hidden lg:hidden">
        <img src="/hero-career-dashboard.png" alt="" className="absolute right-[-46%] top-0 w-[118%] max-w-none rotate-[-4deg] opacity-20 saturate-150" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-[linear-gradient(180deg,rgba(248,250,247,0)_0%,rgba(248,250,247,0.9)_100%)]" />
      </div>
      <div ref={hostRef} className="pointer-events-none absolute inset-y-0 right-[-3%] z-[5] hidden w-[68%] opacity-90 lg:block">
        <canvas ref={canvasRef} className="h-full w-full" aria-hidden="true" />
      </div>
    </>
  );
}
