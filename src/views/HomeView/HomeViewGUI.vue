<script setup lang="ts">
import { watchEffect, reactive, onUnmounted } from 'vue';
import GUI from 'lil-gui';

const props = withDefaults(
  defineProps<{
    useHDRBackground: boolean;
    color: string;
    autoRotate: boolean;
    models: Array<string>;
    selectedModel: string;
    pointSize: number;
    mouseEffectMode: number;
    disabled?: boolean;
  }>(),
  {
    disabled: false,
  },
);

const config = reactive({ ...props });

const emit = defineEmits<{
  (e: 'update:useHDRBackground', value: boolean): void;
  (e: 'update:color', value: string): void;
  (e: 'update:autoRotate', value: boolean): void;
  (e: 'update:selectedModel', value: string): void;
  (e: 'update:pointSize', value: number): void;
  (e: 'update:mouseEffectMode', value: number): void;
}>();

const gui = new GUI({
  width: 400,
});

const guiColor = gui
  .addColor(config, 'color')
  .name('background color')
  .onChange((value: string) => {
    emit('update:color', value);
  });

gui
  .add(config, 'useHDRBackground')
  .name('HDR background')
  .onChange((value: boolean) => {
    if (value) {
      guiColor.disable();
    } else {
      guiColor.enable();
    }
    emit('update:useHDRBackground', value);
  });

gui
  .add(config, 'autoRotate')
  .name('auto rotate')
  .onChange((value: boolean) => {
    emit('update:autoRotate', value);
  });

gui
  .add(config, 'pointSize', 0.001, 0.1, 0.001)
  .name('point size')
  .onChange((value: number) => {
    emit('update:pointSize', value);
  });

gui
  .add(config, 'selectedModel', props.models)
  .name('model')
  .onChange((value: string) => {
    emit('update:selectedModel', value);
  });

const mouseEffectModes = {
  magnify: 0,
  distortion: 1,
};

gui
  .add(config, 'mouseEffectMode', mouseEffectModes)
  .name('mouse effect mode')
  .onChange((value: number) => {
    emit('update:mouseEffectMode', value);
  });

watchEffect(() => {
  if (props.disabled) {
    // todo
  } else {
    // todo
  }
});

onUnmounted(() => {
  gui.destroy();
});
</script>

<template><div></div></template>
