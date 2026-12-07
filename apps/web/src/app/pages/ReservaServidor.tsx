import { ArrowDownLeft, ArrowUpRight, PiggyBank, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ErroServidor } from "../../api/servidor";
import { marcosDaReserva, MESES_COBERTURA_MAXIMO, NOME_FALTANTE, reservaApi, type ListaMovimentos, type MovimentoReserva, type ResumoReserva, type TipoMovimento } from "../../api/reserva";
import { hojeEmSaoPaulo } from "../../api/transacoes";
import { Alerta, Botao, BotaoIcone, CampoMoeda, CampoTexto, Cartao, Cota, Dialogo, EstadoCarregando, EstadoErro, EstadoVazio, formatarData, formatarMoeda, formatarNumero, formatarPercentual, paraCampoMoeda, paraDecimal, Segmentos, useAviso } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { useVigiarSessao } from "../lib/sessao";
import { useConsulta } from "../lib/useConsulta";

const moedaOuTraco = (valor: string | null) => (valor === null ? "—" : formatarMoeda(valor));
const mesAno = (mes: string) => mes.split("-").reverse().join("/");

/** Aviso exigido pela #92: tudo vem do que a pessoa declarou, nada de bancos. */
export function AvisoValoresDeclarados() {
    return (
        <Alerta tom="info" titulo="Valores declarados por você">
            Meta, saldo, progresso e cobertura são calculados pelo sistema com o que você registrou no aplicativo. Nenhum valor é consultado em contas bancárias.
        </Alerta>
    );
}

/** Explica `meta_zero` e `dados_insuficientes` sem presumir valores. */
export function SituacaoReserva({ resumo }: { resumo: ResumoReserva }) {
    if (resumo.estado === "meta_zero") {
        return (
            <Alerta tom="atencao" titulo="A meta ficou em zero">
                As despesas essenciais de {mesAno(resumo.periodo.mes_inicio)} a {mesAno(resumo.periodo.mes_fim)} somaram zero, então não há progresso para calcular.
                Confira se as categorias de despesas como moradia e alimentação estão marcadas como essenciais em Movimentações.
            </Alerta>
        );
    }
    if (resumo.estado === "dados_insuficientes") {
        return (
            <Alerta tom="atencao" titulo="Faltam dados para calcular a meta">
                Falta informar: {resumo.faltando.map((item) => NOME_FALTANTE[item]).join("; ")}. Nenhum valor é presumido.
                {resumo.faltando.includes("despesas_essenciais") && " A média usa os meses completos do período; o mês atual ainda não entra."}
            </Alerta>
        );
    }
    return null;
}

