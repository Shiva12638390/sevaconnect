import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const localApiProxy = {
  "/api": {
    target: "http://127.0.0.1:8000",
    changeOrigin: true
  },
  "/health": {
    target: "http://127.0.0.1:8000",
    changeOrigin: true
  },
  "/ws": {
    target: "ws://127.0.0.1:8000",
    ws: true
  }
};

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src")
    }
  },
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "autoUpdate",
      injectRegister: "auto",
      manifest: {
        name: "SevaConnect — NGO Volunteer Portal",
        short_name: "SevaConnect",
        description: "Volunteer discovery, shift scheduling, nearby events map, and verified NGO coordination.",
        theme_color: "#0f766e",
        background_color: "#f8fbfb",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "/logo.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable"
          }
        ]
      },
      devOptions: {
        enabled: false
      }
    })
  ],
  server: {
    port: 5173,
    proxy: localApiProxy
  },
  optimizeDeps: {
    include: [
      "three",
      "three/examples/jsm/loaders/FontLoader.js",
      "three/examples/jsm/geometries/TextGeometry.js",
      "three/examples/jsm/postprocessing/EffectComposer.js",
      "three/examples/jsm/postprocessing/RenderPass.js",
      "three/examples/jsm/postprocessing/UnrealBloomPass.js",
      "three/examples/jsm/postprocessing/OutputPass.js"
    ]
  },
  preview: {
    port: 5173,
    strictPort: true,
    proxy: localApiProxy
  },
  esbuild: {
    pure: ["console.log", "console.debug"]
  },
  build: {
    // three@0.134.0 (used only by lazy VantaDotsBg on Landing hero scroll) is ~614 kB minified
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("react-dom") || id.includes("react-router-dom") || /node_modules[\\/]react[\\/]/.test(id)) {
            return "vendor-react";
          }
          if (id.includes("i18next")) {
            return "vendor-i18n";
          }
        }
      }
    }
  }
});
