import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { signOut } from "firebase/auth";
import { auth } from "../../services/firebase";

export default function Sidebar() {
  const { role } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);

  async function sair() {
    await signOut(auth);
    navigate("/login");
  }

  const pageTitles = {
    "/": "Painel de Controle",
    "/novo-boleto": "Novo Boleto",
    "/notas": "Notas Fiscais",
    "/empresas": "Empresas",
    "/grafico": "Gráfico Anual",
    "/cadastro": "Controle de Acessos",
    "/backup": "Backup / Boletos Fixos",
    "/arquivados": "Arquivados",
  };

  const currentTitle = pageTitles[location.pathname] || "Financeiro";

  function linkClass(path) {
    return location.pathname === path
      ? "block p-3 rounded-lg bg-blue-600 text-white font-medium"
      : "block p-3 rounded-lg hover:bg-gray-700 text-gray-300";
  }

  return (
    <>
      {/* Barra Superior Mobile */}
      <header className="lg:hidden fixed top-0 inset-x-0 h-14 z-[60] bg-gray-950/95 backdrop-blur-md border-b border-gray-800 px-3 flex items-center gap-3 shadow-md">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="w-10 h-10 flex items-center justify-center rounded-lg bg-gray-800 border border-gray-700 text-white active:scale-95 transition-transform shrink-0"
          aria-label={isOpen ? "Fechar menu" : "Abrir menu"}
        >
          {isOpen ? (
            <span className="text-lg leading-none">✕</span>
          ) : (
            <span className="text-lg leading-none">☰</span>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-wider text-blue-400 font-bold leading-none">
            Financeiro
          </div>
          <div className="text-sm font-bold text-gray-100 truncate leading-tight mt-0.5">
            {currentTitle}
          </div>
        </div>
      </header>

      {/* Backdrop Mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-[50] lg:hidden backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
        />
      )}

      <div className={`
        fixed inset-y-0 left-0 z-[55] w-64 max-w-[82vw] bg-gray-950 border-r border-gray-800 p-5 pt-20 lg:p-6 flex flex-col h-dvh lg:h-screen lg:sticky lg:top-0 shrink-0 transition-transform duration-300 ease-in-out
        ${isOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0 lg:flex
      `}>
      <h2 className="hidden lg:block text-xl font-bold text-gray-200 mb-8">
        Financeiro
      </h2>

      <nav className="space-y-2 lg:space-y-3 flex-1 overflow-y-auto pr-1">

        <Link to="/" onClick={() => setIsOpen(false)} className={linkClass("/")}>
          📊 Painel de Controle
        </Link>

        <Link to="/novo-boleto" onClick={() => setIsOpen(false)} className={linkClass("/novo-boleto")}>
          ➕ Novo Boleto {role !== "admin" && "🔒"}
        </Link>

        <Link to="/notas" onClick={() => setIsOpen(false)} className={linkClass("/notas")}>
          📄 Notas {role !== "admin" && "🔒"}
        </Link>

        <Link to="/empresas" onClick={() => setIsOpen(false)} className={linkClass("/empresas")}>
          🏢 Empresas
        </Link>

        <Link to="/grafico" onClick={() => setIsOpen(false)} className={linkClass("/grafico")}>
          📊 Gráfico
        </Link>

        {role === "admin" && (
          <>
            <Link to="/cadastro" onClick={() => setIsOpen(false)} className={linkClass("/cadastro")}>
              👤 Cadastro
            </Link>

            <Link to="/backup" onClick={() => setIsOpen(false)} className={linkClass("/backup")}>
              ⚙️ Backup / Boletos Fixos
            </Link>
          </>
        )}


        <Link to="/arquivados" onClick={() => setIsOpen(false)} className={linkClass("/arquivados")}>
          📁 Arquivados
        </Link>


      </nav>

      <div className="mt-auto pt-4 lg:pt-6 border-t border-gray-800">
        <button
          onClick={sair}
          className="w-full flex items-center gap-3 p-3 rounded-lg text-red-400 hover:bg-red-400/10 transition-colors font-medium border border-transparent hover:border-red-400/20"
        >
          🚪 Sair do Sistema
        </button>
      </div>
      </div>
    </>
  );
}