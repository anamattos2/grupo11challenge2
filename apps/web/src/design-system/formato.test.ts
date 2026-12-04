import { describe, expect, it } from "vitest";
import { formatarData, formatarMes, formatarPercentual, paraDecimal } from "./formato";

describe("paraDecimal", () => {
    it.each([
        ["1.234,56", "1234.56"],
        ["1234,5", "1234.50"],
        ["200", "200.00"],
        ["2.000", "2000.00"],
        ["R$ 43,90", "43.90"],
        ["10.5", "10.50"],
    ])("converte %s", (entrada, esperado) => expect(paraDecimal(entrada)).toBe(esperado));

    it.each(["", "abc", "-10", "1,234,56", "10,999"])("recusa %s", (entrada) => expect(paraDecimal(entrada)).toBeNull());
});

describe("exibição", () => {
    it("formata datas, meses e percentuais em português", () => {
        expect(formatarData("2026-11-05")).toBe("05/11/2026");
        expect(formatarMes("2028-09")).toBe("setembro de 2028");
        expect(formatarPercentual("10.0")).toBe("10%");
        expect(formatarPercentual("63.7")).toBe("63,7%");
    });
});
