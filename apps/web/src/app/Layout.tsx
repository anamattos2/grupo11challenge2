import { ArrowLeftRight, BriefcaseBusiness, FlaskConical, LayoutDashboard, LogOut, MessageCircleQuestion, Moon, Sun, Target, UserRound, WifiOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { chatIntegrado, sairDoChat } from "../api/chat";
import { api, verificarSaudeApi, type Cenario, type SaudeApi } from "../api/client";
import { contaApi } from "../api/conta";
import { modoServidor } from "../api/servidor";
import { Alerta, BotaoIcone, classesBotao, Logo, useTema } from "../design-system";
import { useSessao } from "./lib/sessao";
import { useConsulta } from "./lib/useConsulta";

const NAVEGACAO = [
    { para: "/", rotulo: "Painel", icone: LayoutDashboard },
    { para: "/movimentacoes", rotulo: "Movimentos", icone: ArrowLeftRight },
    { para: "/reserva", rotulo: "Reserva", icone: Target },
    { para: "/renda", rotulo: "Renda", icone: BriefcaseBusiness },
    { para: "/assistente", rotulo: "Assistente", icone: MessageCircleQuestion },
];

const CENARIOS: { valor: Cenario; rotulo: string }[] = [
    { valor: "normal", rotulo: "Com dados" },
    { valor: "carregando", rotulo: "Carregando" },
    { valor: "vazio", rotulo: "Vazio" },
    { valor: "erro", rotulo: "Erro" },
];

function useConexao(): boolean {
    const [online, setOnline] = useState(navigator.onLine);
    useEffect(() => {
        const atualizar = () => setOnline(navigator.onLine);
        window.addEventListener("online", atualizar);
        window.addEventListener("offline", atualizar);
        return () => {
            window.removeEventListener("online", atualizar);
            window.removeEventListener("offline", atualizar);
        };
    }, []);
    return online;
}

function BarraDemonstracao() {
    const { cenario, mudarCenario } = useSessao();
    const [saude, setSaude] = useState<SaudeApi | null>(null);
    useEffect(() => {
        void verificarSaudeApi().then(setSaude);
    }, []);
    return (
        <div className="barra-demo">
            <span className="barra-demo__texto">
                <FlaskConical size={15} aria-hidden />
                <span><strong>Demonstração com dados fictícios.</strong> {modoServidor ? "Sua conta, perfil, contas, movimentações e assistente usam o servidor; painel, reserva, renda e comprovantes ainda usam dados fictícios." : chatIntegrado ? "O chat usa a API do servidor." : saude === "conectada" ? "API do grupo conectada; telas usam mocks." : "Telas usam mocks do contrato."}</span>
            </span>
            <label className="barra-demo__cenario">
                Estado da tela
                <select value={cenario} onChange={(evento) => mudarCenario(evento.target.value as Cenario)}>
                    {CENARIOS.map((item) => <option key={item.valor} value={item.valor}>{item.rotulo}</option>)}
                </select>
            </label>
        </div>
    );
}

export function Layout() {
    const { sair, cenario, perfil } = useSessao();
    const { tema, alternar } = useTema();
    const online = useConexao();
    const [saindo, setSaindo] = useState(false);
    const [erroSaida, setErroSaida] = useState(false);
    const navegar = useNavigate();
    const { pathname } = useLocation();
    const principal = useRef<HTMLElement>(null);
    const primeiraRenderizacao = useRef(true);
    const contexto = useConsulta(() => api.obterContexto(), [cenario]);

    useEffect(() => {
        if (primeiraRenderizacao.current) {
            primeiraRenderizacao.current = false;
            return;
        }
        window.scrollTo(0, 0);
        principal.current?.focus();
    }, [pathname]);

    // No modo servidor, o primeiro acesso começa pelo perfil financeiro.
    if (modoServidor && perfil === null && pathname !== "/perfil") {
        return <Navigate to="/perfil" replace />;
    }
    if (!modoServidor && contexto.dados && !contexto.dados.perfil.cadastroConcluido) {
        return <Navigate to="/comecar" replace />;
    }

    const encerrar = async () => {
        setSaindo(true);
        setErroSaida(false);
        try {
            // A sessão do servidor é encerrada antes da local: se falhar, a pessoa
            // vê o erro em vez de sair da tela com a sessão ainda aberta.
            if (modoServidor) await contaApi.sair(AbortSignal.timeout(10000));
            else if (chatIntegrado) await sairDoChat(AbortSignal.timeout(10000));
            sair();
            navegar(modoServidor ? "/entrar" : "/bem-vinda");
        } catch {
            setErroSaida(true);
        } finally {
            setSaindo(false);
        }
    };

    return (
        <div className="app">
            <a className="pular" href="#conteudo">Ir para o conteúdo</a>
            <aside className="lateral">
                <div className="lateral__marca"><Logo /></div>
                <nav aria-label="Principal">
                    <ul className="navegacao">
                        {NAVEGACAO.map(({ para, rotulo, icone: Icone }) => (
                            <li key={para}>
                                <NavLink to={para} end={para === "/"} className="navegacao__item">
                                    <Icone size={20} aria-hidden />
                                    <span>{rotulo}</span>
                                </NavLink>
                            </li>
                        ))}
                    </ul>
                </nav>
                <div className="lateral__acoes">
                    <NavLink to="/perfil" className={classesBotao("fantasma", "ds-botao--icone")} aria-label="Perfil e contas" title="Perfil e contas"><UserRound size={18} aria-hidden /></NavLink>
                    <BotaoIcone icone={tema === "claro" ? Moon : Sun} rotulo={tema === "claro" ? "Usar tema escuro" : "Usar tema claro"} onClick={alternar} />
                    <BotaoIcone icone={LogOut} rotulo="Sair da conta" onClick={encerrar} disabled={saindo} />
                </div>
            </aside>
            <div className="app__coluna">
                <header className="topo-movel">
                    <Logo />
                    <div className="topo-movel__acoes">
                        <NavLink to="/perfil" className={classesBotao("fantasma", "ds-botao--icone")} aria-label="Perfil e contas" title="Perfil e contas"><UserRound size={18} aria-hidden /></NavLink>
                        <BotaoIcone icone={tema === "claro" ? Moon : Sun} rotulo={tema === "claro" ? "Usar tema escuro" : "Usar tema claro"} onClick={alternar} />
                        <BotaoIcone icone={LogOut} rotulo="Sair da conta" onClick={encerrar} disabled={saindo} />
                    </div>
                </header>
                <BarraDemonstracao />
                {erroSaida && <Alerta tom="erro" titulo="Não foi possível encerrar a sessão">Confira a conexão e tente sair novamente.</Alerta>}
                {!online && (
                    <div className="faixa-offline" role="status">
                        <WifiOff size={16} aria-hidden />
                        Você está sem conexão. Nada será salvo até a conexão voltar.
                    </div>
                )}
                <main id="conteudo" ref={principal} tabIndex={-1} className="conteudo">
                    <Outlet key={cenario} />
                </main>
            </div>
        </div>
    );
}
