import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";

export interface Consulta<T> {
    dados: T | null;
    erro: string | null;
    carregando: boolean;
    recarregar: () => void;
}

export function useConsulta<T>(buscar: () => Promise<T>, dependencias: DependencyList): Consulta<T> {
    const [estado, setEstado] = useState<{ dados: T | null; erro: string | null; carregando: boolean }>({ dados: null, erro: null, carregando: true });
    const [versao, setVersao] = useState(0);
    const ultima = useRef(0);

    useEffect(() => {
        const atual = ++ultima.current;
        setEstado((anterior) => ({ ...anterior, erro: null, carregando: true }));
        buscar()
            .then((dados) => {
                if (atual === ultima.current) setEstado({ dados, erro: null, carregando: false });
            })
            .catch((erro: unknown) => {
                if (atual === ultima.current) {
                    setEstado({ dados: null, erro: erro instanceof Error ? erro.message : "Erro inesperado.", carregando: false });
                }
            });
        // A lista de dependências é definida por quem chama o hook.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [...dependencias, versao]);

    const recarregar = useCallback(() => setVersao((valor) => valor + 1), []);
    return { ...estado, recarregar };
}
