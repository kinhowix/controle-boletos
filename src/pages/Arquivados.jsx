import { useEffect, useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "../services/firebase";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

import Sidebar from "../components/layout/Sidebar";
import Header from "../components/layout/Header";

import {
  getBoletos,
  deleteBoleto,
  updateBoleto
} from "../services/boletosService";

import { getBancos } from "../services/bancosService";

import { aplicarMascaraReal, parseReal, formatarReal } from "../utils/formatCurrency";
import { cleanLinhaDigitavel } from "../utils/formatDigitavel";

export default function Arquivados() {

  const navigate = useNavigate();
  const { role } = useAuth();
  const [boletos, setBoletos] = useState([]);

  const [mesFiltro, setMesFiltro] = useState(
    new Date().getMonth() + 1
  );

  const [anoFiltro, setAnoFiltro] = useState(
    new Date().getFullYear()
  );

  const [empresaFiltro, setEmpresaFiltro] = useState("");

  const [modalEditar, setModalEditar] = useState(false);
  const [boletoEditando, setBoletoEditando] = useState(null);

  const [modalBoleto, setModalBoleto] = useState(false);
  const [boletoVisualizando, setBoletoVisualizando] = useState(null);

  useEffect(() => {
    carregarBoletos();
  }, []);

  async function carregarBoletos() {
    const dados = await getBoletos();
    setBoletos(dados || []);
  }

  function converterData(vencimento) {
    if (!vencimento) return null;
    if (typeof vencimento.toDate === "function") {
      return vencimento.toDate();
    }
    return new Date(vencimento);
  }

  async function sair() {
    await signOut(auth);
    navigate("/login");
  }

  // ================================
  // FILTROS
  // ================================

  const boletosFiltrados = boletos.filter((b) => {
    const data = converterData(b.vencimento);
    const filtroAno =
      anoFiltro === "" ||
      (data && data.getFullYear() === Number(anoFiltro));
    const filtroMes =
      mesFiltro === "" ||
      (data && data.getMonth() + 1 === Number(mesFiltro));
    const filtroEmpresa =
      empresaFiltro === "" ||
      b.empresa?.toLowerCase().includes(
        empresaFiltro.toLowerCase()
      );
    return filtroAno && filtroMes && filtroEmpresa;
  });

  // ================================
  // ARQUIVAMENTO
  // ================================

  async function desarquivar(boleto) {
    await updateBoleto(boleto.id, { arquivado: false });
    carregarBoletos();
  }

  // ================================
  // EXCLUIR
  // ================================

  async function excluir(boleto) {
    const confirma = window.confirm(
      "Excluir boleto permanentemente?"
    );
    if (!confirma) return;
    await deleteBoleto(boleto.id);
    carregarBoletos();
  }

  // ================================
  // EDITAR BOLETO
  // ================================

  function abrirEditar(boleto) {
    setBoletoEditando({
      ...boleto,
      valor: formatarReal(boleto.valor),
      vencimento: converterData(boleto.vencimento)
        ?.toISOString()
        .substring(0, 10)
    });
    setModalEditar(true);
  }

  async function salvarEdicao() {
    const dadosAtualizados = {
      ...boletoEditando,
      valor: parseReal(boletoEditando.valor)
    };
    await updateBoleto(
      boletoEditando.id,
      dadosAtualizados
    );
    setModalEditar(false);
    carregarBoletos();
  }

  // ================================
  // VISUALIZAR BOLETO
  // ================================

  function abrirBoleto(boleto) {
    setBoletoVisualizando(boleto);
    setModalBoleto(true);
  }

  const arquivados = boletosFiltrados
    .filter((b) => b.arquivado)
    .sort((a, b) => {
      const dataA = a.dataPagamento ? new Date(a.dataPagamento + "T12:00:00") : new Date(0);
      const dataB = b.dataPagamento ? new Date(b.dataPagamento + "T12:00:00") : new Date(0);
      return dataB - dataA;
    });

  return (

    <div className="flex w-full min-h-screen">

      <Sidebar />

      <div className="flex-1 min-w-0 bg-gray-900 text-white min-h-screen overflow-x-clip">

        <Header />

        <div className="p-3 sm:p-5 lg:p-6">

          {/* TOPO */}

          <div className="flex justify-between items-center gap-3 mb-4 sm:mb-6">

            <h1 className="text-xl sm:text-2xl font-bold truncate">
              Boletos Arquivados
            </h1>

            <button
              onClick={sair}
              className="bg-red-600 hover:bg-red-700 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium shrink-0"
            >
              Sair
            </button>

          </div>

          {/* FILTROS */}

          <div className="bg-gray-800 p-3 sm:p-4 rounded-xl mb-4 sm:mb-6 grid grid-cols-2 lg:flex lg:flex-wrap gap-2.5 lg:gap-4 shadow-sm border border-gray-700">

            <select
              value={anoFiltro}
              onChange={(e) =>
                setAnoFiltro(e.target.value)
              }
              className="w-full bg-gray-700 p-2 rounded text-base lg:text-sm lg:flex-1 lg:min-w-[120px] border border-gray-600"
            >
              <option value="">Todos os anos</option>
              {Array.from({ length: 15 }).map((_, i) => {
                const year = new Date().getFullYear() - 5 + i;
                return (
                  <option key={year} value={year}>
                    {year}
                  </option>
                );
              })}
            </select>

            <select
              value={mesFiltro}
              onChange={(e) =>
                setMesFiltro(e.target.value)
              }
              className="w-full bg-gray-700 p-2 rounded text-base lg:text-sm lg:flex-1 lg:min-w-[120px] border border-gray-600"
            >

              <option value="">
                Todos os meses
              </option>

              {[
                "Janeiro", "Fevereiro", "Março", "Abril",
                "Maio", "Junho", "Julho", "Agosto",
                "Setembro", "Outubro", "Novembro", "Dezembro"
              ].map((nome, i) => (

                <option key={i} value={i + 1}>
                  {nome}
                </option>

              ))}

            </select>

            <input
              placeholder="Filtrar empresa"
              value={empresaFiltro}
              onChange={(e) =>
                setEmpresaFiltro(e.target.value)
              }
              className="w-full col-span-2 lg:col-span-1 bg-gray-700 p-2 rounded text-base lg:text-sm lg:flex-1 lg:min-w-[200px] border border-gray-600"
            />

          </div>

          {/* TABELA ARQUIVADOS */}

          <div className="bg-gray-800 p-3 sm:p-4 md:p-6 rounded-xl shadow-lg border border-gray-700">
            <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
              <h2 className="text-base sm:text-lg lg:text-xl font-bold text-blue-400">Boletos Arquivados</h2>
              <span className="lg:hidden bg-blue-500/15 text-blue-300 border border-blue-500/30 px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0">
                {arquivados.length}
              </span>
            </div>

            {/* VISTA MOBILE (CASCATA) */}
            <div className="lg:hidden space-y-2.5">
              {arquivados.map((b) => {
                const dataVenc = converterData(b.vencimento);
                return (
                  <div key={b.id} className="bg-gray-900/60 p-3 rounded-xl border border-gray-700">
                    <div className="flex justify-between items-start mb-2.5 gap-2.5">
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-gray-100 text-sm leading-snug break-words">{b.empresa}</div>
                        <div className="text-xs text-gray-400 mt-0.5">Venc: {dataVenc ? dataVenc.toLocaleDateString() : ""}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-bold text-blue-400 text-sm whitespace-nowrap tabular-nums">R$ {formatarReal(b.valorPago || b.valor)}</div>
                        <div className="text-[11px] text-gray-400 whitespace-nowrap mt-0.5">Pago: {b.dataPagamento ? new Date(b.dataPagamento + "T12:00:00").toLocaleDateString() : "-"}</div>
                      </div>
                    </div>

                    <div className="flex justify-between items-center gap-2 pt-2.5 border-t border-gray-800">
                      <div className="flex flex-col min-w-0">
                        <span className="text-gray-300 text-xs truncate">Banco: {b.banco || "-"}</span>
                        <span className="text-gray-400 text-[11px] truncate">NF: {b.numeroNF || "-"}</span>
                      </div>

                      <div className="flex gap-1.5 flex-wrap justify-end shrink-0">
                        <button
                          onClick={() => desarquivar(b)}
                          className="bg-blue-600 hover:bg-blue-700 active:scale-95 transition-transform w-9 h-9 flex items-center justify-center rounded-lg text-sm font-medium text-white"
                          title="Desarquivar"
                        >
                          📤
                        </button>
                        
                        {role === "admin" && (
                          <>
                            <button onClick={() => abrirEditar(b)} className="bg-blue-600 hover:bg-blue-700 active:scale-95 transition-transform w-9 h-9 flex items-center justify-center rounded-lg text-sm font-medium text-white" title="Editar">✏</button>
                            <button 
                              onClick={() => excluir(b)} 
                              className="bg-red-600 hover:bg-red-700 active:scale-95 transition-transform w-9 h-9 flex items-center justify-center rounded-lg text-sm font-medium text-white"
                              title="Excluir"
                            >
                              🗑
                            </button>
                          </>
                        )}

                        <button onClick={() => abrirBoleto(b)} className="bg-purple-600 hover:bg-purple-700 active:scale-95 transition-transform w-9 h-9 flex items-center justify-center rounded-lg text-sm font-medium text-white" title="Visualizar">📄</button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {arquivados.length === 0 && (
                <div className="text-center py-6 text-gray-400 text-sm">Nenhum boleto arquivado.</div>
              )}
            </div>

            {/* VISTA DESKTOP (TABELA) */}
            <div className="hidden lg:block max-h-[280px] overflow-y-auto pr-2 scrollbar-thin">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b border-gray-600">
                    <th className="py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Empresa</th>
                    <th className="py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Valor</th>
                    <th className="py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">NF</th>
                    <th className="py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Vencimento</th>
                    <th className="py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Data Pago</th>
                    <th className="py-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Banco</th>
                    <th className="py-2 text-xs font-semibold uppercase tracking-wide text-gray-400 w-px whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {arquivados.map((b) => {
                    const dataVenc = converterData(b.vencimento);
                    return (
                      <tr key={b.id} className="border-b border-gray-700">
                        <td className="py-3">
                          <div className="max-w-[200px] overflow-x-auto whitespace-nowrap scrollbar-thin">
                            {b.empresa}
                          </div>
                        </td>
                        <td className="py-3">R$ {formatarReal(b.valorPago || b.valor)}</td>
                        <td className="py-3">
                          <div className="max-w-[100px] overflow-x-auto whitespace-nowrap scrollbar-thin">
                            {b.numeroNF || "-"}
                          </div>
                        </td>
                        <td className="py-3">{dataVenc ? dataVenc.toLocaleDateString() : ""}</td>
                        <td className="py-3">{b.dataPagamento ? new Date(b.dataPagamento + "T12:00:00").toLocaleDateString() : "-"}</td>
                        <td className="py-3">{b.banco || "-"}</td>
                        <td className="flex gap-2 py-3 whitespace-nowrap">
                          <button
                            onClick={() => desarquivar(b)}
                            className="bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded text-xs font-medium text-white"
                            title="Desarquivar"
                          >
                            📤
                          </button>

                          {role === "admin" && (
                            <>
                              <button onClick={() => abrirEditar(b)} className="bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded text-xs font-medium text-white" title="Editar">✏</button>
                              <button 
                                onClick={() => excluir(b)} 
                                className="bg-red-600 hover:bg-red-700 px-3 py-1.5 rounded text-xs font-medium text-white"
                                title="Excluir"
                              >
                                🗑
                              </button>
                            </>
                          )}

                          <button onClick={() => abrirBoleto(b)} className="bg-purple-600 hover:bg-purple-700 px-3 py-1.5 rounded text-xs font-medium text-white" title="Visualizar">📄</button>
                        </td>
                      </tr>
                    );
                  })}
                  {arquivados.length === 0 && (
                    <tr>
                      <td colSpan="7" className="text-center py-4 text-gray-400">Nenhum boleto arquivado neste período.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>

      {/* MODAL EDITAR */}

      {modalEditar && (

        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">

          <div className="bg-gray-800 p-4 sm:p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl">

            <h2 className="text-lg sm:text-xl mb-4 font-bold text-yellow-400">
              Editar boleto
            </h2>

            <input
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={boletoEditando.empresa}
              onChange={(e) =>
                setBoletoEditando({
                  ...boletoEditando,
                  empresa: e.target.value
                })
              }
            />

            <input
              placeholder="Valor (R$)"
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={boletoEditando.valor}
              onChange={(e) =>
                setBoletoEditando({
                  ...boletoEditando,
                  valor: aplicarMascaraReal(e.target.value)
                })
              }
            />

            <input
              type="date"
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={boletoEditando.vencimento}
              onChange={(e) =>
                setBoletoEditando({
                  ...boletoEditando,
                  vencimento: e.target.value
                })
              }
            />

            <input
              placeholder="NF"
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={boletoEditando.numeroNF || ""}
              onChange={(e) =>
                setBoletoEditando({
                  ...boletoEditando,
                  numeroNF: e.target.value
                })
              }
            />

            <div className="flex gap-3">

              <button
                onClick={salvarEdicao}
                className="bg-green-600 px-4 py-2 rounded text-white"
              >
                Salvar
              </button>

              <button
                onClick={() => setModalEditar(false)}
                className="bg-gray-600 px-4 py-2 rounded text-white"
              >
                Cancelar
              </button>

            </div>

          </div>

        </div>

      )}

      {/* MODAL BOLETO */}

      {modalBoleto && (

        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">

          <div className="bg-gray-800 p-4 sm:p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl">

            <h2 className="text-lg sm:text-xl mb-4 font-bold text-yellow-400">
              Boleto
            </h2>

            {boletoVisualizando?.linhaDigitavel && (

              <div className="mb-4">

                <div className="text-xl p-2 rounded font-semibold text-gray-400">
                  Linha digitável
                </div>

                <div className="bg-gray-700 p-2 rounded break-all text-white">
                  {cleanLinhaDigitavel(boletoVisualizando.linhaDigitavel)}
                </div>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText(
                      cleanLinhaDigitavel(boletoVisualizando.linhaDigitavel)
                    )
                  }}
                  className="mt-2 bg-blue-600 px-3 py-1 rounded text-gray-400"
                >
                  Copiar
                </button>

              </div>

            )}

            {boletoVisualizando?.pdf && (

              <button
                onClick={() => {
                  const pdf = boletoVisualizando.pdf;
                  if (pdf.startsWith("data:application/pdf")) {
                    try {
                      const byteString = atob(pdf.split(",")[1]);
                      const ab = new ArrayBuffer(byteString.length);
                      const ia = new Uint8Array(ab);
                      for (let i = 0; i < byteString.length; i++) {
                        ia[i] = byteString.charCodeAt(i);
                      }
                      const blob = new Blob([ab], { type: "application/pdf" });
                      const url = URL.createObjectURL(blob);
                      window.open(url, "_blank");
                    } catch (e) {
                      alert("Erro ao abrir o PDF salvo.");
                    }
                  } else if (pdf.startsWith("http")) {
                    window.open(pdf, "_blank");
                  } else {
                    alert("Este boleto possui apenas o nome do arquivo gravado antigamente e não pode ser aberto de forma automática.");
                  }
                }}
                className="bg-green-600 px-4 py-2 rounded block w-full text-center font-bold text-white mb-2"
              >
                Abrir PDF
              </button>

            )}

            <button
              onClick={() => setModalBoleto(false)}
              className="mt-4 bg-gray-600 px-4 py-2 rounded w-full text-white"
            >
              Fechar
            </button>

          </div>

        </div>

      )}

    </div>

  );

}
