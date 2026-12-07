import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        // Pronto para a integração: a API Django responde em /api na porta 8000.
        proxy: { "/api": "http://localhost:8000" },
    },
    preview: { proxy: { "/api": "http://localhost:8000" } },
    test: { environment: "node", include: ["src/**/*.test.{ts,tsx,js}"] },
});
