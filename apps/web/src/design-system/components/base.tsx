import { AlertCircle, AlertTriangle, CheckCircle2, Eye, EyeOff, Info, Loader2, RefreshCw, X, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

type VarianteBotao = "primario" | "secundario" | "fantasma" | "perigo";

export function classesBotao(variante: VarianteBotao = "primario", extra = ""): string {
    return `ds-botao ds-botao--${variante} ${extra}`.trim();
}

interface BotaoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variante?: VarianteBotao;
    icone?: LucideIcon;
    carregando?: boolean;
    largo?: boolean;
}

export function Botao({ variante = "primario", icone: Icone, carregando, largo, children, className = "", disabled, type = "button", ...resto }: BotaoProps) {
    return (
        <button type={type} className={classesBotao(variante, `${largo ? "ds-botao--largo" : ""} ${className}`)} disabled={disabled || carregando} aria-busy={carregando || undefined} {...resto}>
            {carregando ? <Loader2 size={18} className="ds-girar" aria-hidden /> : Icone && <Icone size={18} aria-hidden />}
            {children}
        </button>
    );
}

export function BotaoIcone({ icone: Icone, rotulo, variante = "fantasma", ...resto }: Omit<BotaoProps, "children"> & { icone: LucideIcon; rotulo: string }) {
    return (
        <button type="button" className={classesBotao(variante, "ds-botao--icone")} aria-label={rotulo} title={rotulo} {...resto}>
            <Icone size={18} aria-hidden />
        </button>
    );
}

interface CampoBase {
    rotulo: string;
    dica?: ReactNode;
    erro?: string;
}

function Mensagens({ id, dica, erro }: { id: string; dica?: ReactNode; erro?: string }) {
    return (
        <>
            {dica && <span id={`${id}-dica`} className="ds-campo__dica">{dica}</span>}
            {erro && (
                <span id={`${id}-erro`} className="ds-campo__erro">
                    <AlertCircle size={16} aria-hidden />
                    {erro}
                </span>
            )}
        </>
    );
}

function descricao(id: string, dica?: ReactNode, erro?: string): string | undefined {
    return [dica ? `${id}-dica` : "", erro ? `${id}-erro` : ""].filter(Boolean).join(" ") || undefined;
}

export function CampoTexto({ rotulo, dica, erro, ...resto }: CampoBase & InputHTMLAttributes<HTMLInputElement>) {
    const id = useId();
    return (
        <div className="ds-campo">
            <label className="ds-campo__rotulo" htmlFor={id}>{rotulo}</label>
            <input id={id} className="ds-entrada" aria-invalid={erro ? true : undefined} aria-describedby={descricao(id, dica, erro)} {...resto} />
            <Mensagens id={id} dica={dica} erro={erro} />
        </div>
    );
}

export function CampoSenha({ rotulo, dica, erro, ...resto }: CampoBase & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
    const id = useId();
    const [visivel, setVisivel] = useState(false);
    const Icone = visivel ? EyeOff : Eye;
    return (
        <div className="ds-campo">
            <label className="ds-campo__rotulo" htmlFor={id}>{rotulo}</label>
            <div className="ds-entrada-senha">
                <input id={id} className="ds-entrada" type={visivel ? "text" : "password"} aria-invalid={erro ? true : undefined} aria-describedby={descricao(id, dica, erro)} {...resto} />
                <button type="button" className="ds-entrada-senha__alternar" aria-label="Mostrar senha" aria-pressed={visivel} aria-controls={id} onClick={() => setVisivel((atual) => !atual)}>
                    <Icone size={20} aria-hidden />
                </button>
            </div>
            <Mensagens id={id} dica={dica} erro={erro} />
        </div>
    );
}

