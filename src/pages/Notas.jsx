import { useEffect, useState } from "react";
import MainLayout from "../components/layout/MainLayout";
import { useAuth } from "../context/AuthContext";


import {
  getNotas,
  addNota,
  marcarNotaUsada,
  deleteNota,
  existeNota,
  updateNota
} from "../services/notasService";

import {
  getEmpresaByCNPJ,
  addEmpresa,
  getEmpresas
} from "../services/empresasService";

import { addBoleto } from "../services/boletosService";

import { formatarReal, aplicarMascaraReal, parseReal } from "../utils/formatCurrency";
import { cleanLinhaDigitavel } from "../utils/formatDigitavel";

export default function Notas() {
  const { role } = useAuth();
  const [notas, setNotas] = useState([]);

  const [selecionadas, setSelecionadas] = useState([]);

  const [modal, setModal] = useState(false);

  const [parcelas, setParcelas] = useState(1);
  const [vencimentosParcelas, setVencimentosParcelas] = useState({});
  const [valoresParcelas, setValoresParcelas] = useState({});
  const [linhasDigitaveis, setLinhasDigitaveis] = useState({});
  const [pdfsBoletos, setPdfsBoletos] = useState({});


  // Estados para Código de Barras
  const [modalBarcode, setModalBarcode] = useState(false);
  const [barcode, setBarcode] = useState("");
  const [bcNumero, setBcNumero] = useState("");
  const [bcCnpj, setBcCnpj] = useState("");
  const [bcValor, setBcValor] = useState("");
  const [bcEmpresa, setBcEmpresa] = useState("");
  const [bcCidade, setBcCidade] = useState("");
  const [bcUf, setBcUf] = useState("");

  // Estados para Inserção Manual
  const [modalManual, setModalManual] = useState(false);
  const [manualNumero, setManualNumero] = useState("");
  const [manualValor, setManualValor] = useState("");
  const [manualEmpresa, setManualEmpresa] = useState(null);
  const [manualData, setManualData] = useState("");
  const [buscaEmpresa, setBuscaEmpresa] = useState("");
  const [empresas, setEmpresas] = useState([]);

  // Estados para Filtro e Edição
  const [filtro, setFiltro] = useState("");
  const [modalEdit, setModalEdit] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editNumero, setEditNumero] = useState("");
  const [editValor, setEditValor] = useState("");
  const [editData, setEditData] = useState("");

  const [bcData, setBcData] = useState("");
  
  // Estados para Importação XML com Confirmação de Data
  const [modalXML, setModalXML] = useState(false);
  const [xmlData, setXmlData] = useState(null);
  const [xmlDate, setXmlDate] = useState("");

  useEffect(() => {
    carregar();
  }, []);

  // Inicializar valores das parcelas ao abrir modal ou mudar quantidade
  useEffect(() => {
    if (modal) {
      const notasSelecionadas = notas.filter((n) => selecionadas.includes(n.id));
      const total = notasSelecionadas.reduce((acc, n) => acc + Number(n.valor), 0);
      
      const valorBase = Math.floor((total / parcelas) * 100) / 100;
      const novosValores = {};
      let totalAcumulado = 0;

      for (let i = 0; i < parcelas; i++) {
        if (i === parcelas - 1) {
          // Última parcela pega o resto para não perder centavos
          novosValores[i] = formatarReal(total - totalAcumulado);
        } else {
          const v = valorBase;
          novosValores[i] = formatarReal(v);
          totalAcumulado += v;
        }
      }
      setValoresParcelas(novosValores);
    }
  }, [parcelas, modal]);

  async function carregar() {

    const dados = await getNotas();

    let disponiveis = dados.filter(
      (n) => !n.usadaEmBoleto
    );

    // Ordenar da mais recente (topo) para mais antiga (baixo)
    disponiveis.sort((a, b) => {
      const dataA = a.data || "";
      const dataB = b.data || "";
      
      // Notas sem data (XML recém-importado) ficam no topo para destaque
      if (!dataA && dataB) return -1;
      if (dataA && !dataB) return 1;
      
      // Ordenação decrescente (mais recente primeiro)
      return dataB.localeCompare(dataA);
    });

    setNotas(disponiveis);

    const emps = await getEmpresas();
    setEmpresas(emps || []);

  }

  // =========================
  // IMPORTAR XML
  // =========================

  async function importarXML(e) {

    const file = e.target.files[0];
    if (!file) return;

    try {
      const texto = await file.text();

      const parser = new DOMParser();
      const xml = parser.parseFromString(texto, "text/xml");

      const numeroRaw =
        xml.getElementsByTagName("nNF")[0]?.textContent || "";
      // Normalização para remover zeros à esquerda, garantindo consistência com código de barras
      const numero = numeroRaw ? Number(numeroRaw).toString() : "";

      const valor =
        xml.getElementsByTagName("vNF")[0]?.textContent || 0;

      const empresa =
        xml.getElementsByTagName("xNome")[0]?.textContent || "";

      const cnpj =
        xml.getElementsByTagName("CNPJ")[0]?.textContent || "";

      const cidade =
        xml.getElementsByTagName("xMun")[0]?.textContent || "";

      const uf =
        xml.getElementsByTagName("UF")[0]?.textContent || "";

      if (!numero || !cnpj) {
        throw new Error("Não foi possível extrair os dados da nota. Verifique se o arquivo XML é válido.");
      }

      const duplicado = await existeNota(numero, cnpj);

      if (duplicado) {
        alert("Nota já recebida");
        e.target.value = "";
        return;
      }

      // Preparar dados para o modal de confirmação
      const hoje = new Date();
      const dataFormatada = hoje.getFullYear() + "-" + 
        String(hoje.getMonth() + 1).padStart(2, "0") + "-" + 
        String(hoje.getDate()).padStart(2, "0");

      setXmlData({
        numero,
        valor,
        empresa,
        cnpj,
        cidade,
        uf
      });
      setXmlDate(dataFormatada);
      setModalXML(true);
      
      e.target.value = "";

    } catch (erro) {
      console.error("Erro ao importar XML:", erro);
      alert(erro.message || "Erro ao processar o arquivo XML.");
      e.target.value = "";
    }

  }

  async function salvarXML() {
    if (!xmlDate) {
      alert("Por favor, informe a data da nota.");
      return;
    }

    try {
      const { numero, valor, empresa, cnpj, cidade, uf } = xmlData;

      let emp = await getEmpresaByCNPJ(cnpj);

      if (!emp) {
        await addEmpresa({
          razao: empresa,
          cnpj,
          cidade,
          uf
        });
      }

      await addNota({
        numeroNF: numero,
        valor: Number(valor),
        empresa,
        cnpj,
        data: xmlDate,
        usadaEmBoleto: false
      });

      alert("Nota aceita com sucesso!");
      setModalXML(false);
      setXmlData(null);
      setXmlDate("");
      carregar();

    } catch (erro) {
      console.error("Erro ao salvar XML:", erro);
      alert("Erro ao salvar a nota.");
    }
  }

  // =========================
  // IMPORTAR CÓDIGO DE BARRAS (CHAVE DE ACESSO)
  // =========================

  async function handleBarcodeChange(e) {
    const val = e.target.value;
    setBarcode(val);

    // Se tiver 44 dígitos, é a chave de acesso da NF-e
    if (val.length === 44) {
      const cnpjExtraido = val.substring(6, 20);
      const numeroNFExtraido = Number(val.substring(25, 34)).toString();

      setBcCnpj(cnpjExtraido);
      setBcNumero(numeroNFExtraido);

      const hoje = new Date();
      const dataFormatada = hoje.getFullYear() + "-" + 
        String(hoje.getMonth() + 1).padStart(2, "0") + "-" + 
        String(hoje.getDate()).padStart(2, "0");
      setBcData(dataFormatada);

      // Tenta buscar empresa cadastrada
      const emp = await getEmpresaByCNPJ(cnpjExtraido);
      if (emp) {
        setBcEmpresa(emp.razao || emp.empresa || "");
        setBcCidade(emp.cidade || "");
        setBcUf(emp.uf || "");
      } else {
        setBcEmpresa("");
        setBcCidade("");
        setBcUf("");
      }
    }
  }

  function handleBarcodeKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
    }
    if (e.ctrlKey && e.key.toLowerCase() === "j") {
      e.preventDefault();
    }
  }

  async function salvarBarcode() {
    if (!bcNumero || !bcCnpj || !bcValor || !bcEmpresa || !bcData) {
      alert("Preencha todos os campos corretamente (incluindo a data).");
      return;
    }

    const duplicado = await existeNota(bcNumero, bcCnpj);

    if (duplicado) {
      alert("Nota já recebida");
      return;
    }

    let emp = await getEmpresaByCNPJ(bcCnpj);

    if (!emp) {
      await addEmpresa({
        razao: bcEmpresa,
        cnpj: bcCnpj,
        cidade: bcCidade,
        uf: bcUf
      });
    }

    await addNota({
      numeroNF: bcNumero,
      valor: Number(bcValor),
      empresa: bcEmpresa,
      cnpj: bcCnpj,
      data: bcData,
      usadaEmBoleto: false
    });

    alert("Nota aceita com sucesso!");
    setModalBarcode(false);

    // Limpar estados
    setBarcode("");
    setBcNumero("");
    setBcCnpj("");
    setBcValor("");
    setBcEmpresa("");
    setBcCidade("");
    setBcUf("");
    setBcData("");

    carregar();
  }

  // =========================
  // SALVAR MANUAL
  // =========================

  async function salvarManual() {
    if (!manualNumero || !manualValor || !manualEmpresa) {
      alert("Preencha todos os campos e selecione uma empresa.");
      return;
    }

    const valorNumerico = parseReal(manualValor);
    if (valorNumerico <= 0) {
      alert("Informe um valor válido");
      return;
    }

    const numeroNormalizado = Number(manualNumero).toString();
    const duplicado = await existeNota(numeroNormalizado, manualEmpresa.cnpj);

    if (duplicado) {
      alert("Nota já recebida");
      return;
    }

    await addNota({
      numeroNF: numeroNormalizado,
      valor: valorNumerico,
      empresa: manualEmpresa.razao,
      cnpj: manualEmpresa.cnpj || "",
      data: manualData,
      usadaEmBoleto: false
    });

    alert("Nota aceita com sucesso!");
    setModalManual(false);

    // Limpar estados
    setManualNumero("");
    setManualValor("");
    setManualData("");
    setManualEmpresa(null);
    setBuscaEmpresa("");

    carregar();
  }

  // =========================
  // EDIÇÃO DE NOTAS
  // =========================

  function abrirEdicao(nota) {
    setEditId(nota.id);
    setEditNumero(nota.numeroNF);
    setEditValor(formatarReal(nota.valor));
    setEditData(nota.data || "");
    setModalEdit(true);
  }

  async function salvarEdicao() {
    if (!editNumero || !editValor || !editData) {
      alert("Preencha todos os campos");
      return;
    }

    const valorNumerico = parseReal(editValor);
    const numeroNormalizado = Number(editNumero).toString();

    await updateNota(editId, {
      numeroNF: numeroNormalizado,
      valor: valorNumerico,
      data: editData
    });

    alert("Nota atualizada com sucesso!");
    setModalEdit(false);
    carregar();
  }

  // =========================
  // SELECIONAR NOTAS
  // =========================

  function toggleNota(id) {

    if (selecionadas.includes(id)) {

      setSelecionadas(
        selecionadas.filter((n) => n !== id)
      );

    } else {

      setSelecionadas([...selecionadas, id]);

    }

  }

  // =========================
  // EXCLUIR NOTA
  // =========================

  async function excluir(id) {

    if (!window.confirm("Excluir nota?")) return;

    await deleteNota(id);

    carregar();

  }

  // =========================
  // GERAR BOLETO
  // =========================

  async function confirmarBoleto() {

    try {

      const notasSelecionadas = notas.filter((n) =>
        selecionadas.includes(n.id)
      );

      if (notasSelecionadas.length === 0) {
        alert("Selecione notas");
        return;
      }

      if (!vencimentosParcelas[0]) {
        alert("Informe o vencimento da primeira parcela");
        return;
      }

      const empresa = notasSelecionadas[0].empresa;

      const total = notasSelecionadas.reduce(
        (acc, n) => acc + Number(n.valor),
        0
      );

      const arrayNumerosNF = notasSelecionadas.map((n) => n.numeroNF).join(", ");
      const descricao = ""; 

      let primeiroBoletoId = null;

      for (let i = 1; i <= parcelas; i++) {
        const index = i - 1;

        let pdfUrl = "";
        const pdfFile = pdfsBoletos[index];

        // Conversão do PDF para um texto seguro (Base64) //
        if (pdfFile) {
          if (pdfFile.size > 800 * 1024) {
            alert(`O arquivo PDF da parcela ${i} é muito grande. O limite máximo seguro é 800 KB.`);
            return;
          }
          try {
            pdfUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.readAsDataURL(pdfFile);
              reader.onload = () => resolve(reader.result);
              reader.onerror = (e) => reject(e);
            });
          } catch (error) {
            console.error("Erro na leitura do PDF", error);
            alert(`Não foi possível ler o PDF da parcela ${i}, ele será ignorado.`);
          }
        }

        let dataParcela;

        if (vencimentosParcelas[index]) {
          const [vAno, vMes, vDia] = vencimentosParcelas[index].split("-");
          dataParcela = new Date(vAno, vMes - 1, vDia);
        } else {
          const [vAno, vMes, vDia] = vencimentosParcelas[0].split("-");
          dataParcela = new Date(vAno, vMes - 1, vDia);
          dataParcela.setMonth(dataParcela.getMonth() + index);
        }


        const boletoId = await addBoleto({
          empresa,
          valor: parseReal(valoresParcelas[index]) || 0,
          descricao,
          vencimento: dataParcela,
          linhaDigitavel: linhasDigitaveis[index] || "",
          pdf: pdfUrl,
          parcela: i,
          totalParcelas: parcelas,
          pago: false,
          tipoDespesa: "Fixa",
          numeroNF: arrayNumerosNF
        });

        if (!primeiroBoletoId) {
          primeiroBoletoId = boletoId;
        }

      }

      if (!primeiroBoletoId) {
        throw new Error("Boleto não criado");
      }

      for (const nota of notasSelecionadas) {

        await marcarNotaUsada(
          nota.id,
          primeiroBoletoId
        );

      }

      alert("Boletos criados com sucesso");

      setModal(false);
      setSelecionadas([]);

      carregar();

    } catch (erro) {

      console.error("ERRO:", erro);

      alert("Erro ao gerar boleto");

    }

  }

  if (role !== "admin") {
    return (
      <MainLayout>
        <div className="flex flex-col items-center justify-center h-[calc(100vh-200px)]">
          <div className="text-6xl mb-4">🔒</div>
          <h1 className="text-2xl font-bold mb-2">Acesso Restrito</h1>
          <p className="text-gray-400">Você não tem permissão para gerenciar notas fiscais.</p>
          <a href="/" className="mt-6 bg-blue-600 hover:bg-blue-700 px-6 py-2 rounded-full font-bold transition-all shadow-lg active:scale-95">
            Voltar ao Início
          </a>
        </div>
      </MainLayout>
    );
  }

  return (

    <MainLayout>

      <h1 className="text-xl sm:text-2xl font-semibold mb-4 sm:mb-6">
        Notas Fiscais
      </h1>

      {/* IMPORTAR XML E CÓDIGO DE BARRAS */}

      <div className="bg-gray-800 p-3 sm:p-4 rounded-xl mb-4 sm:mb-6 flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-4 border border-gray-700/60">

        <div className="w-full lg:w-auto min-w-0">
          <label className="block text-xs sm:text-sm text-gray-400 mb-1">Importar XML</label>
          <input
            type="file"
            accept=".xml"
            onChange={importarXML}
            className="bg-gray-700 p-2 rounded text-white w-full text-xs sm:text-sm"
          />
        </div>

        <div className="hidden lg:block text-gray-400">ou</div>

        <div className="w-full lg:w-auto">
          <label className="block text-xs sm:text-sm text-gray-400 mb-1">Leitor de Código de Barras (NF-e)</label>
          <button
            onClick={() => setModalBarcode(true)}
            className="w-full lg:w-auto bg-blue-600 hover:bg-blue-700 px-4 py-2.5 lg:py-2 rounded text-white font-medium text-sm"
          >
            Escanear Código de Barras
          </button>
        </div>

        <div className="hidden lg:block text-gray-400">ou</div>

        <div className="w-full lg:w-auto">
          <label className="block text-xs sm:text-sm text-gray-400 mb-1">Lançamento Manual</label>
          <button
            onClick={() => setModalManual(true)}
            className="w-full lg:w-auto bg-purple-600 hover:bg-purple-700 px-4 py-2.5 lg:py-2 rounded text-white font-medium text-sm"
          >
            Adicionar Manualmente
          </button>
        </div>

      </div>

      {/* FILTRO */}

      <div className="bg-gray-800 p-3 sm:p-4 rounded-xl mb-4 sm:mb-6 border border-gray-700/60">
        <label className="block text-xs sm:text-sm text-gray-400 mb-1">Buscar por Nota ou Empresa</label>
        <input 
          type="text"
          placeholder="Digite o número da nota ou o nome da empresa..."
          className="w-full bg-gray-700 p-2.5 sm:p-2 rounded text-white border border-gray-600 focus:outline-none focus:border-blue-500"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
        />
      </div>

      {/* LISTA */}

      <div className="bg-gray-800 p-3 sm:p-6 rounded-2xl border border-gray-700/60">
        <div className="lg:max-h-[240px] lg:overflow-y-auto lg:pr-2">

          {/* VISTA MOBILE (CARDS) */}
          <div className="lg:hidden space-y-2.5">
            {notas.filter(n =>
              n.numeroNF.toLowerCase().includes(filtro.toLowerCase()) ||
              n.empresa.toLowerCase().includes(filtro.toLowerCase())
            ).map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-xl border transition-colors ${
                  selecionadas.includes(n.id)
                    ? "bg-blue-900/20 border-blue-500/60"
                    : "bg-gray-900/60 border-gray-700"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={selecionadas.includes(n.id)}
                    onChange={() => toggleNota(n.id)}
                    className="mt-1 w-5 h-5 accent-blue-600 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start gap-2">
                      <div className="font-bold text-gray-100 text-sm leading-snug break-words">{n.empresa}</div>
                      <div className="font-bold text-green-400 text-sm whitespace-nowrap shrink-0 tabular-nums">
                        R$ {formatarReal(n.valor)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-2 border-t border-gray-800">
                      <div className="text-xs text-gray-400">
                        NF: <span className="text-gray-200 font-medium">{n.numeroNF}</span> ·{" "}
                        {n.data ? new Date(n.data + "T12:00:00").toLocaleDateString('pt-BR') : "-"}
                      </div>
                      <div className="flex gap-3 text-xs font-semibold">
                        <button
                          onClick={() => abrirEdicao(n)}
                          className="text-blue-400 hover:underline py-1"
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => excluir(n.id)}
                          disabled={role !== "admin"}
                          className={`${role === "admin" ? "text-red-400 hover:underline" : "text-gray-600 cursor-not-allowed"} py-1`}
                          title={role === "admin" ? "Excluir" : "Acesso Restrito"}
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {notas.filter(n =>
              n.numeroNF.toLowerCase().includes(filtro.toLowerCase()) ||
              n.empresa.toLowerCase().includes(filtro.toLowerCase())
            ).length === 0 && (
              <div className="text-center py-6 text-gray-400 text-sm">Nenhuma nota disponível.</div>
            )}
          </div>

          {/* VISTA DESKTOP (TABELA) */}
          <table className="hidden lg:table w-full">

            <thead>

              <tr className="border-b border-gray-600 text-left text-gray-400">

                <th></th>
                <th>NF</th>
                <th>Data</th>
                <th>Empresa</th>
                <th>Valor</th>
                <th>Ações</th>

              </tr>

            </thead>

            <tbody>

              {notas.filter(n => 
                n.numeroNF.toLowerCase().includes(filtro.toLowerCase()) || 
                n.empresa.toLowerCase().includes(filtro.toLowerCase())
              ).map((n) => (

                <tr
                  key={n.id}
                  className="border-b border-gray-700"
                >

                  <td>

                    <input
                      type="checkbox"
                      checked={selecionadas.includes(n.id)}
                      onChange={() => toggleNota(n.id)}
                    />

                  </td>

                  <td>{n.numeroNF}</td>

                  <td>
                    {n.data ? new Date(n.data + "T12:00:00").toLocaleDateString('pt-BR') : "-"}
                  </td>

                  <td>{n.empresa}</td>

                  <td>
                    R$ {formatarReal(n.valor)}
                  </td>

                  <td>

                    <button
                      onClick={() => abrirEdicao(n)}
                      className="text-blue-400 mr-4 hover:underline"
                    >
                      editar
                    </button>
                    <button
                      onClick={() => excluir(n.id)}
                      disabled={role !== "admin"}
                      className={`${role === "admin" ? "text-red-400 hover:underline" : "text-gray-600 cursor-not-allowed"}`}
                      title={role === "admin" ? "Excluir" : "Acesso Restrito"}
                    >
                      excluir
                    </button>


                  </td>

                </tr>

              ))}

            </tbody>

          </table>
        </div>

        <button
          onClick={() => setModal(true)}
          className="mt-5 sm:mt-6 w-full sm:w-auto bg-green-600 hover:bg-green-700 px-5 py-2.5 sm:py-2 rounded-lg font-semibold"
        >
          Criar fatura / boleto
        </button>

      </div>

      {/* MODAL */}

      {modal && (

        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">

          <div className="bg-gray-800 p-4 sm:p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl">

            <h2 className="text-xl mb-4">
              Gerar boletos
            </h2>

            <div className="flex gap-2 items-end mb-3">
              <div className="flex-1">
                <label className="block text-xs text-gray-400 mb-1">Número de Parcelas</label>
                <input
                  type="number"
                  placeholder="Parcelas"
                  value={parcelas}
                  min="1"
                  onChange={(e) =>
                    setParcelas(Math.max(1, Number(e.target.value)))
                  }
                  className="bg-gray-700 p-2 rounded w-full border border-gray-600 text-white"
                />
              </div>
            </div>

            <div className="mb-4 space-y-4 max-h-60 overflow-y-auto pr-2">
              {Array.from({ length: parcelas || 1 }).map((_, i) => (
                <div key={i} className="bg-gray-700/50 p-4 rounded border border-gray-600">
                  <h3 className="text-sm font-semibold mb-3 text-gray-200">Parcela {i + 1}</h3>
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <div>
                      <label className="text-[10px] text-gray-400 uppercase tracking-wider">Vencimento</label>
                      <input
                        type="date"
                        value={vencimentosParcelas[i] || ""}
                        onChange={(e) =>
                          setVencimentosParcelas({ ...vencimentosParcelas, [i]: e.target.value })
                        }
                        className="bg-gray-800 p-2 rounded w-full border border-gray-600 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-gray-400 uppercase tracking-wider">Valor (R$)</label>
                      <input
                        type="text"
                        value={valoresParcelas[i] || ""}
                        onChange={(e) =>
                          setValoresParcelas({ ...valoresParcelas, [i]: aplicarMascaraReal(e.target.value) })
                        }
                        className="bg-gray-800 p-2 rounded w-full border border-gray-600 text-white"
                      />
                    </div>
                  </div>
                  <input
                    placeholder="Linha digitável (opcional)"
                    value={linhasDigitaveis[i] || ""}
                    onChange={(e) =>
                      setLinhasDigitaveis({ ...linhasDigitaveis, [i]: cleanLinhaDigitavel(e.target.value) })
                    }
                    className="bg-gray-800 p-2 rounded w-full mb-3 border border-gray-600 text-white"
                  />
                  <label className="block mb-2 text-sm text-gray-400">
                    Anexar PDF do Boleto (Opcional)
                  </label>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e) =>
                      setPdfsBoletos({ ...pdfsBoletos, [i]: e.target.files[0] })
                    }
                    className="w-full text-sm text-gray-300"
                  />
                </div>
              ))}

            </div>

            <div className="flex gap-3">

              <button
                onClick={confirmarBoleto}
                className="bg-green-600 px-4 py-2 rounded"
              >
                Confirmar
              </button>

              <button
                onClick={() => setModal(false)}
                className="bg-gray-600 px-4 py-2 rounded"
              >
                Cancelar
              </button>

            </div>

          </div>

        </div>

      )}

      {/* MODAL CÓDIGO DE BARRAS */}

      {modalBarcode && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-gray-800 p-4 sm:p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl">
            <h2 className="text-lg sm:text-xl mb-4 font-bold text-blue-400">Adicionar via Código de Barras</h2>

            <label className="block text-gray-400 text-sm mb-1">Passe o leitor aqui (Chave 44 dígitos)</label>
            <input
              autoFocus
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={barcode}
              onChange={handleBarcodeChange}
              onKeyDown={handleBarcodeKeyDown}
              placeholder="Escaneie o código de barras..."
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-gray-400 text-sm mb-1">Número NF</label>
                <input
                  className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
                  value={bcNumero}
                  onChange={(e) => setBcNumero(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-gray-400 text-sm mb-1">CNPJ</label>
                <input
                  className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
                  value={bcCnpj}
                  onChange={(e) => setBcCnpj(e.target.value)}
                />
              </div>
            </div>

            <label className="block text-gray-400 text-sm mb-1">Empresa</label>
            <input
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={bcEmpresa}
              onChange={(e) => setBcEmpresa(e.target.value)}
              placeholder="Nome da empresa..."
            />

            <label className="block text-gray-400 text-sm mb-1">Valor da NF (R$)</label>
            <input
              type="number"
              step="0.01"
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={bcValor}
              onChange={(e) => setBcValor(e.target.value)}
              placeholder="0.00"
            />

            <label className="block text-gray-400 text-sm mb-1">Data da Nota</label>
            <input
              type="date"
              className="bg-gray-700 p-2 rounded w-full mb-4 text-white"
              value={bcData}
              onChange={(e) => setBcData(e.target.value)}
            />

            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => setModalBarcode(false)}
                className="bg-gray-600 hover:bg-gray-700 px-4 py-2 rounded font-semibold text-white"
              >
                Cancelar
              </button>
              <button
                onClick={salvarBarcode}
                className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded font-semibold text-white"
              >
                Salvar Nota
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MANUAL */}

      {modalManual && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-gray-800 p-4 sm:p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl">
            <h2 className="text-lg sm:text-xl mb-4 font-bold text-purple-400">Adicionar Nota Manual</h2>

            <label className="block text-gray-400 text-sm mb-1">Número da Nota</label>
            <input
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={manualNumero}
              onChange={(e) => setManualNumero(e.target.value)}
              placeholder="Ex: 12345"
            />

            <label className="block text-gray-400 text-sm mb-1">Pesquisar Empresa</label>
            <input
              className="bg-gray-700 p-2 rounded w-full mb-2 text-white"
              value={buscaEmpresa}
              onChange={(e) => setBuscaEmpresa(e.target.value)}
              placeholder="Digite o nome da empresa..."
            />
            
            {buscaEmpresa && !manualEmpresa && (
              <div className="bg-gray-700 rounded mb-3 max-h-40 overflow-y-auto border border-gray-600">
                {empresas.filter(e => e.razao?.toLowerCase().includes(buscaEmpresa.toLowerCase())).map(e => (
                  <div 
                    key={e.id}
                    className="p-2 hover:bg-gray-600 cursor-pointer text-sm border-b border-gray-700 last:border-0"
                    onClick={() => {
                      setManualEmpresa(e);
                      setBuscaEmpresa(e.razao);
                    }}
                  >
                    {e.razao} {e.cnpj ? `(${e.cnpj})` : ''}
                  </div>
                ))}
              </div>
            )}

            {manualEmpresa && (
              <div className="bg-gray-900/50 p-2 rounded mb-3 text-sm text-green-400 border border-green-900/50 flex justify-between items-center">
                <span>Empresa: <strong>{manualEmpresa.razao}</strong></span>
                <button 
                  className="text-xs text-gray-400 hover:text-white"
                  onClick={() => {
                    setManualEmpresa(null);
                    setBuscaEmpresa("");
                  }}
                >
                  alterar
                </button>
              </div>
            )}

            <label className="block text-gray-400 text-sm mb-1">Valor da Nota (R$)</label>
            <input
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white"
              value={manualValor}
              onChange={(e) => setManualValor(aplicarMascaraReal(e.target.value))}
              placeholder="0,00"
            />

            <label className="block text-gray-400 text-sm mb-1">Data da Nota</label>
            <input
              type="date"
              className="bg-gray-700 p-2 rounded w-full mb-4 text-white"
              value={manualData}
              onChange={(e) => setManualData(e.target.value)}
            />

            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => {
                  setModalManual(false);
                  setManualNumero("");
                  setManualValor("");
                  setManualData("");
                  setManualEmpresa(null);
                  setBuscaEmpresa("");
                }}
                className="bg-gray-600 hover:bg-gray-700 px-4 py-2 rounded font-semibold text-white"
              >
                Cancelar
              </button>
              <button
                onClick={salvarManual}
                className="bg-green-600 hover:bg-green-700 px-4 py-2 rounded font-semibold text-white"
              >
                Salvar Nota
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIÇÃO */}

      {modalEdit && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-gray-800 p-4 sm:p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl font-sans">
            <h2 className="text-lg sm:text-xl mb-4 font-bold text-blue-400">Editar Nota</h2>

            <label className="block text-gray-400 text-sm mb-1">Número da Nota</label>
            <input
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white border border-gray-600 focus:outline-none focus:border-blue-500"
              value={editNumero}
              onChange={(e) => setEditNumero(e.target.value)}
            />

            <label className="block text-gray-400 text-sm mb-1">Valor da Nota (R$)</label>
            <input
              className="bg-gray-700 p-2 rounded w-full mb-3 text-white border border-gray-600 focus:outline-none focus:border-blue-500"
              value={editValor}
              onChange={(e) => setEditValor(aplicarMascaraReal(e.target.value))}
            />

            <label className="block text-gray-400 text-sm mb-1">Data da Nota</label>
            <input
              type="date"
              className="bg-gray-700 p-2 rounded w-full mb-4 text-white border border-gray-600 focus:outline-none focus:border-blue-500"
              value={editData}
              onChange={(e) => setEditData(e.target.value)}
            />

            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => setModalEdit(false)}
                className="bg-gray-600 hover:bg-gray-700 px-4 py-2 rounded font-semibold text-white transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={salvarEdicao}
                className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded font-semibold text-white transition-colors"
              >
                Salvar Alterações
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAÇÃO XML */}
      {modalXML && xmlData && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-gray-800 p-4 sm:p-6 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto border border-gray-700 shadow-2xl">
            <h2 className="text-lg sm:text-xl mb-4 font-bold text-blue-400">Confirmar Importação XML</h2>

            <div className="bg-gray-900/50 p-4 rounded-lg mb-4 space-y-2 border border-gray-700">
              <p className="text-sm text-gray-400">Nota: <span className="text-white font-medium">{xmlData.numero}</span></p>
              <p className="text-sm text-gray-400">Empresa: <span className="text-white font-medium">{xmlData.empresa}</span></p>
              <p className="text-sm text-gray-400">Valor: <span className="text-white font-medium">R$ {formatarReal(xmlData.valor)}</span></p>
            </div>

            <label className="block text-gray-400 text-sm mb-1">Data da Nota</label>
            <input
              type="date"
              className="bg-gray-700 p-2 rounded w-full mb-4 text-white border border-gray-600 focus:outline-none focus:border-blue-500"
              value={xmlDate}
              onChange={(e) => setXmlDate(e.target.value)}
            />

            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => {
                  setModalXML(false);
                  setXmlData(null);
                }}
                className="bg-gray-600 hover:bg-gray-700 px-4 py-2 rounded font-semibold text-white transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={salvarXML}
                className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded font-semibold text-white transition-colors"
              >
                Confirmar Nota
              </button>
            </div>
          </div>
        </div>
      )}

    </MainLayout>

  );

}