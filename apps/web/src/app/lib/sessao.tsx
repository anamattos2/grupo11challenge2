import { createContext, useCallback, useContext, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { api, type Cenario, type ModoSessao } from "../../api/client";
import type { RespostaChat } from "../../api/types";

export type MensagemChat = { id: string; autora: "usuaria"; texto: string } | { id: string; autora: "assistente"; resposta: RespostaChat };

interface Sessao {
    modo: ModoSessao | null;
    entrar: (modo: ModoSessao) => void;
    sair: () => void;
    cenario: Cenario;
    mudarCenario: (cenario: Cenario) => void;
    mensagens: MensagemChat[];
    setMensagens: Dispatch<SetStateAction<MensagemChat[]>>;
}

const CHAVE = "contacomela.sessao";
const ContextoSessao = createContext<Sessao | null>(null);

function lerModo(): ModoSessao | null {
    try {
        const salvo = sessionStorage.getItem(CHAVE);
        return salvo === "demonstracao" || salvo === "nova" ? salvo : null;
    } catch {
        return null;
    }
}

function gravarModo(modo: ModoSessao | null): void {
    try {
        if (modo) sessionStorage.setItem(CHAVE, modo);
        else sessionStorage.removeItem(CHAVE);
    } catch {
        // Sem armazenamento, a sessão dura até recarregar a página.
    }
}

export function ProvedorSessao({ children }: { children: ReactNode }) {
    const [modo, setModo] = useState<ModoSessao | null>(() => {
        const salvo = lerModo();
        if (salvo) api.iniciarSessao(salvo);
        return salvo;
    });
    const [cenario, setCenario] = useState<Cenario>("normal");
    const [mensagens, setMensagens] = useState<MensagemChat[]>([]);

    const entrar = useCallback((novo: ModoSessao) => {
        api.iniciarSessao(novo);
        gravarModo(novo);
        setModo(novo);
        setCenario("normal");
        setMensagens([]);
    }, []);

    const sair = useCallback(() => {
        api.iniciarSessao("demonstracao");
        gravarModo(null);
        setModo(null);
        setCenario("normal");
        setMensagens([]);
    }, []);

    const mudarCenario = useCallback((novo: Cenario) => {
        api.definirCenario(novo);
        setCenario(novo);
        setMensagens([]);
    }, []);

    const valor = useMemo(() => ({ modo, entrar, sair, cenario, mudarCenario, mensagens, setMensagens }), [modo, entrar, sair, cenario, mudarCenario, mensagens]);
    return <ContextoSessao.Provider value={valor}>{children}</ContextoSessao.Provider>;
}

export function useSessao(): Sessao {
    const sessao = useContext(ContextoSessao);
    if (!sessao) throw new Error("useSessao precisa estar dentro de ProvedorSessao.");
    return sessao;
}
