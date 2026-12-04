import { BookOpen, ExternalLink, Wallet } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatarMoeda, formatarNumero, formatarPercentual } from "../formato";

interface CotaProps {
    saldo: string;
    meta: string;
    progresso: string;
    mesesCobertos?: string | null;
    marcos: { meses: number; valor: string }[];
    /** Destaque opcional abaixo do saldo, como o valor guardado no mês. */
    complemento?: ReactNode;
}

const reaisCurtos = (valor: string) => formatarMoeda(valor).replace(",00", "");

/** Assinatura visual do ContaComEla: a reserva medida em meses, com marcos na régua. */
export function Cota({ saldo, meta, progresso, mesesCobertos, marcos, complemento }: CotaProps) {
    const largura = Math.min(Number(progresso), 100);
    const total = marcos.length;
    const visiveis = total <= 6 ? marcos : marcos.filter((marco) => marco.meses === total || marco.meses % Math.ceil(total / 4) === 0);
    const textoProgresso = `${formatarPercentual(progresso)} da meta`;
    const proximo = marcos.find((marco) => Number(marco.valor) > Number(saldo));
    const dias = mesesCobertos ? Math.round(Number(mesesCobertos) * 30) : null;

    return (
        <figure className="ds-cota">
            <div className="ds-cota__valores">
                <div className="ds-cota__saldo-bloco">
                    <span className="ds-cota__rotulo">Saldo declarado</span>
                    <div className="ds-cota__saldo">{formatarMoeda(saldo)}</div>
                    {complemento}
                </div>
                <div className="ds-cota__meta">
                    <strong>{formatarPercentual(progresso)}</strong>
                    <div>da meta de <b className="ds-numero">{formatarMoeda(meta)}</b></div>
                </div>
            </div>
            <div
                className="ds-cota__regua"
                role="progressbar"
                aria-label="Progresso da reserva de emergência"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={largura}
                aria-valuetext={`${formatarMoeda(saldo)} declarados, ${textoProgresso} de ${formatarMoeda(meta)}`}
            >
                <span className="ds-cota__preenchido" style={{ width: `${largura}%` }} />
                {marcos.filter((marco) => marco.meses < total).map((marco) => (
                    <span key={marco.meses} className="ds-cota__marca" style={{ left: `${(marco.meses / total) * 100}%` }} />
                ))}
            </div>
            <ol className="ds-cota__rotulos" aria-label="Marcos da reserva">
                <li className="ds-cota__hoje"><b>Hoje</b><span className="ds-numero">{reaisCurtos(saldo)}</span></li>
                {visiveis.map((marco) => (
                    <li key={marco.meses} style={{ left: `${(marco.meses / total) * 100}%` }}>
                        <b>{marco.meses} {marco.meses === 1 ? "mês" : "meses"}</b>
                        <span className="ds-numero">{reaisCurtos(marco.valor)}</span>
                    </li>
                ))}
            </ol>
            {(mesesCobertos || proximo) && (
                <figcaption className="ds-cota__resumo">
                    {mesesCobertos && dias !== null && (
                        <p>
                            Hoje sua reserva cobre cerca de <strong>{dias} {dias === 1 ? "dia" : "dias"}</strong> ({formatarNumero(mesesCobertos)} {Number(mesesCobertos) < 2 ? "mês" : "meses"}) de despesas essenciais.
                        </p>
                    )}
                    {proximo ? (
                        <p className="ds-suave">
                            Próximo marco: <strong>{proximo.meses} {proximo.meses === 1 ? "mês" : "meses"}</strong>, faltam <span className="ds-numero">{formatarMoeda((Number(proximo.valor) - Number(saldo)).toFixed(2))}</span>.
                        </p>
                    ) : (
                        <p className="ds-suave"><strong>Meta alcançada.</strong> Você cobriu todos os marcos.</p>
                    )}
                </figcaption>
            )}
        </figure>
    );
}

interface ItemBarra {
    chave: string;
    rotulo: string;
    valor: string;
    percentual: string;
    referencia: string | null;
}

export function BarraOrcamento({ itens, legenda }: { itens: ItemBarra[]; legenda: string }) {
    const [ativo, setAtivo] = useState<string | null>(null);
    return (
        <div>
            <div className={`ds-barra ${ativo ? "ds-barra--ativa" : ""}`} aria-hidden>
                {itens.filter((item) => Number(item.percentual) > 0).map((item) => (
                    <span
                        key={item.chave}
                        className={`ds-barra__parte ds-cor-${item.chave} ${ativo === item.chave ? "ativa" : ""}`}
                        style={{ flexGrow: Number(item.percentual), flexBasis: 0 }}
                        title={`${item.rotulo}: ${formatarMoeda(item.valor)} (${formatarPercentual(item.percentual)})`}
                        onMouseEnter={() => setAtivo(item.chave)}
                        onMouseLeave={() => setAtivo(null)}
                    />
                ))}
            </div>
            <table className="ds-tabela ds-tabela--orcamento">
                <caption className="ds-sr">{legenda}</caption>
                <thead>
                    <tr>
                        <th scope="col">Destino</th>
                        <th scope="col">Valor</th>
                        <th scope="col">Da renda <span className="ds-tabela__dica">(marca = referência)</span></th>
                        <th scope="col">Referência</th>
                    </tr>
                </thead>
                <tbody>
                    {itens.map((item) => {
                        const pct = Number(item.percentual);
                        const ref = item.referencia ? Number(item.referencia.replace("%", "")) : null;
                        const comparacao = ref === null ? null : pct > ref ? "acima" : pct < ref ? "abaixo" : "na referência";
                        return (
                            <tr key={item.chave} className={ativo === item.chave ? "ativa" : ""} onMouseEnter={() => setAtivo(item.chave)} onMouseLeave={() => setAtivo(null)}>
                                <td><span className="ds-legenda"><i className={`ds-cor-${item.chave}`} aria-hidden />{item.rotulo}</span></td>
                                <td className="ds-numero">{formatarMoeda(item.valor)}</td>
                                <td>
                                    <span className="ds-mini">
                                        <span className="ds-mini__trilho" aria-hidden>
                                            <span className={`ds-mini__valor ds-cor-${item.chave}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                                            {ref !== null && <span className="ds-mini__ref" style={{ left: `${ref}%` }} />}
                                        </span>
                                        <strong className="ds-numero">{formatarPercentual(item.percentual)}</strong>
                                        <small>{comparacao ?? ""}</small>
                                    </span>
                                </td>
                                <td className="ds-numero ds-suave">{item.referencia ?? <span aria-label="Sem referência">—</span>}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

export function SeloOrigem({ origem }: { origem: "pessoal" | "educativa" }) {
    const pessoal = origem === "pessoal";
    const Icone = pessoal ? Wallet : BookOpen;
    return (
        <span className={`ds-origem ds-origem--${origem}`}>
            <Icone size={14} aria-hidden />
            {pessoal ? "Seus registros" : "Fontes educativas"}
        </span>
    );
}

export function CartaoFonte({ numero, titulo, autor, pagina, trecho, url }: { numero: number; titulo: string; autor: string; pagina: number; trecho: string; url: string }) {
    return (
        <div className="ds-fonte">
            <blockquote>“{trecho}”</blockquote>
            <cite>
                [{numero}] {autor}. {titulo}, p. {pagina} do PDF.{" "}
                <a href={url} target="_blank" rel="noreferrer">
                    Abrir fonte <ExternalLink size={12} aria-hidden /><span className="ds-sr"> (abre em nova aba)</span>
                </a>
            </cite>
        </div>
    );
}
