import { BriefcaseBusiness, CalendarClock, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError, api } from "../../api/client";
import type { TipoRenda } from "../../api/types";
import { Alerta, Botao, BotaoIcone, CampoMoeda, CampoSelecao, CampoTexto, Cartao, Dialogo, EstadoCarregando, EstadoErro, EstadoVazio, formatarData, formatarMoeda, Indicador, paraDecimal, Selo, useAviso } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { ROTULO_TIPO_RENDA } from "../lib/rotulos";
import { useConsulta } from "../lib/useConsulta";

const LEI_ESTAGIO = "https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2008/lei/l11788.htm";
const CLT = "https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452.htm";

const GUIAS: { tipo: TipoRenda; resumo: string; pontos: string[]; atencao: string; fonte?: { rotulo: string; url: string } }[] = [
    {
        tipo: "bolsa_academica",
        resumo: "Iniciação científica, monitoria e extensão.",
        pontos: ["Valor, duração e pagamento seguem o edital ou o termo da bolsa.", "Bolsa não é salário: confira no edital quais direitos e regras se aplicam."],
        atencao: "Veja a data de término e se a bolsa pode ser acumulada com estágio ou outra renda.",
    },
    {
        tipo: "estagio",
        resumo: "Regido pela Lei do Estágio, sem vínculo de emprego.",
        pontos: ["No estágio não obrigatório, bolsa e auxílio-transporte são obrigatórios.", "No estágio obrigatório, a bolsa é opcional.", "Com um ano ou mais de estágio, há 30 dias de recesso, remunerado quando há bolsa.", "Na mesma empresa, a duração é de até 2 anos, salvo para pessoa com deficiência."],
        atencao: "Ao chegar o estágio obrigatório, sua renda pode mudar. Planeje esse período com antecedência.",
        fonte: { rotulo: "Lei nº 11.788/2008", url: LEI_ESTAGIO },
    },
    {
        tipo: "clt",
        resumo: "Emprego com carteira assinada.",
        pontos: ["INSS e, quando devido, Imposto de Renda são descontados na folha.", "Há direito a 13º salário, férias com adicional de um terço e depósitos de FGTS."],
        atencao: "Monte o orçamento com o valor líquido, que é o que cai na sua conta.",
        fonte: { rotulo: "Consolidação das Leis do Trabalho", url: CLT },
    },
    {
        tipo: "pj",
        resumo: "Prestação de serviços por contrato, com nota fiscal.",
        pontos: ["Tributos e contribuição previdenciária ficam sob sua responsabilidade.", "13º, férias e FGTS não vêm automaticamente: valem as condições do contrato."],
        atencao: "Separe os tributos antes de considerar o valor como renda disponível.",
    },
];

function FormularioRenda({ aoSalvar, aoCancelar }: { aoSalvar: () => void; aoCancelar: () => void }) {
    const [nome, setNome] = useState("");
    const [tipo, setTipo] = useState<TipoRenda>("estagio");
    const [valor, setValor] = useState("");
    const [termino, setTermino] = useState("");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraDecimal(valor);
        const novos: Record<string, string> = {};
        if (!nome.trim()) novos.nome = "Dê um nome para esta renda.";
        if (!decimal || Number(decimal) <= 0) novos.valor = "Informe um valor maior que zero, como 700,00.";
        setErros(novos);
        if (Object.keys(novos).length > 0 || !decimal) return;
        setSalvando(true);
        setErroGeral(null);
        try {
            await api.criarFonteRenda({ nome, tipo, valorMensal: decimal, terminoPrevisto: termino || null });
            aoSalvar();
        } catch (erro) {
            if (erro instanceof ApiError && erro.campo) setErros({ [erro.campo]: erro.message });
            else setErroGeral(erro instanceof Error ? erro.message : "Não foi possível salvar.");
            setSalvando(false);
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <CampoTexto rotulo="Nome da renda" value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} placeholder="Ex.: Monitoria de Cálculo 2" />
            <CampoSelecao rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoRenda)}>
                {Object.entries(ROTULO_TIPO_RENDA).map(([chave, rotulo]) => <option key={chave} value={chave}>{rotulo}</option>)}
            </CampoSelecao>
            <div className="grade-2">
                <CampoMoeda rotulo="Valor líquido por mês" value={valor} onChange={(e) => setValor(e.target.value)} erro={erros.valor} />
                <CampoTexto rotulo="Término previsto (opcional)" type="date" value={termino} onChange={(e) => setTermino(e.target.value)} />
            </div>
            {erroGeral && <Alerta tom="erro" titulo="Nada foi salvo">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>
                <Botao type="submit" carregando={salvando}>Salvar</Botao>
            </div>
        </form>
    );
}

