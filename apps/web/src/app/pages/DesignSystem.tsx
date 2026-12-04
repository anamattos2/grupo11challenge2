import { ArrowRight, Moon, Plus, Sun, Target, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Alerta, BarraOrcamento, Botao, BotaoIcone, CampoMoeda, CampoSelecao, CampoTexto, Cartao, CartaoFonte, Cota, EstadoCarregando, EstadoErro, EstadoVazio, Indicador, Logo, Marcador, Segmentos, Selo, SeloOrigem, useTema } from "../../design-system";

const CORES = [
    { grupo: "Marca", itens: [["Primária", "--cor-primaria"], ["Primária forte", "--cor-primaria-forte"], ["Primária sutil", "--cor-primaria-sutil"], ["Destaque", "--cor-destaque"]] },
    { grupo: "Superfícies e texto", itens: [["Fundo", "--cor-fundo"], ["Superfície", "--cor-superficie"], ["Borda", "--cor-borda"], ["Texto", "--cor-texto"], ["Texto suave", "--cor-texto-suave"]] },
    { grupo: "Estados", itens: [["Sucesso", "--cor-sucesso"], ["Atenção", "--cor-atencao"], ["Erro", "--cor-erro"], ["Informação", "--cor-info"]] },
    { grupo: "Gráficos", itens: [["Série 1", "--cor-grafico-1"], ["Série 2", "--cor-grafico-2"], ["Série 3", "--cor-grafico-3"], ["Neutro", "--cor-grafico-neutro"]] },
];

const ESPACOS = ["--espaco-1", "--espaco-2", "--espaco-3", "--espaco-4", "--espaco-5", "--espaco-6", "--espaco-7"];

const PRINCIPIOS = [
    ["Mostre a conta", "Todo número importante pode ser conferido: origem, período e fórmula ficam à vista."],
    ["Separe as origens", "Registros pessoais, fontes educativas e texto gerado nunca se confundem."],
    ["Diga o que falta", "Sem dado ou evidência, a interface explica o limite em vez de presumir."],
    ["Respeite o ponto de partida", "Qualquer valor é um começo. Sem culpa, sem comparação, sem promessas."],
];

const VOZ = [
    ["Faltam dados para calcular a meta.", "Você ainda não fez sua meta!"],
    ["Neste mês, 63,7% da renda foi para despesas essenciais.", "Você está gastando demais."],
    ["Esta estimativa não considera rendimentos.", "Você vai alcançar sua meta em 22 meses, garantido."],
];

function Secao({ id, titulo, descricao, children }: { id: string; titulo: string; descricao?: string; children: ReactNode }) {
    return (
        <section id={id} className="ds-doc__secao" aria-labelledby={`${id}-titulo`}>
            <h2 id={`${id}-titulo`}>{titulo}</h2>
            {descricao && <p className="ds-suave">{descricao}</p>}
            <div className="ds-doc__conteudo">{children}</div>
        </section>
    );
}

function Exemplo({ nome, children }: { nome: string; children: ReactNode }) {
    return (
        <div className="ds-doc__exemplo">
            <span className="ds-rotulo">{nome}</span>
            <div className="ds-doc__palco">{children}</div>
        </div>
    );
}

