import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { Botao } from "../design-system";
import { useSessao } from "./lib/sessao";

export function AcessoOnline({ children }: { children: ReactNode }) {
    const { modo, sair } = useSessao();
    const navegar = useNavigate();
    const [online, setOnline] = useState(() => navigator.onLine);
    const [sessaoEncerrada, setSessaoEncerrada] = useState(false);

    useEffect(() => {
        const atualizar = () => {
            if (!navigator.onLine) api.cancelarOperacoesPendentes();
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

    if (online) {
        return <>{children}</>;
    }

    return (
        <main className="comecar__corpo">
            <h1>Você está sem conexão</h1>
            <p role="status">Reconecte para acessar seus dados e continuar. Operações offline não são enfileiradas.</p>
            {modo && (
                <Botao variante="secundario" onClick={() => {
                    sair();
                    navegar("/bem-vinda", { replace: true });
                    setSessaoEncerrada(true);
                }}>Encerrar sessão local</Botao>
            )}
            {sessaoEncerrada && <p role="status">Sessão local encerrada.</p>}
        </main>
    );
}
