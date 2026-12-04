import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ApiError, api } from "../../api/client";
import type { Curso, TipoRenda } from "../../api/types";
import { Alerta, Botao, CampoMoeda, CampoSelecao, CampoTexto, Logo, paraDecimal } from "../../design-system";
import { CURSOS, ROTULO_TIPO_RENDA } from "../lib/rotulos";
import { useSessao } from "../lib/sessao";

const ETAPAS = ["Sobre você", "Sua renda", "Sua reserva"];

export function Comecar() {
    const { modo } = useSessao();
    const navegar = useNavigate();
    const [etapa, setEtapa] = useState(0);
    const [nome, setNome] = useState("");
    const [curso, setCurso] = useState<Curso>("Software");
    const [semestre, setSemestre] = useState("6");
    const [tipo, setTipo] = useState<TipoRenda>("estagio");
    const [nomeRenda, setNomeRenda] = useState("");
    const [valorRenda, setValorRenda] = useState("");
    const [termino, setTermino] = useState("");
    const [essenciais, setEssenciais] = useState("");
    const [meses, setMeses] = useState("");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        document.title = "Começar · ContaComEla";
    }, []);

    if (modo !== "nova") return <Navigate to="/" replace />;

    const validarEtapa = (): boolean => {
        const novos: Record<string, string> = {};
        if (etapa === 0 && !nome.trim()) novos.nome = "Informe como podemos chamar você.";
        if (etapa === 1) {
            if (!nomeRenda.trim()) novos.nomeRenda = "Dê um nome para esta renda, como “Bolsa de estágio”.";
            if (!paraDecimal(valorRenda) || Number(paraDecimal(valorRenda)) <= 0) novos.valorRenda = "Informe o valor que você recebe por mês, como 1.500,00.";
        }
        setErros(novos);
        return Object.keys(novos).length === 0;
    };

    const concluir = async (comPlano: boolean) => {
        const novos: Record<string, string> = {};
        const essenciaisDecimal = paraDecimal(essenciais);
        const mesesNumero = Number(meses);
        if (comPlano) {
            if (!essenciaisDecimal) novos.essenciais = "Informe suas despesas essenciais por mês, como 1.200,00.";
            if (!Number.isInteger(mesesNumero) || mesesNumero < 1 || mesesNumero > 24) novos.meses = "Informe um número de 1 a 24 meses.";
            setErros(novos);
            if (Object.keys(novos).length > 0) return;
        }
        setSalvando(true);
        setErroGeral(null);
        try {
            await api.criarFonteRenda({ nome: nomeRenda, tipo, valorMensal: paraDecimal(valorRenda) as string, terminoPrevisto: termino || null });
            if (comPlano && essenciaisDecimal) {
                await api.definirPlanoReserva({ despesasEssenciaisMensais: essenciaisDecimal, mesesCobertura: mesesNumero });
            }
            await api.salvarPerfil({ nome, curso, semestre: Number(semestre) });
            navegar("/", { replace: true });
        } catch (erro) {
            setErroGeral(erro instanceof ApiError ? erro.message : "Não foi possível salvar. Tente de novo.");
            setSalvando(false);
        }
    };

    const avancar = (evento: FormEvent) => {
        evento.preventDefault();
        if (!validarEtapa()) return;
        if (etapa < 2) setEtapa(etapa + 1);
        else void concluir(true);
    };

    return (
        <div className="comecar">
            <header className="comecar__topo"><Logo /></header>
            <main className="comecar__corpo">
                <ol className="passos" aria-label="Etapas do cadastro">
                    {ETAPAS.map((rotulo, indice) => (
                        <li key={rotulo} className={indice === etapa ? "atual" : indice < etapa ? "feito" : ""} aria-current={indice === etapa ? "step" : undefined}>
                            <span aria-hidden>{indice < etapa ? <Check size={14} /> : indice + 1}</span>
                            {rotulo}
                        </li>
                    ))}
                </ol>
                <form className="ds-cartao comecar__form" onSubmit={avancar} noValidate>
                    {etapa === 0 && (
                        <>
                            <h1>Vamos nos conhecer</h1>
                            <CampoTexto rotulo="Como podemos chamar você?" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} autoComplete="given-name" />
                            <div className="grade-2">
                                <CampoSelecao rotulo="Engenharia" value={curso} onChange={(e) => setCurso(e.target.value as Curso)}>
                                    {CURSOS.map((item) => <option key={item}>{item}</option>)}
                                </CampoSelecao>
                                <CampoSelecao rotulo="Semestre" value={semestre} onChange={(e) => setSemestre(e.target.value)}>
                                    {[6, 7, 8, 9, 10, 11, 12].map((item) => <option key={item} value={item}>{item}º</option>)}
                                </CampoSelecao>
                            </div>
                        </>
                    )}
                    {etapa === 1 && (
                        <>
                            <h1>De onde vem sua renda?</h1>
                            <p className="ds-suave">Comece pela principal. Você pode adicionar outras depois.</p>
                            <CampoSelecao rotulo="Tipo de renda" value={tipo} onChange={(e) => setTipo(e.target.value as TipoRenda)}>
                                {Object.entries(ROTULO_TIPO_RENDA).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
                            </CampoSelecao>
                            <CampoTexto rotulo="Nome da renda" value={nomeRenda} onChange={(e) => setNomeRenda(e.target.value)} erro={erros.nomeRenda} placeholder="Ex.: Bolsa de estágio" />
                            <CampoMoeda rotulo="Valor líquido por mês" value={valorRenda} onChange={(e) => setValorRenda(e.target.value)} erro={erros.valorRenda} dica="Quanto de fato cai na sua conta." />
                            <CampoTexto rotulo="Término previsto (opcional)" type="date" value={termino} onChange={(e) => setTermino(e.target.value)} dica="Bolsas e estágios costumam ter data para acabar." />
                        </>
                    )}
                    {etapa === 2 && (
                        <>
                            <h1>Quanto você quer proteger?</h1>
                            <p className="ds-suave">Sua meta será: despesas essenciais por mês × meses de cobertura.</p>
                            <CampoMoeda rotulo="Despesas essenciais por mês" value={essenciais} onChange={(e) => setEssenciais(e.target.value)} erro={erros.essenciais} dica="Moradia, alimentação, transporte, contas e saúde." />
                            <CampoTexto rotulo="Meses de cobertura" type="number" inputMode="numeric" min={1} max={24} value={meses} onChange={(e) => setMeses(e.target.value)} erro={erros.meses} dica="O Guia CVM orienta de 6 a 12 meses. Você pode começar com uma etapa menor." />
                        </>
                    )}
                    {erroGeral && <Alerta tom="erro" titulo="Não foi possível concluir">{erroGeral}</Alerta>}
                    <div className="comecar__acoes">
                        {etapa > 0 && <Botao variante="fantasma" icone={ArrowLeft} onClick={() => setEtapa(etapa - 1)}>Voltar</Botao>}
                        <span className="espacador" />
                        {etapa === 2 && <Botao variante="secundario" onClick={() => void concluir(false)} disabled={salvando}>Decidir depois</Botao>}
                        <Botao type="submit" icone={etapa === 2 ? Check : ArrowRight} carregando={salvando}>{etapa === 2 ? "Concluir" : "Continuar"}</Botao>
                    </div>
                </form>
            </main>
        </div>
    );
}
