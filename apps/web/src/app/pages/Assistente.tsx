import { AlertTriangle, CheckCircle2, MessageCircleQuestion, SearchX, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { chatIntegrado } from "../../api/chat";
import { ApiError, api } from "../../api/client";
import type { RespostaChat } from "../../api/types";
import { Alerta, Botao, CartaoFonte, EstadoVazio, SeloOrigem, Selo } from "../../design-system";
import { CabecalhoPagina } from "../CabecalhoPagina";
import { useSessao } from "../lib/sessao";

import { ChatServidor } from "./ChatServidor";

const SUGESTOES = ["Como começar minha reserva?", "Quanto gastei com alimentação?", "O que é o método 50-30-20?", "Onde guardar minha reserva?"];

function Resposta({ resposta }: { resposta: RespostaChat }) {
    const numero = (id: string) => resposta.fontes.findIndex((fonte) => fonte.id === id) + 1;
    return (
        <article className="resposta">
            {resposta.estado === "abstencao" && <Selo tom="atencao" icone={SearchX}>Sem evidências suficientes</Selo>}
            {resposta.estado === "dados_faltantes" && <Selo tom="atencao" icone={AlertTriangle}>Faltam dados seus</Selo>}
            {resposta.blocos.map((bloco, indice) => (
                <div key={indice} className="resposta__bloco">
                    <SeloOrigem origem={bloco.origem} />
                    <p>
                        {bloco.texto}
                        {bloco.evidencias.map((id) => <sup key={id} className="citacao">[{numero(id)}]</sup>)}
                    </p>
                    {bloco.detalhe && <p className="ds-suave ds-pequeno">{bloco.detalhe}</p>}
                </div>
            ))}
            {resposta.fontes.length > 0 && (
                <details className="resposta__detalhes" open>
                    <summary>Fontes ({resposta.fontes.length})</summary>
                    <div className="pilha-compacta">
                        {resposta.fontes.map((fonte, indice) => <CartaoFonte key={fonte.id} numero={indice + 1} {...fonte} />)}
                    </div>
                </details>
            )}
            {resposta.limites.length > 0 && (
                <div className="resposta__limites">
                    <strong>Limites desta resposta</strong>
                    <ul>{resposta.limites.map((limite) => <li key={limite}>{limite}</li>)}</ul>
                </div>
            )}
            <details className="resposta__detalhes">
                <summary>Como esta resposta foi verificada</summary>
                <ol className="etapas">
                    {resposta.etapas.map((etapa) => <li key={etapa.agente}><CheckCircle2 size={15} aria-hidden /><span><strong>{etapa.agente}</strong>: {etapa.resumo}</span></li>)}
                </ol>
            </details>
        </article>
    );
}

export function Assistente() {
    return chatIntegrado ? <ChatServidor /> : <ChatDemonstracao />;
}

function ChatDemonstracao() {
    const { mensagens, setMensagens } = useSessao();
    const [texto, setTexto] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState<{ mensagem: string; pergunta: string } | null>(null);
    const fim = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (mensagens.length > 0) fim.current?.scrollIntoView?.({ block: "end" });
    }, [mensagens, enviando]);

    const perguntar = async (pergunta: string, repetir = false) => {
        const limpa = pergunta.trim();
        if (!limpa || enviando) return;
        setErro(null);
        setTexto("");
        setEnviando(true);
        if (!repetir) setMensagens((atuais) => [...atuais, { id: `u${Date.now()}`, autora: "usuaria", texto: limpa }]);
        try {
            const resposta = await api.perguntar(limpa);
            setMensagens((atuais) => [...atuais, { id: resposta.id, autora: "assistente", resposta }]);
        } catch (falha) {
            setErro({ mensagem: falha instanceof ApiError ? falha.message : "O assistente está indisponível agora.", pergunta: limpa });
        } finally {
            setEnviando(false);
        }
    };

    const enviar = (evento: FormEvent) => {
        evento.preventDefault();
        void perguntar(texto);
    };

    const teclar = (evento: KeyboardEvent<HTMLTextAreaElement>) => {
        if (evento.key === "Enter" && !evento.shiftKey) {
            evento.preventDefault();
            void perguntar(texto);
        }
    };

    return (
        <div className="chat">
            <CabecalhoPagina titulo="Assistente" descricao="Pergunte sobre seus registros ou sobre educação financeira. Cada resposta mostra de onde veio." />
            <div className="chat__mensagens" aria-live="polite">
                {mensagens.length === 0 && !enviando && !erro && (
                    <EstadoVazio icone={MessageCircleQuestion} titulo="Sobre o que você quer conversar?">
                        Separamos o que vem dos seus registros do que vem de fontes educativas.
                    </EstadoVazio>
                )}
                {mensagens.map((mensagem) =>
                    mensagem.autora === "usuaria" ? <p key={mensagem.id} className="pergunta">{mensagem.texto}</p> : <Resposta key={mensagem.id} resposta={mensagem.resposta} />,
                )}
                {enviando && <p className="digitando" role="status">Buscando fontes e conferindo a resposta…</p>}
                {erro && (
                    <Alerta tom="erro" titulo="Não foi possível responder" acao={<Botao variante="secundario" onClick={() => void perguntar(erro.pergunta, true)}>Tentar de novo</Botao>}>
                        {erro.mensagem}
                    </Alerta>
                )}
                <div ref={fim} />
            </div>
            <div className="chat__entrada">
                {mensagens.length === 0 && (
                    <div className="sugestoes">
                        {SUGESTOES.map((sugestao) => <button key={sugestao} type="button" className="sugestao" onClick={() => void perguntar(sugestao)} disabled={enviando}>{sugestao}</button>)}
                    </div>
                )}
                <form className="chat__form" onSubmit={enviar}>
                    <label className="ds-sr" htmlFor="pergunta">Sua pergunta</label>
                    <textarea id="pergunta" className="ds-entrada" rows={1} placeholder="Escreva sua pergunta" value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={teclar} />
                    <Botao type="submit" icone={Send} carregando={enviando} disabled={!texto.trim()}>Enviar</Botao>
                </form>
                <p className="ds-suave chat__aviso">Conteúdo educativo. O ContaComEla não recomenda investimentos específicos.</p>
            </div>
        </div>
    );
}
