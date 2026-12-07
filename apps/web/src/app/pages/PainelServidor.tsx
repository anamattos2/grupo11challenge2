import { ArrowDownLeft, ArrowRight, ArrowUpRight, Landmark, MessageCircleQuestion, PiggyBank, Plus, ReceiptText } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { marcosDaReserva, painelApi, reservaApi } from "../../api/reserva";
import { hojeEmSaoPaulo, mesesRecentes } from "../../api/transacoes";
import { Cartao, classesBotao, Cota, EstadoCarregando, EstadoErro, EstadoVazio, formatarData, formatarMoeda, Indicador } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { useSessao, useVigiarSessao } from "../lib/sessao";
import { useConsulta } from "../lib/useConsulta";
import { AvisoValoresDeclarados, SituacaoReserva } from "./ReservaServidor";

export function PainelServidor() {
    const { perfil } = useSessao();
    const vigiar = useVigiarSessao();
    const mes = useMemo(() => mesesRecentes(hojeEmSaoPaulo(), 1)[0], []);

    const consulta = useConsulta(async () => {
        const [resumo, reserva, contas, recentes] = await vigiar(Promise.all([
            painelApi.resumoPeriodo(mes.inicio, mes.fim),
            reservaApi.obterResumo(),
            painelApi.saldosContas(),
            painelApi.recentes(mes.inicio, mes.fim),
        ]));
        return { resumo: resumo.dados, reserva, contas: contas.dados, recentes: recentes.itens };
    }, [mes.inicio, mes.fim]);

    const titulo = perfil?.nome_exibicao ? `Olá, ${perfil.nome_exibicao}` : "Olá";
    const cabecalho = (
        <CabecalhoPagina
            titulo={titulo}
            descricao={`Seu resumo de ${mes.rotulo.toLocaleLowerCase("pt-BR")}.`}
            acao={<Link className={classesBotao()} to="/movimentacoes?novo=1"><Plus size={18} aria-hidden />Registrar</Link>}
        />
    );

    if (consulta.carregando && !consulta.dados) return <>{cabecalho}<div className="ds-cartao"><EstadoCarregando rotulo="Carregando seu resumo" linhas={6} /></div></>;
    if (consulta.erro || !consulta.dados) return <>{cabecalho}<div className="ds-cartao"><EstadoErro mensagem={consulta.erro ?? "Tente novamente."} aoTentar={consulta.recarregar} /></div></>;

    const { resumo, reserva, contas, recentes } = consulta.dados;

    return (
        <>
            {cabecalho}
            <div className="pilha">
                <AvisoValoresDeclarados />

                <Cartao titulo="Reserva de emergência" acao={<Link className={classesBotao("fantasma")} to="/reserva">Ver reserva<ArrowRight size={18} aria-hidden /></Link>}>
                    {reserva.estado === "calculado" && reserva.meta && reserva.progresso_percentual && reserva.saldo_declarado ? (
                        <Cota
                            saldo={reserva.saldo_declarado}
                            meta={reserva.meta}
                            progresso={reserva.progresso_percentual}
                            mesesCobertos={reserva.meses_cobertos}
                            marcos={marcosDaReserva(reserva.despesas_essenciais_mensais, reserva.meses_cobertura)}
                        />
                    ) : reserva.saldo_inicial === null ? (
                        <EstadoVazio icone={PiggyBank} titulo="Sua reserva ainda não tem plano" acao={<Link className={classesBotao("primario")} to="/reserva">Definir meu plano</Link>}>
                            Informe quanto já tem guardado e quantos meses quer cobrir.
                        </EstadoVazio>
                    ) : (
                        <div className="pilha">
                            <SituacaoReserva resumo={reserva} />
                            {reserva.saldo_declarado !== null && <Indicador rotulo="Saldo declarado" valor={formatarMoeda(reserva.saldo_declarado)} />}
                        </div>
                    )}
                </Cartao>

                <div className="grade-painel">
                    <Cartao titulo={`Mês de ${mes.rotulo.split(" ")[0].toLocaleLowerCase("pt-BR")}`}>
                        <div className="pilha-compacta">
                            <Indicador rotulo="Receitas" valor={`+ ${formatarMoeda(resumo.receitas)}`} />
                            <Indicador rotulo="Despesas" valor={`− ${formatarMoeda(resumo.despesas)}`} apoio={`${formatarMoeda(resumo.despesas_essenciais)} em categorias essenciais`} />
                            <Indicador rotulo="Resultado" valor={formatarMoeda(resumo.resultado)} />
                        </div>
                    </Cartao>

                    <Cartao titulo="Contas" acao={<Link className={classesBotao("fantasma")} to="/perfil">Gerenciar<ArrowRight size={18} aria-hidden /></Link>}>
                        {contas.quantidade === 0 ? (
                            <EstadoVazio icone={Landmark} titulo="Nenhuma conta cadastrada">Cadastre onde você guarda seu dinheiro em Perfil e contas.</EstadoVazio>
                        ) : (
                            <Indicador rotulo={`Total declarado em ${contas.quantidade} ${contas.quantidade === 1 ? "conta" : "contas"}`} valor={formatarMoeda(contas.total_declarado)} />
                        )}
                    </Cartao>

                    <Cartao titulo="Tire uma dúvida">
                        <p className="ds-suave">Pergunte ao assistente sobre seus gastos ou sobre como montar a reserva.</p>
                        <Link className={classesBotao("secundario")} to="/assistente"><MessageCircleQuestion size={18} aria-hidden />Abrir assistente</Link>
                    </Cartao>
                </div>

                <Cartao titulo="Últimas movimentações" acao={<Link className={classesBotao("fantasma")} to="/movimentacoes">Ver todas<ArrowRight size={18} aria-hidden /></Link>}>
                    {recentes.length === 0 ? (
                        <EstadoVazio icone={ReceiptText} titulo="Nada registrado neste mês" acao={<Link className={classesBotao("primario")} to="/movimentacoes?novo=1">Registrar a primeira</Link>}>
                            Comece pela sua renda do mês ou por um gasto recente.
                        </EstadoVazio>
                    ) : (
                        <ul className="lista">
                            {recentes.map((item) => (
                                <li key={item.id} className="linha">
                                    <span className={`linha__icone linha__icone--${item.tipo}`}>{item.tipo === "receita" ? <ArrowDownLeft size={18} aria-hidden /> : <ArrowUpRight size={18} aria-hidden />}</span>
                                    <span className="linha__texto">
                                        <strong>{item.descricao || item.categoria_nome}</strong>
                                        <small>{formatarData(item.data)} · {item.categoria_nome}</small>
                                    </span>
                                    <span className="ds-numero linha__valor"><span className="ds-sr">{item.tipo === "receita" ? "Receita de " : "Despesa de "}</span><span aria-hidden>{item.tipo === "receita" ? "+" : "−"} </span>{formatarMoeda(item.valor)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Cartao>
            </div>
        </>
    );
}
