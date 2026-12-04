const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const formatarMoeda = (valor: string): string => moeda.format(Number(valor));

/** "2026-11-05" vira "05/11/2026", sem passar por Date para evitar erro de fuso. */
export const formatarData = (data: string): string => data.split("-").reverse().join("/");

export const formatarPercentual = (valor: string): string => `${valor.replace(/\.0$/, "").replace(".", ",")}%`;

export const formatarNumero = (valor: string): string => valor.replace(/\.0$/, "").replace(".", ",");

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function formatarMes(anoMes: string): string {
    const [ano, mes] = anoMes.split("-");
    return `${MESES[Number(mes) - 1]} de ${ano}`;
}

/** Converte o que a pessoa digitou ("1.234,56") em decimal ("1234.56"), ou null se for inválido. */
export function paraDecimal(entrada: string): string | null {
    let texto = entrada.replace(/R\$|\s/g, "");
    if (texto.includes(",")) {
        texto = texto.replace(/\./g, "").replace(",", ".");
    } else if (/^\d{1,3}(\.\d{3})+$/.test(texto)) {
        texto = texto.replace(/\./g, "");
    }
    const partes = /^(\d+)(?:\.(\d{1,2}))?$/.exec(texto);
    return partes ? `${partes[1]}.${(partes[2] ?? "").padEnd(2, "0")}` : null;
}

export const paraCampoMoeda = (decimal: string): string => decimal.replace(".", ",");