export function CampoMoeda({ rotulo, dica, erro, ...resto }: CampoBase & InputHTMLAttributes<HTMLInputElement>) {
    const id = useId();
    return (
        <div className="ds-campo">
            <label className="ds-campo__rotulo" htmlFor={id}>{rotulo}</label>
            <div className="ds-entrada-moeda">
                <span aria-hidden>R$</span>
                <input id={id} className="ds-entrada" inputMode="decimal" autoComplete="off" placeholder="0,00" aria-invalid={erro ? true : undefined} aria-describedby={descricao(id, dica, erro)} {...resto} />
            </div>
            <Mensagens id={id} dica={dica} erro={erro} />
        </div>
    );
}

export function CampoSelecao({ rotulo, dica, erro, children, ...resto }: CampoBase & SelectHTMLAttributes<HTMLSelectElement>) {
    const id = useId();
    return (
        <div className="ds-campo">
            <label className="ds-campo__rotulo" htmlFor={id}>{rotulo}</label>
            <select id={id} className="ds-entrada" aria-invalid={erro ? true : undefined} aria-describedby={descricao(id, dica, erro)} {...resto}>
                {children}
            </select>
            <Mensagens id={id} dica={dica} erro={erro} />
        </div>
    );
}

export function Marcador({ rotulo, ...resto }: { rotulo: string } & InputHTMLAttributes<HTMLInputElement>) {
    return (
        <label className="ds-marcar">
            <input type="checkbox" {...resto} />
            {rotulo}
        </label>
    );
}

interface SegmentosProps<T extends string> {
    legenda: string;
    opcoes: { valor: T; rotulo: string }[];
    valor: T;
    aoMudar: (valor: T) => void;
}

