import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Alerta, Botao, CampoSenha, CampoTexto, Logo } from "../../design-system";
import { useSessao } from "../lib/sessao";

type Tipo = "entrar" | "cadastro";

const TEXTOS: Record<Tipo, { titulo: string; aba: string; descricao: string; botao: string }> = {
    entrar: { titulo: "Entrar na sua conta", aba: "Entrar", descricao: "Que bom ter você de volta.", botao: "Entrar" },
    cadastro: { titulo: "Criar sua conta", aba: "Criar conta", descricao: "Leva menos de um minuto. Depois, você informa sua renda e seus gastos.", botao: "Criar conta" },
};

/** Topo das páginas públicas: logo que volta para a página inicial e ações à direita. */
export function TopoEntrada({ children }: { children?: ReactNode }) {
    return (
        <header className="entrada__topo">
            <Link to="/bem-vinda" className="entrada__logo" aria-label="ContaComEla, página inicial">
                <Logo tamanho={48} variante="simbolo" />
            </Link>
            {children}
        </header>
    );
}

function Acesso({ tipo }: { tipo: Tipo }) {
    const { modo, entrar } = useSessao();
    const navegar = useNavigate();
    const texto = TEXTOS[tipo];
    const [email, setEmail] = useState(tipo === "entrar" ? "clara@exemplo.com" : "");
    const [senha, setSenha] = useState(tipo === "entrar" ? "demonstracao" : "");
    const [erros, setErros] = useState<{ email?: string; senha?: string }>({});

    useEffect(() => {
        document.title = `${texto.aba} · ContaComEla`;
    }, [texto.aba]);

    if (modo) return <Navigate to="/" replace />;

    const enviar = (evento: FormEvent) => {
        evento.preventDefault();
        const novos: typeof erros = {};
        if (!/^\S+@\S+\.\S+$/.test(email)) novos.email = "Informe um e-mail válido, como nome@exemplo.com.";
        if (senha.length < 8) novos.senha = "A senha precisa ter pelo menos 8 caracteres.";
        setErros(novos);
        if (Object.keys(novos).length > 0) return;
        entrar(tipo === "entrar" ? "demonstracao" : "nova");
        navegar(tipo === "entrar" ? "/" : "/comecar");
    };

    return (
        <div className="entrada">
            <TopoEntrada>
                <Link className="entrada__voltar" to="/bem-vinda"><ArrowLeft size={18} aria-hidden />Voltar</Link>
            </TopoEntrada>
            <main className="entrada__formulario">
                <form onSubmit={enviar} noValidate>
                    <div className="entrada__cabecalho">
                        <h1>{texto.titulo}</h1>
                        <p>{texto.descricao}</p>
                    </div>
                    <CampoTexto rotulo="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} erro={erros.email} />
                    <CampoSenha rotulo="Senha" autoComplete={tipo === "entrar" ? "current-password" : "new-password"} value={senha} onChange={(e) => setSenha(e.target.value)} erro={erros.senha} dica={tipo === "cadastro" ? "Use pelo menos 8 caracteres." : undefined} />
                    <Botao type="submit" icone={ArrowRight} largo>{texto.botao}</Botao>
                    <Alerta tom="atencao" titulo="Ambiente de demonstração">
                        Não use sua senha nem dados reais. As informações ficam só nesta aba e somem ao sair.
                    </Alerta>
                    <p className="entrada__alternar">
                        {tipo === "entrar" ? <>Ainda não tem conta? <Link to="/cadastro">Começar do zero</Link></> : <>Já tem conta? <Link to="/entrar">Entrar</Link></>}
                    </p>
                    <Link className="ds-pequeno" to="/design-system">Ver o design system</Link>
                </form>
            </main>
        </div>
    );
}

export function Entrar() {
    return <Acesso tipo="entrar" />;
}

export function Cadastro() {
    return <Acesso tipo="cadastro" />;
}
