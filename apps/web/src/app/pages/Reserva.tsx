import { ArrowDownLeft, ArrowUpRight, Calculator, Plus, Target } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError, api } from "../../api/client";
import type { MovimentoReserva, Reserva, Simulacao } from "../../api/types";
import { Alerta, Botao, CampoMoeda, CampoTexto, Cartao, Cota, Dialogo, EstadoCarregando, EstadoErro, EstadoVazio, formatarData, formatarMes, formatarMoeda, formatarPercentual, paraCampoMoeda, paraDecimal, Segmentos, useAviso } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { HOJE_DEMONSTRACAO } from "../lib/rotulos";
import { useConsulta } from "../lib/useConsulta";
import { modoServidor } from "../../api/servidor";
import { ReservaServidor } from "./ReservaServidor";

const NOME_FALTANTE = { despesas_essenciais: "suas despesas essenciais por mês", meses_cobertura: "quantos meses você quer cobrir" };

function FormularioPlano({ reserva, sugestao, aoSalvar }: { reserva: Reserva; sugestao: string | null; aoSalvar: () => void }) {
    const [essenciais, setEssenciais] = useState(reserva.despesasEssenciaisMensais ? paraCampoMoeda(reserva.despesasEssenciaisMensais) : "");
    const [meses, setMeses] = useState(reserva.mesesCobertura ? String(reserva.mesesCobertura) : "");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraDecimal(essenciais);
        const numero = Number(meses);
        const novos: Record<string, string> = {};
        if (!decimal) novos.essenciais = "Informe um valor, como 1.200,00.";
        if (!Number.isInteger(numero) || numero < 1 || numero > 24) novos.meses = "Informe um número de 1 a 24 meses.";
        setErros(novos);
        if (Object.keys(novos).length > 0 || !decimal) return;
        setSalvando(true);
        setErroGeral(null);
        try {
            await api.definirPlanoReserva({ despesasEssenciaisMensais: decimal, mesesCobertura: numero });
            aoSalvar();
        } catch (erro) {
            setErroGeral(erro instanceof Error ? erro.message : "Não foi possível salvar.");
            setSalvando(false);
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <CampoMoeda
                rotulo="Despesas essenciais por mês"
                value={essenciais}
                onChange={(e) => setEssenciais(e.target.value)}
                erro={erros.essenciais}
                dica={sugestao && Number(sugestao) > 0 ? <>Neste mês você registrou {formatarMoeda(sugestao)}. <button type="button" className="link-botao" onClick={() => setEssenciais(paraCampoMoeda(sugestao))}>Usar este valor</button></> : "Moradia, alimentação, transporte, contas e saúde."}
            />
            <CampoTexto rotulo="Meses de cobertura" type="number" inputMode="numeric" min={1} max={24} value={meses} onChange={(e) => setMeses(e.target.value)} erro={erros.meses} dica="O Guia CVM orienta de 6 a 12 meses. Você pode começar com uma etapa menor." />
            {erroGeral && <Alerta tom="erro" titulo="Nada foi salvo">{erroGeral}</Alerta>}
            <Botao type="submit" carregando={salvando}>Salvar plano</Botao>
        </form>
    );
}

function Simulador() {
    const [aporte, setAporte] = useState("200,00");
    const [resultado, setResultado] = useState<Simulacao | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [calculando, setCalculando] = useState(false);

    const simular = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraDecimal(aporte);
        if (!decimal || Number(decimal) <= 0) {
            setErro("Informe um valor maior que zero, como 150,00.");
            setResultado(null);
            return;
        }
        setCalculando(true);
        setErro(null);
        try {
            setResultado(await api.simularAporte(decimal));
        } catch (falha) {
            setErro(falha instanceof ApiError ? falha.message : "Não foi possível simular.");
        } finally {
            setCalculando(false);
        }
    };

    return (
        <Cartao titulo="Quanto cabe no seu mês?" descricao="Teste um valor e veja o prazo. A simulação não salva nada.">
            <form className="simulador" onSubmit={simular} noValidate>
                <CampoMoeda rotulo="Guardar por mês" value={aporte} onChange={(e) => setAporte(e.target.value)} erro={erro ?? undefined} />
                <Botao type="submit" variante="secundario" icone={Calculator} carregando={calculando}>Simular</Botao>
            </form>
            <div aria-live="polite">
                {resultado && (
                    <p className="simulador__resultado">
                        {resultado.mesesParaMeta === 0 ? (
                            "Você já alcançou a meta declarada."
                        ) : (
                            <>Guardando <strong>{formatarMoeda(resultado.aporteMensal)}</strong> por mês, faltam <strong>{resultado.mesesParaMeta} {resultado.mesesParaMeta === 1 ? "mês" : "meses"}</strong> para completar {formatarMoeda(resultado.restante)}, por volta de {formatarMes(resultado.mesEstimado as string)}.</>
                        )}
                        <small>Estimativa sem rendimentos, com aportes iguais todo mês.</small>
                    </p>
                )}
            </div>
        </Cartao>
    );
}