function FormularioPlano({ resumo, aoSalvar, aoCancelar }: { resumo: ResumoReserva; aoSalvar: () => void; aoCancelar?: () => void }) {
    const vigiar = useVigiarSessao();
    const [saldo, setSaldo] = useState(resumo.saldo_inicial ? paraCampoMoeda(resumo.saldo_inicial) : "");
    const [meses, setMeses] = useState(resumo.meses_cobertura ? String(resumo.meses_cobertura) : "");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraDecimal(saldo);
        const numero = Number(meses);
        const novos: Record<string, string> = {};
        if (decimal === null) novos.saldo_inicial = "Informe quanto já tem guardado, como 500,00. Use 0,00 se ainda não começou.";
        else if (decimal.split(".")[0].length > 12) novos.saldo_inicial = "O valor passou do limite de 12 dígitos.";
        if (!Number.isInteger(numero) || numero < 1 || numero > MESES_COBERTURA_MAXIMO) novos.meses_cobertura = `Informe um número inteiro de 1 a ${MESES_COBERTURA_MAXIMO} meses.`;
        setErros(novos);
        setErroGeral(null);
        if (Object.keys(novos).length > 0 || decimal === null) return;
        setSalvando(true);
        try {
            await vigiar(reservaApi.configurar({ saldo_inicial: decimal, meses_cobertura: numero }));
            aoSalvar();
        } catch (erro) {
            setSalvando(false);
            // 409: o saldo inicial novo deixaria o saldo declarado negativo.
            if (erro instanceof ErroServidor && erro.status === 409) setErros({ saldo_inicial: erro.message });
            else if (erro instanceof ErroServidor && Object.keys(erro.campos).length > 0) setErros(erro.campos);
            else setErroGeral(erro instanceof Error ? erro.message : "Não foi possível salvar.");
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <div className="grade-2">
                <CampoMoeda rotulo="Quanto você já tem guardado" value={saldo} onChange={(e) => setSaldo(e.target.value)} erro={erros.saldo_inicial} dica="Saldo inicial; aportes e retiradas são somados a ele." />
                <CampoTexto rotulo="Meses de cobertura" type="number" inputMode="numeric" min={1} max={MESES_COBERTURA_MAXIMO} value={meses} onChange={(e) => setMeses(e.target.value)} erro={erros.meses_cobertura} dica="O Guia CVM orienta de 6 a 12 meses. Você pode começar com uma etapa menor." />
            </div>
            {erroGeral && <Alerta tom="erro" titulo="O plano não foi salvo">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                {aoCancelar && <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>}
                <Botao type="submit" carregando={salvando}>Salvar plano</Botao>
            </div>
        </form>
    );
}

function FormularioMovimento({ aoSalvar, aoCancelar }: { aoSalvar: () => void; aoCancelar: () => void }) {
    const vigiar = useVigiarSessao();
    const hoje = hojeEmSaoPaulo();
    const [tipo, setTipo] = useState<TipoMovimento>("aporte");
    const [valor, setValor] = useState("");
    const [data, setData] = useState(hoje);
    const [descricao, setDescricao] = useState("");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraDecimal(valor);
        const novos: Record<string, string> = {};
        if (!decimal || Number(decimal) <= 0) novos.valor = "Informe um valor maior que zero, como 200,00.";
        else if (decimal.split(".")[0].length > 12) novos.valor = "O valor passou do limite de 12 dígitos.";
        if (!data) novos.data = "Informe a data.";
        else if (data > hoje) novos.data = "A data não pode estar no futuro.";
        if (descricao.trim().length > 200) novos.descricao = "Use no máximo 200 caracteres.";
        setErros(novos);
        setErroGeral(null);
        if (Object.keys(novos).length > 0 || !decimal) return;
        setSalvando(true);
        try {
            await vigiar(reservaApi.registrarMovimento({ tipo, valor: decimal, data, descricao }));
            aoSalvar();
        } catch (erro) {
            setSalvando(false);
            // 409: reserva não configurada ou retirada acima do saldo declarado.
            if (erro instanceof ErroServidor && Object.keys(erro.campos).length > 0) {
                const { valor: erroValor, data: erroData, descricao: erroDescricao, ...outros } = erro.campos;
                setErros({ valor: erroValor, data: erroData, descricao: erroDescricao });
                setErroGeral(Object.values(outros).join(" ") || null);
            } else {
                setErroGeral(erro instanceof Error ? erro.message : "Não foi possível registrar.");
            }
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <Segmentos legenda="Tipo" valor={tipo} aoMudar={setTipo} opcoes={[{ valor: "aporte", rotulo: "Aporte" }, { valor: "retirada", rotulo: "Retirada" }]} />
            <div className="grade-2">
                <CampoMoeda rotulo="Valor" value={valor} onChange={(e) => setValor(e.target.value)} erro={erros.valor} />
                <CampoTexto rotulo="Data" type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value)} erro={erros.data} />
            </div>
            <CampoTexto rotulo="Descrição (opcional)" maxLength={200} value={descricao} onChange={(e) => setDescricao(e.target.value)} erro={erros.descricao} />
            {tipo === "retirada" && <p className="ds-suave ds-pequeno">Uma retirada maior que o saldo declarado é recusada.</p>}
            {erroGeral && <Alerta tom="erro" titulo="Nada foi registrado">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>
                <Botao type="submit" carregando={salvando}>Registrar</Botao>
            </div>
        </form>
    );
}

