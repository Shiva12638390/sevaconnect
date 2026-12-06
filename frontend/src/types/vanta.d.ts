declare module "vanta/dist/vanta.fog.min" {
  export interface VantaEffectInstance {
    destroy: () => void;
    resize?: () => void;
  }

  export interface VantaFogOptions {
    el: HTMLElement | string;
    THREE?: unknown;
    mouseControls?: boolean;
    touchControls?: boolean;
    gyroControls?: boolean;
    minHeight?: number;
    minWidth?: number;
    highlightColor?: number;
    midtoneColor?: number;
    lowlightColor?: number;
    baseColor?: number;
    blurFactor?: number;
    speed?: number;
    zoom?: number;
  }

  const FOG: (options: VantaFogOptions) => VantaEffectInstance;
  export default FOG;
}
