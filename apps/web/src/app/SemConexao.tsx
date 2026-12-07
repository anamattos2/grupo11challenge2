import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { chatIntegrado } from "../api/chat";
import { api } from "../api/client";
import { modoServidor } from "../api/servidor";
import { Botao } from "../design-system";
import { useSessao } from "./lib/sessao";

// Com sessão no servidor (conta ou chat), o logout precisa de conexão para
// revogar o cookie. Offline, só a sessão puramente local pode ser encerrada.
const saidaLocalPossivel = !modoServidor && !chatIntegrado;

export function AcessoOnline({ children }: { children: ReactNode }) {
    const { modo, sair } = useSessao();
    const navegar = useNavigate();
    const [online, setOnline] = useState(() => navigator.onLine);
    const [sessaoEncerrada, setSessaoEncerrada] = useState(false);

    useEffect(() => {
        const atualizar = () => {
            if (navigator.onLine) setSessaoEncerrada(false);
            else api.cancelarOperacoesPendentes();
            setOnline(navigator.onLine);
        };
        window.addEventListener("online", atualizar);
        window.addEventListener("offline", atualizar);
        atualizar();
        return () => {
            window.removeEventListener("online", atualizar);
            window.removeEventListener("offline", atualizar);
        };
    }, []);

    useEffect(() => {
        if (modo) setSessaoEncerrada(false);
    }, [modo]);

    // O conteúdo continua montado (oculto e inerte) para que uma queda curta
    // não apague formulários em andamento.
    return (
        <>
            <div hidden={!online} inert={!online}>{children}</div>
            {!online && (
                <main className="comecar__corpo">
                    <h1>Você está sem conexão</h1>
                    <p role="status">Reconecte para acessar seus dados e continuar. Operações offline não são enfileiradas.</p>
                    {modo && saidaLocalPossivel && (
                        <Botao variante="secundario" onClick={() => {
                            sair();
                            navegar("/bem-vinda", { replace: true });
                            setSessaoEncerrada(true);
                        }}>Encerrar sessão local</Botao>
                    )}
                    {modo && !saidaLocalPossivel && <p>Para sair da conta, reconecte e use o botão Sair da conta.</p>}
                    {sessaoEncerrada && <p role="status">Sessão local encerrada.</p>}
                </main>
            )}
        </>
    );
}
