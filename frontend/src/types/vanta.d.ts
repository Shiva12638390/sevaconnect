declare module "vanta/dist/vanta.dots.min" {
  export interface VantaEffectInstance {
    destroy: () => void;
    resize?: () => void;
  }

  export interface VantaDotsOptions {
    el: HTMLElement | string;
    THREE?: unknown;
    mouseControls?: boolean;
    touchControls?: boolean;
    gyroControls?: boolean;
    minHeight?: number;
    minWidth?: number;
    scale?: number;
    scaleMobile?: number;
    color?: number;
    color2?: number;
    backgroundColor?: number;
    size?: number;
    spacing?: number;
    showLines?: boolean;
  }

  const DOTS: (options: VantaDotsOptions) => VantaEffectInstance;
  export default DOTS;
}
