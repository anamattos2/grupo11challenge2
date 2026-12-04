import { useEffect, type CSSProperties } from "react";
import { Link, Navigate } from "react-router-dom";
import { classesBotao } from "../../design-system";
import { useSessao } from "../lib/sessao";
import { TopoEntrada } from "./Entrar";

/** Moedas que caem no cofrinho em loop: deslocamento lateral, atraso (negativo = já em queda ao carregar), duração, tamanho e posição de repouso. */
const MOEDAS = [
    { x: -90, atraso: 0, duracao: 2.6, tamanho: 44, parada: 40 },
    { x: 70, atraso: -1.1, duracao: 2.9, tamanho: 36, parada: 120 },
    { x: -30, atraso: -0.5, duracao: 2.4, tamanho: 48, parada: 200 },
    { x: 110, atraso: -1.9, duracao: 2.8, tamanho: 34, parada: 70 },
    { x: 20, atraso: -1.4, duracao: 2.5, tamanho: 40, parada: 160 },
];

function Moeda() {
    return (
        <svg viewBox="0 0 40 40" width="100%" height="100%">
            <circle cx="20" cy="20.5" r="19" fill="#b98a00" />
            <circle cx="20" cy="19" r="17.5" fill="#ffcc00" />
            <circle cx="20" cy="19" r="11.5" fill="none" stroke="#e0a800" strokeWidth="2.5" />
            <path d="M14 13.5a9 9 0 0 1 9-3" fill="none" stroke="#fff3b0" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
    );
}

export function BemVinda() {
    const { modo } = useSessao();

    useEffect(() => {
        document.title = "ContaComEla";
    }, []);

    if (modo) return <Navigate to="/" replace />;

    return (
        <div className="entrada">
            <TopoEntrada>
                <nav className="entrada__acoes" aria-label="Acesso">
                    <Link className={classesBotao("secundario", "entrada__botao-contorno")} to="/entrar">Entrar</Link>
                    <Link className={classesBotao("secundario", "entrada__botao-claro")} to="/cadastro">Começar do zero</Link>
                </nav>
            </TopoEntrada>
            <main className="entrada__corpo">
                <div className="entrada__mensagem">
                    <h1>Sua jornada para a <span className="entrada__realce">independência financeira</span> começa aqui.</h1>
                    <p>A plataforma que usa IA para descomplicar suas finanças e garantir sua reserva de emergência. Comece sua jornada com segurança e autonomia hoje mesmo.</p>
                </div>
                <div className="cofrinho">
                    <div className="cofrinho__cena" aria-hidden>
                        {MOEDAS.map((moeda, i) => (
                            <span
                                key={i}
                                className="cofrinho__moeda"
                                style={{ "--x": `${moeda.x}px`, "--atraso": `${moeda.atraso}s`, "--duracao": `${moeda.duracao}s`, "--tamanho": `${moeda.tamanho}px`, "--parada": `${moeda.parada}px` } as CSSProperties}
                            >
                                <Moeda />
                            </span>
                        ))}
                        <img className="cofrinho__porco" src="/icons/porquinho-sem-moedas.png" width={240} height={240} alt="" />
                    </div>
                </div>
            </main>
        </div>
    );
}
