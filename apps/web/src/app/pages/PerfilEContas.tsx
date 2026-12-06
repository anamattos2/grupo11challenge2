import { Landmark, Pencil, Plus, Wallet } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { contaApi, PREVISIBILIDADES, TIPOS_CONTA, paraSaldo, type Conta, type DadosConta, type PerfilFinanceiro, type Previsibilidade, type TipoConta } from "../../api/conta";
import { ErroServidor, modoServidor } from "../../api/servidor";
import { Alerta, Botao, BotaoIcone, CampoMoeda, CampoSelecao, CampoTexto, Cartao, Dialogo, EstadoCarregando, EstadoErro, EstadoVazio, formatarMoeda, paraCampoMoeda, paraDecimal, Selo, useAviso } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { useSessao, useVigiarSessao } from "../lib/sessao";
import { useConsulta } from "../lib/useConsulta";

const ROTULO_TIPO = Object.fromEntries(TIPOS_CONTA.map((item) => [item.valor, item.rotulo])) as Record<TipoConta, string>;

/** Mensagem para a tela; erros por campo vão para os campos. */
function mensagemDeErro(erro: unknown): string {
    return erro instanceof Error ? erro.message : "Não foi possível salvar agora.";
}

function FormularioPerfil({ inicial, aoSalvar }: { inicial: PerfilFinanceiro | null; aoSalvar: (perfil: PerfilFinanceiro) => void }) {
    const vigiar = useVigiarSessao();
    const [nome, setNome] = useState(inicial?.nome_exibicao ?? "");
    const [previsibilidade, setPrevisibilidade] = useState<Previsibilidade>(inicial?.previsibilidade_renda ?? "nao_informada");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const limpo = nome.trim();
        const novos: Record<string, string> = {};
        if (!limpo) novos.nome_exibicao = "Informe como podemos chamar você.";
        else if (limpo.length > 80) novos.nome_exibicao = "Use no máximo 80 caracteres.";
        setErros(novos);
        setErroGeral(null);
        if (Object.keys(novos).length > 0) return;
        setSalvando(true);
        try {
            aoSalvar(await vigiar(contaApi.salvarPerfil({ nome_exibicao: limpo, previsibilidade_renda: previsibilidade })));
        } catch (erro) {
            if (erro instanceof ErroServidor && Object.keys(erro.campos).length > 0) setErros(erro.campos);
            else setErroGeral(mensagemDeErro(erro));
        } finally {
            setSalvando(false);
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <CampoTexto rotulo="Como podemos chamar você?" autoComplete="nickname" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome_exibicao} />
            <CampoSelecao rotulo="Como é a sua renda?" value={previsibilidade} onChange={(e) => setPrevisibilidade(e.target.value as Previsibilidade)} erro={erros.previsibilidade_renda} dica="Ajuda o assistente a sugerir uma reserva adequada.">
                {PREVISIBILIDADES.map((item) => <option key={item.valor} value={item.valor}>{item.rotulo}</option>)}
            </CampoSelecao>
            {erroGeral && <Alerta tom="erro" titulo="O perfil não foi salvo">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                <Botao type="submit" carregando={salvando}>{inicial ? "Salvar perfil" : "Criar perfil"}</Botao>
            </div>
        </form>
    );
}

function FormularioConta({ inicial, aoSalvar, aoCancelar }: { inicial: Conta | null; aoSalvar: (conta: Conta) => void; aoCancelar: () => void }) {
    const vigiar = useVigiarSessao();
    const [nome, setNome] = useState(inicial?.nome ?? "");
    const [tipo, setTipo] = useState<TipoConta>(inicial?.tipo ?? "corrente");
    const [saldo, setSaldo] = useState(inicial ? paraCampoMoeda(inicial.saldo_declarado) : "");
    const [erros, setErros] = useState<Record<string, string>>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [salvando, setSalvando] = useState(false);

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        const decimal = paraSaldo(saldo, paraDecimal);
        const novos: Record<string, string> = {};
        if (!nome.trim()) novos.nome = "Dê um nome para a conta, como Conta universitária.";
        else if (nome.trim().length > 80) novos.nome = "Use no máximo 80 caracteres.";
        if (decimal === null) novos.saldo_declarado = "Informe o saldo, como 1.500,50. Use o sinal de menos se estiver negativo.";
        else if (decimal.replace("-", "").split(".")[0].length > 12) novos.saldo_declarado = "O saldo passou do limite de 12 dígitos.";
        setErros(novos);
        setErroGeral(null);
        if (Object.keys(novos).length > 0 || decimal === null) return;

        const dados: DadosConta = { nome, tipo, saldo_declarado: decimal };
        setSalvando(true);
        try {
            aoSalvar(await vigiar(inicial ? contaApi.editarConta(inicial.id, dados) : contaApi.criarConta(dados)));
        } catch (erro) {
            setSalvando(false);
            if (erro instanceof ErroServidor && erro.status === 409) setErros({ nome: erro.message });
            else if (erro instanceof ErroServidor && Object.keys(erro.campos).length > 0) setErros(erro.campos);
            else setErroGeral(mensagemDeErro(erro));
        }
    };

    return (
        <form className="pilha" onSubmit={enviar} noValidate>
            <CampoTexto rotulo="Nome da conta" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} erro={erros.nome} />
            <CampoSelecao rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoConta)} erro={erros.tipo}>
                {TIPOS_CONTA.map((item) => <option key={item.valor} value={item.valor}>{item.rotulo}</option>)}
            </CampoSelecao>
            <CampoMoeda rotulo="Saldo que você declara" value={saldo} onChange={(e) => setSaldo(e.target.value)} erro={erros.saldo_declarado} dica="Valor informado por você; o aplicativo não consulta o banco." />
            {erroGeral && <Alerta tom="erro" titulo="Nada foi salvo">{erroGeral}</Alerta>}
            <div className="acoes-dialogo">
                <Botao variante="secundario" onClick={aoCancelar}>Cancelar</Botao>
                <Botao type="submit" carregando={salvando}>Salvar</Botao>
            </div>
        </form>
    );
}

