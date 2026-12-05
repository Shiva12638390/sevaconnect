/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface Window {
  google?: {
    accounts: {
      id: {
        initialize: (cfg: { client_id: string; callback: (resp: { credential: string }) => void }) => void;
        renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
      };
    };
  };
}
