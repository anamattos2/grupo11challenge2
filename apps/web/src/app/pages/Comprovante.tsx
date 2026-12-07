import { ArrowLeft, Check, CheckCircle2, ImageUp, ScanLine } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError, api } from "../../api/client";
import { categoriasDoComprovante, comprovantesIntegrados, confirmarComprovante, ErroComprovante, revisarComprovante, type DespesaConfirmada } from "../../api/comprovantes";
import { modoServidor } from "../../api/servidor";
import type { Categoria, PreviaComprovante } from "../../api/types";
import { Alerta, Botao, CampoMoeda, CampoSelecao, CampoTexto, Cartao, classesBotao, EstadoCarregando, EstadoErro, formatarData, formatarMoeda, Marcador, paraCampoMoeda, paraDecimal, Selo } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { useConsulta } from "../lib/useConsulta";

const ETAPAS = ["Enviar imagem", "Revisar dados", "Concluído"];
const EXEMPLO = "/exemplos/comprovante-sintetico.svg";

function Revisao({ previa, imagem, categorias, aoConfirmar, aoCancelar }: { previa: PreviaComprovante; imagem: string; categorias: Categoria[]; aoConfirmar: (transacao: DespesaConfirmada) => void; aoCancelar: () => void }) {
    const [valor, setValor] = useState(previa.valor.valor ? paraCampoMoeda(previa.valor.valor) : "");
    const [data, setData] = useState(previa.data.valor ?? "");
    const [estabelecimento, setEstabelecimento] = useState(previa.estabelecimento.valor ?? "");
    const [categoriaId, setCategoriaId] = useState(previa.categoriaSugeridaId);
    const [essencial, setEssencial] = useState(false);
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);
    const emAndamento = useRef(false);
    const [duplicacao, setDuplicacao] = useState(previa.duplicacaoProvavel ?? false);
    const [aceitarDuplicacao, setAceitarDuplicacao] = useState(false);

    const confirmar = async (evento: FormEvent) => {
        evento.preventDefault();
        if (emAndamento.current || (duplicacao && !aceitarDuplicacao)) return;
        const decimal = paraDecimal(valor);
        const novos: Record<string, string> = {};
        if (!decimal || Number(decimal) <= 0) novos.valor = "Escolha ou digite o valor pago.";
        if (!data) novos.data = "Informe a data da compra.";
        if (!estabelecimento.trim()) novos.estabelecimento = "Informe o estabelecimento.";
        if (!categoriaId) novos.categoria = "Escolha uma categoria de despesa.";
        setErros(novos);
        if (Object.keys(novos).length > 0 || !decimal) return;
        emAndamento.current = true;
        setSalvando(true);
        setErroGeral(null);
        try {
            const dados = { valor: decimal, data, estabelecimento: estabelecimento.trim(), categoriaId, essencial };
            const despesa = comprovantesIntegrados
                ? await confirmarComprovante(previa.id, dados, aceitarDuplicacao)
                : await api.confirmarPrevia(previa.id, previa.chaveIdempotencia, dados);
            aoConfirmar(despesa);
        } catch (erro) {
            if (erro instanceof ErroComprovante && erro.codigo === "duplicacao_provavel") {
                setDuplicacao(true);
                setAceitarDuplicacao(false);
            } else {
                setErroGeral(erro instanceof ApiError || erro instanceof ErroComprovante ? erro.message : "Não foi possível confirmar.");
            }
        } finally {
            setSalvando(false);
            emAndamento.current = false;
        }
    };

    return (
        <div className="revisao">
            <figure className="revisao__imagem"><img src={imagem} alt="Comprovante enviado para revisão" /></figure>
            <form className="ds-cartao pilha" onSubmit={confirmar} noValidate>
                <Alerta tom="info" titulo="Nada foi salvo ainda">Confira os campos. A despesa só é registrada quando você confirmar.</Alerta>
                {previa.aviso && <Alerta tom="atencao" titulo="Preenchimento manual">{previa.aviso}</Alerta>}
                {duplicacao && (
                    <Alerta tom="atencao" titulo="Possível duplicação">
                        A mesma imagem já foi usada em outra despesa.
                        <Marcador rotulo="É uma despesa diferente" checked={aceitarDuplicacao} onChange={(e) => setAceitarDuplicacao(e.target.checked)} />
                    </Alerta>
                )}
                <fieldset className="ds-campo">
                    <legend className="ds-campo__rotulo">Valor pago <Selo tom="atencao">Confirme</Selo></legend>
                    <span className="ds-campo__dica">{previa.valor.observacao}</span>
                    <div className="opcoes-valor">
                        {previa.valor.opcoes?.map((opcao) => (
                            <label key={opcao.valor} className="ds-marcar">
                                <input type="radio" name="valor-opcao" checked={paraDecimal(valor) === opcao.valor} onChange={() => setValor(paraCampoMoeda(opcao.valor))} />
                                {opcao.rotulo}
                            </label>
                        ))}
                    </div>
                </fieldset>
                <CampoMoeda rotulo="Valor da despesa" value={valor} onChange={(e) => setValor(e.target.value)} erro={erros.valor} />
                <CampoTexto rotulo="Data da compra" type="date" value={data} onChange={(e) => setData(e.target.value)} erro={erros.data} dica={previa.data.observacao} />
                <CampoTexto rotulo="Estabelecimento" value={estabelecimento} onChange={(e) => setEstabelecimento(e.target.value)} erro={erros.estabelecimento} />
                <CampoSelecao rotulo="Categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} erro={erros.categoria}>
                    <option value="">Escolha uma categoria</option>
                    {categorias.filter((item) => item.tipo === "despesa").map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                </CampoSelecao>
                {!comprovantesIntegrados && <Marcador rotulo="É uma despesa essencial" checked={essencial} onChange={(e) => setEssencial(e.target.checked)} />}
                {erroGeral && <Alerta tom="erro" titulo="A despesa não foi registrada">{erroGeral}</Alerta>}
                <div className="acoes-dialogo">
                    <Botao variante="secundario" onClick={aoCancelar} disabled={salvando}>Cancelar</Botao>
                    <Botao type="submit" icone={Check} carregando={salvando} disabled={duplicacao && !aceitarDuplicacao}>Confirmar despesa</Botao>
                </div>
            </form>
        </div>
    );
}

