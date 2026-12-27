import { defineConfig } from "vite";

export default defineConfig({
  server: {
    proxy: {
      "/socket": {
        target: "ws://localhost:2567",
        ws: true
      }
    }
  }
});
