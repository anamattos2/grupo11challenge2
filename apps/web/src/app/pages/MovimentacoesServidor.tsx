import { ArrowDownLeft, ArrowUpRight, Camera, Pencil, Plus, ReceiptText, Tags, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { comprovantesIntegrados } from "../../api/comprovantes";
import { contaApi, type Conta } from "../../api/conta";
import { ErroServidor } from "../../api/servidor";
import { anosDisponiveis, DATA_MINIMA, hojeEmSaoPaulo, ITENS_POR_PAGINA, mesDe, mesesDoAno, transacoesApi, trocarAno, type ListaTransacoesServidor, type CategoriaServidor, type DadosCategoria, type DadosTransacao, type TipoLancamento, type TransacaoServidor } from "../../api/transacoes";
import { Alerta, Botao, BotaoIcone, CampoMoeda, CampoSelecao, CampoTexto, Cartao, classesBotao, Dialogo, EstadoCarregando, EstadoErro, EstadoVazio, formatarData, formatarMoeda, Indicador, Marcador, paraCampoMoeda, paraDecimal, Segmentos, Selo, useAviso } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { useVigiarSessao } from "../lib/sessao";
import { useConsulta } from "../lib/useConsulta";

type FiltroTipo = "todos" | TipoLancamento;

const OPCOES_TIPO = [{ valor: "despesa" as const, rotulo: "Despesa" }, { valor: "receita" as const, rotulo: "Receita" }];

/**
 * Separa os erros do servidor: campos conhecidos vão para os campos; erros que
 * cruzam campos (loc sem campo, como data no futuro) viram mensagem geral.
 */
function separarErros(erro: unknown, conhecidos: string[]): { campos: Record<string, string>; geral: string | null } {
    if (!(erro instanceof ErroServidor)) return { campos: {}, geral: erro instanceof Error ? erro.message : "Não foi possível salvar agora." };
    const campos: Record<string, string> = {};
    const outros: string[] = [];
    for (const [campo, mensagem] of Object.entries(erro.campos)) {
        if (conhecidos.includes(campo)) campos[campo] = mensagem;
        else outros.push(mensagem);
    }
    const geral = outros.length > 0 ? outros.join(" ") : Object.keys(campos).length > 0 ? null : erro.message;
    return { campos, geral };
}

function FormularioCategoria({ inicial, aoSalvar, aoCancelar }: { inicial: CategoriaServidor | null; aoSalvar: () => void; aoCancelar: () => void }) {
    const vigiar = useVigiarSessao();
    const [nome, setNome] = useState(inicial?.nome ?? "");
    const [tipo, setTipo] = useState<TipoLancamento>(inicial?.tipo ?? "despesa");
    const [essencial, setEssencial] = useState(inicial?.essencial ?? false);
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const novos: Record<string, string> = {};
        if (!nome.trim()) novos.nome = "Dê um nome para a categoria, como Alimentação.";
        else if (nome.trim().length > 80) novos.nome = "Use no máximo 80 caracteres.";
        setErros(novos);
        setErroGeral(null);
        if (Object.keys(novos).length > 0) return;
        const dados: DadosCategoria = { nome, tipo, essencial };
        setSalvando(true);
        try {
            await vigiar(inicial ? transacoesApi.editarCategoria(inicial.id, dados) : transacoesApi.criarCategoria(dados));
            aoSalvar();
        } catch (erro) {
            setSalvando(false);
            if (erro instanceof ErroServidor && erro.status === 409) {
                // 409 é nome repetido no mesmo tipo, ou troca de tipo com transações vinculadas.
                if (inicial && inicial.tipo !== tipo) setErroGeral(erro.message);
                else setErros({ nome: erro.message });
                return;
            }
            const separados = separarErros(erro, ["nome", "tipo", "essencial"]);
            setErros(separados.campos);
            setErroGeral(separados.geral);
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <Segmentos legenda="Tipo" valor={tipo} aoMudar={setTipo} opcoes={OPCOES_TIPO} />
            <CampoTexto rotulo="Nome da categoria" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} />
            {tipo === "despesa" && (
                <Marcador rotulo="É uma despesa essencial (moradia, alimentação, transporte, saúde)" checked={essencial} onChange={(e) => setEssencial(e.target.checked)} />
            )}
            {erroGeral && <Alerta tom="erro" titulo="Nada foi salvo">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                <Botao variante="secundario" onClick={aoCancelar}>Voltar</Botao>
                <Botao type="submit" carregando={salvando}>Salvar categoria</Botao>
            </div>
        </form>
    );
}

function GerenciarCategorias({ categorias, aoMudar }: { categorias: CategoriaServidor[]; aoMudar: () => void }) {
    const vigiar = useVigiarSessao();
    const avisar = useAviso();
    const [edicao, setEdicao] = useState<{ categoria: CategoriaServidor | null } | null>(categorias.length === 0 ? { categoria: null } : null);
    const [excluindo, setExcluindo] = useState<number | null>(null);
    const [erro, setErro] = useState<string | null>(null);

    if (edicao) {
        return (
            <FormularioCategoria
                inicial={edicao.categoria}
                aoCancelar={() => setEdicao(null)}
                aoSalvar={() => {
                    avisar(edicao.categoria ? "Categoria atualizada." : "Categoria criada.");
                    setEdicao(null);
                    aoMudar();
                }}
            />
        );
    }

    const excluir = async (categoria: CategoriaServidor) => {
        setExcluindo(categoria.id);
        setErro(null);
        try {
            await vigiar(transacoesApi.excluirCategoria(categoria.id));
            avisar("Categoria excluída.");
            aoMudar();
        } catch (falha) {
            setErro(falha instanceof Error ? `${categoria.nome}: ${falha.message}` : "Não foi possível excluir.");
        } finally {
            setExcluindo(null);
        }
    };

    return (
        <div className="pilha">
            {erro && <Alerta tom="erro" titulo="A categoria não foi excluída">{erro}</Alerta>}
            {(["despesa", "receita"] as const).map((tipo) => {
                const doTipo = categorias.filter((item) => item.tipo === tipo);
                return (
                    <section key={tipo} className="pilha-compacta">
                        <h3>{tipo === "despesa" ? "Despesas" : "Receitas"}</h3>
                        {doTipo.length === 0 ? <p className="ds-suave">Nenhuma categoria de {tipo}.</p> : (
                            <ul className="lista">
                                {doTipo.map((categoria) => (
                                    <li key={categoria.id} className="linha">
                                        <span className="linha__icone"><Tags size={18} aria-hidden /></span>
                                        <span className="linha__texto">
                                            <strong>{categoria.nome}</strong>
                                            {categoria.essencial && <small><Selo tom="marca">Essencial</Selo></small>}
                                        </span>
                                        <span />
                                        <span className="linha__acoes">
                                            <BotaoIcone icone={Pencil} rotulo={`Editar ${categoria.nome}`} onClick={() => setEdicao({ categoria })} />
                                            <BotaoIcone icone={Trash2} rotulo={`Excluir ${categoria.nome}`} onClick={() => void excluir(categoria)} disabled={excluindo !== null} />
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                );
            })}
            <p className="ds-suave ds-pequeno">Uma categoria com movimentações vinculadas não pode ser excluída nem mudar de tipo.</p>
            <div className="acoes-dialogo">
                <Botao icone={Plus} onClick={() => setEdicao({ categoria: null })}>Nova categoria</Botao>
            </div>
        </div>
    );
}

function FormularioTransacao({ categorias, contas, inicial, aoSalvar, aoCancelar, aoCriarCategoria }: {
    categorias: CategoriaServidor[];
    contas: Conta[];
    inicial: TransacaoServidor | null;
    aoSalvar: (salva: TransacaoServidor) => void;
    aoCancelar: () => void;
    aoCriarCategoria: () => void;
}) {
    const vigiar = useVigiarSessao();
    const hoje = hojeEmSaoPaulo();
    const [tipo, setTipo] = useState<TipoLancamento>(inicial?.tipo ?? "despesa");
    const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
    const [valor, setValor] = useState(inicial ? paraCampoMoeda(inicial.valor) : "");
    const [data, setData] = useState(inicial?.data ?? hoje);
    const doTipo = useMemo(() => categorias.filter((item) => item.tipo === tipo), [categorias, tipo]);
    const [categoriaId, setCategoriaId] = useState(String(inicial?.categoria_id ?? doTipo[0]?.id ?? ""));
    const [contaId, setContaId] = useState(inicial?.conta_id ? String(inicial.conta_id) : "");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const mudarTipo = (novo: TipoLancamento) => {
        setTipo(novo);
        setCategoriaId(String(categorias.find((item) => item.tipo === novo)?.id ?? ""));
    };

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraDecimal(valor);
        const novos: Record<string, string> = {};
        if (!decimal || Number(decimal) <= 0) novos.valor = "Informe um valor maior que zero, como 45,90.";
        else if (decimal.split(".")[0].length > 12) novos.valor = "O valor passou do limite de 12 dígitos.";
        if (!data) novos.data = "Informe a data.";
        else if (data > hoje) novos.data = "A data não pode estar no futuro.";
        else if (data < DATA_MINIMA) novos.data = `Use uma data a partir de ${formatarData(DATA_MINIMA)}.`;
        if (!categoriaId) novos.categoria_id = `Crie uma categoria de ${tipo} antes de registrar.`;
        if (descricao.trim().length > 200) novos.descricao = "Use no máximo 200 caracteres.";
        setErros(novos);
        setErroGeral(null);
        if (Object.keys(novos).length > 0 || !decimal) return;

        const dados: DadosTransacao = { tipo, valor: decimal, data, categoria_id: Number(categoriaId), conta_id: contaId ? Number(contaId) : null, descricao };
        setSalvando(true);
        try {
            aoSalvar(await vigiar(inicial ? transacoesApi.editarTransacao(inicial.id, dados) : transacoesApi.criarTransacao(dados)));
        } catch (erro) {
            setSalvando(false);
            const separados = separarErros(erro, ["tipo", "valor", "data", "categoria_id", "conta_id", "descricao"]);
            setErros(separados.campos);
            setErroGeral(separados.geral);
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <Segmentos legenda="Tipo" valor={tipo} aoMudar={mudarTipo} opcoes={OPCOES_TIPO} />
            <div className="grade-2">
                <CampoMoeda rotulo="Valor" value={valor} onChange={(e) => setValor(e.target.value)} erro={erros.valor} />
                <CampoTexto rotulo="Data" type="date" min={DATA_MINIMA} max={hoje} value={data} onChange={(e) => setData(e.target.value)} erro={erros.data} />
            </div>
            {doTipo.length === 0 ? (
                <Alerta tom="atencao" titulo={`Nenhuma categoria de ${tipo}`} acao={<Botao variante="secundario" icone={Tags} onClick={aoCriarCategoria}>Criar categoria</Botao>}>
                    Toda movimentação precisa de uma categoria.
                </Alerta>
            ) : (
                <CampoSelecao rotulo="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} erro={erros.categoria_id}>
                    {doTipo.map((item) => <option key={item.id} value={item.id}>{item.nome}{item.essencial ? " (essencial)" : ""}</option>)}
                </CampoSelecao>
            )}
            <CampoSelecao rotulo="Conta (opcional)" value={contaId} onChange={(e) => setContaId(e.target.value)} erro={erros.conta_id} dica="Registrar aqui não altera o saldo declarado da conta.">
                <option value="">Nenhuma</option>
                {contas.map((conta) => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
            </CampoSelecao>
            <CampoTexto rotulo="Descrição (opcional)" maxLength={200} value={descricao} onChange={(e) => setDescricao(e.target.value)} erro={erros.descricao} />
            {erroGeral && <Alerta tom="erro" titulo="Nada foi salvo">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>
                <Botao type="submit" carregando={salvando} disabled={doTipo.length === 0}>Salvar</Botao>
            </div>
        </form>
    );
}

export function MovimentacoesServidor() {
    const avisar = useAviso();
    const vigiar = useVigiarSessao();
    const [parametros, setParametros] = useSearchParams();
    const hoje = useMemo(() => hojeEmSaoPaulo(), []);
    const anos = useMemo(() => anosDisponiveis(hoje), [hoje]);
    const [mesId, setMesId] = useState(hoje.slice(0, 7));
    const [categoriaId, setCategoriaId] = useState("");
    const [tipo, setTipo] = useState<FiltroTipo>("todos");
    // Páginas extras valem só para a primeira página de onde partiram: um
    // filtro novo ou um recarregamento produz outra e volta ao início.
    const [ampliada, setAmpliada] = useState<{ de: ListaTransacoesServidor; lista: ListaTransacoesServidor } | null>(null);
    const [carregandoMais, setCarregandoMais] = useState(false);
    const [erroMais, setErroMais] = useState<string | null>(null);
    const [edicao, setEdicao] = useState<{ item: TransacaoServidor | null } | null>(null);
    const [gerenciando, setGerenciando] = useState(false);
    const [exclusao, setExclusao] = useState<TransacaoServidor | null>(null);
    const [excluindo, setExcluindo] = useState(false);
    const [erroExclusao, setErroExclusao] = useState<string | null>(null);

    const mes = mesDe(mesId);
    const ano = Number(mesId.slice(0, 4));
    const meses = useMemo(() => mesesDoAno(ano, hoje), [ano, hoje]);
    const filtro = {
        data_inicio: mes.inicio,
        data_fim: mes.fim,
        categoria_id: categoriaId ? Number(categoriaId) : undefined,
        tipo: tipo === "todos" ? undefined : tipo,
    };
    const apoio = useConsulta(async () => {
        const [categorias, contas] = await vigiar(Promise.all([transacoesApi.listarCategorias(), contaApi.listarContas()]));
        return { categorias, contas };
    }, []);
    const lista = useConsulta(
        () => vigiar(transacoesApi.listarTransacoes({ ...filtro, limite: ITENS_POR_PAGINA })),
        [mes.inicio, mes.fim, categoriaId, tipo],
    );
    const primeira = lista.dados;
    const dados = ampliada && ampliada.de === primeira ? ampliada.lista : primeira;

    useEffect(() => setErroMais(null), [primeira]);

    const mostrarMais = async () => {
        if (!primeira || !dados) return;
        setCarregandoMais(true);
        setErroMais(null);
        try {
            const proxima = await vigiar(transacoesApi.mostrarMais(filtro, dados));
            setAmpliada({ de: primeira, lista: proxima });
        } catch (erro) {
            setErroMais(erro instanceof Error ? erro.message : "Não foi possível carregar mais.");
        } finally {
            setCarregandoMais(false);
        }
    };

    useEffect(() => {
        if (parametros.get("novo") === "1" && apoio.dados) {
            setEdicao({ item: null });
            setParametros({}, { replace: true });
        }
    }, [parametros, apoio.dados, setParametros]);

    const categoriaPorId = useMemo(() => new Map(apoio.dados?.categorias.map((item) => [item.id, item]) ?? []), [apoio.dados]);
    const contaPorId = useMemo(() => new Map(apoio.dados?.contas.map((item) => [item.id, item]) ?? []), [apoio.dados]);
    const temFiltro = Boolean(categoriaId) || tipo !== "todos";
    const semCategorias = apoio.dados !== null && apoio.dados.categorias.length === 0;

    const registrar = () => (semCategorias ? setGerenciando(true) : setEdicao({ item: null }));

    const excluir = async () => {
        if (!exclusao) return;
        setExcluindo(true);
        setErroExclusao(null);
        try {
            await vigiar(transacoesApi.excluirTransacao(exclusao.id));
            setExclusao(null);
            avisar("Movimentação excluída.");
            lista.recarregar();
        } catch (erro) {
            // A linha continua na lista: nada foi excluído.
            setErroExclusao(erro instanceof Error ? erro.message : "Não foi possível excluir.");
        } finally {
            setExcluindo(false);
        }
    };

    return (
        <>
            <CabecalhoPagina
                titulo="Movimentações"
                descricao="Receitas e despesas que você registra. Nada é importado de bancos."
                acao={
                    <>
                        {comprovantesIntegrados && <Link className={classesBotao("secundario")} to="/comprovante"><Camera size={18} aria-hidden />Ler comprovante</Link>}
                        <Botao variante="secundario" icone={Tags} onClick={() => setGerenciando(true)} disabled={!apoio.dados}>Categorias</Botao>
                        <Botao icone={Plus} onClick={registrar} disabled={!apoio.dados}>Registrar</Botao>
                    </>
                }
            />

            {apoio.erro && <EstadoErro mensagem={apoio.erro} aoTentar={apoio.recarregar} />}
            {semCategorias && (
                <Alerta tom="info" titulo="Comece criando suas categorias" acao={<Botao variante="secundario" icone={Tags} onClick={() => setGerenciando(true)}>Criar categorias</Botao>}>
                    Toda receita ou despesa fica em uma categoria, como Alimentação ou Bolsa. Marque como essenciais as despesas que você não pode cortar.
                </Alerta>
            )}

            <div className="filtros">
                <div className="filtros__periodo">
                    <CampoSelecao rotulo="Mês" value={mesId} onChange={(e) => setMesId(e.target.value)}>
                        {meses.map((item) => <option key={item.id} value={item.id}>{item.rotulo.split(" de ")[0]}</option>)}
                    </CampoSelecao>
                    <CampoSelecao rotulo="Ano" value={String(ano)} onChange={(e) => setMesId(trocarAno(mesId, Number(e.target.value), hoje))}>
                        {anos.map((item) => <option key={item} value={item}>{item}</option>)}
                    </CampoSelecao>
                </div>
                <CampoSelecao rotulo="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                    <option value="">Todas</option>
                    {apoio.dados?.categorias.map((item) => <option key={item.id} value={item.id}>{item.nome} ({item.tipo})</option>)}
                </CampoSelecao>
                <Segmentos legenda="Tipo" valor={tipo} aoMudar={setTipo} opcoes={[{ valor: "todos", rotulo: "Todos" }, { valor: "receita", rotulo: "Receitas" }, { valor: "despesa", rotulo: "Despesas" }]} />
            </div>

            <Cartao>
                {lista.carregando && !dados && <EstadoCarregando rotulo="Carregando movimentações" linhas={6} />}
                {lista.erro && <EstadoErro mensagem={lista.erro} aoTentar={lista.recarregar} />}
                {dados && !lista.erro && (
                    <>
                        <div className="totais" aria-live="polite">
                            <Indicador rotulo="Receitas" valor={`+ ${formatarMoeda(dados.totais.receitas)}`} />
                            <Indicador rotulo="Despesas" valor={`− ${formatarMoeda(dados.totais.despesas)}`} />
                            <Indicador rotulo="Resultado" valor={formatarMoeda(dados.totais.resultado)} />
                            <span className="ds-suave ds-pequeno totais__periodo">{mes.rotulo}, em reais</span>
                        </div>
                        {dados.itens.length === 0 ? (
                            <EstadoVazio
                                icone={ReceiptText}
                                titulo={temFiltro ? "Nada encontrado com esses filtros" : "Nenhuma movimentação neste mês"}
                                acao={temFiltro ? <Botao variante="secundario" onClick={() => { setCategoriaId(""); setTipo("todos"); }}>Limpar filtros</Botao> : <Botao icone={Plus} onClick={registrar} disabled={!apoio.dados}>Registrar a primeira</Botao>}
                            >
                                {temFiltro ? "Tente outra categoria ou tipo." : "Comece pela sua renda do mês ou por um gasto recente."}
                            </EstadoVazio>
                        ) : (
                            <>
                                <ul className="lista">
                                    {dados.itens.map((item) => {
                                        const titulo = item.descricao || item.categoria_nome;
                                        const conta = item.conta_id ? contaPorId.get(item.conta_id) : undefined;
                                        return (
                                            <li key={item.id} className="linha">
                                                <span className={`linha__icone linha__icone--${item.tipo}`}>{item.tipo === "receita" ? <ArrowDownLeft size={18} aria-hidden /> : <ArrowUpRight size={18} aria-hidden />}</span>
                                                <span className="linha__texto">
                                                    <strong>{titulo}</strong>
                                                    <small>
                                                        {formatarData(item.data)} · {item.categoria_nome}{conta && ` · ${conta.nome}`}{" "}
                                                        {categoriaPorId.get(item.categoria_id)?.essencial && <Selo tom="marca">Essencial</Selo>}
                                                    </small>
                                                </span>
                                                <span className="ds-numero linha__valor"><span className="ds-sr">{item.tipo === "receita" ? "Receita de " : "Despesa de "}</span><span aria-hidden>{item.tipo === "receita" ? "+" : "−"} </span>{formatarMoeda(item.valor)}</span>
                                                <span className="linha__acoes">
                                                    <BotaoIcone icone={Pencil} rotulo={`Editar ${titulo}`} onClick={() => setEdicao({ item })} disabled={!apoio.dados} />
                                                    <BotaoIcone icone={Trash2} rotulo={`Excluir ${titulo}`} onClick={() => { setErroExclusao(null); setExclusao(item); }} />
                                                </span>
                                            </li>
                                        );
                                    })}
                                </ul>
                                {erroMais && <Alerta tom="erro" titulo="Não foi possível carregar mais">{erroMais}</Alerta>}
                                {dados.quantidade > dados.itens.length && (
                                    <div className="acoes-dialogo">
                                        <Botao variante="secundario" carregando={carregandoMais} disabled={lista.carregando} onClick={() => void mostrarMais()}>
                                            Mostrar mais ({dados.quantidade - dados.itens.length} restantes)
                                        </Botao>
                                    </div>
                                )}
                            </>
                        )}
                    </>
                )}
            </Cartao>

            <Dialogo aberto={edicao !== null} titulo={edicao?.item ? "Editar movimentação" : "Registrar movimentação"} aoFechar={() => setEdicao(null)}>
                {edicao && apoio.dados && (
                    <FormularioTransacao
                        categorias={apoio.dados.categorias}
                        contas={apoio.dados.contas}
                        inicial={edicao.item}
                        aoCancelar={() => setEdicao(null)}
                        aoCriarCategoria={() => { setEdicao(null); setGerenciando(true); }}
                        aoSalvar={(salva) => {
                            setEdicao(null);
                            // Mostra o mês da movimentação, mesmo que seja outro.
                            const doMes = salva.data.slice(0, 7);
                            if (doMes !== mesId) {
                                setMesId(doMes);
                                avisar(`Movimentação salva em ${mesDe(doMes).rotulo}.`);
                            } else {
                                avisar("Movimentação salva.");
                                lista.recarregar();
                            }
                        }}
                    />
                )}
            </Dialogo>

            <Dialogo aberto={gerenciando} titulo="Categorias" aoFechar={() => setGerenciando(false)}>
                {gerenciando && apoio.dados && (
                    <GerenciarCategorias
                        categorias={apoio.dados.categorias}
                        aoMudar={() => {
                            apoio.recarregar();
                            lista.recarregar();
                        }}
                    />
                )}
            </Dialogo>

            <Dialogo aberto={exclusao !== null} titulo="Excluir movimentação?" aoFechar={() => setExclusao(null)}>
                {exclusao && (
                    <div className="pilha">
                        <p>{exclusao.descricao || exclusao.categoria_nome}, {formatarMoeda(exclusao.valor)} em {formatarData(exclusao.data)}. Esta ação não pode ser desfeita.</p>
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
