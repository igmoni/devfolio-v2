"use client";

import { type CSSProperties, useEffect, useRef } from "react";

// Orbital Drift — standalone procedural pointillist scene.

type SpaceScene = "ascent" | "drift" | "prism";
type RGB = [number, number, number];

type Star = {
  x: number;
  y: number;
  size: number;
  phase: number;
  freq: number;
  hue: RGB;
};

type PlayerOptions = {
  interactive?: boolean;
  paused?: boolean;
  maxWidth?: number;
};

type OrbitalDriftProps = {
  className?: string;
  style?: CSSProperties;
  interactive?: boolean;
  paused?: boolean;
  maxWidth?: number;
};

const { abs, sin, cos, sqrt, exp, pow, floor, min, max, PI } = Math;
const tau = PI * 2;

const clip = (a: number) => max(0, min(1, a));
const mix = (a: number, b: number, c: number) => a + (b - a) * c;
const bell = (x: number) => exp(-x * x);

const ease = (x: number) => {
  x = clip(x);
  return x * x * (3 - 2 * x);
};

const white: RGB = [1, 1, 1];
const ice: RGB = [0.72, 0.84, 1];
const silver: RGB = [0.85, 0.9, 1];
const sun: RGB = [1, 0.69, 0.43];
const rose: RGB = [1, 0.34, 0.29];
const azure: RGB = [0.29, 0.59, 1];

const starsRGB: RGB[] = [
  white,
  ice,
  silver,
  sun,
  azure,
  rose,
  white,
  silver,
  ice,
];

