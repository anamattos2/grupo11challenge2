import { ArrowDownLeft, ArrowRight, ArrowUpRight, Camera, ChevronLeft, ChevronRight, MessageCircleQuestion, PiggyBank, Plus, ReceiptText, Target } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { SituacaoPeriodo } from "../../api/types";
import { Alerta, BarraOrcamento, Cartao, classesBotao, Cota, EstadoCarregando, EstadoErro, EstadoVazio, formatarData, formatarMoeda } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { modoServidor } from "../../api/servidor";
import { useConsulta } from "../lib/useConsulta";
import { PainelServidor } from "./PainelServidor";

const SITUACAO: Record<SituacaoPeriodo, string> = {
    em_andamento: "Mês em andamento",
    parcial: "Poucos registros",
    fechado: "Mês encerrado",
    sem_registros: "Sem registros",
};

export function Painel() {
    return modoServidor ? <PainelServidor /> : <PainelDemonstracao />;
}

function PainelDemonstracao() {
    const [periodoId, setPeriodoId] = useState<string | null>(null);
    const consulta = useConsulta(async () => {
        const contexto = await api.obterContexto();
        const id = periodoId ?? contexto.periodoAtual.id;
        const [resumo, reserva, transacoes] = await Promise.all([
            api.obterResumo(id),
            api.obterReserva(),
            api.listarTransacoes({ periodoId: id }),
        ]);
        return { contexto, resumo, reserva, recentes: transacoes.itens.slice(0, 5) };
    }, [periodoId]);

    if (consulta.carregando && !consulta.dados) {
        return (
            <>
                <CabecalhoPagina titulo="Painel" />
                <div className="grade-painel">
                    <div className="ds-cartao area-ampla"><EstadoCarregando rotulo="Carregando sua reserva" /></div>
                    <div className="ds-cartao"><EstadoCarregando rotulo="Carregando o resumo do mês" /></div>
                </div>
            </>
        );
    }
    if (consulta.erro || !consulta.dados) {
        return (
            <>
                <CabecalhoPagina titulo="Painel" />
                <div className="ds-cartao"><EstadoErro mensagem={consulta.erro ?? "Tente novamente."} aoTentar={consulta.recarregar} /></div>
            </>
        );
    }

    const { contexto, resumo, reserva, recentes } = consulta.dados;
    const periodos = contexto.periodos;
    const indice = periodos.findIndex((item) => item.id === resumo.periodo.id);
    const anterior = periodos[indice + 1];
    const seguinte = indice > 0 ? periodos[indice - 1] : undefined;
    const mes = resumo.periodo.rotulo.split(" ")[0];
    const mesMinusculo = mes.toLocaleLowerCase("pt-BR");
    const valorDe = (chave: string) => resumo.distribuicao.find((item) => item.chave === chave)?.valor ?? "0.00";
    const guardado = valorDe("reserva");
    const livre = valorDe("livre");

    return (
        <>
            <CabecalhoPagina
                titulo={`Olá, ${contexto.perfil.nome}`}
                descricao={
                    <div className="seletor-mes">
                        <button type="button" className="seletor-mes__botao" aria-label={anterior ? `Ver ${anterior.rotulo}` : "Não há mês anterior"} disabled={!anterior} onClick={() => anterior && setPeriodoId(anterior.id)}>
                            <ChevronLeft size={16} aria-hidden />
                        </button>
                        <strong aria-live="polite">{resumo.periodo.rotulo}</strong>
                        <button type="button" className="seletor-mes__botao" aria-label={seguinte ? `Ver ${seguinte.rotulo}` : "Não há mês seguinte"} disabled={!seguinte} onClick={() => seguinte && setPeriodoId(seguinte.id)}>
                            <ChevronRight size={16} aria-hidden />
                        </button>
                        <span className="selo-situacao"><i aria-hidden />{SITUACAO[resumo.situacao]}</span>
                    </div>
                }
                acao={<Link className={classesBotao("primario")} to="/movimentacoes?novo=1"><Plus size={18} aria-hidden />Registrar movimento</Link>}
            />
            <div className="grade-painel">
                <section className="ds-cartao area-ampla">
                    <div className="ds-cartao__topo">
                        <h2 className="titulo-icone"><span className="titulo-icone__marca" aria-hidden><Target size={18} /></span>Reserva de emergência</h2>
                        <Link className={classesBotao("fantasma")} to="/reserva">Ver plano<ArrowRight size={16} aria-hidden /></Link>
                    </div>
                    {reserva.estado === "calculada" && reserva.meta && reserva.progressoPercentual ? (
                        <Cota
                            saldo={reserva.saldoDeclarado}
                            meta={reserva.meta}
                            progresso={reserva.progressoPercentual}
                            mesesCobertos={reserva.mesesCobertos}
                            marcos={reserva.marcos}
                            complemento={Number(guardado) > 0 ? <span className="ds-cota__guardado"><Plus size={14} aria-hidden /><span className="ds-numero">{formatarMoeda(guardado)}</span> guardados este mês</span> : undefined}
                        />
                    ) : (
                        <EstadoVazio icone={Target} titulo="Sua meta ainda não foi definida" acao={<Link className={classesBotao("primario")} to="/reserva">Definir minha meta</Link>}>
                            Informe suas despesas essenciais e quantos meses quer cobrir. Nenhum valor é presumido.
                        </EstadoVazio>
                    )}
                </section>

                <section className="cartao-mes">
                    <div className="cartao-mes__topo">
                        <h2>Neste mês</h2>
                        <span>{mes}</span>
                    </div>
                    <p className="cartao-mes__rotulo">Ainda disponível</p>
                    <p className="cartao-mes__valor ds-numero">{formatarMoeda(resumo.disponivel)}</p>
                    <p className="cartao-mes__apoio">depois de gastos e reserva</p>
                    <dl className="cartao-mes__lista">
                        <div><dt><span aria-hidden><ArrowDownLeft size={14} /></span>Entrou</dt><dd className="ds-numero">{formatarMoeda(resumo.receitas)}</dd></div>
                        <div><dt><span aria-hidden><ArrowUpRight size={14} /></span>Saiu em gastos</dt><dd className="ds-numero">− {formatarMoeda(resumo.despesas)}</dd></div>
                        <div><dt><span aria-hidden><PiggyBank size={14} /></span>Foi para a reserva</dt><dd className="ds-numero">− {formatarMoeda(guardado)}</dd></div>
                    </dl>
                    <Link className="cartao-mes__botao" to="/movimentacoes">Ver movimentos<ArrowRight size={16} aria-hidden /></Link>
                </section>

                <Cartao
                    titulo="Para onde foi sua renda"
                    descricao={<><span className="ds-numero">{formatarMoeda(resumo.receitas)}</span> de renda em {mesMinusculo}. A referência 50-30-20 é um ponto de partida e pode ser adaptada à sua realidade.</>}
                    className="area-ampla"
                >
                    {resumo.distribuicao.length > 0 ? (
                        <BarraOrcamento itens={resumo.distribuicao} legenda={`Distribuição da renda em ${resumo.periodo.rotulo}`} />
                    ) : (
                        <EstadoVazio icone={ReceiptText} titulo="Nada registrado neste mês">Registre sua renda e seus gastos para ver a distribuição.</EstadoVazio>
                    )}
                    {Number(livre) > 0 && (
                        <p className="nota-caixa">
                            Os <span className="ds-numero">{formatarMoeda(livre)}</span> ainda sem destino podem virar reserva, ir para outros gastos ou ficar como folga até o fim do mês. Você decide.
                        </p>
                    )}
                    {resumo.situacao === "em_andamento" && resumo.distribuicao.length > 0 && (
                        <p className="ds-suave ds-pequeno nota">Parcial: o mês ainda não terminou. Fonte da referência: Serasa, Método 50-30-20.</p>
                    )}
                </Cartao>

                <Cartao titulo="Atalhos">
                    <div className="atalhos">
                        <Link to="/comprovante" className="atalho"><span className="atalho__icone" aria-hidden><Camera size={18} /></span><span><strong>Ler comprovante</strong><small>Você revisa antes de salvar</small></span><ChevronRight size={18} className="atalho__seta" aria-hidden /></Link>
                        <Link to="/assistente" className="atalho"><span className="atalho__icone" aria-hidden><MessageCircleQuestion size={18} /></span><span><strong>Perguntar ao assistente</strong><small>Respostas com fontes</small></span><ChevronRight size={18} className="atalho__seta" aria-hidden /></Link>
                    </div>
                </Cartao>

                <Cartao titulo="Últimos registros" className="area-total" acao={<Link className={classesBotao("fantasma")} to="/movimentacoes">Ver todos<ArrowRight size={16} aria-hidden /></Link>}>
                    {recentes.length === 0 ? (
                        <EstadoVazio icone={ReceiptText} titulo="Nenhum registro ainda">Seus registros mais recentes aparecem aqui.</EstadoVazio>
                    ) : (
                        <ul className="lista">
                            {recentes.map((item) => (
                                <li key={item.id} className="linha">
                                    <span className={`linha__icone linha__icone--${item.tipo}`}>{item.tipo === "receita" ? <ArrowDownLeft size={18} aria-hidden /> : <ArrowUpRight size={18} aria-hidden />}</span>
                                    <span className="linha__texto"><strong>{item.descricao}</strong><small>{formatarData(item.data)}</small></span>
                                    <span className="ds-numero linha__valor">{item.tipo === "receita" ? "+" : "−"} {formatarMoeda(item.valor)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Cartao>
            </div>
            {reserva.estado === "calculada" && (
                <div className="nota-rodape">
                    <Alerta tom="info" titulo="Valores declarados por você">
                        O saldo da reserva não é conferido com o seu banco. Calculado em {formatarData(reserva.calculadoEm)}, em reais.
                    </Alerta>
                </div>
            )}
        </>
    );
}
