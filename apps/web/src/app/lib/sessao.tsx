import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { api, type Cenario, type ModoSessao } from "../../api/client";
import { contaApi, memoriaDemonstracao, type PerfilFinanceiro, type Usuaria } from "../../api/conta";
import { ErroServidor, modoServidor } from "../../api/servidor";
import type { RespostaChat } from "../../api/types";

export type MensagemChat = { id: string; autora: "usuaria"; texto: string } | { id: string; autora: "assistente"; resposta: RespostaChat };

interface Sessao {
    modo: ModoSessao | null;
    /** Há sessão aberta: local na demonstração, no servidor com `VITE_API_MODO=api`. */
    autenticada: boolean;
    /** No modo servidor, enquanto `/api/auth/me` não responde. */
    verificando: boolean;
    usuaria: Usuaria | null;
    /** Perfil financeiro do servidor: `undefined` ainda carregando, `null` se não existe. */
    perfil: PerfilFinanceiro | null | undefined;
    setPerfil: (perfil: PerfilFinanceiro) => void;
    entrar: (modo: ModoSessao) => void;
    /** Abre a sessão depois do login ou do cadastro no servidor. */
    entrarComServidor: (usuaria: Usuaria) => void;
    sair: () => void;
    /** O servidor respondeu 401: limpa a sessão local sem chamar o logout. */
    expirar: () => void;
    sessaoExpirada: boolean;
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
        // No modo servidor, quem diz se há sessão é o /api/auth/me.
        if (modoServidor) return null;
        const salvo = lerModo();
        if (salvo) {
            api.iniciarSessao(salvo);
            memoriaDemonstracao.reiniciar(salvo === "demonstracao");
        }
        return salvo;
    });
    const [usuaria, setUsuaria] = useState<Usuaria | null>(null);
    const [verificando, setVerificando] = useState(modoServidor);
    const [perfil, setPerfil] = useState<PerfilFinanceiro | null | undefined>(undefined);
    const [sessaoExpirada, setSessaoExpirada] = useState(false);
    const [cenario, setCenario] = useState<Cenario>("normal");
    const [mensagens, setMensagens] = useState<MensagemChat[]>([]);

    const limpar = useCallback(() => {
        api.iniciarSessao(null);
        memoriaDemonstracao.reiniciar(false);
        gravarModo(null);
        setModo(null);
        setUsuaria(null);
        setPerfil(undefined);
        setCenario("normal");
        setMensagens([]);
    }, []);

    const entrar = useCallback((novo: ModoSessao) => {
        api.iniciarSessao(novo);
        memoriaDemonstracao.reiniciar(novo === "demonstracao");
        gravarModo(novo);
        setModo(novo);
        setSessaoExpirada(false);
        setCenario("normal");
        setMensagens([]);
    }, []);

    const entrarComServidor = useCallback((nova: Usuaria) => {
        // As telas que ainda não usam o servidor (#91, #92) seguem com os dados fictícios.
        api.iniciarSessao("demonstracao");
        setModo("demonstracao");
        setUsuaria(nova);
        setPerfil(undefined);
        setSessaoExpirada(false);
        setCenario("normal");
        setMensagens([]);
    }, []);

    const sair = useCallback(() => {
        limpar();
        setSessaoExpirada(false);
    }, [limpar]);

    const expirar = useCallback(() => {
        limpar();
        setSessaoExpirada(true);
    }, [limpar]);

    useEffect(() => {
        if (!modoServidor) return;
        const controle = new AbortController();
        contaApi.usuariaAtual(controle.signal)
            .then((atual) => {
                if (atual) entrarComServidor(atual);
            })
            .catch(() => {
                // Sem servidor, a pessoa vê a tela de entrada e o erro aparece ao tentar entrar.
            })
            .finally(() => {
                if (!controle.signal.aborted) setVerificando(false);
            });
        return () => controle.abort();
    }, [entrarComServidor]);

    useEffect(() => {
        if (!modoServidor || !usuaria) return;
        const controle = new AbortController();
        contaApi.obterPerfil(controle.signal)
            .then((atual) => {
                if (!controle.signal.aborted) setPerfil(atual);
            })
            .catch(() => {
                // Falha ao ler o perfil não bloqueia o app; a página de perfil mostra o erro.
                if (!controle.signal.aborted) setPerfil(undefined);
            });
        return () => controle.abort();
    }, [usuaria]);

    const mudarCenario = useCallback((novo: Cenario) => {
        api.definirCenario(novo);
        setCenario(novo);
        setMensagens([]);
    }, []);

    const autenticada = modoServidor ? usuaria !== null : modo !== null;

    const valor = useMemo(
        () => ({ modo, autenticada, verificando, usuaria, perfil, setPerfil, entrar, entrarComServidor, sair, expirar, sessaoExpirada, cenario, mudarCenario, mensagens, setMensagens }),
        [modo, autenticada, verificando, usuaria, perfil, entrar, entrarComServidor, sair, expirar, sessaoExpirada, cenario, mudarCenario, mensagens],
    );
    return <ContextoSessao.Provider value={valor}>{children}</ContextoSessao.Provider>;
}

export function useSessao(): Sessao {
    const sessao = useContext(ContextoSessao);
    if (!sessao) throw new Error("useSessao precisa estar dentro de ProvedorSessao.");
    return sessao;
}

/**
 * Envolve uma chamada ao servidor: se ele responder 401, a sessão local é
 * encerrada e a pessoa volta para a tela de entrada. O erro segue para a tela.
 */
export function useVigiarSessao(): <T>(chamada: Promise<T>) => Promise<T> {
    const { expirar } = useSessao();
    return useCallback(<T,>(chamada: Promise<T>) => chamada.catch((erro: unknown) => {
        if (erro instanceof ErroServidor && erro.status === 401) expirar();
        throw erro;
    }), [expirar]);
}
