import {
  ACESFilmicToneMapping,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  OrthographicCamera,
  PMREMGenerator,
  Scene,
  Vector2,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';

const maxRenderSize = 2048;

// Match the node centers, sphere radius and cosine-shaped connector profile in public/logo.svg.
const units = 64;
const nodeRadius = 25 / units;
const linkEndRadius = 22 / units;
const waistRadius = 10.94 / units;
const blendWidth = 12 / units;
const originY = (42 + 184 + 184) / 3;
const nodes = [
  { color: new Color('#a855f7'), position: new Vector2(0, (originY - 42) / units) },
  { color: new Color('#06b6d4'), position: new Vector2(-80 / units, (originY - 184) / units) },
  { color: new Color('#f97316'), position: new Vector2(80 / units, (originY - 184) / units) },
] as const;

const midpointColors = [new Color('#6088ec'), new Color('#76aa65'), new Color('#e26c95')];
const links = nodes.map((from, i) => {
  const to = nodes[(i + 1) % nodes.length];
  const direction = to.position.clone().sub(from.position);
  const length = direction.length();
  return {
    direction: direction.divideScalar(length),
    from,
    length,
    midpoint: midpointColors[i],
    to,
  };
});

// The cubic blend eases curvature across the weld so specular highlights stay continuous.
const smoothUnion = (a: number, b: number) => {
  const overlap = Math.max(1 - Math.abs(a - b) / blendWidth, 0);
  return Math.min(a, b) - (blendWidth / 6) * overlap ** 3;
};

export const surfaceDistance = (x: number, y: number, z2: number) => {
  let distance = Infinity;
  for (const { position } of nodes) {
    const dx = x - position.x;
    const dy = y - position.y;
    distance = smoothUnion(distance, Math.sqrt(dx * dx + dy * dy + z2) - nodeRadius);
  }
  for (const { direction, from, length } of links) {
    const dx = x - from.position.x;
    const dy = y - from.position.y;
    const projection = dx * direction.x + dy * direction.y;
    const across = dx * direction.y - dy * direction.x;
    const along = MathUtils.clamp(projection, 0, length);
    const radius =
      waistRadius + (linkEndRadius - waistRadius) * Math.cos((Math.PI * along) / length) ** 2;
    // Round the ends inside the spheres to remove the crease from the flat caps.
    const axial = projection - along;
    const linkDistance = Math.sqrt(across * across + axial * axial + z2) - radius;
    distance = smoothUnion(distance, linkDistance);
  }
  return distance;
};

const surfaceColor = (x: number, y: number, color: Color) => {
  let closest = Infinity;
  for (const { direction, from, length, midpoint, to } of links) {
    const dx = x - from.position.x;
    const dy = y - from.position.y;
    const along = MathUtils.clamp(dx * direction.x + dy * direction.y, 0, length);
    const distance = (dx - direction.x * along) ** 2 + (dy - direction.y * along) ** 2;
    if (distance >= closest) continue;

    closest = distance;
    // Adjacent links share the exact node color throughout the blended part of the weld.
    const blend = MathUtils.smoothstep(along / length, 0.22, 0.78);
    color
      .copy(from.color)
      .lerp(to.color, blend)
      .lerp(midpoint, 3.4 * blend * (1 - blend));
  }
};

const createLogoGeometry = (material: MeshPhysicalMaterial) => {
  const extent = 2.1;
  const resolution = 144;
  const step = (2 * extent) / resolution;
  const surface = new MarchingCubes(resolution, material, false, false, 56_000);
  surface.isolation = 0;
  surface.field.fill(-extent);

  for (let k = 0; k < resolution; k++) {
    const z = k * step - extent;
    if (Math.abs(z) > nodeRadius + blendWidth + step * 2) continue;
    for (let j = 0; j < resolution; j++) {
      const y = j * step - extent;
      for (let i = 0; i < resolution; i++) {
        surface.setCell(i, j, k, -surfaceDistance(i * step - extent, y, z * z));
      }
    }
  }
  surface.update();

  const componentCount = surface.count * 3;
  const positions = surface.positionArray.slice(0, componentCount);
  const normals = surface.normalArray.slice(0, componentCount);
  const colors = new Float32Array(componentCount);
  const color = new Color();
  for (let i = 0; i < componentCount; i += 3) {
    positions[i] *= extent;
    positions[i + 1] *= extent;
    positions[i + 2] *= extent;
    surfaceColor(positions[i], positions[i + 1], color);
    color.toArray(colors, i);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  surface.geometry.dispose();
  return geometry;
};

export const logoRotation = (turn: number) => {
  const angle = turn * Math.PI * 2;
  return {
    pitch: 0.13 + 0.35 * Math.sin(angle),
    roll: -0.08 + 0.25 * Math.sin(2 * angle),
    yaw: angle - 0.27,
  };
};

export const createLogoScene = (canvas: HTMLCanvasElement) => {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, canvas });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new Scene();
  const camera = new OrthographicCamera(-2.4, 2.4, 2.4, -2.4, 0.1, 40);
  camera.position.z = 9;
  const environmentSource = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  const environment = pmrem.fromScene(environmentSource, 0.055);
  environmentSource.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.82;

  const material = new MeshPhysicalMaterial({
    clearcoat: 0.63,
    clearcoatRoughness: 0.26,
    metalness: 0.27,
    roughness: 0.3,
    vertexColors: true,
  });
  const geometry = createLogoGeometry(material);
  const logo = new Mesh(geometry, material);
  scene.add(logo);

  const key = new DirectionalLight('#fff5ed', 2.2);
  key.position.set(-3, 5, 5);
  const rim = new DirectionalLight('#dcfcff', 1.45);
  rim.position.set(4, 1, -2);
  scene.add(key, rim);

  return {
    dispose() {
      geometry.dispose();
      material.dispose();
      environment.dispose();
      renderer.dispose();
    },
    draw({ pitch, roll, yaw } = logoRotation(0)) {
      logo.rotation.set(pitch, yaw, roll, 'YXZ');
      renderer.render(scene, camera);
    },
    resize(width: number, height: number) {
      const pixelRatio = Math.min(
        window.devicePixelRatio || 1,
        maxRenderSize / Math.max(width, height),
      );
      const aspect = width / height;
      const halfHeight = 2.4 * Math.max(1, 1 / aspect);
      camera.left = -halfHeight * aspect;
      camera.right = halfHeight * aspect;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      renderer.setDrawingBufferSize(width, height, pixelRatio);
    },
  };
};