function FormularioMovimento({ aoSalvar, aoCancelar }: { aoSalvar: () => void; aoCancelar: () => void }) {
    const [tipo, setTipo] = useState<MovimentoReserva["tipo"]>("aporte");
    const [valor, setValor] = useState("");
    const [data, setData] = useState(HOJE_DEMONSTRACAO);
    const [descricao, setDescricao] = useState("");
    const [erro, setErro] = useState<string | undefined>();
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraDecimal(valor);
        if (!decimal || Number(decimal) <= 0) {
            setErro("Informe um valor maior que zero, como 100,00.");
            return;
        }
        setErro(undefined);
        setErroGeral(null);
        setSalvando(true);
        try {
            await api.registrarMovimento({ tipo, valor: decimal, data, descricao: descricao.trim() || (tipo === "aporte" ? "Aporte" : "Retirada") });
            aoSalvar();
        } catch (falha) {
            if (falha instanceof ApiError && falha.campo === "valor") setErro(falha.message);
            else setErroGeral(falha instanceof Error ? falha.message : "Não foi possível salvar.");
            setSalvando(false);
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <Segmentos legenda="Tipo" valor={tipo} aoMudar={setTipo} opcoes={[{ valor: "aporte", rotulo: "Aporte" }, { valor: "retirada", rotulo: "Retirada" }]} />
            <div className="grade-2">
                <CampoMoeda rotulo="Valor" value={valor} onChange={(e) => setValor(e.target.value)} erro={erro} />
                <CampoTexto rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </div>
            <CampoTexto rotulo="Descrição (opcional)" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            <Alerta tom="info" titulo="Registro declarado">O ContaComEla não movimenta dinheiro. Faça a transferência no seu banco.</Alerta>
            {erroGeral && <Alerta tom="erro" titulo="Nada foi salvo">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>
                <Botao type="submit" carregando={salvando}>Registrar</Botao>
            </div>
        </form>
    );
}

export function ReservaPagina() {
    return modoServidor ? <ReservaServidor /> : <ReservaDemonstracao />;
}

function ReservaDemonstracao() {
    const avisar = useAviso();
    const [editandoPlano, setEditandoPlano] = useState(false);
    const [registrando, setRegistrando] = useState(false);
    const consulta = useConsulta(async () => {
        const contexto = await api.obterContexto();
        const [reserva, resumo] = await Promise.all([api.obterReserva(), api.obterResumo(contexto.periodoAtual.id)]);
        return { reserva, sugestao: resumo.despesasEssenciais };
    }, []);

    const cabecalho = <CabecalhoPagina titulo="Reserva de emergência" descricao="Um colchão para imprevistos, medido em meses de despesas essenciais." />;

    if (consulta.carregando && !consulta.dados) return <>{cabecalho}<div className="ds-cartao"><EstadoCarregando rotulo="Carregando sua reserva" linhas={6} /></div></>;
    if (consulta.erro || !consulta.dados) return <>{cabecalho}<div className="ds-cartao"><EstadoErro mensagem={consulta.erro ?? "Tente novamente."} aoTentar={consulta.recarregar} /></div></>;

    const { reserva, sugestao } = consulta.dados;
    const aoSalvarPlano = () => {
        setEditandoPlano(false);
        avisar("Plano da reserva salvo.");
        consulta.recarregar();
    };

    return (
        <>
            {cabecalho}
            {reserva.estado !== "calculada" ? (
                <div className="grade-reserva">
                    <Cartao titulo="Defina sua meta">
                        <div className="pilha">
                            {reserva.estado === "dados_insuficientes" ? (
                                <Alerta tom="atencao" titulo="Faltam dados para calcular a meta">
                                    Informe {reserva.faltando.map((item) => NOME_FALTANTE[item]).join(" e ")}. Nenhum valor é presumido.
                                </Alerta>
                            ) : (
                                <Alerta tom="atencao" titulo="Meta igual a zero">Com despesas essenciais zeradas, não há progresso para calcular. Revise o valor informado.</Alerta>
                            )}
                            <FormularioPlano reserva={reserva} sugestao={sugestao} aoSalvar={aoSalvarPlano} />
                        </div>
                    </Cartao>
                    <Cartao titulo="Como a meta é calculada">
                        <p className="formula">despesas essenciais por mês × meses de cobertura = meta</p>
                        <p className="ds-suave ds-pequeno nota">O cálculo é feito pelo sistema com os dados que você confirmar.</p>
                    </Cartao>
                </div>
            ) : (
                <div className="grade-reserva">
                    <Cartao titulo="Seu progresso" className="area-total" acao={<Botao icone={Plus} onClick={() => setRegistrando(true)}>Registrar movimento</Botao>}>
                        <Cota saldo={reserva.saldoDeclarado} meta={reserva.meta as string} progresso={reserva.progressoPercentual as string} mesesCobertos={reserva.mesesCobertos} marcos={reserva.marcos} />
                    </Cartao>
                    <Simulador />
                    <Cartao titulo="Confira o cálculo" acao={<Botao variante="fantasma" onClick={() => setEditandoPlano(true)}>Editar plano</Botao>}>
                        <dl className="conta">
                            <div><dt>Despesas essenciais por mês</dt><dd className="ds-numero">{formatarMoeda(reserva.despesasEssenciaisMensais as string)}</dd></div>
                            <div><dt>Meses de cobertura</dt><dd className="ds-numero">× {reserva.mesesCobertura}</dd></div>
                            <div className="conta__total"><dt>Meta</dt><dd className="ds-numero">{formatarMoeda(reserva.meta as string)}</dd></div>
                            <div><dt>Saldo inicial</dt><dd className="ds-numero">{formatarMoeda(reserva.saldoInicial)}</dd></div>
                            <div><dt>Aportes</dt><dd className="ds-numero">+ {formatarMoeda(reserva.totalAportes)}</dd></div>
                            <div><dt>Retiradas</dt><dd className="ds-numero">− {formatarMoeda(reserva.totalRetiradas)}</dd></div>
                            <div className="conta__total"><dt>Saldo declarado</dt><dd className="ds-numero">{formatarMoeda(reserva.saldoDeclarado)}</dd></div>
                            <div><dt>Progresso</dt><dd className="ds-numero">{formatarPercentual(reserva.progressoPercentual as string)}</dd></div>
                        </dl>
                        <p className="ds-suave ds-pequeno nota">Calculado pelo sistema em {formatarData(reserva.calculadoEm)}. O saldo é declarado por você e não é conferido com o banco.</p>
                    </Cartao>
                    <Cartao titulo="Histórico da reserva" className="area-total">
                        {reserva.movimentos.length === 0 ? (
                            <EstadoVazio icone={Target} titulo="Nenhum movimento ainda" acao={<Botao icone={Plus} onClick={() => setRegistrando(true)}>Registrar o primeiro aporte</Botao>}>Qualquer valor conta como começo.</EstadoVazio>
                        ) : (
                            <ul className="lista">
                                {reserva.movimentos.map((item) => (
                                    <li key={item.id} className="linha">
                                        <span className={`linha__icone linha__icone--${item.tipo === "aporte" ? "receita" : "despesa"}`}>{item.tipo === "aporte" ? <ArrowDownLeft size={18} aria-hidden /> : <ArrowUpRight size={18} aria-hidden />}</span>
                                        <span className="linha__texto"><strong>{item.descricao}</strong><small>{item.tipo === "aporte" ? "Aporte" : "Retirada"} · {formatarData(item.data)}</small></span>
                                        <span className="ds-numero linha__valor">{item.tipo === "aporte" ? "+" : "−"} {formatarMoeda(item.valor)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Cartao>
                </div>
            )}

            <Dialogo aberto={editandoPlano} titulo="Editar plano da reserva" aoFechar={() => setEditandoPlano(false)}>
                {editandoPlano && <FormularioPlano reserva={reserva} sugestao={sugestao} aoSalvar={aoSalvarPlano} />}
            </Dialogo>
            <Dialogo aberto={registrando} titulo="Registrar movimento" aoFechar={() => setRegistrando(false)}>
                {registrando && (
                    <FormularioMovimento
                        aoCancelar={() => setRegistrando(false)}
                        aoSalvar={() => {
                            setRegistrando(false);
                            avisar("Movimento registrado.");
                            consulta.recarregar();
                        }}
                    />
                )}
            </Dialogo>
        </>
    );
}
