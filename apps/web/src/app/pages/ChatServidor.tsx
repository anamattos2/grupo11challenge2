import { Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ErroChat, entrarNoChat, LIMITE_PERGUNTA, perguntarAoChat, sairDoChat, sessaoDoChat, type RespostaChatApi } from "../../api/chat";
import { Alerta, Botao, CampoSenha, CampoTexto } from "../../design-system";
import { modoServidor } from "../../api/servidor";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { useSessao } from "../lib/sessao";

const ESTADOS = {
    respondida: "Resposta",
    abstencao: "Sem evidências suficientes",
    pedido_complemento: "Precisamos de mais informações",
    falha: "O assistente não conseguiu responder",
};

function RespostaServidor({ resposta }: { resposta: RespostaChatApi }) {
    const prefixo = `fonte-${resposta.correlation_id}`;
    const titulo = resposta.motivo === "validacao_reprovada" ? "Resposta reprovada na validação" : ESTADOS[resposta.estado];

    return (
        <article className="resposta">
            <strong>{titulo}</strong>
            {resposta.modo === "fixtures" && <p className="ds-suave">Resposta com dados fictícios.</p>}
            {resposta.texto.split(/\n\n+/).map((paragrafo, indice) => <p key={indice}>{paragrafo}</p>)}
            {resposta.perguntas_complemento.length > 0 && (
                <ul>{resposta.perguntas_complemento.map((pergunta, indice) => <li key={indice}>{pergunta}</li>)}</ul>
            )}
            {resposta.fontes.length > 0 && (
                <details className="resposta__detalhes" open>
                    <summary>Fontes ({resposta.fontes.length})</summary>
                    <ul>
                        {resposta.fontes.map((fonte) => (
                            <li key={fonte.evidencia_id} id={`${prefixo}-${fonte.evidencia_id}`}>
                                <strong>{fonte.evidencia_id.startsWith("doc:") ? "Documento educativo" : "Registro financeiro"}</strong>
                                {" · "}{fonte.rotulo}
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {resposta.ligacoes.length > 0 && (
                <details className="resposta__detalhes">
                    <summary>Suporte das afirmações</summary>
                    <ul>
                        {resposta.ligacoes.map((ligacao) => (
                            <li key={ligacao.afirmacao_id}>
                                Afirmação {ligacao.afirmacao_id}
                                <ul>{ligacao.evidencias_ids.map((id) => (
                                    <li key={id}>
                                        <a href={`#${prefixo}-${id}`}>{resposta.fontes.find((fonte) => fonte.evidencia_id === id)?.rotulo ?? id}</a>
                                    </li>
                                ))}</ul>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {resposta.limites.length > 0 && (
                <div className="resposta__limites">
                    <strong>Limites desta resposta</strong>
                    <ul>{resposta.limites.map((limite, indice) => <li key={indice}>{limite}</li>)}</ul>
                </div>
            )}
            <details className="resposta__detalhes">
                <summary>Etapas da execução</summary>
                <ol>{resposta.etapas.map((etapa, indice) => (
                    <li key={indice}>{etapa.papel} · {etapa.decisao ?? etapa.status}{etapa.codigo && ` · ${etapa.codigo}`}</li>
                ))}</ol>
                <p>Identificador da execução <code>{resposta.correlation_id}</code></p>
            </details>
        </article>
    );
}

export function ChatServidor() {
    // Com VITE_API_MODO=api, o login é o do aplicativo: o chat não tem login próprio.
    const { expirar } = useSessao();
    const operacao = useRef<AbortController | null>(null);
    const [autenticada, setAutenticada] = useState<boolean | null>(null);
    const [ocupada, setOcupada] = useState(false);
    const [erro, setErro] = useState("");
    const [usuario, setUsuario] = useState("");
    const [senha, setSenha] = useState("");
    const [texto, setTexto] = useState("");
    const [pergunta, setPergunta] = useState("");
    const [historico, setHistorico] = useState<{ pergunta: string; resposta: RespostaChatApi }[]>([]);

    useEffect(() => {
        const consulta = new AbortController();
        void sessaoDoChat(consulta.signal).then((ativa) => {
            if (consulta.signal.aborted) return;
            if (!ativa && modoServidor) expirar();
            else setAutenticada(ativa);
        }).catch(() => {
            if (consulta.signal.aborted) return;
            setAutenticada(false);
            setErro("Não foi possível verificar a sessão do chat.");
        });
        return () => {
            consulta.abort();
            operacao.current?.abort();
        };
    }, []);

    const executar = async (acao: (signal: AbortSignal) => Promise<void>, mensagemLogin?: string) => {
        if (operacao.current) return;
        const controle = new AbortController();
        operacao.current = controle;
        setOcupada(true);
        setErro("");
        try {
            await acao(controle.signal);
        } catch (falha) {
            if (controle.signal.aborted) return;
            if (falha instanceof ErroChat && falha.status === 401 && modoServidor) {
                expirar();
                return;
            }
            if (falha instanceof ErroChat && falha.status === 401) {
                setAutenticada(false);
                setHistorico([]);
                setPergunta("");
                setTexto("");
            }
            setErro(falha instanceof ErroChat
                ? (falha.status === 401 && mensagemLogin ? mensagemLogin : falha.message)
                : "Não foi possível acessar o chat agora.");
        } finally {
            operacao.current = null;
            if (!controle.signal.aborted) setOcupada(false);
        }
    };

    const login = (evento: FormEvent) => {
        evento.preventDefault();
        void executar(async (signal) => {
            await entrarNoChat(usuario.trim(), senha, signal);
            if (signal.aborted) return;
            setSenha("");
            setAutenticada(true);
        }, "Usuário ou senha inválidos.");
    };

    const enviar = (evento: FormEvent) => {
        evento.preventDefault();
        const limpa = texto.trim();
        if (!limpa || [...limpa].length > LIMITE_PERGUNTA) return;
        void executar(async (signal) => {
            setPergunta(limpa);
            const resposta = await perguntarAoChat(limpa, signal);
            if (signal.aborted) return;
            setHistorico((atual) => [...atual, { pergunta: limpa, resposta }]);
            setTexto("");
            setPergunta("");
        });
    };

    const sair = () => void executar(async (signal) => {
        await sairDoChat(signal);
        if (signal.aborted) return;
        setAutenticada(false);
        setHistorico([]);
        setPergunta("");
        setTexto("");
    });

    return (
        <div className="chat">
            <CabecalhoPagina titulo="Assistente" descricao="Consulte seus registros e fontes de educação financeira." />
            {erro && <Alerta tom="erro" titulo="Não foi possível concluir">{erro}</Alerta>}
            {autenticada === null && <p role="status">Verificando a sessão do chat…</p>}
            {autenticada === false && !modoServidor && (
                <form className="pilha-compacta" onSubmit={login}>
                    <CampoTexto rotulo="Usuário do servidor" autoComplete="username" required value={usuario} onChange={(e) => setUsuario(e.target.value)} />
                    <CampoSenha rotulo="Senha" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
                    <Botao type="submit" carregando={ocupada} disabled={!usuario.trim() || !senha}>Entrar no chat</Botao>
                </form>
            )}
            {autenticada === true && (
                <>
                    {!modoServidor && <div><Botao variante="secundario" onClick={sair} disabled={ocupada}>Encerrar sessão do chat</Botao></div>}
                    <div className="chat__mensagens" aria-live="polite">
                        {historico.map((item) => (
                            <div key={item.resposta.correlation_id}>
                                <p className="pergunta">{item.pergunta}</p>
                                <RespostaServidor resposta={item.resposta} />
                            </div>
                        ))}
                        {pergunta && ocupada && <p role="status">Buscando fontes e conferindo a resposta…</p>}
                    </div>
                    <form className="chat__form" onSubmit={enviar}>
                        <label className="ds-sr" htmlFor="pergunta-servidor">Sua pergunta</label>
                        <textarea id="pergunta-servidor" className="ds-entrada" rows={2} value={texto}
                            maxLength={LIMITE_PERGUNTA} onChange={(e) => setTexto(e.target.value)} disabled={ocupada} />
                        <Botao type="submit" icone={Send} carregando={ocupada && !!pergunta} disabled={ocupada || !texto.trim()}>Enviar</Botao>
                    </form>
                </>
            )}
        </div>
    );
}