export function Segmentos<T extends string>({ legenda, opcoes, valor, aoMudar }: SegmentosProps<T>) {
    const nome = useId();
    return (
        <fieldset className="ds-campo">
            <legend className="ds-campo__rotulo">{legenda}</legend>
            <div className="ds-segmentos">
                {opcoes.map((opcao) => (
                    <label key={opcao.valor}>
                        <input type="radio" name={nome} checked={valor === opcao.valor} onChange={() => aoMudar(opcao.valor)} />
                        <span>{opcao.rotulo}</span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

export function Cartao({ titulo, descricao: texto, acao, children, className = "" }: { titulo?: string; descricao?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={`ds-cartao ${className}`.trim()}>
            {(titulo || acao) && (
                <div className="ds-cartao__topo">
                    <div>
                        {titulo && <h2>{titulo}</h2>}
                        {texto && <p>{texto}</p>}
                    </div>
                    {acao}
                </div>
            )}
            {children}
        </section>
    );
}

export function Indicador({ rotulo, valor, apoio }: { rotulo: string; valor: string; apoio?: ReactNode }) {
    return (
        <div className="ds-indicador">
            <span className="ds-rotulo">{rotulo}</span>
            <strong>{valor}</strong>
            {apoio && <small>{apoio}</small>}
        </div>
    );
}

export type Tom = "neutro" | "sucesso" | "atencao" | "erro" | "info" | "marca";

export function Selo({ tom = "neutro", icone: Icone, children }: { tom?: Tom; icone?: LucideIcon; children: ReactNode }) {
    return (
        <span className={`ds-selo ds-selo--${tom}`}>
            {Icone && <Icone size={13} aria-hidden />}
            {children}
        </span>
    );
}

const ICONES_ALERTA = { info: Info, sucesso: CheckCircle2, atencao: AlertTriangle, erro: AlertCircle };

export function Alerta({ tom = "info", titulo, children, acao }: { tom?: keyof typeof ICONES_ALERTA; titulo: string; children?: ReactNode; acao?: ReactNode }) {
    const Icone = ICONES_ALERTA[tom];
    return (
        <div className={`ds-alerta ds-alerta--${tom}`} role={tom === "erro" ? "alert" : undefined}>
            <Icone size={20} aria-hidden />
            <div>
                <strong>{titulo}</strong>
                {children}
                {acao && <div className="ds-alerta__acao">{acao}</div>}
            </div>
        </div>
    );
}

export function EstadoVazio({ icone: Icone, titulo, children, acao }: { icone: LucideIcon; titulo: string; children?: ReactNode; acao?: ReactNode }) {
    return (
        <div className="ds-estado">
            <span className="ds-estado__icone"><Icone size={24} aria-hidden /></span>
            <h3>{titulo}</h3>
            {children && <p>{children}</p>}
            {acao}
        </div>
    );
}

export function EstadoErro({ mensagem, aoTentar }: { mensagem: string; aoTentar?: () => void }) {
    return (
        <div className="ds-estado ds-estado--erro" role="alert">
            <span className="ds-estado__icone"><AlertCircle size={24} aria-hidden /></span>
            <h3>Não conseguimos carregar</h3>
            <p>{mensagem}</p>
            {aoTentar && <Botao variante="secundario" icone={RefreshCw} onClick={aoTentar}>Tentar de novo</Botao>}
        </div>
    );
}

export function EstadoCarregando({ rotulo = "Carregando", linhas = 4 }: { rotulo?: string; linhas?: number }) {
    return (
        <div className="ds-esqueleto" role="status">
            <span className="ds-sr">{rotulo}</span>
            {Array.from({ length: linhas }, (_, indice) => (
                <div key={indice} className="ds-esqueleto__bloco" style={{ width: `${100 - (indice % 3) * 18}%` }} aria-hidden />
            ))}
        </div>
    );
}

export function Dialogo({ aberto, titulo, aoFechar, children }: { aberto: boolean; titulo: string; aoFechar: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    const idTitulo = useId();

    useEffect(() => {
        const dialogo = ref.current;
        if (aberto && dialogo && !dialogo.open) dialogo.showModal();
        if (!aberto && dialogo?.open) dialogo.close();
    }, [aberto]);

    return (
        <dialog ref={ref} className="ds-dialogo" aria-labelledby={idTitulo} onClose={aoFechar}>
            {aberto && (
                <>
                    <div className="ds-dialogo__topo">
                        <h2 id={idTitulo}>{titulo}</h2>
                        <BotaoIcone icone={X} rotulo="Fechar" onClick={aoFechar} />
                    </div>
                    <div className="ds-dialogo__corpo">{children}</div>
                </>
            )}
        </dialog>
    );
}

const ContextoAvisos = createContext<(mensagem: string) => void>(() => undefined);

export const useAviso = () => useContext(ContextoAvisos);

export function ProvedorAvisos({ children }: { children: ReactNode }) {
    const [avisos, setAvisos] = useState<{ id: number; mensagem: string }[]>([]);
    const avisar = useCallback((mensagem: string) => {
        const id = Date.now() + Math.random();
        setAvisos((atuais) => [...atuais, { id, mensagem }]);
        setTimeout(() => setAvisos((atuais) => atuais.filter((aviso) => aviso.id !== id)), 4500);
    }, []);
    const valor = useMemo(() => avisar, [avisar]);
    return (
        <ContextoAvisos.Provider value={valor}>
            {children}
            <div className="ds-avisos" role="status" aria-live="polite">
                {avisos.map((aviso) => (
                    <div key={aviso.id} className="ds-aviso">
                        <CheckCircle2 size={18} aria-hidden />
                        {aviso.mensagem}
                    </div>
                ))}
            </div>
        </ContextoAvisos.Provider>
    );
}

/** `simbolo` usa só o porquinho, sem o quadrado roxo, para fundos claros amplos como a entrada. */
export function Logo({ tamanho = 28, comNome = true, variante = "icone" }: { tamanho?: number; comNome?: boolean; variante?: "icone" | "simbolo" }) {
    return (
        <span className="ds-logo">
            <img src={variante === "simbolo" ? "/icons/porquinho.png" : "/icons/logo.png"} width={tamanho} height={tamanho} alt="" aria-hidden />
            {comNome ? (
                <span className="ds-logo__nome">ContaComEla</span>
            ) : (
                <span className="ds-sr">ContaComEla</span>
            )}
        </span>
    );
}