export function Renda() {
    const avisar = useAviso();
    const [adicionando, setAdicionando] = useState(false);
    const [erroRemocao, setErroRemocao] = useState<string | null>(null);
    const consulta = useConsulta(() => api.obterRenda(), []);

    const remover = async (id: string, nome: string) => {
        setErroRemocao(null);
        try {
            await api.removerFonteRenda(id);
            avisar(`${nome} removida.`);
            consulta.recarregar();
        } catch (erro) {
            setErroRemocao(erro instanceof Error ? erro.message : "Não foi possível remover.");
        }
    };

    const renda = consulta.dados;

    return (
        <>
            <CabecalhoPagina titulo="Minha renda" descricao="Entenda o que entra, por quanto tempo e o que observar em cada tipo." acao={<Botao icone={Plus} onClick={() => setAdicionando(true)}>Adicionar renda</Botao>} />

            <Cartao>
                {consulta.carregando && !renda && <EstadoCarregando rotulo="Carregando sua renda" />}
                {consulta.erro && <EstadoErro mensagem={consulta.erro} aoTentar={consulta.recarregar} />}
                {renda && !consulta.erro && renda.fontes.length === 0 && (
                    <EstadoVazio icone={BriefcaseBusiness} titulo="Nenhuma renda cadastrada" acao={<Botao icone={Plus} onClick={() => setAdicionando(true)}>Adicionar renda</Botao>}>
                        Cadastre sua bolsa, estágio ou salário para enxergar o mês com clareza.
                    </EstadoVazio>
                )}
                {renda && !consulta.erro && renda.fontes.length > 0 && (
                    <div className="pilha">
                        <div className="totais">
                            <Indicador rotulo="Total por mês" valor={formatarMoeda(renda.totalMensal)} />
                            <Indicador rotulo="Com data para acabar" valor={formatarMoeda(renda.totalComPrazo)} apoio={renda.proximoTermino ? `Primeiro término: ${formatarData(renda.proximoTermino)}` : undefined} />
                        </div>
                        {renda.proximoTermino && (
                            <Alerta tom="atencao" titulo="Há renda com data para acabar">
                                O primeiro término previsto é em {formatarData(renda.proximoTermino)}. Vale considerar essa data no plano da reserva.
                            </Alerta>
                        )}
                        {erroRemocao && <Alerta tom="erro" titulo="Nada foi removido">{erroRemocao}</Alerta>}
                        <ul className="lista">
                            {renda.fontes.map((fonte) => (
                                <li key={fonte.id} className="linha">
                                    <span className="linha__icone linha__icone--receita"><BriefcaseBusiness size={18} aria-hidden /></span>
                                    <span className="linha__texto">
                                        <strong>{fonte.nome}</strong>
                                        <small><Selo tom="marca">{ROTULO_TIPO_RENDA[fonte.tipo]}</Selo> {fonte.terminoPrevisto ? <><CalendarClock size={13} aria-hidden /> até {formatarData(fonte.terminoPrevisto)}</> : "Sem término informado"}</small>
                                    </span>
                                    <span className="ds-numero linha__valor">{formatarMoeda(fonte.valorMensal)}</span>
                                    <span className="linha__acoes"><BotaoIcone icone={Trash2} rotulo={`Remover ${fonte.nome}`} onClick={() => void remover(fonte.id, fonte.nome)} /></span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </Cartao>

            <h2 className="titulo-secao">Entenda cada tipo de renda</h2>
            <div className="guias">
                {GUIAS.map((guia) => (
                    <details key={guia.tipo} className="guia">
                        <summary><strong>{ROTULO_TIPO_RENDA[guia.tipo]}</strong><span>{guia.resumo}</span></summary>
                        <ul>{guia.pontos.map((ponto) => <li key={ponto}>{ponto}</li>)}</ul>
                        <p className="guia__atencao"><strong>No seu orçamento:</strong> {guia.atencao}</p>
                        {guia.fonte && <a className="ds-pequeno" href={guia.fonte.url} target="_blank" rel="noreferrer">{guia.fonte.rotulo} <ExternalLink size={12} aria-hidden /><span className="ds-sr"> (abre em nova aba)</span></a>}
                    </details>
                ))}
            </div>
            <p className="ds-suave ds-pequeno nota">Conteúdo educativo e geral. Confirme as regras no seu contrato, edital ou termo de compromisso.</p>

            <Dialogo aberto={adicionando} titulo="Adicionar renda" aoFechar={() => setAdicionando(false)}>
                {adicionando && (
                    <FormularioRenda
                        aoCancelar={() => setAdicionando(false)}
                        aoSalvar={() => {
                            setAdicionando(false);
                            avisar("Renda adicionada.");
                            consulta.recarregar();
                        }}
                    />
                )}
            </Dialogo>
        </>
    );
}
