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

    // Sem sessão, as páginas públicas do modo demonstração funcionam offline
    // (o login é local). Com sessão, ou quando entrar depende do servidor, a
    // tela offline cobre o app.
    const bloquear = !online && (modo !== null || sessaoEncerrada || !saidaLocalPossivel);

    // O conteúdo continua montado (oculto e inerte) para que uma queda curta
    // não apague formulários em andamento.
    return (
        <>
            <div hidden={bloquear} inert={bloquear}>{children}</div>
            {bloquear && (
                <TelaSemConexao>
                    <h1 id="sem-conexao-titulo">Você está sem conexão</h1>
                    <p id="sem-conexao-descricao">Reconecte para acessar seus dados e continuar. Operações offline não são enfileiradas.</p>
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
 *
 * Esc não fecha a tela, mas o navegador só deixa cancelar o Esc uma vez entre
 * interações da pessoa: no segundo Esc seguido o diálogo fecha mesmo assim.
 * Pior: entre o fechamento e a reabertura, o Esc seguinte chega ao diálogo do
 * app que estava aberto embaixo e o fecha, apagando o formulário. Por isso o
 * Esc é barrado já no `keydown` (antes de virar `cancel`) enquanto esta tela
 * estiver montada, e a reabertura no `close` fica só como garantia.
 */
function TelaSemConexao({ children }: { children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    const montada = useRef(false);

    useEffect(() => {
        const dialogo = ref.current;
        if (!dialogo) return;
        montada.current = true;
        if (!dialogo.open) dialogo.showModal();
        const barrarEsc = (evento: KeyboardEvent) => {
            if (evento.key === "Escape") evento.preventDefault();
        };
        window.addEventListener("keydown", barrarEsc, true);
        return () => {
            montada.current = false;
            window.removeEventListener("keydown", barrarEsc, true);
            if (dialogo.open) dialogo.close();
        };
    }, []);

    const reabrir = () => {
        const dialogo = ref.current;
        if (montada.current && dialogo?.isConnected && !dialogo.open) dialogo.showModal();
    };

    return (
        <dialog
            ref={ref}
            className="sem-conexao"
            aria-labelledby="sem-conexao-titulo"
            aria-describedby="sem-conexao-descricao"
            // Esc não fecha: a tela só sai quando a conexão volta.
            onCancel={(evento) => evento.preventDefault()}
            onClose={reabrir}
        >
            <main className="comecar__corpo">{children}</main>
        </dialog>
    );
}
