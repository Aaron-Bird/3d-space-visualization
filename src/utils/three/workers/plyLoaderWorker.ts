/// <reference lib="webworker" />
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';

self.addEventListener('message', async (event) => {
  const { url, id } = event.data;
  // console.log('Worker received URL:', url);
  try {
    const geometry = await new PLYLoader().loadAsync(url);
    const color = geometry.getAttribute('color')?.array.buffer;
    const position = geometry.getAttribute('position')?.array.buffer;
    const normal = geometry.getAttribute('normal')?.array.buffer;
    const transfers = [color, position, normal].filter(Boolean);
    self.postMessage({ id, color, position, normal }, transfers);
  } catch (error) {
    self.postMessage({ error: (error as Error).message, id });
  }
});
