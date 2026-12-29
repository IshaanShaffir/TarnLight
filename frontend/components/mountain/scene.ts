import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Data3DTexture,
  DataTexture,
  DataUtils,
  DepthTexture,
  GreaterDepth,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  RGFormat,
  Scene,
  ShaderMaterial,
  type ShaderMaterialParameters,
  SphereGeometry,
  SrcAlphaFactor,
  Texture,
  type TextureDataType,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  ZeroFactor,
} from "three";
import type { Rgb } from "@/lib/sky";
import { heightAt, type Terrain } from "@/lib/terrain";
import { type Step, stepAt, type Walk } from "@/lib/trails";
import * as glsl from "./shaders";

/** The land is always this many units across. */
const WIDTH = 9;
const RAD = Math.PI / 180;
const FIELD_OF_VIEW = 42;

const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));
const ease = (t: number) => 1 - (1 - t) ** 3;

/** What the weather is doing. Heights are in metres. Changes fade in over a moment. */
export interface Weather {
  zenith: Rgb;
  middle: Rgb;
  horizon: Rgb;
  cloudLit: Rgb;
  cloudShade: Rgb;
  sun: Step;
  moon: Step;
  /** 0 to 1. */
  cloud: number;
  lowCloud: number;
  highCloud: number;
  fog: number;
  daylight: number;
  stars: number;
  moonlight: number;
  rain: number;
  snow: number;
  storm: number;
  cloudBase: number;
  snowLine: number;
  meltLine: number;
  visibility: number;
  /** m/s, towards the east and south. */
  wind: [number, number];
}

export interface Label {
  /** Metres east and south of the centre. */
  x: number;
  z: number;
  element: HTMLElement;
}

interface Options {
  terrain: Terrain;
  walk: Walk;
  /** The country around it, in less detail, so the land runs to the horizon. */
  far: Terrain | null;
  /** For phones and slower graphics. */
  light: boolean;
  /** Draws a still instead of moving, for people who ask for less motion. */
  still: boolean;
}

/** Roughly where trees give out, by latitude. */
function treeLine(latitude: number) {
  const points = [
    [0, 3900],
    [30, 3700],
    [38, 3100],
    [47, 2150],
    [60, 1000],
    [70, 300],
    [90, -500],
  ];
  const at = Math.abs(latitude);
  const i = points.findIndex(([degrees]) => degrees >= at) || 1;
  const [[a, low], [b, high]] = [points[i - 1], points[i]];
  return low + ((high - low) * (at - a)) / (b - a);
}

/** Averages over a square window, by running totals. */
function blur(source: Float32Array, grid: number, reach: number) {
  let from = source;
  for (const [step, line] of [
    [1, grid],
    [grid, 1],
  ]) {
    const to = new Float32Array(from.length);
    for (let l = 0; l < grid; l++) {
      let total = 0;
      const at = (i: number) => from[l * line + clamp(i, 0, grid - 1) * step];
      for (let i = -reach; i <= reach; i++) total += at(i);
      for (let i = 0; i < grid; i++) {
        to[l * line + i * step] = total / (reach * 2 + 1);
        total += at(i + reach + 1) - at(i - reach);
      }
    }
    from = to;
  }
  return from;
}

/** Puffy noise that repeats without a seam, for the clouds. */
let cloudData: Uint8Array | null = null;
function cloudShape() {
  const N = 48;
  const random = (x: number, y: number, z: number, salt: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + salt * 19.19) * 43758;
    return s - Math.floor(s);
  };
  const scatter = (cells: number) => {
    const points = new Float64Array(cells ** 3 * 3);
    for (let i = 0; i < cells; i++)
      for (let j = 0; j < cells; j++)
        for (let k = 0; k < cells; k++)
          for (let salt = 1; salt <= 3; salt++)
            points[((i * cells + j) * cells + k) * 3 + salt - 1] = random(
              i,
              j,
              k,
              salt,
            );
    return points;
  };
  const wrap = (n: number, cells: number) => ((n % cells) + cells) % cells;
  /** Distance to the nearest of a scatter of points, turned inside out. */
  const puffs = (
    x: number,
    y: number,
    z: number,
    cells: number,
    points: Float64Array,
  ) => {
    const px = x * cells;
    const py = y * cells;
    const pz = z * cells;
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const iz = Math.floor(pz);
    let nearest = 1;
    for (let i = ix - 1; i <= ix + 1; i++) {
      const wi = wrap(i, cells);
      for (let j = iy - 1; j <= iy + 1; j++) {
        const wj = wrap(j, cells);
        for (let k = iz - 1; k <= iz + 1; k++) {
          const o = ((wi * cells + wj) * cells + wrap(k, cells)) * 3;
          const d =
            (i + points[o] - px) ** 2 +
            (j + points[o + 1] - py) ** 2 +
            (k + points[o + 2] - pz) ** 2;
          if (d < nearest) nearest = d;
        }
      }
    }
    return 1 - Math.sqrt(nearest);
  };
  if (!cloudData) {
    const coarse = scatter(3);
    const fine = scatter(7);
    cloudData = new Uint8Array(N ** 3);
    let i = 0;
    for (let z = 0; z < N; z++)
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const v =
            puffs(x / N, y / N, z / N, 3, coarse) * 0.62 +
            puffs(x / N, y / N, z / N, 7, fine) * 0.38;
          cloudData[i++] = clamp((v - 0.12) / 0.62, 0, 1) * 255;
        }
  }
  const texture = new Data3DTexture(cloudData, N, N, N);
  texture.format = RedFormat;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** Layered noise that repeats every 32 steps, for texture on the ground. */
