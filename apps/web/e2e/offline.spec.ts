import { expect, test, type Page } from "@playwright/test";

async function entrarNaDemonstracao(page: Page): Promise<void> {
    await page.goto("/entrar");
    await page.getByLabel(/e-mail/i).fill("clara@exemplo.com");
    await page.getByRole("textbox", { name: "Senha" }).fill("senha-de-teste-123");
    await page.locator("button[type=submit]").click();
    await expect(page).toHaveURL("/");
}

async function abrirRegistroDeMovimento(page: Page): Promise<void> {
    await page.getByRole("link", { name: "Reserva" }).first().click();
    await page.getByRole("button", { name: "Registrar movimento" }).first().click();
    await expect(page.getByRole("dialog", { name: "Registrar movimento" })).toBeVisible();
}

test.describe("tela sem conexão com um diálogo do app aberto", () => {
    test("a tela offline fica acima do diálogo e o botão de sair funciona", async ({ page, context }) => {
        await entrarNaDemonstracao(page);
        await abrirRegistroDeMovimento(page);

        await context.setOffline(true);
        const telaOffline = page.getByRole("dialog", { name: "Você está sem conexão" });
        await expect(telaOffline).toBeVisible();
        await expect(page.getByRole("dialog", { name: "Registrar movimento" })).toBeHidden();

        const sair = page.getByRole("button", { name: "Encerrar sessão local" });
        await sair.focus();
        await expect(sair).toBeFocused();
        // Clique real (sem force): falharia se a tela offline estivesse inerte.
        await sair.click({ timeout: 2_000 });
        await expect(page.getByText("Sessão local encerrada.")).toBeVisible();
        await expect(page).toHaveURL(/\/bem-vinda$/);
    });

    test("Esc não fecha a tela offline e o formulário volta intacto ao reconectar", async ({ page, context }) => {
        await entrarNaDemonstracao(page);
        await abrirRegistroDeMovimento(page);
        const dialogo = page.getByRole("dialog", { name: "Registrar movimento" });
        const descricao = dialogo.getByLabel(/descri/i);
        await descricao.fill("Aporte de dezembro");

        await context.setOffline(true);
        const telaOffline = page.getByRole("dialog", { name: "Você está sem conexão" });
        await expect(telaOffline).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(telaOffline).toBeVisible();
        // Sem interação entre eles, o navegador não deixa cancelar o segundo Esc.
        // Com pausas, um Esc chegava ao diálogo do app embaixo e apagava o formulário.
        for (let vez = 0; vez < 4; vez++) {
            await page.keyboard.press("Escape");
            await page.waitForTimeout(300);
        }
        await expect(telaOffline).toBeVisible();
        await expect(page.getByRole("button", { name: "Encerrar sessão local" })).toBeVisible();

        await context.setOffline(false);
        await expect(telaOffline).toBeHidden();
        await expect(dialogo).toBeVisible();
        await expect(descricao).toHaveValue("Aporte de dezembro");
        // O diálogo de baixo volta a ser o modal ativo e aceita digitação.
        await descricao.fill("Aporte de dezembro revisado");
        await expect(descricao).toHaveValue("Aporte de dezembro revisado");
    });
});