function createSpace(scene: SpaceScene, W: number, H: number) {
  const d = W / 1600;
  const size = W * H;

  const base = new Float32Array(3 * size);
  const frame = new Float32Array(3 * size);
  const threshold = new Float32Array(size);
  const lut = new Float32Array(8192);

  let seed = 751;

  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const oneOf = (options: RGB[]) => options[floor(rand() * options.length)];

  const noiseTable = Float32Array.from({ length: 65536 }, rand);

  function noise(x: number, y: number) {
    const i = floor(x);
    const j = floor(y);
    const k = (i + 257 * j) & 65535;
    const a = ease(x - i);
    const b = ease(y - j);

    return mix(
      mix(noiseTable[k], noiseTable[(k + 1) & 65535], a),
      mix(noiseTable[(k + 257) & 65535], noiseTable[(k + 258) & 65535], a),
      b
    );
  }

  function fbm(x: number, y: number, count = 5) {
    let val = 0;
    let amp = 0.53;

    for (let k = 0; k < count; k++) {
      val += noise(x, y) * amp;

      const tx = x * 1.62 - y * 1.31 + 19;
      y = x * 1.31 + y * 1.62 + 37;
      x = tx;

      amp *= 0.5;
    }

    return val;
  }

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = 0;

      for (let j = 0; j < 3; j++) {
        v = v * 4 + ((((x ^ y) >> j) & 1) * 2 + ((y >> j) & 1));
      }

      threshold[y * W + x] =
        ((v + 0.5) / 64 - 0.5) * 0.84 + (rand() - 0.5) * 0.38;
    }
  }

  for (let i = 0; i < lut.length; i++) {
    lut[i] = 255 * (1 - exp(-i / 1010));
  }

  let buf = base;

  function add(p: number, c: RGB, v: number) {
    buf[p] += v * c[0];
    buf[p + 1] += v * c[1];
    buf[p + 2] += v * c[2];
  }

  function dust(x: number, y: number, c: RGB, v: number) {
    x *= d;
    y *= d;

    if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) return;

    const ix = x | 0;
    const iy = y | 0;
    const k = (iy * W + ix) * 3;

    x -= ix;
    y -= iy;

    add(k, c, v * (1 - x) * (1 - y));
    add(k + 3, c, v * x * (1 - y));
    add(k + W * 3, c, v * (1 - x) * y);
    add(k + W * 3 + 3, c, v * x * y);
  }

  function glow(x: number, y: number, r: number, c: RGB, v: number) {
    x *= d;
    y *= d;
    r *= d;

    const xx = max(0, floor(x - r));
    const yy = max(0, floor(y - r));
    const inv = 1 / (r * r);

    for (let j = yy; j <= min(H - 1, y + r); j++) {
      for (let i = xx; i <= min(W - 1, x + r); i++) {
        const n = 1 - ((j - y) ** 2 + (i - x) ** 2) * inv;

        if (n > 0) {
          add((j * W + i) * 3, c, v * n * n * n);
        }
      }
    }
  }

  function flare(x: number, y: number, c: RGB, v: number) {
    dust(x, y, c, v * 2.1);

    if (v > 0.35) glow(x, y, 1.8 + v * 0.36, c, v * 0.53);
    if (v > 0.82) glow(x, y, 3 + v * 2.8, c, v * 0.11);
    if (v > 1.45) glow(x, y, 12 + v * 4, c, v * 0.026);

    if (v > 2.8) {
      for (let j = 1; j < 8; j++) {
        const e = v * 0.14 * bell(j / 3.5);

        dust(x + j, y, c, e);
        dust(x - j, y, c, e);
        dust(x, y + j, c, e);
        dust(x, y - j, c, e);
      }
    }
  }

  const stars: Star[] = [];
  const moving: number[] = [];
  const trail: number[] = [];

  const isRing = scene === "drift";

  function sky() {
    for (let j = 0; j < 5500; j++) {
      const x = rand() * 1600;
      const y = rand() * 900;
      const c = oneOf(starsRGB);

      if (rand() < 0.08) {
        stars.push({
          x,
          y,
          hue: c,
          phase: rand() * tau,
          freq: 2 + floor(rand() * 4),
          size: 0.025 + rand() ** 8 * 0.94,
        });
      } else {
        dust(x, y, c, 0.015 + 0.295 * rand() ** 7);
      }
    }
  }

  function lanes() {
    for (let n = 0; n < 3600; n++) {
      const r = 1.65 * (n / 3600) ** 1.32;
      const shade = rand();

      const val =
        (0.18 + 0.85 * shade ** 3) *
        (0.58 + noise(r * 82, 5)) *
        (0.27 + 0.97 * noise(r * 26, 4));

      const tone: RGB = [
        0.2 + 0.39 * exp(-r * 6),
        0.52 + 0.33 * exp(-r * 6),
        1,
      ];

      const strength = val * exp(-2.28 * r) * d * d;

      for (let j = 0; j < 1210; j++) {
        const u = -0.31 + (1.75 * (j + rand())) / 1210;

        const x = 480 + (1130 + 410 * r) * u * u - 460 * r;

        const y = 188 + 355 * u + 41 * u * u + r * (192 + 309 * u);

        const fade = ease((u + 0.29) * 4.6) * ease((1.38 - u) * 3.2);

        const v =
          fade *
          (strength * (0.81 + rand() ** 3 * 0.84) +
            d * d * exp(-r * 50) * 1.14);

        dust(x, y, tone, v);

        if (r < 0.034) {
          dust(x, y, white, 1.7 * fade * exp(-r * 110) * d * d);
        }
      }
    }

    for (let i = 0; i < 30700; i++) {
      const r = rand() * 1.83;

      trail.push(
        r,
        rand(),
        1 + floor(rand() * 2),
        (0.09 + rand() ** 6 * 2.3) * (0.33 + 0.67 * rand()),
        rand() * tau
      );
    }
  }

  function drift(t: number) {
    for (let i = 0; i < trail.length; i += 5) {
      const r = trail[i];

      const u = ((trail[i + 1] + t * trail[i + 2]) % 1) * 1.84 - 0.36;

      const x = 480 + (1130 + 410 * r) * u * u - 460 * r;

      const y = 188 + 355 * u + 41 * u * u + r * (192 + 309 * u);

      if (x < -24 || x > 1624 || y < 0 || y > 924) continue;

      const fade =
        ease((u + 0.32) * 4.3) * ease((1.45 - u) * 4) * ease((1.83 - r) * 1.14);

      const light =
        trail[i + 3] * fade * (0.74 + 0.27 * sin(trail[i + 4] + t * tau * 4));

      const vx = 2 * (1130 + 410 * r) * u;
      const vy = 355 + 82 * u + r * 309;
      const l = 0.001 * (1 + 2.2 * r);

      for (let a = -3; a <= 3; a++) {
        dust(
          x + (vx * l * a) / 3,
          y + (vy * l * a) / 3,
          ice,
          light * (1 - 0.21 * abs(a))
        );
      }

      if (light > 0.56) {
        glow(x, y, 4, azure, light * 0.23);
      }
    }
  }

  function bloom(radius: number, gain: number) {
    const w = W >> 2;
    const h = H >> 2;

    const a = new Float32Array(w * h * 3);
    const b = new Float32Array(a.length);

    for (let y = 0; y < h * 4; y++) {
      for (let x = 0; x < w * 4; x++) {
        const offset = (y * W + x) * 3;
        const k = ((y >> 2) * w + (x >> 2)) * 3;

        for (let c = 0; c < 3; c++) {
          a[k + c] += min(3, base[offset + c]) / 16;
        }
      }
    }

    const r = max(1, Math.round((radius * d) / 4));
    const norm = 1 / (r * 2 + 1);

    for (let step = 0; step < 3; step++) {
      for (let y = 0; y < h; y++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          const start = y * w * 3 + c;

          for (let x = -r; x < w; x++) {
            sum += a[start + min(w - 1, x + r) * 3];

            if (x > r) {
              sum -= a[start + (x - r - 1) * 3];
            }

            if (x >= 0) {
              b[start + x * 3] = sum * norm;
            }
          }
        }
      }

      for (let x = 0; x < w * 3; x++) {
        let sum = 0;

        for (let y = -r; y < h; y++) {
          sum += b[x + min(h - 1, y + r) * w * 3];

          if (y > r) {
            sum -= b[x + (y - r - 1) * w * 3];
          }

          if (y >= 0) {
            a[x + y * w * 3] = sum * norm;
          }
        }
      }
    }

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = (min(h - 2, y >> 2) * w + min(w - 2, x >> 2)) * 3;

        const p = (y * W + x) * 3;

        const fx = (x & 3) * 0.25;
        const fy = (y & 3) * 0.25;

        for (let c = 0; c < 3; c++) {
          const i = k + c;
          const j = i + w * 3;

          base[p + c] +=
            gain * mix(mix(a[i], a[i + 3], fx), mix(a[j], a[j + 3], fx), fy);
        }
      }
    }
  }

  const personX = 830;
  const personY = 547;
  const personH = 26;

  sky();
  lanes();
  bloom(5, 0.52);
  bloom(28, 0.28);

  buf = frame;

  function walker() {
    const x = personX;
    const y = personY;
    const sz = personH / 36;
    const len = 67;
    const dy = 0.31;

    for (let j = 0; j < len * d; j++) {
      const f = j / (len * d);
      const xx = floor(x * d - j);
      const yy = floor(y * d + j * dy);
      const width = d * (1.1 + 2.6 * sin(f * PI) + 2 * f);

      for (let l = floor(-width); l < width; l++) {
        const k = ((yy + l) * W + xx) * 3;
        const v = 0.16 + f * 0.73;

        frame[k] *= v;
        frame[k + 1] *= v;
        frame[k + 2] *= v;
      }
    }

    function stroke(
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      r: number,
      end = r,
      color: RGB = [0.007, 0.008, 0.012]
    ) {
      const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * sz * d * 1.7);

      for (let i = 0; i <= n; i++) {
        const f = i / max(1, n);

        const u = (x + sz * mix(x1, x2, f)) * d;
        const v = (y + sz * mix(y1, y2, f)) * d;
        const w = mix(r, end, f) * sz * d;

        for (let j = floor(v - w); j <= v + w; j++) {
          for (let a = floor(u - w); a <= u + w; a++) {
            if ((j - v) ** 2 + (a - u) ** 2 > w * w) continue;

            const k = (j * W + a) * 3;

            frame[k] = color[0];
            frame[k + 1] = color[1];
            frame[k + 2] = color[2];
          }
        }
      }
    }

    stroke(-1.9, -14, -2.4, -7, 1.85, 1.23);
    stroke(-2.4, -7, -3, -1, 1.28, 1);
    stroke(-3, -1, -4, -0.45, 1);

    stroke(1.5, -14, 2.3, -8, 1.76, 1.36);
    stroke(2.3, -8, 3, -1, 1.28, 1);
    stroke(3, -1, 5, -0.6, 1);

    stroke(-0.33, -24, 0.25, -15, 4.75, 3.83);
    stroke(0, -26, 0, -29, 3.08, 1.8);
    stroke(0, -32, 0.3, -30, 2.7, 2.58);

    stroke(-3.85, -24, -5.44, -18, 1.45, 1.1);
    stroke(-5.44, -18, -5.1, -14, 1.1, 0.86);
    stroke(-4.65, -23, -5.33, -18, 2.1, 1.65, [0.017, 0.02, 0.03]);

    stroke(3.67, -24, 5.4, -18, 1.37, 1.22);
    stroke(5.4, -18, 5.7, -13, 1.1, 0.86);
  }

  function meteor(t: number) {
    const u = (t * 3) % 1;

    if (u > 0.197) return;

    const n = floor(t * 3);
    const p = u / 0.197;

    const x = 630 + 184 * n - p * 450;
    const y = 72 + 33 * n + p * 166;

    for (let j = 0; j < 146; j++) {
      dust(x + j, y - j * 0.369, ice, 1.2 * sin(PI * p) * bell(j / 48));
    }

    glow(x, y, 6, white, sin(PI * p) * 0.53);
  }

  function render(
    out: Uint8ClampedArray,
    t: number,
    mouse?: { x: number; y: number; strength: number }
  ) {
    t = t - floor(t);

    frame.set(base);
    drift(t);

    for (const s of stars) {
      const phase = s.phase + t * tau * s.freq;
      const p = 0.5 + 0.5 * cos(phase);

      flare(s.x, s.y, s.hue, s.size * (0.14 + p * p));
    }

    meteor(t);

    if (mouse && mouse.strength > 0.01) {
      const cx = mouse.x * W;
      const cy = mouse.y * H;

      for (let i = 0; i < 340; i++) {
        const r = (i / 340) ** 0.65 * 103 * d;
        const a = i * 2.4 + t * tau * (1 + (i % 2));

        const x = floor(cx + cos(a) * r);
        const y = floor(cy + sin(a) * r);

        if (x < 0 || x >= W || y < 0 || y >= H) continue;

        const k = (y * W + x) * 3;
        const e = (1 - i / 340) * mouse.strength;

        add(
          k,
          starsRGB[i % 9],
          e * (0.19 + frame[k] * 1.8) * (0.5 + 0.5 * sin(a * 3))
        );
      }
    }

    walker();

    for (let i = 0; i < size; i++) {
      const from = i * 3;
      const to = i * 4;
      const th = threshold[i];

      for (let c = 0; c < 3; c++) {
        const v = lut[min(8191, (frame[from + c] * 1024) | 0)];
        const q = ((v / 43 + 0.5 + th) | 0) * 43;

        out[to + c] = 0.24 * v + 0.76 * q;
      }

      out[to + 3] = 255;
    }
  }

  return render;
}

