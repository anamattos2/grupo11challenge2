import { Compass } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { classesBotao, EstadoVazio } from "../../design-system";

export function NaoEncontrada() {
    useEffect(() => {
        document.title = "Página não encontrada · ContaComEla";
    }, []);
    return (
        <main className="centralizada">
            <EstadoVazio icone={Compass} titulo="Página não encontrada" acao={<Link className={classesBotao("primario")} to="/">Voltar ao painel</Link>}>
                O endereço pode ter mudado ou estar incorreto.
            </EstadoVazio>
        </main>
    );
}