export function ReservaServidor() {
    const avisar = useAviso();
    const vigiar = useVigiarSessao();
    const [editandoPlano, setEditandoPlano] = useState(false);
    const [registrando, setRegistrando] = useState(false);
    const [exclusao, setExclusao] = useState<MovimentoReserva | null>(null);
    const [excluindo, setExcluindo] = useState(false);
    const [erroExclusao, setErroExclusao] = useState<string | null>(null);

    const resumo = useConsulta(() => vigiar(reservaApi.obterResumo()), []);
    const movimentos = useConsulta(() => vigiar(reservaApi.listarMovimentos()), []);
    // Páginas extras valem só para a primeira página de onde partiram: um
    // recarregamento (depois de registrar ou excluir) volta ao início.
    const [ampliada, setAmpliada] = useState<{ de: ListaMovimentos; lista: ListaMovimentos } | null>(null);
    const [carregandoMais, setCarregandoMais] = useState(false);
    const [erroMais, setErroMais] = useState<string | null>(null);
    const primeira = movimentos.dados;
    const lista = ampliada && ampliada.de === primeira ? ampliada.lista : primeira;
    useEffect(() => setErroMais(null), [primeira]);

    const mostrarMais = async () => {
        if (!primeira || !lista) return;
        setCarregandoMais(true);
        setErroMais(null);
        try {
            setAmpliada({ de: primeira, lista: await vigiar(reservaApi.mostrarMaisMovimentos(lista)) });
        } catch (erro) {
            setErroMais(erro instanceof Error ? erro.message : "Não foi possível carregar mais.");
        } finally {
            setCarregandoMais(false);
        }
    };
    const recarregar = () => {
        resumo.recarregar();
        movimentos.recarregar();
    };

    const cabecalho = <CabecalhoPagina titulo="Reserva de emergência" descricao="Um colchão para imprevistos, medido em meses de despesas essenciais." />;
    if (resumo.carregando && !resumo.dados) return <>{cabecalho}<div className="ds-cartao"><EstadoCarregando rotulo="Carregando sua reserva" linhas={6} /></div></>;
    if (resumo.erro || !resumo.dados) return <>{cabecalho}<div className="ds-cartao"><EstadoErro mensagem={resumo.erro ?? "Tente novamente."} aoTentar={resumo.recarregar} /></div></>;

    const dados = resumo.dados;
    const configurada = dados.saldo_inicial !== null;

    const excluir = async () => {
        if (!exclusao) return;
        setExcluindo(true);
        setErroExclusao(null);
        try {
            await vigiar(reservaApi.excluirMovimento(exclusao.id));
            setExclusao(null);
            avisar("Movimento excluído.");
            recarregar();
        } catch (erro) {
            // 409: excluir este aporte deixaria o saldo declarado negativo.
            setErroExclusao(erro instanceof Error ? erro.message : "Não foi possível excluir.");
        } finally {
            setExcluindo(false);
        }
    };

    return (
        <>
            {cabecalho}
            <div className="pilha">
                <AvisoValoresDeclarados />
                <SituacaoReserva resumo={dados} />

                <div className="grade-reserva">
                    {dados.estado === "calculado" && dados.meta && dados.progresso_percentual && dados.saldo_declarado ? (
                        <Cartao titulo="Seu progresso" className="area-total" acao={<Botao icone={Plus} onClick={() => setRegistrando(true)}>Registrar movimento</Botao>}>
                            <Cota
                                saldo={dados.saldo_declarado}
                                meta={dados.meta}
                                progresso={dados.progresso_percentual}
                                mesesCobertos={dados.meses_cobertos}
                                marcos={marcosDaReserva(dados.despesas_essenciais_mensais, dados.meses_cobertura)}
                            />
                        </Cartao>
                    ) : (
                        <Cartao titulo={configurada ? "Seu plano" : "Defina seu plano"} className="area-total">
                            {configurada && dados.saldo_declarado !== null && (
                                <p>Saldo declarado: <strong className="ds-numero">{formatarMoeda(dados.saldo_declarado)}</strong>. O progresso aparece quando a meta puder ser calculada.</p>
                            )}
                            {!editandoPlano && configurada ? (
                                <div className="acoes-dialogo">
                                    <Botao variante="secundario" onClick={() => setEditandoPlano(true)}>Editar plano</Botao>
                                    <Botao icone={Plus} onClick={() => setRegistrando(true)}>Registrar movimento</Botao>
                                </div>
                            ) : (
                                <FormularioPlano
                                    resumo={dados}
                                    aoCancelar={configurada ? () => setEditandoPlano(false) : undefined}
                                    aoSalvar={() => { setEditandoPlano(false); avisar("Plano da reserva salvo."); recarregar(); }}
                                />
                            )}
                        </Cartao>
                    )}

                    <Cartao titulo="Confira o cálculo" acao={configurada && dados.estado === "calculado" ? <Botao variante="fantasma" onClick={() => setEditandoPlano(true)}>Editar plano</Botao> : undefined}>
                        <dl className="conta">
                            <div><dt>Período usado</dt><dd>{mesAno(dados.periodo.mes_inicio)} a {mesAno(dados.periodo.mes_fim)} ({dados.periodo.meses_com_registro} de {dados.periodo.meses_no_periodo} {dados.periodo.meses_no_periodo === 1 ? "mês" : "meses"} com registro)</dd></div>
                            <div><dt>Despesas essenciais por mês</dt><dd className="ds-numero">{moedaOuTraco(dados.despesas_essenciais_mensais)}</dd></div>
                            <div><dt>Meses de cobertura</dt><dd className="ds-numero">{dados.meses_cobertura === null ? "—" : `× ${dados.meses_cobertura}`}</dd></div>
                            <div className="conta__total"><dt>Meta</dt><dd className="ds-numero">{moedaOuTraco(dados.meta)}</dd></div>
                            <div><dt>Saldo inicial</dt><dd className="ds-numero">{moedaOuTraco(dados.saldo_inicial)}</dd></div>
                            <div><dt>Aportes</dt><dd className="ds-numero">+ {formatarMoeda(dados.aportes)}</dd></div>
                            <div><dt>Retiradas</dt><dd className="ds-numero">− {formatarMoeda(dados.retiradas)}</dd></div>
                            <div className="conta__total"><dt>Saldo declarado</dt><dd className="ds-numero">{moedaOuTraco(dados.saldo_declarado)}</dd></div>
                            <div><dt>Progresso</dt><dd className="ds-numero">{dados.progresso_percentual === null ? "—" : formatarPercentual(dados.progresso_percentual)}</dd></div>
                            <div><dt>Meses cobertos</dt><dd className="ds-numero">{dados.meses_cobertos === null ? "—" : formatarNumero(dados.meses_cobertos)}</dd></div>
                        </dl>
                        <p className="ds-suave ds-pequeno nota">
                            Despesas essenciais vêm das categorias marcadas como essenciais em <Link to="/movimentacoes">Movimentações</Link>, na média dos meses completos com registro.
                        </p>
                    </Cartao>

                    {editandoPlano && dados.estado === "calculado" && (
                        <Cartao titulo="Editar plano">
                            <FormularioPlano resumo={dados} aoCancelar={() => setEditandoPlano(false)} aoSalvar={() => { setEditandoPlano(false); avisar("Plano da reserva salvo."); recarregar(); }} />
                        </Cartao>
                    )}
                </div>

                <Cartao titulo="Aportes e retiradas" descricao="Movimentos não são editados: para corrigir, exclua e registre de novo." acao={configurada ? <Botao variante="secundario" icone={Plus} onClick={() => setRegistrando(true)}>Registrar</Botao> : undefined}>
                    {movimentos.carregando && !lista && <EstadoCarregando rotulo="Carregando movimentos" linhas={3} />}
                    {movimentos.erro && <EstadoErro mensagem={movimentos.erro} aoTentar={movimentos.recarregar} />}
                    {lista && !movimentos.erro && (lista.itens.length === 0 ? (
                        <EstadoVazio icone={PiggyBank} titulo="Nenhum aporte ou retirada">
                            {configurada ? "Registre cada valor que você guardar ou tirar da reserva." : "Salve o plano para começar a registrar aportes e retiradas."}
                        </EstadoVazio>
                    ) : (
                        <>
                            <ul className="lista">
                                {lista.itens.map((item) => (
                                    <li key={item.id} className="linha">
                                        <span className={`linha__icone linha__icone--${item.tipo === "aporte" ? "receita" : "despesa"}`}>{item.tipo === "aporte" ? <ArrowDownLeft size={18} aria-hidden /> : <ArrowUpRight size={18} aria-hidden />}</span>
                                        <span className="linha__texto">
                                            <strong>{item.descricao || (item.tipo === "aporte" ? "Aporte" : "Retirada")}</strong>
                                            <small>{formatarData(item.data)}</small>
                                        </span>
                                        <span className="ds-numero linha__valor"><span className="ds-sr">{item.tipo === "aporte" ? "Aporte de " : "Retirada de "}</span><span aria-hidden>{item.tipo === "aporte" ? "+" : "−"} </span>{formatarMoeda(item.valor)}</span>
                                        <span className="linha__acoes">
                                            <BotaoIcone icone={Trash2} rotulo={`Excluir ${item.tipo} de ${formatarData(item.data)}`} onClick={() => { setErroExclusao(null); setExclusao(item); }} />
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            {erroMais && <Alerta tom="erro" titulo="Não foi possível carregar mais">{erroMais}</Alerta>}
                            {lista.quantidade > lista.itens.length && (
                                <div className="acoes-dialogo">
                                    <Botao variante="secundario" carregando={carregandoMais} disabled={movimentos.carregando} onClick={() => void mostrarMais()}>
                                        Mostrar mais ({lista.quantidade - lista.itens.length} restantes)
                                    </Botao>
                                </div>
                            )}
                        </>
                    ))}
                </Cartao>
            </div>

            <Dialogo aberto={registrando} titulo="Registrar movimento" aoFechar={() => setRegistrando(false)}>
                {registrando && (
                    <FormularioMovimento
                        aoCancelar={() => setRegistrando(false)}
                        aoSalvar={() => { setRegistrando(false); avisar("Movimento registrado."); recarregar(); }}
                    />
                )}
            </Dialogo>

            <Dialogo aberto={exclusao !== null} titulo="Excluir movimento?" aoFechar={() => setExclusao(null)}>
                {exclusao && (
                    <div className="pilha">
                        <p>{exclusao.tipo === "aporte" ? "Aporte" : "Retirada"} de {formatarMoeda(exclusao.valor)} em {formatarData(exclusao.data)}. Esta ação não pode ser desfeita.</p>
                        {erroExclusao && <Alerta tom="erro" titulo="Nada foi excluído">{erroExclusao}</Alerta>}
                        <div className="acoes-dialogo">
                            <Botao variante="secundario" onClick={() => setExclusao(null)}>Cancelar</Botao>
                            <Botao variante="perigo" carregando={excluindo} onClick={() => void excluir()}>Excluir</Botao>
                        </div>
                    </div>
                )}
            </Dialogo>
        </>
    );
}