function mountSpace(
  canvas: HTMLCanvasElement,
  scene: SpaceScene,
  options: PlayerOptions = {}
) {
  const context = canvas.getContext("2d", { alpha: false });

  if (!context) return () => {};

  const ctx = context;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const controller = new AbortController();

  const opt = {
    passive: true,
    signal: controller.signal,
  };

  let w = 0;
  let h = 0;
  let frame: ImageData;
  let draw: ReturnType<typeof createSpace> | undefined;

  let raf = 0;
  let visible = true;
  let previous = 0;
  let elapsed = 0;
  let resizeTimer = 0;

  const mouse = { x: 0.5, y: 0.5, strength: 0 };

  let goal = 0;

  function animate(time: number) {
    raf = 0;

    if (!visible || document.hidden || !draw) return;

    const delta = previous ? time - previous : 0;

    if (previous && delta < 30) {
      raf = requestAnimationFrame(animate);
      return;
    }

    previous = time;

    const still = motion.matches || options.paused;

    if (!still) {
      elapsed = (elapsed + Math.min(delta, 125)) % 12000;
    }

    mouse.strength += (goal - mouse.strength) * 0.26;

    draw(frame.data, elapsed / 12000, mouse);
    ctx.putImageData(frame, 0, 0);

    if (!still || Math.abs(goal - mouse.strength) > 0.01) {
      raf = requestAnimationFrame(animate);
    }
  }

  function start() {
    if (visible && !raf && !document.hidden && draw) {
      raf = requestAnimationFrame(animate);
    }
  }

  function resize() {
    if (!visible || !canvas.clientWidth) return;

    const cap = Math.min(1920, Math.max(480, options.maxWidth || 1440));

    const width =
      16 *
      Math.floor(
        Math.min(
          cap,
          Math.max(
            480,
            canvas.clientWidth * Math.min(devicePixelRatio || 1, 1.8)
          )
        ) / 16
      );

    if (width === w) return;

    w = width;
    h = (w * 9) / 16;

    draw = createSpace(scene, w, h);

    canvas.width = w;
    canvas.height = h;

    frame = ctx.createImageData(w, h);

    previous = 0;
    start();
  }

  function pointer(e: PointerEvent) {
    if (!visible || motion.matches || options.paused) return;

    const rect = canvas.getBoundingClientRect();

    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = (e.clientY - rect.top) / rect.height;

    goal = mouse.x >= 0 && mouse.x < 1 && mouse.y >= 0 && mouse.y < 1 ? 1 : 0;

    start();
  }

  function reset() {
    goal = 0;
    start();
  }

  function refresh() {
    previous = 0;
    reset();
  }

  if (options.interactive !== false) {
    window.addEventListener("pointermove", pointer, opt);
    window.addEventListener("pointerdown", pointer, opt);

    window.addEventListener(
      "pointerup",
      (e) => {
        if (e.pointerType !== "mouse") reset();
      },
      opt
    );

    window.addEventListener("pointercancel", reset, opt);

    document.documentElement.addEventListener("pointerleave", reset, opt);

    window.addEventListener("blur", reset, opt);
    window.addEventListener("scroll", reset, opt);
  }

  motion.addEventListener("change", refresh, opt);

  document.addEventListener("visibilitychange", refresh, opt);

  const size = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 150);
  });

  size.observe(canvas);

  const view = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;

    if (visible) {
      resize();
      refresh();
    } else {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  });

  view.observe(canvas);
  resize();

  return () => {
    visible = false;

    window.clearTimeout(resizeTimer);
    controller.abort();
    cancelAnimationFrame(raf);

    size.disconnect();
    view.disconnect();

    draw = undefined;
  };
}

export default function OrbitalDrift({
  className = "",
  style,
  interactive = true,
  paused = false,
  maxWidth = 1440,
}: OrbitalDriftProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!ref.current) return;

    return mountSpace(ref.current, "drift", {
      interactive,
      paused,
      maxWidth,
    });
  }, [interactive, paused, maxWidth]);

  return (
    <canvas
      ref={ref}
      width={1600}
      height={900}
      aria-hidden="true"
      className={className}
      style={{
        display: "block",
        width: "100%",
        height: "auto",
        aspectRatio: "16/9",
        pointerEvents: "none",
        background: "black",
        ...style,
      }}
    />
  );
}
