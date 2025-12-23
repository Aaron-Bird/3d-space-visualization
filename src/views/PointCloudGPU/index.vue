<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
// import * as THREE from 'three/webgpu';
import {
  Scene,
  PerspectiveCamera,
  WebGPURenderer,
  Vector3,
  Box3,
  MathUtils,
  Object3D,
  PointsNodeMaterial,
  Points,
} from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { vec2 } from 'three/tsl';
const containerRef = useTemplateRef<HTMLCanvasElement>('canvasRef');
const width = ref(0);
const height = ref(0);
let scene!: Scene;
let camera!: PerspectiveCamera;
let renderer!: WebGPURenderer;
let controls!: OrbitControls;

const pointPositions: Vector3[] = [];

const fitBoundingBoxToFrustum = (boundingBox: Box3) => {
  if (!camera || !controls) return;
  if (boundingBox.isEmpty()) return;

  const boxSize = new Vector3();
  const boxCenter = new Vector3();
  boundingBox.getSize(boxSize);
  boundingBox.getCenter(boxCenter);

  const maxDim = Math.max(boxSize.x, boxSize.y, boxSize.z);
  const padding = 3;
  const fov = MathUtils.degToRad(camera.fov);
  const cameraDir = new Vector3();
  cameraDir.subVectors(camera.position, controls.target ?? new Vector3());
  if (cameraDir.lengthSq() === 0) cameraDir.set(0, 0, 1);
  cameraDir.normalize();

  let distance = (maxDim * padding) / (2 * Math.tan(fov / 2));
  if (!Number.isFinite(distance) || distance <= 0) distance = 1;

  controls.target.copy(boxCenter);
  camera.position.copy(cameraDir.multiplyScalar(distance).add(boxCenter));
  camera.near = Math.max(distance / 100, 0.01);
  camera.far = Math.max(distance * 10, camera.near + 1);
  camera.updateProjectionMatrix();
  camera.lookAt(boxCenter);
  controls.update();
};

const fitObjectToFrustum = (obj: Object3D) => {
  if (!camera || !controls || !obj) return;

  const boundingBox = new Box3().setFromObject(obj);
  fitBoundingBoxToFrustum(boundingBox);
};

const loadPlyModel = async (plyUrl: string) => {
  if (!scene) return;
  const loader = new PLYLoader();
  const url = new URL(plyUrl, import.meta.url).href;
  const geometry = await loader.loadAsync(url);
  const material = new PointsNodeMaterial({
    color: 0xaaaaaa,
    vertexColors: geometry.hasAttribute('color'),
    size: 5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 1,
    depthWrite: true,
  });
  material.sizeNode = vec2(10, 10);
  const model = new Points(geometry, material);
  model.rotateX(-Math.PI / 2);
  scene.add(model);

  fitObjectToFrustum(model);
};

const initScene = async (container: HTMLCanvasElement) => {
  width.value = container.clientWidth;
  height.value = container.clientHeight;

  scene = new Scene();
  camera = new PerspectiveCamera(75, width.value / height.value, 0.1, 1000);
  renderer = new WebGPURenderer({ canvas: container, antialias: true, forceWebGL: false });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
  await renderer.init();

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 0.1;
  controls.maxDistance = 500;
  controls.target.set(0, 0, 0);
  camera.position.set(0, 0, 10);
  controls.update();
  const bounds = new Box3().setFromPoints(pointPositions);
  fitBoundingBoxToFrustum(bounds);
};

const handleResize = () => {
  const container = containerRef.value;
  if (!container || !renderer || !camera) return;
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
};

onMounted(async () => {
  if (containerRef.value) {
    await initScene(containerRef.value);
    await loadPlyModel(new URL('@/assets/model/ply/hintze-hall-lo.ply', import.meta.url).href);

    window.addEventListener('resize', handleResize);
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
});
</script>

<template>
  <main class="space-main">
    <div class="canvas-container" ref="containerRef">
      <canvas ref="canvasRef"></canvas>
    </div>
  </main>
</template>

<style scoped>
.space-main {
  position: relative;
  width: 100vw;
  height: 100vh;
  margin: 0;
  padding: 0;
  overflow: hidden;
  background: radial-gradient(circle at top, #0d1b3d, #02040a 65%);
  color: #cfdcff;
  font-family: 'Space Grotesk', 'Segoe UI', sans-serif;
}

.canvas-container {
  width: 100%;
  height: 100%;
}

.canvas-container canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
