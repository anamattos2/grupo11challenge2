import { useEffect, type ReactNode } from "react";

export function CabecalhoPagina({ titulo, descricao, acao }: { titulo: string; descricao?: ReactNode; acao?: ReactNode }) {
    useEffect(() => {
        document.title = `${titulo} · ContaComEla`;
    }, [titulo]);
    return (
        <header className="cabecalho">
            <div>
                <h1>{titulo}</h1>
                {descricao && <div className="cabecalho__descricao ds-suave">{descricao}</div>}
            </div>
            {acao && <div className="cabecalho__acao">{acao}</div>}
        </header>
    );
}
