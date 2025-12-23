<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, reactive, ref, watch, computed } from 'vue';
import {
  Clock,
  Color,
  Group,
  LOD,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { throttle } from 'lodash-es';
import { useMouse } from '@vueuse/core';
import gsap from 'gsap';

import { useSceneGui } from './useSceneGui';
import {
  createPointCloudMaterial,
  loadHDR,
  disposeObject,
  disposeScene,
  fitCameraToObject,
  loadPlyTiler,
  // loadPlyLod,
  // loadPly,
} from '@/utils/three';
import type { PointCloudMaterialUpdate } from '@/utils/three';

const containerRef = useTemplateRef<HTMLDivElement | null>('containerRef');
let renderer: WebGLRenderer | null = null;
let camera: PerspectiveCamera | null = null;
let scene: Scene | null = null;
let controls: OrbitControls | null = null;
let clock: Clock | null = null;
let hdrTexture: Texture | null = null;

const mouse = reactive(useMouse({ touch: false }));
const smoothedMouse = { x: 0, y: 0 };

const plyModels = [
  {
    id: 0,
    name: 'Hintze Hall',
    url: new URL('@/assets/model/ply/hintze-hall-lo.ply', import.meta.url).href,
    tailerUrls: Object.values(
      import.meta.glob('@/assets/model/hintze-hall-lo/*.ply', {
        as: 'url',
        eager: false,
      }),
    ),
    modelInfo: {
      author: 'Thomas Flynn',
      url: 'https://sketchfab.com/3d-models/hintze-hall-nhm-london-point-cloud-be909aa8afa545118be6d36397529e2f',
    },

    lodLevels: [
      {
        distance: 0,
        url: new URL('@/assets/model/ply/hintze-hall-lo0.ply', import.meta.url).href,
      },
      {
        distance: 25,
        url: new URL('@/assets/model/ply/hintze-hall-lo1.ply', import.meta.url).href,
      },
      {
        distance: 100,
        url: new URL('@/assets/model/ply/hintze-hall-lo2.ply', import.meta.url).href,
      },
    ],
  },
  {
    id: 1,
    name: 'SY Carola',
    url: new URL('@/assets/model/ply/Carola_PointCloud.ply', import.meta.url).href,
    tailerUrls: Object.values(
      import.meta.glob('@/assets/model/Carola_PointCloud/*.ply', {
        as: 'url',
        eager: false,
      }),
    ),
    modelInfo: {
      author: 'Scottish Maritime Museum',
      url: 'https://sketchfab.com/3d-models/sy-carola-point-cloud-17bd8188447b48baab75125b9ad20788',
    },
    lodLevels: [
      {
        distance: 0,
        url: new URL('@/assets/model/ply/Carola_PointCloud0.ply', import.meta.url).href,
      },
      {
        distance: 25,
        url: new URL('@/assets/model/ply/Carola_PointCloud1.ply', import.meta.url).href,
      },
      {
        distance: 100,
        url: new URL('@/assets/model/ply/Carola_PointCloud2.ply', import.meta.url).href,
      },
    ],
  },
];

const { config: guiParams, guiSelectedModel } = useSceneGui(plyModels);

const currentModelInfo = ref<(typeof plyModels)[0] | null>(plyModels[0]!);
const modelInfo = computed(() => {
  return currentModelInfo.value?.modelInfo || { author: '', url: '' };
});

const initScene = () => {
  const container = containerRef.value;
  if (!container) return;

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  scene = new Scene();
  scene.background = new Color(guiParams.color);

  camera = new PerspectiveCamera(45, width / height, 0.1, 1000);
  camera.position.set(3, 2, 5);

  renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearAlpha(0);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 0.1;
  controls.maxDistance = 500;
  controls.target.set(0, 0, 0);
  controls.update();
  clock = new Clock();

  renderer.setAnimationLoop(() => {
    if (!renderer || !scene || !camera) return;

    pointCloudUpdate?.setTime(clock!.getElapsedTime());
    pointCloudUpdate?.setMouse(smoothedMouse.x, smoothedMouse.y);
    if (guiParams.autoRotate) {
      const elapsed = clock?.getElapsedTime() ?? 0;
      scene.rotation.y = elapsed * 0.05;
    }

    controls?.update();
    renderer.render(scene, camera);
  });
};

watch(
  () => guiParams.useHDRBackground,
  async (value) => {
    if (!scene) return;
    guiParams.disabled = true;
    try {
      if (value) {
        if (!hdrTexture) {
          hdrTexture = await loadHDR(
            new URL('@/assets/hdr/kloofendal_48d_partly_cloudy_puresky_1k.hdr', import.meta.url)
              .href,
          );
        }
        scene.environment = hdrTexture;
        scene.background = hdrTexture;
      } else {
        scene.environment = null;
        scene.background = new Color(guiParams.color);
      }
    } finally {
      guiParams.disabled = false;
    }
  },
);

watch(
  () => guiParams.color,
  (value) => {
    if (scene && !guiParams.useHDRBackground) {
      scene.background = new Color(value);
    }
  },
);

watch(
  () => guiParams.pointSize,
  (value) => {
    pointCloudUpdate?.setPointSize(value);
  },
);

watch(
  () => guiParams.selectedModel,
  async (value) => {
    for (const model of plyModels) {
      if (model.name === value) {
        currentModelInfo.value = model;
        console.log(currentModelInfo.value);
      }
    }
  },
);

watch(
  () => guiParams.mouseEffectMode,
  (value) => {
    pointCloudUpdate?.setMouseEffect(value);
  },
);

const xTo = gsap.quickTo(smoothedMouse, 'x', { duration: 0.4, ease: 'power4' });
const yTo = gsap.quickTo(smoothedMouse, 'y', { duration: 0.4, ease: 'power4' });

watch(
  mouse,
  throttle(({ x, y }: typeof mouse) => {
    xTo((x / window.innerWidth) * 2 - 1);
    yTo(-((y / window.innerHeight) * 2 - 1));
  }, 50),
);

let pointCloudObj: Points | LOD | Group | null = null;
let pointMaterial: ShaderMaterial | null = null;
let pointCloudUpdate: PointCloudMaterialUpdate | null = null;
const isModelLoading = ref(false);

const disposePointCloud = () => {
  if (pointCloudObj) {
    scene?.remove(pointCloudObj);
    disposeObject(pointCloudObj);
    pointCloudObj = null;
    pointMaterial = null;
    pointCloudUpdate = null;
  }
};

const handleResize = () => {
  const container = containerRef.value;
  if (!container || !renderer || !camera) return;
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  renderer.setPixelRatio(window.devicePixelRatio);
  pointCloudUpdate?.setCanvasSize({
    width: width * window.devicePixelRatio,
    height: height * window.devicePixelRatio,
  });
};

onMounted(async () => {
  initScene();
  watch(
    currentModelInfo,
    async () => {
      disposePointCloud();
      const modelInfo = currentModelInfo.value;
      if (!modelInfo) return;
      guiSelectedModel.disable();
      try {
        if (!scene || !camera || !controls || !renderer) return;
        isModelLoading.value = true;
        const { material, update: matUpdate } = createPointCloudMaterial({
          hasColors: true,
          pointSize: guiParams.pointSize,
          canvasSize: renderer.getDrawingBufferSize(new Vector2()),
        });
        pointMaterial = material;
        pointCloudUpdate = matUpdate;
        const obj3d = await loadPlyTiler(modelInfo.tailerUrls, material);
        // const obj3d = await loadPlyLod(modelInfo.lodLevels, material);
        // const obj3d = await loadPly(modelInfo.url, material);
        pointCloudObj = obj3d;
        scene.add(obj3d);
        if (obj3d instanceof LOD && obj3d.children[0]) {
          fitCameraToObject(obj3d.children[0], camera, controls);
        } else {
          fitCameraToObject(obj3d, camera, controls);
        }
      } finally {
        isModelLoading.value = false;
        guiSelectedModel.enable();
      }
    },
    { immediate: true },
  );
  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  renderer?.setAnimationLoop(null);
  controls?.dispose();
  if (scene) {
    disposeScene(scene);
  }
  renderer?.dispose();
  if (renderer?.domElement && renderer.domElement.parentElement === containerRef.value) {
    containerRef.value?.removeChild(renderer.domElement);
  }
  if (scene) {
    scene.background = null;
    scene.environment = null;
  }
  hdrTexture?.dispose();
  hdrTexture = null;
  pointCloudObj = null;
  pointMaterial = null;
  pointCloudUpdate = null;
  scene = null;
  camera = null;
  clock = null;
  controls = null;
  renderer = null;
});
</script>

<template>
  <main class="space-main">
    <div class="canvas-container" ref="containerRef"></div>
    <div v-if="isModelLoading" class="model-loading">
      <div class="status">
        <svg
          aria-hidden="true"
          class="animate-spin"
          viewBox="0 0 100 101"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z"
            fill="currentColor"
          />
          <path
            d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z"
            fill="#007bff"
          />
        </svg>
      </div>
      <span class="sr-only">Loading...</span>
    </div>
    <div v-else class="model-info">
      <template v-if="modelInfo.author && modelInfo.url">
        <span>Model by </span>
        <a :href="modelInfo.url" target="_blank" rel="noopener noreferrer">{{
          modelInfo.author
        }}</a>
      </template>
    </div>

    <!-- <HomeViewGUI
      v-show="!isModelLoading"
      v-model:useHDRBackground="guiParams.useHDRBackground"
      v-model:color="guiParams.color"
      v-model:autoRotate="guiParams.autoRotate"
      v-model:selectedModel="guiParams.selectedModel"
      v-model:pointSize="guiParams.pointSize"
      v-model:mouseEffectMode="guiParams.mouseEffectMode"
      :models="plyModels.map((model) => model.name)"
    /> -->
  </main>
</template>

<style scoped lang="scss">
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
}

.model-info {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 14px;
  padding: 6px 12px;
  border-radius: 4px;
  z-index: 1;
  a {
    color: #66b2ff;
    text-decoration: none;
    &:hover {
      text-decoration: underline;
    }
  }
}

.model-loading {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  .status {
    width: 50px;
    width: 50px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 10px;
  }
}

.animate-spin {
  animation: spin 1s linear infinite;
  will-change: transform;
}

@keyframes spin {
  0% {
    -webkit-transform: rotate(0deg);
    transform: rotate(0deg);
  }
  100% {
    -webkit-transform: rotate(360deg);
    transform: rotate(360deg);
  }
}
</style>
