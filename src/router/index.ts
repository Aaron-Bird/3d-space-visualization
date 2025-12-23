import { createRouter, createWebHashHistory } from 'vue-router';
import HomeView from '../views/HomeView/index.vue';

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/gpu',
      name: 'gpu',
      component: () => import('../views/PointCloudGPU/index.vue'),
    },
  ],
});

export default router;