export function PerfilEContas() {
    const avisar = useAviso();
    const vigiar = useVigiarSessao();
    const { setPerfil } = useSessao();
    const [edicao, setEdicao] = useState<{ conta: Conta | null } | null>(null);

    const perfil = useConsulta(() => vigiar(contaApi.obterPerfil()), []);
    const contas = useConsulta(() => vigiar(contaApi.listarContas()), []);

    // Mantém a sessão em dia com o que a página leu (o Layout usa o perfil para o primeiro acesso).
    useEffect(() => {
        if (perfil.dados) setPerfil(perfil.dados);
    }, [perfil.dados, setPerfil]);

    const primeiroAcesso = modoServidor && !perfil.carregando && !perfil.erro && perfil.dados === null;

    return (
        <>
            <CabecalhoPagina titulo="Perfil e contas" descricao="Como você quer ser chamada e onde guarda seu dinheiro." />

            {primeiroAcesso && (
                <Alerta tom="info" titulo="Falta pouco para começar">
                    Conte como podemos chamar você. Depois, cadastre as contas onde guarda seu dinheiro.
                </Alerta>
            )}

            <div className="pilha">
                <Cartao titulo="Perfil">
                    {perfil.carregando && <EstadoCarregando rotulo="Carregando seu perfil" linhas={3} />}
                    {perfil.erro && <EstadoErro mensagem={perfil.erro} aoTentar={perfil.recarregar} />}
                    {!perfil.carregando && !perfil.erro && (
                        <FormularioPerfil
                            key={perfil.dados?.atualizado_em ?? "novo"}
                            inicial={perfil.dados}
                            aoSalvar={(salvo) => {
                                setPerfil(salvo);
                                avisar(perfil.dados ? "Perfil atualizado." : "Perfil criado.");
                                perfil.recarregar();
                            }}
                        />
                    )}
                </Cartao>

                <Cartao
                    titulo="Contas"
                    descricao="Saldos declarados por você. Não há conexão com bancos e nenhum valor é conferido."
                    acao={<Botao icone={Plus} onClick={() => setEdicao({ conta: null })}>Nova conta</Botao>}
                >
                    {contas.carregando && !contas.dados && <EstadoCarregando rotulo="Carregando suas contas" linhas={3} />}
                    {contas.erro && <EstadoErro mensagem={contas.erro} aoTentar={contas.recarregar} />}
                    {contas.dados && !contas.erro && (contas.dados.length === 0 ? (
                        <EstadoVazio icone={Wallet} titulo="Nenhuma conta cadastrada" acao={<Botao icone={Plus} onClick={() => setEdicao({ conta: null })}>Cadastrar a primeira</Botao>}>
                            Cadastre a conta do banco, a poupança ou o dinheiro na carteira, com o saldo que você sabe que tem.
                        </EstadoVazio>
                    ) : (
                        <ul className="lista">
                            {contas.dados.map((conta) => (
                                <li key={conta.id} className="linha">
                                    <span className="linha__icone"><Landmark size={18} aria-hidden /></span>
                                    <span className="linha__texto">
                                        <strong>{conta.nome}</strong>
                                        <small><Selo>{ROTULO_TIPO[conta.tipo]}</Selo></small>
                                    </span>
                                    <span className="ds-numero linha__valor"><span className="ds-sr">Saldo declarado de </span>{formatarMoeda(conta.saldo_declarado)}</span>
                                    <span className="linha__acoes">
                                        <BotaoIcone icone={Pencil} rotulo={`Editar ${conta.nome}`} onClick={() => setEdicao({ conta })} />
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ))}
                </Cartao>
            </div>

            <Dialogo aberto={edicao !== null} titulo={edicao?.conta ? "Editar conta" : "Nova conta"} aoFechar={() => setEdicao(null)}>
                {edicao && (
                    <FormularioConta
                        inicial={edicao.conta}
                        aoCancelar={() => setEdicao(null)}
                        aoSalvar={() => {
                            avisar(edicao.conta ? "Conta atualizada." : "Conta cadastrada.");
                            setEdicao(null);
                            contas.recarregar();
                        }}
                    />
                )}
            </Dialogo>
        </>
    );
}
