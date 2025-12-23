import { reactive, onUnmounted } from 'vue';
import GUI from 'lil-gui';

const mouseEffectModes = {
  magnify: 0,
  distortion: 1,
};

export function useSceneGui(plyModels: Array<{ name: string }>) {
  const config = reactive({
    useHDRBackground: false,
    color: '#040810',
    autoRotate: false,
    selectedModel: plyModels[0]!.name,
    pointSize: 0.05,
    mouseEffectMode: mouseEffectModes.magnify,
    disabled: false,
  });

  const gui = new GUI({
    width: 400,
  });

  const guiSelectedModel = gui
    .add(
      config,
      'selectedModel',
      plyModels.map((model) => model.name),
    )
    .name('model');

  const guiColor = gui.addColor(config, 'color').name('background color');
  gui
    .add(config, 'useHDRBackground')
    .name('HDR background')
    .onChange((value: boolean) => {
      if (value) {
        guiColor.disable();
      } else {
        guiColor.enable();
      }
    });

  gui.add(config, 'autoRotate').name('auto rotate');
  gui.add(config, 'pointSize', 0.001, 0.1, 0.001).name('point size');

  gui.add(config, 'mouseEffectMode', mouseEffectModes).name('mouse effect mode');

  onUnmounted(() => {
    gui.destroy();
  });
  return { config, gui, guiSelectedModel };
}
