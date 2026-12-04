import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ProvedorAvisos } from "../design-system";
import { Layout } from "./Layout";
import { AcessoOnline } from "./SemConexao";
import { ProvedorSessao, useSessao } from "./lib/sessao";
import { Assistente } from "./pages/Assistente";
import { Comecar } from "./pages/Comecar";
import { Comprovante } from "./pages/Comprovante";
import { DesignSystem } from "./pages/DesignSystem";
import { BemVinda } from "./pages/BemVinda";
import { Cadastro, Entrar } from "./pages/Entrar";
import { Movimentacoes } from "./pages/Movimentacoes";
import { NaoEncontrada } from "./pages/NaoEncontrada";
import { Painel } from "./pages/Painel";
import { Renda } from "./pages/Renda";
import { ReservaPagina } from "./pages/Reserva";

function RotaProtegida() {
    const { modo } = useSessao();
    return modo ? <Outlet /> : <Navigate to="/bem-vinda" replace />;
}

export function App() {
    return (
        <ProvedorSessao>
            <ProvedorAvisos>
                <AcessoOnline>
                    <Routes>
                        <Route path="/bem-vinda" element={<BemVinda />} />
                        <Route path="/entrar" element={<Entrar />} />
                        <Route path="/cadastro" element={<Cadastro />} />
                        <Route path="/design-system" element={<DesignSystem />} />
                        <Route element={<RotaProtegida />}>
                            <Route path="/comecar" element={<Comecar />} />
                            <Route element={<Layout />}>
                                <Route index element={<Painel />} />
                                <Route path="/movimentacoes" element={<Movimentacoes />} />
                                <Route path="/comprovante" element={<Comprovante />} />
                                <Route path="/reserva" element={<ReservaPagina />} />
                                <Route path="/renda" element={<Renda />} />
                                <Route path="/assistente" element={<Assistente />} />
                            </Route>
                        </Route>
                        <Route path="*" element={<NaoEncontrada />} />
                    </Routes>
                </AcessoOnline>
            </ProvedorAvisos>
        </ProvedorSessao>
    );
}
