import { defineConfig, devices } from "@playwright/test";

// Testes com interação no navegador. Rodam contra o build de produção, porque o
// service worker só é registrado em produção.
export default defineConfig({
    testDir: "e2e",
    timeout: 30_000,
    reporter: "list",
    use: {
        ...devices["Desktop Chrome"],
        baseURL: "http://localhost:4173",
        // Permite usar um Chrome já instalado em vez de baixar o Chromium do Playwright.
        launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
    },
    webServer: {
        command: "npm run build && npm run preview -- --port 4173 --strictPort",
        url: "http://localhost:4173",
        // Nunca reaproveitar um preview já aberto: ele pode ser de um build antigo.
        reuseExistingServer: false,
        timeout: 120_000,
    },
});
