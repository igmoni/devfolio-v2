"use client";

import { useEffect, useId, useRef } from "react";

import landPolygons from "@/lib/ditherEarth.json";
import { cn } from "@/lib/utils";

export type GlobeWidthPreset = "xl" | "2xl" | "3xl" | "5xl" | "7xl" | "full";
export type Position = "fixed" | "absolute" | "relative";
type ColorName = "deep" | "ocean" | "light" | "cloud" | "body";

type LandPolygon = [number, number][][];

export interface DitherGlobeProps {
  pixelSize?: number;
  orbitDuration?: number;
  size?: GlobeWidthPreset;
  heightClassName?: string;
  position?: Position;
  className?: string;
}

const PIXEL_SIZE = 2;
const ORBIT_DURATION = 32000;

const FRAME_MS = 80;
const MAX_STEP = 100;
const SPIN = 0.000018;
const SPIN_START = 0.1;

const MAP_W = 720;
const MAP_H = 360;
const ORBIT_STEPS = 96;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const WIDTH_CLASSES: Record<GlobeWidthPreset, string> = {
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "5xl": "max-w-5xl",
  "7xl": "max-w-7xl",
  full: "max-w-full",
};

const DEFAULTS: Record<ColorName, string> = {
  deep: "19 54 103",
  ocean: "35 112 190",
  light: "169 220 249",
  cloud: "246 251 255",
  body: "226 232 240",
};

const PALETTE_ORDER = ["deep", "ocean", "light", "cloud"] as const;

const cssVar = (name: ColorName) =>
  `rgb(var(--vector-globe-${name}, ${DEFAULTS[name]}))`;

const LAND = landPolygons as unknown as LandPolygon[];

let landMask: Uint8Array | null = null;

