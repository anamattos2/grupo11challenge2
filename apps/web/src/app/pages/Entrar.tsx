import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Alerta, Botao, CampoSenha, CampoTexto, Logo } from "../../design-system";
import { contaApi } from "../../api/conta";
import { ErroServidor, modoServidor } from "../../api/servidor";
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
    const { modo, entrar, entrarComServidor, sessaoExpirada } = useSessao();
    const navegar = useNavigate();
    const texto = TEXTOS[tipo];
    const demonstracao = !modoServidor && tipo === "entrar";
    const [email, setEmail] = useState(demonstracao ? "clara@exemplo.com" : "");
    const [senha, setSenha] = useState(demonstracao ? "demonstracao" : "");
    const [erros, setErros] = useState<{ email?: string; senha?: string }>({});
    const [erroGeral, setErroGeral] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);

    useEffect(() => {
        document.title = `${texto.aba} · ContaComEla`;
    }, [texto.aba]);

    if (modo) return <Navigate to="/" replace />;

    const validar = (): boolean => {
        const novos: typeof erros = {};
        // No servidor, o login aceita também nomes de usuária criados pela equipe.
        if (modoServidor && tipo === "entrar") {
            if (!email.trim()) novos.email = "Informe seu e-mail ou nome de usuária.";
        } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
            novos.email = "Informe um e-mail válido, como nome@exemplo.com.";
        }
        if (tipo === "cadastro" ? senha.length < 8 : !senha) novos.senha = "A senha precisa ter pelo menos 8 caracteres.";
        setErros(novos);
        return Object.keys(novos).length === 0;
    };

    const enviar = async (evento: FormEvent) => {
        evento.preventDefault();
        setErroGeral(null);
        if (!validar()) return;
        if (!modoServidor) {
            entrar(tipo === "entrar" ? "demonstracao" : "nova");
            navegar(tipo === "entrar" ? "/" : "/comecar");
            return;
        }
        setEnviando(true);
        try {
            const usuaria = tipo === "entrar" ? await contaApi.entrar(email, senha) : await contaApi.cadastrar(email, senha);
            entrarComServidor(usuaria);
            // Sem perfil, o Layout leva a pessoa para /perfil.
            navegar("/", { replace: true });
        } catch (erro) {
            setEnviando(false);
            if (erro instanceof ErroServidor && erro.status === 409) {
                setErros({ email: "Este e-mail já tem conta. Entre com ele." });
            } else if (erro instanceof ErroServidor && Object.keys(erro.campos).length > 0) {
                setErros({ email: erro.campos.username, senha: erro.campos.password });
            } else {
                setErroGeral(erro instanceof Error ? erro.message : "Não foi possível entrar agora.");
            }
        }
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
                    {sessaoExpirada && tipo === "entrar" && <Alerta tom="atencao" titulo="Sua sessão terminou">Entre novamente para continuar.</Alerta>}
                    {modoServidor && tipo === "entrar" ? (
                        <CampoTexto rotulo="E-mail ou nome de usuária" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} erro={erros.email} />
                    ) : (
                        <CampoTexto rotulo="E-mail" type="email" autoComplete={tipo === "entrar" ? "email" : "username"} value={email} onChange={(e) => setEmail(e.target.value)} erro={erros.email} />
                    )}
                    <CampoSenha rotulo="Senha" autoComplete={tipo === "entrar" ? "current-password" : "new-password"} value={senha} onChange={(e) => setSenha(e.target.value)} erro={erros.senha} dica={tipo === "cadastro" ? (modoServidor ? "Use pelo menos 8 caracteres, sem ser só números nem uma senha comum." : "Use pelo menos 8 caracteres.") : undefined} />
                    {erroGeral && <Alerta tom="erro" titulo={tipo === "entrar" ? "Não foi possível entrar" : "Não foi possível criar a conta"}>{erroGeral}</Alerta>}
                    <Botao type="submit" icone={ArrowRight} largo carregando={enviando}>{texto.botao}</Botao>
                    {modoServidor ? (
                        <Alerta tom="atencao" titulo="Protótipo acadêmico">
                            Use um e-mail e dados fictícios. A conta fica no servidor do grupo e não tem ligação com bancos.
                        </Alerta>
                    ) : (
                        <Alerta tom="atencao" titulo="Ambiente de demonstração">
                            Não use sua senha nem dados reais. As informações ficam só nesta aba e somem ao sair.
                        </Alerta>
                    )}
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