let speckleData: Uint8Array | null = null;
function speckle() {
  const N = 512;
  speckleData ??= speckleNoise(N);
  const texture = new DataTexture(speckleData, N, N, RedFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function speckleNoise(N: number) {
  const total = new Float32Array(N * N);
  let weight = 0.5;
  for (const cells of [32, 64, 128, 256]) {
    const values = Float32Array.from({ length: cells * cells }, Math.random);
    const step = cells / N;
    for (let y = 0; y < N; y++) {
      const r = Math.floor(y * step);
      const fy = y * step - r;
      const v = fy * fy * (3 - 2 * fy);
      const [top, bottom] = [r * cells, ((r + 1) % cells) * cells];
      for (let x = 0; x < N; x++) {
        const c = Math.floor(x * step);
        const next = (c + 1) % cells;
        const fx = x * step - c;
        const u = fx * fx * (3 - 2 * fx);
        const a = values[top + c] + (values[top + next] - values[top + c]) * u;
        const b =
          values[bottom + c] + (values[bottom + next] - values[bottom + c]) * u;
        total[y * N + x] += (a + (b - a) * v) * weight;
      }
    }
    weight /= 2;
  }
  return Uint8Array.from(total, (v) => v * 255);
}

/** A living view of one trail. Give it weather and a time; it does the rest. */
export class Mountain {
  private renderer: WebGLRenderer;
  private camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.04, 70);
  private scene = new Scene();
  private quad = new Mesh(new PlaneGeometry(2, 2));
  private quadScene = new Scene();
  private uniforms: Record<string, IUniform>;
  private canvasTarget: WebGLRenderTarget;
  private cloudTarget: WebGLRenderTarget;
  private passes: Record<"cloud" | "finish", ShaderMaterial>;
  private lands: {
    surface: ShaderMaterial;
    shadow: ShaderMaterial;
    target: WebGLRenderTarget;
  }[] = [];
  private falling: { mesh: Mesh; key: "rain" | "snow" }[] = [];
  private windMesh: Mesh;
  private trail: BufferGeometry;

  private terrain: Terrain;
  private far: Terrain | null;
  private walk: Walk;
  private still: boolean;
  /** Metres in one unit, and how much taller than life the land stands. */
  private metres: number;
  private stretch: number;
  private relief: number;

  private now: number[] = [];
  private goal: number[] = [];
  private settled = false;
  private walkerIndex = 0;
  private walkerGoal = 0;
  private yaw = 0;
  private pitch = 0.3;
  /** How far back the whole trail fits in view. */
  private home = 6.6;
  private distance = 6.6;
  private aim = new Vector3();
  private rest = new Vector3();
  private following = false;
  private touched = 0;
  private spin = 0;
  private age = 0;
  private nextFlash = 2;
  private quality = 1;
  private slow = 0.0167;
  private judgeFrom = 2.5;
  private handle = 0;
  private last = 0;
  private lostWork = new AbortController();
  private labels: Label[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    { terrain, walk, far, light, still }: Options,
  ) {
    this.terrain = terrain;
    this.far = far;
    this.walk = walk;
    this.still = still;
    // Over a wide area even the Alps look flat, so big views stand a little taller.
    this.stretch = clamp(Math.sqrt(terrain.size / 14_000), 1, 1.8);
    this.metres = terrain.size / WIDTH / this.stretch;
    this.relief = (terrain.highest - terrain.lowest) / this.metres;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.autoClear = false;

    const target = (samples: number, type: TextureDataType = HalfFloatType) =>
      new WebGLRenderTarget(4, 4, { samples, type, depthBuffer: samples > 0 });
    this.canvasTarget = target(light ? 2 : 4, UnsignedByteType);
    this.canvasTarget.depthTexture = new DepthTexture(4, 4);
    this.cloudTarget = target(0);

    const value = <T>(v: T): IUniform<T> => ({ value: v });
    const vector = () => value(new Vector3());
    this.uniforms = {
      zenith: vector(),
      middle: vector(),
      horizon: vector(),
      sunColor: vector(),
      cloudLit: vector(),
      cloudShade: vector(),
      ambient: vector(),
      sunDirection: vector(),
      moonDirection: vector(),
      walker: vector(),
      eye: value(this.camera.position),
      focus: value(this.aim),
      wind: value(new Vector2()),
      viewport: value(new Vector2()),
      pixel: value(new Vector2()),
      unproject: value(new Matrix4()),
      size: value(WIDTH),
      metres: value(this.metres),
      lowest: value(terrain.lowest),
      treeLine: value(treeLine(terrain.latitude)),
      ceiling: value(Math.max(2.2, this.relief * 1.35)),
      length_: value((walk.length / terrain.size) * WIDTH),
      ground: value(this.groundTexture(terrain)),
      shape: value(cloudShape()),
      speckle: value(speckle()),
      scene: value(this.canvasTarget.texture),
      depth: value(this.canvasTarget.depthTexture),
      clouds: value(this.cloudTarget.texture),
      drawn: value(still ? 1 : 0),
    };
    for (const name of [
      "clock cloud lowCloud highCloud fog fogTop daylight stars moonlight flash",
      "snowLine meltLine rainTop wet haze headlamp base top blend power walked glow clearing",
    ])
      for (const key of name.split(" ")) this.uniforms[key] = value(0);

    const flat = (fragmentShader: string) =>
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: glsl.flatVertex,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
      });
    this.passes = {
      cloud: flat(glsl.cloudFragment),
      finish: flat(glsl.finishFragment),
    };
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    const sky = this.add(
      new SphereGeometry(10, 24, 16),
      glsl.skyVertex,
      glsl.skyFragment,
      { depthWrite: false, side: 1 },
    );
    // After the land, so only the part that shows gets drawn
    sky.renderOrder = 1;
    const addLand = (land: Terrain, hole: number, fades: boolean) => {
      const width = (land.size / terrain.size) * WIDTH;
      const shadows = target(0);
      shadows.setSize(light ? 384 : 640, light ? 384 : 640);
      const mesh = this.add(
        this.landGeometry(width, light ? 240 : 420, hole),
        glsl.terrainVertex,
        glsl.terrainFragment,
        {},
        {
          size: value(width),
          edge: value(fades ? width / 2 : 1000),
          photo: value(null),
          photographed: value(0),
          surface: value(this.surfaceTexture(land)),
          light: value(shadows.texture),
        },
      );
      const shadow = flat(glsl.shadowFragment);
      shadow.uniforms = {
        ...this.uniforms,
        ground: value(
          land === terrain
            ? this.uniforms.ground.value
            : this.groundTexture(land),
        ),
        size: value(width),
        relief: value((land.highest - terrain.lowest) / this.metres),
      };
      this.lands.push({
        surface: mesh.material as ShaderMaterial,
        shadow,
        target: shadows,
      });
    };
    addLand(terrain, 0, !far);
    if (far) addLand(far, WIDTH * 0.46, true);

    this.trail = this.trailGeometry();
    const seeThrough = {
      transparent: true,
      depthWrite: false,
      side: 2,
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
    } as const;
    const marks = { ...seeThrough, blendSrcAlpha: OneFactor };
    const quiet = {
      ...seeThrough,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    };
    for (const hidden of [1, 0])
      this.add(
        this.trail,
        glsl.trailVertex,
        glsl.trailFragment,
        { ...marks, ...(hidden ? { depthFunc: GreaterDepth } : {}) },
        {
          hidden: value(hidden),
          width: value(hidden ? 6 : 8),
          lift: value(hidden ? 0 : 0.0006),
        },
      ).renderOrder = 3 - hidden;
    this.add(new PlaneGeometry(2, 2), glsl.walkerVertex, glsl.walkerFragment, {
      ...marks,
      depthTest: false,
    }).renderOrder = 6;

    const seeds = (count: number) => {
      const data = new Float32Array(count * 4);
      for (let i = 0; i < data.length; i++) data[i] = Math.random();
      return new InstancedBufferAttribute(data, 4);
    };
    const swarm = (shape: PlaneGeometry, count: number) => {
      const geometry = new InstancedBufferGeometry();
      geometry.index = shape.index;
      geometry.setAttribute("position", shape.getAttribute("position"));
      geometry.setAttribute("seed", seeds(count));
      geometry.instanceCount = count;
      return geometry;
    };
    for (const key of ["rain", "snow"] as const) {
      const mesh = this.add(
        swarm(new PlaneGeometry(2, 2), light ? 3500 : 6500),
        glsl.fallVertex,
        glsl.fallFragment,
        quiet,
        {
          snowing: value(key === "snow" ? 1 : 0),
          amount: value(0),
          tint: vector(),
        },
      );
      mesh.renderOrder = 5;
      this.falling.push({ mesh, key });
    }
    // A strip from tail (0) to tip (1)
    const strip = new PlaneGeometry(1, 2, 18, 1).translate(0.5, 0, 0);
    this.windMesh = this.add(
      swarm(strip, light ? 120 : 260),
      glsl.windVertex,
      glsl.windFragment,
      quiet,
      { tint: vector() },
    );
    this.windMesh.renderOrder = 4;

    if (canvas.clientWidth < canvas.clientHeight) this.home = 8.6;
    this.distance = this.home;
    this.frameTrail();
    this.listen();
    if (!still) this.handle = requestAnimationFrame(this.tick);
  }

  private add(
    geometry: BufferGeometry,
    vertexShader: string,
    fragmentShader: string,
    settings: ShaderMaterialParameters = {},
    own: Record<string, IUniform> = {},
  ) {
    const material = new ShaderMaterial({
      ...settings,
      uniforms: { ...this.uniforms, ...own },
      vertexShader,
      fragmentShader,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  /** From metres east, above the sea, and south to a place in the scene. */
  private place(x: number, height: number, z: number, above = 0) {
    const across = WIDTH / this.terrain.size;
    return new Vector3(
      x * across,
      (height - this.terrain.lowest) / this.metres + above,
      z * across,
    );
  }

  private groundAt(x: number, z: number) {
    const across = this.terrain.size / WIDTH;
    const outside = Math.max(Math.abs(x), Math.abs(z)) > WIDTH * 0.49;
    const land = (outside && this.far) || this.terrain;
    return (
      (heightAt(land, x * across, z * across) - this.terrain.lowest) /
      this.metres
    );
  }

  private halfTexture(
    grid: number,
    data: Float32Array,
    format: typeof RGBAFormat | typeof RGFormat,
  ) {
    const half = Uint16Array.from(data, DataUtils.toHalfFloat);
    const texture = new DataTexture(half, grid, grid, format, HalfFloatType);
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  /** Which way the ground faces, and how open to the sky it is. */
  private surfaceTexture({ heights, grid, size }: Terrain) {
    const spacing = (size / this.stretch / grid) * 2;
    const near = blur(heights, grid, Math.round(grid * 0.012));
    const wide = blur(heights, grid, Math.round(grid * 0.045));
    const data = new Float32Array(grid * grid * 4);
    for (let r = 0; r < grid; r++)
      for (let c = 0; c < grid; c++) {
        const i = r * grid + c;
        const at = (dc: number, dr: number) =>
          heights[
            clamp(r + dr, 0, grid - 1) * grid + clamp(c + dc, 0, grid - 1)
          ];
        const dx = (at(-1, 0) - at(1, 0)) / spacing;
        const dz = (at(0, -1) - at(0, 1)) / spacing;
        const length = Math.hypot(dx, 1, dz);
        const reach = grid * spacing;
        data[i * 4] = dx / length / 2 + 0.5;
        data[i * 4 + 1] = dz / length / 2 + 0.5;
        data[i * 4 + 2] = clamp(
          0.8 +
            ((heights[i] - near[i]) / reach) * 45 +
            ((heights[i] - wide[i]) / reach) * 14,
          0.1,
          1,
        );
      }
    return this.halfTexture(grid, data, RGBAFormat);
  }

  /** Heights in units (red), and smoothed for the wind to glide over (green). */
  private groundTexture({ heights, grid }: Terrain) {
    const { lowest } = this.terrain;
    const smooth = blur(heights, grid, Math.round(grid * 0.035));
    const data = new Float32Array(grid * grid * 2);
    for (let i = 0; i < heights.length; i++) {
      data[i * 2] = (heights[i] - lowest) / this.metres;
      data[i * 2 + 1] =
        (Math.max(heights[i], smooth[i]) - lowest) / this.metres;
    }
    return this.halfTexture(grid, data, RGFormat);
  }

  private landGeometry(width: number, cells: number, hole: number) {
    const side = cells + 1;
    const points = new Float32Array(side * side * 3);
    const triangles: number[] = [];
    for (let r = 0; r < side; r++)
      for (let c = 0; c < side; c++) {
        const i = r * side + c;
        const x = (c / cells - 0.5) * width;
        const z = (r / cells - 0.5) * width;
        const out = Math.hypot(x, z);
        // The coarse land tucks under the detailed land where they overlap
        const tuck = hole && out < WIDTH * 0.52 ? 0.04 : 0;
        points.set([x, this.groundAt(x, z) - tuck, z], i * 3);
        // The land fades out in a circle, so the corners are never seen
        if (r < cells && c < cells && out < width * 0.505 && out >= hole)
          triangles.push(i, i + side, i + 1, i + 1, i + side, i + side + 1);
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(points, 3));
    geometry.setIndex(triangles);
    return geometry;
  }

  private onTrail(index: number, above: number) {
    const [x, height, z] = stepAt(this.walk, index);
    const ground = heightAt(this.terrain, x, z);
    return this.place(x, Math.max(height, ground), z, above);
  }

  private trailGeometry() {
    // Real paths wiggle more finely than a ribbon this wide can bend
    const { steps } = this.walk;
    const count = Math.min(steps.length, 420);
    const stride = (steps.length - 1) / (count - 1);
    const rough = Array.from({ length: count }, (_, i) =>
      this.onTrail(i * stride, 0.02),
    );
    const smooth = rough.map((point, i) => {
      if (i === 0 || i === count - 1) return point;
      const reach = Math.min(2, i, count - 1 - i);
      const middle = new Vector3();
      for (let k = i - reach; k <= i + reach; k++) middle.add(rough[k]);
      middle.divideScalar(reach * 2 + 1);
      middle.y = Math.max(middle.y, this.groundAt(middle.x, middle.z) + 0.015);
      return middle;
    });
    // Doubling back would fold the ribbon into a spike, so those points go
    const kept: number[] = [];
    smooth.forEach((point, i) => {
      const a = smooth[kept[kept.length - 1]];
      const b = smooth[i + 1];
      const folds =
        a &&
        b &&
        (point.x - a.x) * (b.x - point.x) + (point.z - a.z) * (b.z - point.z) <=
          0;
      if (!folds) kept.push(i);
    });
    const line = kept.map((i) => smooth[i]);
    const columns = {
      position: new Float32Array(line.length * 6),
      before: new Float32Array(line.length * 6),
      after: new Float32Array(line.length * 6),
      tint: new Float32Array(line.length * 6).fill(1),
      side: new Float32Array(line.length * 2),
      along: new Float32Array(line.length * 2),
    };
    const triangles: number[] = [];
    line.forEach((point, i) => {
      for (const k of [0, 1]) {
        const v = i * 2 + k;
        point.toArray(columns.position, v * 3);
        line[Math.max(0, i - 1)].toArray(columns.before, v * 3);
        line[Math.min(line.length - 1, i + 1)].toArray(columns.after, v * 3);
        columns.side[v] = k * 2 - 1;
        columns.along[v] = kept[i] / (count - 1);
      }
      if (i)
        triangles.push(
          i * 2 - 2,
          i * 2,
          i * 2 - 1,
          i * 2 - 1,
          i * 2,
          i * 2 + 1,
        );
    });
    const geometry = new BufferGeometry();
    for (const [name, data] of Object.entries(columns))
      geometry.setAttribute(
        name,
        new BufferAttribute(data, name === "side" || name === "along" ? 1 : 3),
      );
    geometry.setIndex(triangles);
    return geometry;
  }

  /** Can the camera see this point, or is a mountain in the way? */
  private sees(from: Vector3, to: Vector3) {
    const STEPS = 36;
    for (let i = 1; i < STEPS; i++) {
      const t = i / STEPS;
      const y = from.y + (to.y - from.y) * t;
      if (y > this.relief) continue;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      if (this.groundAt(x, z) > y + 0.03) return false;
    }
    return true;
  }

  /** Starts from the side with the clearest view of the whole trail. */
  private frameTrail() {
    const { steps } = this.walk;
    const samples = Array.from({ length: 30 }, (_, i) =>
      this.onTrail((i / 29) * (steps.length - 1), 0.05),
    );
    for (const p of samples) this.rest.addScaledVector(p, 1 / samples.length);
    this.aim.copy(this.rest);
    let best = -1;
    for (let i = 0; i < 72; i++) {
      const yaw = (i / 24) * Math.PI * 2;
      // Lower shows more sky; higher sees over what's in the way
      const pitch = 0.24 + Math.floor(i / 24) * 0.1;
      const eye = this.eyeFrom(yaw, pitch, this.distance);
      const seen = samples.filter((p) => this.sees(eye, p)).length;
      // Trails read best running across the view, rather than away from it
      const first = samples[0];
      const spread = samples.reduce(
        (most, p) =>
          Math.max(
            most,
            Math.abs(
              (p.x - first.x) * Math.cos(yaw) - (p.z - first.z) * Math.sin(yaw),
            ),
          ),
        0,
      );
      const score = seen / samples.length + spread * 0.12 - pitch * 0.5;
      if (score > best) {
        best = score;
        this.yaw = yaw;
        this.pitch = pitch;
      }
    }
  }

  private eyeFrom(yaw: number, pitch: number, distance: number) {
    const eye = new Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    )
      .multiplyScalar(distance)
      .add(this.aim);
    eye.y = Math.max(eye.y, this.groundAt(eye.x, eye.z) + 0.16);
    return eye;
  }

  setWeather(weather: Weather) {
    const up = (metres: number) => (metres - this.terrain.lowest) / this.metres;
    const height = weather.sun[1];
    const low = clamp(height / 0.35, 0, 1);
    const day = weather.daylight;
    const average = (i: 0 | 1 | 2) =>
      (weather.zenith[i] * 1.5 +
        weather.middle[i] * 1.3 +
        weather.horizon[i] * 0.6) /
      3.4;
    const sky: Rgb = [average(0), average(1), average(2)];
    const base = clamp(
      up(weather.cloudBase),
      Math.max(0.25, this.relief * 0.45),
      this.relief + 1.1,
    );
    const lift = 0.5 * day * (1 - weather.cloud * 0.65);
    const white = (c: number, amount: number) => c + (1 - c) * amount;
    const goal: Record<string, number | number[]> = {
      zenith: weather.zenith,
      middle: weather.middle,
      horizon: weather.horizon,
      sunColor: [1, 0.52 + 0.42 * low, 0.24 + 0.6 * low],
      cloudLit: weather.cloudLit.map((c) => white(c, lift)),
      cloudShade: weather.cloudShade.map((c) => white(c, lift * 0.35)),
      ambient: sky.map(
        (c, i) =>
          [0.045, 0.062, 0.105][i] + c ** 1.7 * (0.75 + 0.5 * weather.cloud),
      ),
      sunDirection: weather.sun,
      moonDirection: weather.moon,
      wind: weather.wind,
      cloud: weather.cloud,
      lowCloud: weather.lowCloud,
      highCloud: weather.highCloud,
      fog: weather.fog,
      fogTop: Math.max(0.3, this.relief * 0.5),
      daylight: day,
      stars: weather.stars,
      moonlight: weather.moonlight,
      snowLine: Math.min(weather.snowLine, this.terrain.highest + 1500),
      meltLine: up(weather.meltLine),
      rainTop: weather.meltLine,
      wet: weather.rain,
      haze: clamp(
        (1.5 * this.terrain.size) / WIDTH / weather.visibility,
        0.032,
        0.055 + 0.1 * weather.fog,
      ),
      headlamp: clamp((0.4 - day) * 4, 0, 1),
      glow: 1 - day,
      base,
      top: base + 0.95,
      power: clamp((Math.hypot(...weather.wind) - 2) / 9, 0, 1),
      rain: weather.rain,
      snow: weather.snow,
      storm: weather.storm,
    };
    this.fields = Object.entries(goal).map(([key, v]) => [
      key,
      Array.isArray(v) ? v.length : 0,
    ]);
    this.goal = Object.values(goal).flat();
    if (!this.now.length || this.still) this.now = [...this.goal];
    this.settled = false;
    if (this.still) this.draw(0);
  }
  private fields: [name: string, size: number][] = [];

  /** The ground seen from space, near and far. It fades in over the painted ground. */
  setPhotos(photos: (HTMLCanvasElement | null)[]) {
    this.lands.forEach(({ surface: { uniforms } }, i) => {
      const image = photos[i];
      if (!image || uniforms.photo.value) return;
      const picture = new Texture(image);
      picture.flipY = false;
      picture.anisotropy = 8;
      picture.needsUpdate = true;
      uniforms.photo.value = picture;
      if (this.still) uniforms.photographed.value = 1;
    });
    if (this.still) this.draw(0);
  }

  /** Where the walker is, as a step index. */
  setWalker(index: number) {
    this.walkerGoal = index;
    if (!this.age || this.still) this.walkerIndex = index;
    if (this.still) this.draw(0);
  }

  /** Colours each step of the trail. */
  setTints(tints: Rgb[]) {
    const tint = this.trail.getAttribute("tint") as BufferAttribute;
    const along = this.trail.getAttribute("along");
    for (let i = 0; i < tint.count / 2; i++) {
      const c = tints[Math.round(along.getX(i * 2) * (tints.length - 1))];
      if (!c) return;
      tint.setXYZ(i * 2, ...c);
      tint.setXYZ(i * 2 + 1, ...c);
    }
    tint.needsUpdate = true;
    if (this.still) this.draw(0);
  }

  setLabels(labels: Label[]) {
    this.labels = labels;
    if (this.still) this.draw(0);
  }

  /** Stay close to the walker, or go back to the whole trail. */
  follow(following: boolean) {
    if (this.following && !following) this.goHome = true;
    this.following = following;
  }
  private goHome = false;

  turn(across: number, up: number) {
    this.yaw -= across;
    this.pitch = clamp(this.pitch + up, 0.07, 1.35);
    this.touched = this.age;
    this.goHome = false;
    if (this.still) this.draw(0);
  }

  zoom(by: number) {
    this.distance = clamp(this.distance * by, 1.3, 13);
    this.touched = this.age;
    this.goHome = false;
    if (this.still) this.draw(0);
  }

  private listen() {
    const { canvas } = this;
    const { signal } = this.lostWork;
    const fingers = new Map<number, [number, number]>();
    const gap = () => {
      const [a, b] = [...fingers.values()];
      return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
    };
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        canvas.setPointerCapture(event.pointerId);
        fingers.set(event.pointerId, [event.clientX, event.clientY]);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (event) => {
        const from = fingers.get(event.pointerId);
        if (!from) return;
        const before = gap();
        fingers.set(event.pointerId, [event.clientX, event.clientY]);
        if (fingers.size === 1) {
          const speed = 3.4 / Math.max(500, canvas.clientWidth);
          const across = (event.clientX - from[0]) * speed;
          this.spin = across * 40;
          this.turn(across, (event.clientY - from[1]) * speed);
        } else if (before) this.zoom(before / Math.max(20, gap()));
      },
      { signal },
    );
    for (const name of ["pointerup", "pointercancel"] as const)
      canvas.addEventListener(
        name,
        (event) => fingers.delete(event.pointerId),
        { signal },
      );
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        this.zoom(Math.exp(clamp(event.deltaY, -120, 120) * 0.0013));
      },
      { signal, passive: false },
    );
    canvas.addEventListener(
      "keydown",
      (event) => {
        const turns: Record<string, [number, number]> = {
          ArrowLeft: [0.1, 0],
          ArrowRight: [-0.1, 0],
          ArrowUp: [0, 0.07],
          ArrowDown: [0, -0.07],
        };
        const turn = turns[event.key];
        if (turn) this.turn(...turn);
        else if (event.key === "+" || event.key === "=") this.zoom(0.85);
        else if (event.key === "-") this.zoom(1.18);
        else return;
        event.preventDefault();
      },
      { signal },
    );
    const sizes = new ResizeObserver(() => {
      this.resize();
      if (this.still) this.draw(0);
    });
    sizes.observe(canvas);
    signal.addEventListener("abort", () => sizes.disconnect());
  }

  /** Pixels covered by text above and controls below. */
  setInsets(top: number, bottom: number, across: number) {
    this.insets = [top, bottom, across];
    this.resize();
    if (this.still) this.draw(0);
  }
  private insets = [0, 0, 0];

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 1.75) * this.quality;
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.canvasTarget.setSize(w, h);
    const [cw, ch] = [Math.ceil(w * 0.4), Math.ceil(h * 0.4)];
    this.cloudTarget.setSize(cw, ch);
    this.uniforms.pixel.value.set(1 / cw, 1 / ch);
    this.uniforms.viewport.value.set(width, height);
    this.camera.aspect = width / height;
    // Tall screens need a wider lens to fit the trail across
    this.camera.fov =
      width < height
        ? clamp(FIELD_OF_VIEW * Math.sqrt(height / width), 42, 62)
        : FIELD_OF_VIEW;
    const [top, below] = this.insets;
    const above = top * 0.6;
    this.camera.setViewOffset(
      width,
      height,
      0,
      (below - above) / 2,
      width,
      height,
    );
    this.uniforms.blend.value =
      (2 * Math.tan((this.camera.fov / 2) * RAD)) / height;
  }

  private tick = (time: number) => {
    this.handle = requestAnimationFrame(this.tick);
    const gap = this.last ? (time - this.last) / 1000 : 0;
    this.last = time;
    if (this.age > this.judgeFrom && gap < 0.2) {
      // On slower machines, draw fewer pixels rather than fewer frames
      this.slow = this.slow * 0.97 + gap * 0.03;
      if (this.slow > 0.024 && this.quality > 0.5) {
        this.quality *= 0.85;
        this.slow = 0.0167;
        // Changing size causes a hitch of its own, which shouldn't count
        this.judgeFrom = this.age + 1;
        this.resize();
      }
    }
    this.draw(Math.min(gap, 0.05));
  };

  private pass(material: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.camera);
  }

  private draw(dt: number) {
    if (!this.goal.length || !this.canvas.clientWidth) return;
    const u = this.uniforms;
    this.age += dt;
    u.clock.value = this.age;

    for (const { surface } of this.lands) {
      const { photo, photographed } = surface.uniforms;
      if (photo.value)
        photographed.value = Math.min(1, photographed.value + dt / 1.2);
    }

    // Let the weather catch up with what was asked for
    const catchUp = 1 - Math.exp(-dt * 6);
    let furthest = 0;
    if (!this.settled) {
      for (let i = 0; i < this.goal.length; i++) {
        const off = this.goal[i] - this.now[i];
        this.now[i] += off * catchUp;
        furthest = Math.max(
          furthest,
          Math.abs(off) / (1 + Math.abs(this.goal[i])),
        );
      }
      if (furthest < 0.0005) this.now = [...this.goal];
      const amounts: Record<string, number> = {};
      let at = 0;
      for (const [name, size] of this.fields) {
        if (size) u[name].value.fromArray(this.now, at);
        else if (u[name]) u[name].value = this.now[at];
        else amounts[name] = this.now[at];
        at += size || 1;
      }
      u.sunDirection.value.normalize();
      u.moonDirection.value.normalize();
      this.storm = amounts.storm;
      const bright = 0.4 + 0.6 * u.daylight.value;
      for (const { mesh, key } of this.falling) {
        const { uniforms } = mesh.material as ShaderMaterial;
        uniforms.amount.value = amounts[key];
        uniforms.tint.value.set(
          ...((key === "snow" ? [0.97, 0.98, 1] : [0.76, 0.85, 0.95]) as Rgb),
        );
        uniforms.tint.value.multiplyScalar(bright);
        // Skip whichever has no room to fall: snow below the warm air, rain above it
        const melt = u.meltLine.value;
        const room = key === "snow" ? melt < u.ceiling.value : melt > -0.3;
        mesh.visible = amounts[key] > 0.01 && room;
      }
      (this.windMesh.material as ShaderMaterial).uniforms.tint.value
        .set(0.93, 0.97, 1)
        .multiplyScalar(0.55 + 0.45 * u.daylight.value);
      this.windMesh.visible = u.power.value > 0.02 && !this.still;
      for (const { shadow, target } of this.lands) this.pass(shadow, target);
      this.settled = furthest < 0.0005;
    }

    // Lightning: far enough apart never to strobe
    if (this.storm > 0.5 && !this.still && this.age > this.nextFlash) {
      u.flash.value = 0.9;
      this.nextFlash = this.age + 3.5 + Math.random() * 6;
    }
    u.flash.value *= Math.exp(-dt * 5);

    this.walkerIndex +=
      (this.walkerGoal - this.walkerIndex) * (1 - Math.exp(-dt * 9));
    u.walker.value.copy(this.onTrail(this.walkerIndex, 0.045));
    u.walked.value = this.walkerIndex / (this.walk.steps.length - 1);

    // The way in: swoop down while the trail draws itself
    const arrival = this.still ? 1 : ease(clamp(this.age / 3.4, 0, 1));
    u.drawn.value = this.still ? 1 : clamp((this.age - 1.1) / 3, 0, 1);
    this.yaw -= this.spin * dt;
    this.spin *= Math.exp(-dt * 4);
    if (this.age - this.touched > 6 && !this.still) this.yaw += dt * 0.018;
    const near = this.following;
    this.aim.lerp(near ? u.walker.value : this.rest, 1 - Math.exp(-dt * 2.2));
    const home = near ? this.age - this.touched > 2 : this.goHome;
    if (home)
      this.distance +=
        ((near ? 3.4 : this.home) - this.distance) * (1 - Math.exp(-dt * 0.9));
    this.camera.position.copy(
      this.eyeFrom(
        this.yaw + (1 - arrival) * 0.9,
        this.pitch + (1 - arrival) * 0.45,
        this.distance * (1 + (1 - arrival) * 0.75),
      ),
    );
    this.camera.lookAt(this.aim);
    u.clearing.value = this.camera.position.distanceTo(this.aim);
    this.camera.updateMatrixWorld();
    u.unproject.value
      .copy(this.camera.matrixWorld)
      .multiply(this.camera.projectionMatrixInverse);

    const { renderer } = this;
    renderer.setRenderTarget(this.canvasTarget);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    if (u.lowCloud.value > 0.02 || u.fog.value > 0.01) {
      this.pass(this.passes.cloud, this.cloudTarget);
      this.cloudy = true;
    } else if (this.cloudy) {
      renderer.setRenderTarget(this.cloudTarget);
      renderer.setClearAlpha(0);
      renderer.clear();
      this.cloudy = false;
    }
    this.pass(this.passes.finish, null);
    this.placeLabels(arrival);
  }
  private storm = 0;
  private cloudy = true;

  private placeLabels(arrival: number) {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const taken: [number, number, number, number][] = [];
    const across = this.terrain.size;
    for (const { x, z, element } of this.labels) {
      const ground = heightAt(this.terrain, x, z);
      const point = this.place(x, ground, z, 0.05);
      const visible =
        arrival > 0.8 &&
        Math.hypot(x, z) < across * 0.4 &&
        this.sees(this.camera.position, point);
      const flat = point.project(this.camera);
      const left = (flat.x / 2 + 0.5) * width;
      const top = (0.5 - flat.y / 2) * height;
      const half = element.offsetWidth / 2 + 6;
      const box = [left - half, top - 34, left + half, top] as const;
      const clear =
        visible &&
        flat.z < 1 &&
        box[0] > 0 &&
        box[2] < width &&
        // Clear of the heading, the buttons beside it, and the controls
        box[1] > 60 &&
        (box[0] > this.insets[2] || box[1] > this.insets[0]) &&
        box[3] < height - this.insets[1] &&
        !taken.some(
          (b) =>
            box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1],
        );
      if (clear) taken.push([...box]);
      element.style.opacity = clear ? "1" : "0";
      element.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  dispose() {
    cancelAnimationFrame(this.handle);
    this.lostWork.abort();
    this.scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      const material = object.material as ShaderMaterial;
      for (const { value } of Object.values(material.uniforms))
        if (value instanceof Texture) value.dispose();
      material.dispose();
    });
    for (const pass of Object.values(this.passes)) pass.dispose();
    for (const t of [this.canvasTarget, this.cloudTarget]) t.dispose();
    for (const { shadow, target } of this.lands) {
      shadow.dispose();
      target.dispose();
    }
    this.quad.geometry.dispose();
    this.renderer.dispose();
  }
}