const getLandMask = (): Uint8Array | null => {
  if (landMask) return landMask;

  const map = document.createElement("canvas");
  map.width = MAP_W;
  map.height = MAP_H;
  const ctx = map.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.fillStyle = "white";
  for (const polygon of LAND) {
    ctx.beginPath();
    for (const ring of polygon) {
      ring.forEach(([longitude, latitude], i) => {
        const x = ((longitude + 180) / 360) * MAP_W;
        const y = ((90 - latitude) / 180) * MAP_H;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
    ctx.fill("evenodd");
  }

  const rgba = ctx.getImageData(0, 0, MAP_W, MAP_H).data;
  const mask = new Uint8Array(MAP_W * MAP_H);
  for (let i = 0; i < mask.length; i++) mask[i] = rgba[i * 4 + 3] > 0 ? 1 : 0;

  landMask = mask;
  return mask;
};

const readPalette = (el: Element): number[][] => {
  const style = getComputedStyle(el);
  return PALETTE_ORDER.map((name) => {
    const configured = style.getPropertyValue(`--vector-globe-${name}`).trim();
    const parsed = (configured || DEFAULTS[name]).split(/\s+/).map(Number);
    return parsed.length === 3 && parsed.every(Number.isFinite)
      ? parsed
      : DEFAULTS[name].split(" ").map(Number);
  });
};

const geometry = (width: number, height: number) => {
  const radius = width * 0.68;
  const centerY =
    height + Math.sqrt(Math.max(0, radius * radius - (width * width) / 4));
  return { radius, centerY };
};

function satelliteOrbit(width: number, height: number): Keyframe[] {
  const { radius, centerY } = geometry(width, height);

  return Array.from({ length: ORBIT_STEPS + 1 }, (_, index) => {
    const angle = (index / ORBIT_STEPS) * Math.PI * 2 - 0.8;
    const depth = Math.cos(angle);
    const x = Math.sin(angle) * (width * 0.42);
    const y = height * (0.28 + Math.sin(angle) * 0.1 - depth * 0.16);

    const horizon = centerY - Math.sqrt(Math.max(0, radius * radius - x * x));
    const opacity =
      depth >= 0 ? 1 : Math.max(0, Math.min(1, (horizon - y - 6) / 18));

    return {
      offset: index / ORBIT_STEPS,
      transform: `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(${-18 + Math.sin(angle) * 14}deg) scale(${0.86 + depth * 0.14})`,
      opacity,
    };
  });
}

const DitherGlobe = ({
  pixelSize = PIXEL_SIZE,
  orbitDuration = ORBIT_DURATION,
  size = "5xl",
  heightClassName = "aspect-[4/1] min-h-44",
  position = "relative",
  className,
}: DitherGlobeProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const satelliteRef = useRef<HTMLDivElement>(null);
  const patternId = useId().replace(/:/g, "");

  const resolution = Number.isFinite(pixelSize)
    ? Math.max(1, pixelSize)
    : PIXEL_SIZE;
  const orbitMs = Number.isFinite(orbitDuration)
    ? Math.max(1, orbitDuration)
    : ORBIT_DURATION;

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const context = canvas.getContext("2d");
    const land = getLandMask();
    if (!context || !land) return;

    let palette = readPalette(canvas);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = true;
    let lastFrame = 0;
    let elapsed = 0;
    let orbit: Animation | undefined;
    let imageBuffer: ImageData | null = null;

    const updateOrbit = () => {
      if (!orbit) return;
      if (reducedMotion.matches) {
        orbit.pause();
        orbit.currentTime = 0;
      } else if (visible && !document.hidden) {
        orbit.play();
      } else {
        orbit.pause();
      }
    };

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      if (width <= 1 || height <= 1) return;

      if (
        !imageBuffer ||
        imageBuffer.width !== width ||
        imageBuffer.height !== height
      ) {
        imageBuffer = context.createImageData(width, height);
      } else {
        imageBuffer.data.fill(0);
      }

      const image = imageBuffer;
      const { radius, centerY } = geometry(width, height);
      const angle = SPIN_START + elapsed * SPIN;

      for (let row = 0; row < height; row++) {
        for (let column = 0; column < width; column++) {
          const x = (column - width / 2) / radius;
          const y = (centerY - row) / radius;
          const distance = x * x + y * y;
          if (distance >= 1) continue;

          const z = Math.sqrt(1 - distance);
          const latitude = Math.asin(y * 0.66 - z * 0.75);
          const longitude = Math.atan2(x, y * 0.75 + z * 0.66) + angle;
          const mapX = Math.floor(
            ((longitude / (Math.PI * 2) + 1.5) % 1) * MAP_W
          );
          const mapY = Math.min(
            MAP_H - 1,
            Math.floor((0.5 - latitude / Math.PI) * MAP_H)
          );

          const isLand = land[mapY * MAP_W + mapX] === 1;
          const clouds =
            Math.sin(longitude * 14 + Math.sin(latitude * 17) * 1.7) +
            Math.sin(latitude * 36 + longitude * 5) * 0.65 +
            Math.sin(longitude * 31 - latitude * 23) * 0.3 +
            Math.sin(longitude * 71 + latitude * 53) * 0.16;

          const light = Math.max(
            0,
            Math.min(1, 0.22 + x * 0.4 + y * 0.06 + z * 0.4)
          );
          const terrain =
            Math.sin(longitude * 24) * Math.sin(latitude * 29) * 0.05;
          const detail =
            (isLand ? 0.12 + terrain : 0) +
            Math.max(0, Math.min(0.12, (clouds - 0.8) * 0.12));
          const brightness = Math.min(0.99, light * 0.8 + detail);

          const threshold = (BAYER[(row % 4) * 4 + (column % 4)] + 0.5) / 16;
          const edge = Math.min(1, z * 3.5);
          if (threshold > edge * Math.min(1, 0.48 + brightness * 0.75))
            continue;

          const shade = Math.floor(brightness * 3 + threshold);
          const level =
            clouds > 1.5 && light > 0.58
              ? 3
              : isLand
                ? Math.min(2, Math.max(1, shade + 1))
                : Math.min(1, shade);

          const offset = (row * width + column) * 4;
          image.data[offset] = palette[level][0];
          image.data[offset + 1] = palette[level][1];
          image.data[offset + 2] = palette[level][2];
          image.data[offset + 3] = 255;
        }
      }
      context.putImageData(image, 0, 0);
    };

    const resize = () => {
      const bounds = container.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(bounds.width / resolution));
      canvas.height = Math.max(1, Math.round(bounds.height / resolution));

      const resumeAt = Number(orbit?.currentTime ?? 0);
      orbit?.cancel();
      orbit = satelliteRef.current?.animate(
        satelliteOrbit(bounds.width, bounds.height),
        { duration: orbitMs, iterations: Infinity, easing: "linear" }
      );
      if (orbit) orbit.currentTime = resumeAt;
      updateOrbit();
      if (visible) draw();
    };

    const tick = (time: number) => {
      if (!visible || document.hidden || reducedMotion.matches) {
        frame = 0;
        lastFrame = 0;
        return;
      }
      if (time - lastFrame >= FRAME_MS) {
        if (lastFrame) elapsed += Math.min(time - lastFrame, MAX_STEP);
        lastFrame = time;
        draw();
      }
      frame = requestAnimationFrame(tick);
    };

    const update = () => {
      updateOrbit();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
      if (!visible || document.hidden) return;
      if (reducedMotion.matches) draw();
      else frame = requestAnimationFrame(tick);
    };

    const restyle = () => {
      palette = readPalette(canvas);
      if (visible && reducedMotion.matches) draw();
    };

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    const resizeObserver = new ResizeObserver(resize);
    const themeObserver = new MutationObserver(restyle);
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");

    resizeObserver.observe(container);
    intersection.observe(container);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme"],
    });
    scheme.addEventListener("change", restyle);
    reducedMotion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    resize();

    return () => {
      orbit?.cancel();
      cancelAnimationFrame(frame);
      intersection.disconnect();
      resizeObserver.disconnect();
      themeObserver.disconnect();
      scheme.removeEventListener("change", restyle);
      reducedMotion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [resolution, orbitMs]);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none inset-x-0 bottom-0 z-10 flex w-full justify-center overflow-hidden",
        position,
        className
      )}
    >
      <div
        ref={containerRef}
        className={cn("relative w-full", WIDTH_CLASSES[size], heightClassName)}
      >
        <div
          ref={satelliteRef}
          className="pointer-events-none absolute top-0 left-1/2 z-10 h-9 w-12"
          style={{ transform: "translate(-120px, 12px) rotate(-28deg)" }}
        >
          <svg viewBox="0 0 64 48" className="h-full w-full" fill="none">
            <g stroke={cssVar("deep")} strokeWidth="1.4" strokeLinejoin="round">
              <path d="M21 26h23" />
              <path
                d="m3 19 17-3 3 17-17 3zm38-6 17-3 3 17-17 3z"
                fill={cssVar("ocean")}
              />
              <path
                d="m5 21 13-2 2 12-13 2zm38-6 13-2 2 12-13 2z"
                fill={cssVar("light")}
              />
              <path
                d="m10 20 2 12m2-13 2 12M6 25l13-2M7 29l13-2m27-13 2 12m2-13 2 12m-9-7 13-2m-12 6 13-2"
                stroke={cssVar("ocean")}
                strokeWidth="1"
              />
              <path d="m24 19 10-2 7 7-2 13-11 2-6-7z" fill={cssVar("body")} />
              <path d="m24 19 7 7 10-2-7-7z" fill={cssVar("cloud")} />
              <path d="m31 26 10-2-2 13-11 2z" fill={cssVar("light")} />
              <path d="m31 26-3 13m4-22 1-6" />
              <path
                d="m26 8 13-2c0 5-3 8-6 8s-6-2-7-6Z"
                fill={cssVar("cloud")}
              />
              <path d="m33 9 3-6m-1 0h2" strokeLinecap="round" />
            </g>
            <path
              d="M25 27h2v2h-2zm1 5h2v2h-2zm7-3h2v2h-2zm2 4h2v2h-2z"
              fill={cssVar("ocean")}
              opacity="0.65"
            />
          </svg>
        </div>

        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          style={{ imageRendering: "pixelated" }}
        />

        <noscript>
          <svg
            viewBox="0 0 720 200"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <defs>
              <pattern
                id={patternId}
                width="4"
                height="4"
                patternUnits="userSpaceOnUse"
              >
                <rect width="2" height="2" fill={cssVar("ocean")} />
                <rect x="2" y="2" width="2" height="2" fill={cssVar("light")} />
              </pattern>
            </defs>
            <circle cx="360" cy="532" r="490" fill={`url(#${patternId})`} />
          </svg>
        </noscript>
      </div>
    </div>
  );
};

export { DitherGlobe };
