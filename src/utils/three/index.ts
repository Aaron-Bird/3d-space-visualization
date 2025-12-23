import {
  Scene,
  Mesh,
  Points,
  EquirectangularReflectionMapping,
  ShaderMaterial,
  Vector2,
  PerspectiveCamera,
  Object3D,
  Box3,
  Vector3,
  BufferGeometry,
  LOD,
  Group,
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import pointCloudVertexShader from './shaders/pointCloud.vert?raw';
import pointCloudFragmentShader from './shaders/pointCloud.frag?raw';

async function loadHDR(hdrUrl: string) {
  const loader = new HDRLoader();
  const texture = await loader.loadAsync(hdrUrl);
  texture.mapping = EquirectangularReflectionMapping;
  return texture;
}

async function loadPlyGeometry(plyUrl: string): Promise<BufferGeometry> {
  return new PLYLoader().loadAsync(plyUrl);
}

type PointMaterialParams = {
  hasColors?: boolean;
  pointSize?: number;
  mouseEffect?: number;
  radius?: number;
  force?: number;
  vertexShader?: string;
  fragmentShader?: string;
  scale?: number;
  canvasSize?: { width: number; height: number };
};

type PointCloudMaterialUpdate = {
  setPointSize: (v: number) => void;
  setMouse: (x: number, y: number) => void;
  setMouseEffect: (mode: number) => void;
  setResolution: (size: { width: number; height: number }) => void;
  setScale: (s: number) => void;
  setCanvasSize: (size: { width: number; height: number }) => void;
  setTime: (t: number) => void;
};

function createPointCloudMaterial({
  hasColors = true,
  pointSize = 0.5,
  mouseEffect = 0,
  radius = 0.1,
  force = 0.5,
  vertexShader = pointCloudVertexShader,
  fragmentShader = pointCloudFragmentShader,
  canvasSize = { width: 100, height: 100 },
}: PointMaterialParams) {
  const material = new ShaderMaterial({
    vertexColors: hasColors,
    uniforms: {
      pointSize: { value: pointSize },
      scale: {
        value: canvasSize.height * 0.5,
      },
      time: { value: 0.0 },
      mouse: { value: new Vector2(0.0, 0.0) },
      resolution: {
        value: new Vector2(canvasSize.width, canvasSize.height),
      },
      radius: { value: radius },
      force: { value: force },
      mouseEffect: { value: mouseEffect },
    },
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
  });

  const update: PointCloudMaterialUpdate = {
    setPointSize: (v: number) => {
      material.uniforms.pointSize!.value = v;
    },
    setMouse: (x: number, y: number) => {
      material.uniforms.mouse!.value.set(x, y);
    },
    setMouseEffect: (mode: number) => {
      material.uniforms.mouseEffect!.value = mode;
    },
    setResolution: ({ width, height }: { width: number; height: number }) => {
      material.uniforms.resolution!.value.set(width, height);
    },
    setScale: (s: number) => {
      material.uniforms.scale!.value = s;
    },
    setCanvasSize: ({ width, height }: { width: number; height: number }) => {
      update.setResolution({ width, height });
      update.setScale(height * 0.5);
    },
    setTime: (t: number) => {
      material.uniforms.time!.value = t;
    },
  };
  return { material, update };
}

function disposeObject(obj: Points | Mesh | Group | LOD) {
  obj?.traverse((child) => {
    if (child instanceof Points || child instanceof Mesh) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((mat) => mat.dispose());
      } else if (child.material) {
        child.material.dispose();
      }
    }
  });
}

function disposeScene(scene: Scene) {
  scene.traverse((obj) => {
    if (obj instanceof Mesh || obj instanceof Points) {
      disposeObject(obj);
    }
  });
}

function fitCameraToObject(obj: Object3D, camera: PerspectiveCamera, controls: OrbitControls) {
  if (!camera || !controls) return;
  const box = new Box3().setFromObject(obj);
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  const fitHeightDistance = maxDim / (2 * Math.tan((Math.PI * camera.fov) / 360));
  const fitWidthDistance = fitHeightDistance / camera.aspect;
  const distance = Math.max(fitHeightDistance, fitWidthDistance);
  const dir = new Vector3(1, 0.5, 1).normalize();
  const newPos = center.clone().add(dir.multiplyScalar(distance * 1.5));

  camera.near = Math.max(distance / 100, 0.01);
  camera.far = distance * 100;
  camera.position.copy(newPos);
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.update();
}

export {
  loadHDR,
  loadPlyGeometry,
  createPointCloudMaterial,
  disposeObject,
  disposeScene,
  fitCameraToObject,
};

export type { PointMaterialParams, PointCloudMaterialUpdate };
export * from './loader';
