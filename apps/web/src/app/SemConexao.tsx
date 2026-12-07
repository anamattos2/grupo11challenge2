import { useEffect, useRef, useState, type ReactNode } from "react";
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
                <TelaSemConexao>
                    <h1 id="sem-conexao-titulo">Você está sem conexão</h1>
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
                </TelaSemConexao>
            )}
        </>
    );
}

/**
 * A tela offline é um `<dialog>` modal. Um diálogo do app aberto com
 * `showModal()` continua sendo o modal ativo mesmo dentro de um ancestral
 * `hidden`/`inert` e deixaria esta tela inerte. Abrindo esta tela também com
 * `showModal()`, ela entra por último na top layer e passa a ser o modal ativo.
 * Ao fechar, o diálogo de baixo volta a ser o ativo, com o formulário intacto.
 */
function TelaSemConexao({ children }: { children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialogo = ref.current;
        if (!dialogo) return;
        if (!dialogo.open) dialogo.showModal();
        return () => {
            if (dialogo.open) dialogo.close();
        };
    }, []);

    return (
        <dialog
            ref={ref}
            className="sem-conexao"
            aria-labelledby="sem-conexao-titulo"
            // Esc não fecha: a tela só sai quando a conexão volta.
            onCancel={(evento) => evento.preventDefault()}
        >
            <main className="comecar__corpo" aria-labelledby="sem-conexao-titulo">{children}</main>
        </dialog>
    );
}