export function DesignSystem() {
    const { tema, alternar } = useTema();
    const [segmento, setSegmento] = useState("mes");

    useEffect(() => {
        document.title = "Design system · ContaComEla";
    }, []);

    return (
        <div className="ds-doc">
            <header className="ds-doc__topo">
                <Logo />
                <div className="ds-doc__topo-acoes">
                    <Link to="/">Abrir o app</Link>
                    <BotaoIcone icone={tema === "claro" ? Moon : Sun} rotulo={tema === "claro" ? "Usar tema escuro" : "Usar tema claro"} onClick={alternar} />
                </div>
            </header>
            <main className="ds-doc__corpo">
                <div className="ds-doc__abertura">
                    <span className="ds-rotulo">Design system · v0.1</span>
                    <h1>Precisão de engenharia, calma para decidir.</h1>
                    <p>As cores vêm do cofrinho da logo: roxo para confiança, rosa para aconchego e amarelo moeda para celebrar cada conquista. A régua de cotas vem do desenho técnico das engenharias da FCTE. Juntos, transformam a reserva em algo que se mede e se constrói aos poucos.</p>
                </div>

                <Secao id="principios" titulo="Princípios">
                    <div className="ds-doc__principios">
                        {PRINCIPIOS.map(([titulo, texto]) => <div key={titulo}><h3>{titulo}</h3><p className="ds-suave ds-pequeno">{texto}</p></div>)}
                    </div>
                </Secao>

                <Secao id="cores" titulo="Cores" descricao="Use sempre os tokens semânticos. Cada um muda de valor no tema escuro.">
                    {CORES.map((grupo) => (
                        <div key={grupo.grupo}>
                            <h3 className="ds-doc__subtitulo">{grupo.grupo}</h3>
                            <ul className="ds-doc__cores">
                                {grupo.itens.map(([nome, token]) => (
                                    <li key={token}><span style={{ background: `var(${token})` }} /><strong>{nome}</strong><code>{token}</code></li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </Secao>

                <Secao id="tipografia" titulo="Tipografia" descricao="Três famílias com papéis fixos, servidas pela própria aplicação.">
                    <div className="ds-doc__tipos">
                        <div><span className="ds-rotulo">Títulos · Bricolage Grotesque</span><p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "var(--texto-2xl)", fontWeight: 650 }}>Sua reserva, passo a passo</p></div>
                        <div><span className="ds-rotulo">Texto · Instrument Sans</span><p>Entenda o que entra, organize o mês e decida com informação confiável.</p></div>
                        <div><span className="ds-rotulo">Números · IBM Plex Mono</span><p className="ds-numero" style={{ fontSize: "var(--texto-2xl)" }}>R$ 6.000,00</p></div>
                    </div>
                </Secao>

                <Secao id="espaco" titulo="Espaço e forma" descricao="Escala de base 4px. Alvos de toque têm no mínimo 44px.">
                    <ul className="ds-doc__espacos">
                        {ESPACOS.map((token) => <li key={token}><span style={{ width: `var(${token})`, height: `var(${token})` }} /><code>{token}</code></li>)}
                    </ul>
                </Secao>

                <Secao id="componentes" titulo="Componentes">
                    <Exemplo nome="Botões">
                        <Botao icone={Plus}>Primário</Botao>
                        <Botao variante="secundario">Secundário</Botao>
                        <Botao variante="fantasma" icone={ArrowRight}>Fantasma</Botao>
                        <Botao variante="perigo" icone={Trash2}>Perigo</Botao>
                        <Botao carregando>Salvando</Botao>
                        <Botao disabled>Desativado</Botao>
                    </Exemplo>
                    <Exemplo nome="Campos">
                        <div className="ds-doc__campos">
                            <CampoTexto rotulo="Descrição" placeholder="Ex.: Mercado" dica="Dica curta de preenchimento." />
                            <CampoMoeda rotulo="Valor" defaultValue="45,90" />
                            <CampoMoeda rotulo="Valor com erro" defaultValue="0" erro="Informe um valor maior que zero." />
                            <CampoSelecao rotulo="Categoria"><option>Alimentação</option><option>Moradia</option></CampoSelecao>
                            <Segmentos legenda="Período" valor={segmento} aoMudar={setSegmento} opcoes={[{ valor: "mes", rotulo: "Mês" }, { valor: "ano", rotulo: "Ano" }]} />
                            <Marcador rotulo="É uma despesa essencial" defaultChecked />
                        </div>
                    </Exemplo>
                    <Exemplo nome="Selos">
                        <Selo>Neutro</Selo><Selo tom="marca">Essencial</Selo><Selo tom="sucesso">Confirmado</Selo><Selo tom="atencao">Confirme</Selo><Selo tom="erro">Recusado</Selo><Selo tom="info">Em andamento</Selo>
                    </Exemplo>
                    <Exemplo nome="Alertas">
                        <div className="ds-doc__coluna">
                            <Alerta tom="info" titulo="Valores declarados">O saldo não é conferido com o seu banco.</Alerta>
                            <Alerta tom="sucesso" titulo="Plano salvo">Sua meta foi atualizada.</Alerta>
                            <Alerta tom="atencao" titulo="Faltam dados">Informe os meses de cobertura.</Alerta>
                            <Alerta tom="erro" titulo="Nada foi salvo">Verifique sua conexão.</Alerta>
                        </div>
                    </Exemplo>
                    <Exemplo nome="Indicadores">
                        <Indicador rotulo="Entrou" valor="R$ 3.140,00" /><Indicador rotulo="Saiu" valor="R$ 2.406,30" apoio="Mês em andamento" />
                    </Exemplo>
                </Secao>

                <Secao id="financeiros" titulo="Componentes financeiros" descricao="Exibem resultados calculados pela API. A interface não refaz as regras oficiais.">
                    <Exemplo nome="Cota: progresso da reserva">
                        <div className="ds-doc__coluna">
                            <Cota saldo="600.00" meta="6000.00" progresso="10.0" mesesCobertos="0.3" marcos={[{ meses: 1, valor: "2000.00" }, { meses: 2, valor: "4000.00" }, { meses: 3, valor: "6000.00" }]} />
                        </div>
                    </Exemplo>
                    <Exemplo nome="Barra de orçamento">
                        <div className="ds-doc__coluna">
                            <BarraOrcamento legenda="Exemplo de distribuição da renda" itens={[
                                { chave: "essenciais", rotulo: "Essenciais", valor: "2000.00", percentual: "63.7", referencia: "50%" },
                                { chave: "outros", rotulo: "Outros gastos", valor: "406.30", percentual: "12.9", referencia: "30%" },
                                { chave: "reserva", rotulo: "Reserva", valor: "100.00", percentual: "3.2", referencia: "20%" },
                                { chave: "livre", rotulo: "Ainda sem destino", valor: "633.70", percentual: "20.2", referencia: null },
                            ]} />
                        </div>
                    </Exemplo>
                    <Exemplo nome="Origem e evidência">
                        <div className="ds-doc__coluna">
                            <div className="ds-doc__linha"><SeloOrigem origem="pessoal" /><SeloOrigem origem="educativa" /></div>
                            <CartaoFonte numero={1} autor="Banco Central do Brasil" titulo="Caderno de Educação Financeira, 2ª edição revisada" pagina={42} trecho="manter uma reserva financeira (a reserva de emergência) para cobrir eventualidades é um importante cuidado para você não cair no endividamento." url="https://www.bcb.gov.br/content/cidadaniafinanceira/documentos_cidadania/cuidando_do_seu_dinheiro_gestao_de_Financas_Pessoais/caderno_cidadania_financeira.pdf" />
                        </div>
                    </Exemplo>
                </Secao>

                <Secao id="estados" titulo="Estados de tela" descricao="Toda tela que busca dados trata estes três estados.">
                    <div className="ds-doc__estados">
                        <Cartao titulo="Carregando"><EstadoCarregando rotulo="Exemplo de carregamento" /></Cartao>
                        <Cartao titulo="Vazio"><EstadoVazio icone={Target} titulo="Nenhum registro" acao={<Botao variante="secundario">Registrar</Botao>}>Explique o próximo passo.</EstadoVazio></Cartao>
                        <Cartao titulo="Erro"><EstadoErro mensagem="Diga o que aconteceu e se algo foi salvo." aoTentar={() => undefined} /></Cartao>
                    </div>
                </Secao>

                <Secao id="voz" titulo="Voz e conteúdo" descricao="Direta, respeitosa e honesta sobre limites.">
                    <table className="ds-tabela ds-doc__voz">
                        <thead><tr><th scope="col">Escreva assim</th><th scope="col">Evite</th></tr></thead>
                        <tbody>{VOZ.map(([sim, nao]) => <tr key={sim}><td>{sim}</td><td>{nao}</td></tr>)}</tbody>
                    </table>
                </Secao>

                <Secao id="acessibilidade" titulo="Acessibilidade" descricao="Critérios mínimos de todo componente.">
                    <ul className="ds-doc__lista">
                        <li>Informação crítica usa texto, sinal ou ícone, além da cor.</li>
                        <li>Todo campo tem rótulo visível, e erros aparecem em texto junto ao campo.</li>
                        <li>Foco visível e navegação completa por teclado.</li>
                        <li>Animações respeitam a preferência de movimento reduzido.</li>
                    </ul>
                </Secao>
            </main>
        </div>
    );
}
