import { ArrowDownLeft, ArrowUpRight, Camera, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../../api/client";
import type { Categoria, DadosTransacao, TipoTransacao, Transacao } from "../../api/types";
import { Alerta, Botao, BotaoIcone, CampoMoeda, CampoSelecao, CampoTexto, Cartao, classesBotao, Dialogo, EstadoCarregando, EstadoErro, EstadoVazio, formatarData, formatarMoeda, Indicador, Marcador, paraCampoMoeda, paraDecimal, Segmentos, Selo, useAviso } from "../../design-system";
import { modoServidor } from "../../api/servidor";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { HOJE_DEMONSTRACAO } from "../lib/rotulos";
import { useConsulta } from "../lib/useConsulta";
import { MovimentacoesServidor } from "./MovimentacoesServidor";

type FiltroTipo = "todos" | TipoTransacao;

function FormularioTransacao({ categorias, inicial, aoSalvar, aoCancelar }: { categorias: Categoria[]; inicial: Transacao | null; aoSalvar: () => void; aoCancelar: () => void }) {
    const [tipo, setTipo] = useState<TipoTransacao>(inicial?.tipo ?? "despesa");
    const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
    const [valor, setValor] = useState(inicial ? paraCampoMoeda(inicial.valor) : "");
    const [data, setData] = useState(inicial?.data ?? HOJE_DEMONSTRACAO);
    const doTipo = useMemo(() => categorias.filter((item) => item.tipo === tipo), [categorias, tipo]);
    const [categoriaId, setCategoriaId] = useState(inicial?.categoriaId ?? doTipo[0]?.id ?? "");
    const [essencial, setEssencial] = useState(inicial?.essencial ?? doTipo[0]?.essencialPadrao ?? false);
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const mudarTipo = (novo: TipoTransacao) => {
        setTipo(novo);
        const primeira = categorias.find((item) => item.tipo === novo);
        setCategoriaId(primeira?.id ?? "");
        setEssencial(primeira?.essencialPadrao ?? false);
    };

    const mudarCategoria = (id: string) => {
        setCategoriaId(id);
        setEssencial(categorias.find((item) => item.id === id)?.essencialPadrao ?? false);
    };

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraDecimal(valor);
        const novos: Record<string, string> = {};
        if (!descricao.trim()) novos.descricao = "Descreva a movimentação.";
        if (!decimal || Number(decimal) <= 0) novos.valor = "Informe um valor maior que zero, como 45,90.";
        if (!data) novos.data = "Informe a data.";
        setErros(novos);
        if (Object.keys(novos).length > 0 || !decimal) return;

        const dados: DadosTransacao = { tipo, descricao, valor: decimal, data, categoriaId, essencial: tipo === "despesa" && essencial };
        setSalvando(true);
        setErroGeral(null);
        try {
            if (inicial) await api.editarTransacao(inicial.id, dados);
            else await api.criarTransacao(dados);
            aoSalvar();
        } catch (erro) {
            if (erro instanceof ApiError && erro.campo) setErros({ [erro.campo]: erro.message });
            else setErroGeral(erro instanceof Error ? erro.message : "Não foi possível salvar.");
            setSalvando(false);
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <Segmentos legenda="Tipo" valor={tipo} aoMudar={mudarTipo} opcoes={[{ valor: "despesa", rotulo: "Despesa" }, { valor: "receita", rotulo: "Receita" }]} />
            <CampoTexto rotulo="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)} erro={erros.descricao} />
            <div className="grade-2">
                <CampoMoeda rotulo="Valor" value={valor} onChange={(e) => setValor(e.target.value)} erro={erros.valor} />
                <CampoTexto rotulo="Data" type="date" value={data} onChange={(e) => setData(e.target.value)} erro={erros.data} />
            </div>
            <CampoSelecao rotulo="Categoria" value={categoriaId} onChange={(e) => mudarCategoria(e.target.value)} erro={erros.categoriaId}>
                {doTipo.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
            </CampoSelecao>
            {tipo === "despesa" && <Marcador rotulo="É uma despesa essencial" checked={essencial} onChange={(e) => setEssencial(e.target.checked)} />}
            {erroGeral && <Alerta tom="erro" titulo="Nada foi salvo">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>
                <Botao type="submit" carregando={salvando}>Salvar</Botao>
            </div>
        </form>
    );
}

export function Movimentacoes() {
    return modoServidor ? <MovimentacoesServidor /> : <MovimentacoesDemonstracao />;
}

function MovimentacoesDemonstracao() {
    const avisar = useAviso();
    const [parametros, setParametros] = useSearchParams();
    const [periodoId, setPeriodoId] = useState("2026-11");
    const [categoriaId, setCategoriaId] = useState("");
    const [tipo, setTipo] = useState<FiltroTipo>("todos");
    const [edicao, setEdicao] = useState<{ item: Transacao | null } | null>(null);
    const [exclusao, setExclusao] = useState<Transacao | null>(null);
    const [excluindo, setExcluindo] = useState(false);
    const [erroExclusao, setErroExclusao] = useState<string | null>(null);

    const apoio = useConsulta(async () => {
        const [contexto, categorias] = await Promise.all([api.obterContexto(), api.listarCategorias()]);
        return { periodos: contexto.periodos, categorias };
    }, []);
    const lista = useConsulta(
        () => api.listarTransacoes({ periodoId, categoriaId: categoriaId || undefined, tipo: tipo === "todos" ? undefined : tipo }),
        [periodoId, categoriaId, tipo],
    );

    useEffect(() => {
        if (parametros.get("novo") === "1" && apoio.dados) {
            setEdicao({ item: null });
            setParametros({}, { replace: true });
        }
    }, [parametros, apoio.dados, setParametros]);

    const nomeCategoria = (id: string) => apoio.dados?.categorias.find((item) => item.id === id)?.nome ?? "Sem categoria";
    const temFiltro = Boolean(categoriaId) || tipo !== "todos";

    const excluir = async () => {
        if (!exclusao) return;
        setExcluindo(true);
        setErroExclusao(null);
        try {
            await api.excluirTransacao(exclusao.id);
            setExclusao(null);
            avisar("Movimentação excluída.");
            lista.recarregar();
        } catch (erro) {
            setErroExclusao(erro instanceof Error ? erro.message : "Não foi possível excluir.");
        } finally {
            setExcluindo(false);
        }
    };

    return (
        <>
            <CabecalhoPagina
                titulo="Movimentações"
                descricao="Tudo o que você declarou, por período e categoria."
                acao={
                    <>
                        <Link className={classesBotao("secundario")} to="/comprovante"><Camera size={18} aria-hidden />Ler comprovante</Link>
                        <Botao icone={Plus} onClick={() => setEdicao({ item: null })} disabled={!apoio.dados}>Registrar</Botao>
                    </>
                }
            />

            <div className="filtros">
                <CampoSelecao rotulo="Período" value={periodoId} onChange={(e) => setPeriodoId(e.target.value)}>
                    {(apoio.dados?.periodos ?? [{ id: "2026-11", rotulo: "Novembro de 2026" }]).map((item) => <option key={item.id} value={item.id}>{item.rotulo}</option>)}
                </CampoSelecao>
                <CampoSelecao rotulo="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                    <option value="">Todas</option>
                    {apoio.dados?.categorias.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                </CampoSelecao>
                <Segmentos legenda="Tipo" valor={tipo} aoMudar={setTipo} opcoes={[{ valor: "todos", rotulo: "Todos" }, { valor: "receita", rotulo: "Receitas" }, { valor: "despesa", rotulo: "Despesas" }]} />
            </div>

            <Cartao>
                {lista.carregando && !lista.dados && <EstadoCarregando rotulo="Carregando movimentações" linhas={6} />}
                {lista.erro && <EstadoErro mensagem={lista.erro} aoTentar={lista.recarregar} />}
                {lista.dados && !lista.erro && (
                    <>
                        <div className="totais" aria-live="polite">
                            <Indicador rotulo="Receitas" valor={`+ ${formatarMoeda(lista.dados.totalReceitas)}`} />
                            <Indicador rotulo="Despesas" valor={`− ${formatarMoeda(lista.dados.totalDespesas)}`} />
                            <span className="ds-suave ds-pequeno totais__periodo">{lista.dados.periodo.rotulo}, em reais</span>
                        </div>
                        {lista.dados.itens.length === 0 ? (
                            <EstadoVazio
                                icone={ReceiptText}
                                titulo={temFiltro ? "Nada encontrado com esses filtros" : "Nenhuma movimentação neste período"}
                                acao={temFiltro ? <Botao variante="secundario" onClick={() => { setCategoriaId(""); setTipo("todos"); }}>Limpar filtros</Botao> : <Botao icone={Plus} onClick={() => setEdicao({ item: null })} disabled={!apoio.dados}>Registrar a primeira</Botao>}
                            >
                                {temFiltro ? "Tente outra categoria ou tipo." : "Comece pela sua renda do mês ou por um gasto recente."}
                            </EstadoVazio>
                        ) : (
                            <ul className="lista">
                                {lista.dados.itens.map((item) => (
                                    <li key={item.id} className="linha">
                                        <span className={`linha__icone linha__icone--${item.tipo}`}>{item.tipo === "receita" ? <ArrowDownLeft size={18} aria-hidden /> : <ArrowUpRight size={18} aria-hidden />}</span>
                                        <span className="linha__texto">
                                            <strong>{item.descricao}</strong>
                                            <small>{formatarData(item.data)} · {nomeCategoria(item.categoriaId)} {item.essencial && <Selo tom="marca">Essencial</Selo>}</small>
                                        </span>
                                        <span className="ds-numero linha__valor"><span className="ds-sr">{item.tipo === "receita" ? "Receita de " : "Despesa de "}</span><span aria-hidden>{item.tipo === "receita" ? "+" : "−"} </span>{formatarMoeda(item.valor)}</span>
                                        <span className="linha__acoes">
                                            <BotaoIcone icone={Pencil} rotulo={`Editar ${item.descricao}`} onClick={() => setEdicao({ item })} disabled={!apoio.dados} />
                                            <BotaoIcone icone={Trash2} rotulo={`Excluir ${item.descricao}`} onClick={() => { setErroExclusao(null); setExclusao(item); }} />
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                )}
            </Cartao>

            <Dialogo aberto={edicao !== null} titulo={edicao?.item ? "Editar movimentação" : "Registrar movimentação"} aoFechar={() => setEdicao(null)}>
                {edicao && apoio.dados && (
                    <FormularioTransacao
                        categorias={apoio.dados.categorias}
                        inicial={edicao.item}
                        aoCancelar={() => setEdicao(null)}
                        aoSalvar={() => {
                            setEdicao(null);
                            avisar("Movimentação salva.");
                            lista.recarregar();
                        }}
                    />
                )}
            </Dialogo>

            <Dialogo aberto={exclusao !== null} titulo="Excluir movimentação?" aoFechar={() => setExclusao(null)}>
                {exclusao && (
                    <>
                        <p><strong>{exclusao.descricao}</strong>, {formatarMoeda(exclusao.valor)}, de {formatarData(exclusao.data)}. Essa ação não pode ser desfeita.</p>
                        {erroExclusao && <Alerta tom="erro" titulo="Nada foi excluído">{erroExclusao}</Alerta>}
                        <div className="acoes-dialogo">
                            <Botao variante="secundario" onClick={() => setExclusao(null)}>Manter</Botao>
                            <Botao variante="perigo" icone={Trash2} carregando={excluindo} onClick={() => void excluir()}>Excluir</Botao>
                        </div>
                    </>
                )}
            </Dialogo>
        </>
    );
}
