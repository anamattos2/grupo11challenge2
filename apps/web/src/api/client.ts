/** Ponto único de troca: na integração, substitua o mock pelos endpoints reais. */
export { ApiError, mockApi as api } from "./mock";
export type { Cenario, ModoSessao } from "./mock";

export type SaudeApi = "conectada" | "indisponivel";

/** Único endpoint real até agora: GET /api/health, do backend Django do grupo. */
export async function verificarSaudeApi(): Promise<SaudeApi> {
    try {
        const resposta = await fetch("/api/health", { signal: AbortSignal.timeout(2500) });
        return resposta.ok ? "conectada" : "indisponivel";
    } catch {
        return "indisponivel";
    }
}
