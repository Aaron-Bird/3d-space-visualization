import { BufferAttribute, BufferGeometry, Group, LOD, Material, Points } from 'three';

let workerId = 0;
let worker: Worker | null = null;
const workerPromiseMap: Map<
  number,
  { resolve: (value: BufferGeometry) => void; reject: (reason?: any) => void }
> = new Map();
async function loadPlyGeometryByWorker(plyUrl: string): Promise<BufferGeometry> {
  const id = workerId++;

  if (!worker) {
    worker = new Worker(new URL('./workers/plyLoaderWorker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event) => {
      const { data } = event;
      const { id } = data;
      const promiseHandlers = workerPromiseMap.get(id);
      if (!promiseHandlers) return;
      const { resolve, reject } = promiseHandlers;
      workerPromiseMap.delete(id);

      if (data.error) {
        reject(data.error);
      } else {
        const { color, position, normal } = data;
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
        if (color) {
          geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
        }
        if (normal) {
          geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
        }
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();

        resolve(geometry);
      }

      if (workerPromiseMap.size === 0) {
        worker?.terminate();
        worker = null;
      }
    };
    worker.onerror = (error) => {
      console.error('Worker error:', error);
      worker?.terminate();
      worker = null;
      workerPromiseMap.forEach(({ reject }) => {
        reject(error.message);
      });
      workerPromiseMap.clear();
    };
  }

  const promise = new Promise<BufferGeometry>((resolve, reject) => {
    workerPromiseMap.set(id, { resolve, reject });
  });
  worker.postMessage({ url: plyUrl, id });
  return promise;
}

const loadPly = async (plyUrl: string, material: Material) => {
  const url = new URL(plyUrl, import.meta.url).href;
  const geometry = await loadPlyGeometryByWorker(url);

  // const { material, update: matUpdate } = createPointCloudMaterial({
  //   hasColors: geometry.hasAttribute('color'),
  //   pointSize: guiParams.pointSize,
  //   canvasSize: renderer.getDrawingBufferSize(new THREE.Vector2()),
  // });

  const mesh = new Points(geometry, material);
  mesh.rotateX(-Math.PI / 2);

  // pointMaterial = material;
  // pointCloudObj = mesh;
  // pointCloudUpdate = matUpdate;
  return mesh;
};

const loadPlyLod = async (lodLevels: { distance: number; url: string }[], material: Material) => {
  const lod = new LOD();
  // const { material, update: matUpdate } = createPointCloudMaterial({
  //   hasColors: true,
  //   pointSize: guiParams.pointSize,
  //   canvasSize: renderer!.getDrawingBufferSize(new THREE.Vector2()),
  // });

  const promises = [];
  for (const level of lodLevels) {
    const promise = loadPlyGeometryByWorker(level.url).then((geometry) => {
      const mesh = new Points(geometry, material);
      mesh.rotateX(-Math.PI / 2);
      lod.addLevel(mesh, level.distance);
    });
    promises.push(promise);
  }
  // pointCloudObj = lod;
  // pointCloudUpdate = matUpdate;
  await Promise.all(promises);
  return lod;
};

const loadPlyTiler = async (
  tailerUrls: string[] | (() => Promise<string>)[],
  material: Material,
) => {
  const group = new Group();
  const promises = [];
  for (const urlFunc of tailerUrls) {
    const url =
      typeof urlFunc === 'string'
        ? new URL(urlFunc, import.meta.url).href
        : new URL(await urlFunc(), import.meta.url).href;

    const promise = loadPlyGeometryByWorker(url).then((geometry) => {
      const mesh = new Points(geometry, material);
      mesh.rotateX(-Math.PI / 2);
      group.add(mesh);
    });
    promises.push(promise);
  }
  await Promise.all(promises);
  return group;
};

export { loadPly, loadPlyLod, loadPlyTiler, loadPlyGeometryByWorker };
