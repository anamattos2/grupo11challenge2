import { useCallback, useState } from "react";

export type Tema = "claro" | "escuro";
const CHAVE = "contacomela.tema";

function temaInicial(): Tema {
    try {
        const salvo = localStorage.getItem(CHAVE);
        if (salvo === "claro" || salvo === "escuro") return salvo;
    } catch {
        // Armazenamento bloqueado: usa o tema padrão.
    }
    // O tema claro é o padrão; o escuro fica disponível pelo botão de alternar.
    return "claro";
}

export function aplicarTemaSalvo(): void {
    document.documentElement.dataset.tema = temaInicial();
}

export function useTema() {
    const [tema, setTema] = useState<Tema>(temaInicial);
    const alternar = useCallback(() => {
        setTema((atual) => {
            const novo = atual === "claro" ? "escuro" : "claro";
            document.documentElement.dataset.tema = novo;
            try {
                localStorage.setItem(CHAVE, novo);
            } catch {
                // A preferência vale apenas para esta visita.
            }
            return novo;
        });
    }, []);
    return { tema, alternar };
}