export function Comprovante() {
    const [previa, setPrevia] = useState<PreviaComprovante | null>(null);
    const [imagem, setImagem] = useState<string | null>(null);
    const [confirmada, setConfirmada] = useState<DespesaConfirmada | null>(null);
    const [lendo, setLendo] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const categorias = useConsulta(() => comprovantesIntegrados ? categoriasDoComprovante() : api.listarCategorias(), []);

    useEffect(() => () => {
        if (imagem?.startsWith("blob:")) URL.revokeObjectURL(imagem);
    }, [imagem]);

    const ler = async (arquivo: { type: string; size: number }, url: string) => {
        setErro(null);
        setLendo(true);
        try {
            const resultado = comprovantesIntegrados && arquivo instanceof File
                ? await revisarComprovante(arquivo)
                : await api.extrairComprovante(arquivo);
            setImagem(url);
            setPrevia(resultado);
        } catch (falha) {
            if (url.startsWith("blob:")) URL.revokeObjectURL(url);
            setErro(falha instanceof ApiError || falha instanceof ErroComprovante ? falha.message : "Não foi possível ler a imagem.");
        } finally {
            setLendo(false);
        }
    };

    const escolherArquivo = (evento: ChangeEvent<HTMLInputElement>) => {
        const arquivo = evento.target.files?.[0];
        evento.target.value = "";
        if (arquivo) void ler(arquivo, URL.createObjectURL(arquivo));
    };

    const recomecar = () => {
        setPrevia(null);
        setImagem(null);
        setConfirmada(null);
        setErro(null);
    };

    const etapa = confirmada ? 2 : previa ? 1 : 0;

    return (
        <>
            <CabecalhoPagina titulo="Ler comprovante" descricao="Envie uma foto e revise os dados antes de registrar." acao={<Link className={classesBotao("fantasma")} to="/movimentacoes"><ArrowLeft size={18} aria-hidden />Movimentações</Link>} />
            <ol className="passos" aria-label="Etapas da leitura">
                {ETAPAS.map((rotulo, indice) => (
                    <li key={rotulo} className={indice === etapa ? "atual" : indice < etapa ? "feito" : ""} aria-current={indice === etapa ? "step" : undefined}>
                        <span aria-hidden>{indice < etapa ? <Check size={14} /> : indice + 1}</span>
                        {rotulo}
                    </li>
                ))}
            </ol>

            {categorias.erro && <div className="ds-cartao"><EstadoErro mensagem={categorias.erro} aoTentar={categorias.recarregar} /></div>}
            {categorias.carregando && !categorias.dados && <div className="ds-cartao"><EstadoCarregando rotulo="Preparando a leitura" /></div>}

            {categorias.dados && !confirmada && !previa && (
                <Cartao>
                    {lendo ? (
                        <EstadoCarregando rotulo="Lendo o comprovante" linhas={5} />
                    ) : (
                        <div className="pilha">
                            <label className="zona-envio">
                                <ImageUp size={32} aria-hidden />
                                <strong>Escolher imagem do comprovante</strong>
                                <span className="ds-suave ds-pequeno">JPG, PNG ou WebP, com até 5 MB</span>
                                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={escolherArquivo} />
                            </label>
                            {!comprovantesIntegrados && <Botao variante="secundario" icone={ScanLine} onClick={() => void ler({ type: "image/svg+xml", size: 1000 }, EXEMPLO)}>Usar comprovante de exemplo</Botao>}
                            {erro && <Alerta tom="erro" titulo="Imagem não aceita">{erro}</Alerta>}
                        </div>
                    )}
                </Cartao>
            )}

            {categorias.dados && previa && imagem && !confirmada && <Revisao previa={previa} imagem={imagem} categorias={categorias.dados} aoConfirmar={setConfirmada} aoCancelar={recomecar} />}

            {confirmada && (
                <Cartao>
                    <div className="ds-estado">
                        <span className="ds-estado__icone"><CheckCircle2 size={24} aria-hidden /></span>
                        <h2>Despesa registrada</h2>
                        <p>{confirmada.descricao}, {formatarMoeda(confirmada.valor)}, em {formatarData(confirmada.data)}.</p>
                        <div className="acoes-dialogo">
                            <Botao variante="secundario" onClick={recomecar}>Ler outro</Botao>
                            {(!comprovantesIntegrados || modoServidor) && <Link className={classesBotao("primario")} to="/movimentacoes">Ver movimentações</Link>}
                        </div>
                    </div>
                </Cartao>
            )}
        </>
    );
}
