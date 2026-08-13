import { useEffect, useRef, useState } from "react";
import { uploadPdf, roleplayChat, revisePrompt } from "../roleplayApi";
import "../roleplayPage.css";

const ROLEPLAY_DURATION_SECONDS = 15 * 60;

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function RoleplayPage() {
  const [step, setStep] = useState("upload"); // upload | select | test | final

  const [file, setFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState("idle");
  const [uploadError, setUploadError] = useState("");
  const [caseStudies, setCaseStudies] = useState([]);

  const [selectedCase, setSelectedCase] = useState(null);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatStatus, setChatStatus] = useState("idle");
  const [chatError, setChatError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(ROLEPLAY_DURATION_SECONDS);
  const timerRef = useRef(null);
  const chatEndRef = useRef(null);

  const [revisionRequest, setRevisionRequest] = useState("");
  const [reviseStatus, setReviseStatus] = useState("idle");
  const [reviseError, setReviseError] = useState("");
  const [copyLabel, setCopyLabel] = useState("Copy prompt");

  useEffect(() => {
    if (step !== "test") return;
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [step]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploadStatus("loading");
    setUploadError("");
    try {
      const data = await uploadPdf(file);
      setCaseStudies(data.case_studies);
      setStep("select");
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploadStatus("idle");
    }
  }

  async function startTest(caseStudy) {
    setSelectedCase(caseStudy);
    setSecondsLeft(ROLEPLAY_DURATION_SECONDS);
    setChatError("");
    const firstMessages = [{ role: "user", content: caseStudy.prompt }];
    setMessages(firstMessages);
    setStep("test");
    setChatStatus("loading");
    try {
      const data = await roleplayChat(firstMessages);
      setMessages([...firstMessages, { role: "assistant", content: data.reply }]);
    } catch (err) {
      setChatError(err.message);
    } finally {
      setChatStatus("idle");
    }
  }

  async function handleSendChat(e) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const updated = [...messages, { role: "user", content: chatInput.trim() }];
    setMessages(updated);
    setChatInput("");
    setChatStatus("loading");
    setChatError("");
    try {
      const data = await roleplayChat(updated);
      setMessages([...updated, { role: "assistant", content: data.reply }]);
    } catch (err) {
      setChatError(err.message);
    } finally {
      setChatStatus("idle");
    }
  }

  async function handleRevise(e) {
    e.preventDefault();
    if (!revisionRequest.trim()) return;
    setReviseStatus("loading");
    setReviseError("");
    try {
      const data = await revisePrompt(selectedCase.prompt, revisionRequest.trim());
      const revisedCase = { ...selectedCase, prompt: data.prompt };
      setRevisionRequest("");
      // Versi baru WAJIB dites ulang -- balik ke step "test" dengan prompt baru.
      await startTest(revisedCase);
    } catch (err) {
      setReviseError(err.message);
    } finally {
      setReviseStatus("idle");
    }
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(selectedCase.prompt);
    setCopyLabel("Tersalin!");
    setTimeout(() => setCopyLabel("Copy prompt"), 1500);
  }

  return (
    <main className="dashboard roleplay-page">
      <h1>Roleplay Studi Kasus</h1>
      <p className="page-sub">Upload studi kasus, pilih skenario, tes dulu, baru final.</p>

      {step === "upload" && (
        <section className="riasec-panel">
          <div className="riasec-label">Upload PDF studi kasus</div>
          <form onSubmit={handleUpload} className="kompetensi-form">
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <button type="submit" className="riasec-go" disabled={!file || uploadStatus === "loading"}>
              {uploadStatus === "loading" ? <span className="riasec-spin" /> : "Generate 3 Skenario"}
            </button>
          </form>
          {uploadStatus === "loading" && (
            <p className="riasec-hint">Sedang generate 3 skenario paralel — bisa 1-2 menit.</p>
          )}
          {uploadError && <p className="kompetensi-error">{uploadError}</p>}
        </section>
      )}

      {step === "select" && (
        <div className="roleplay-case-grid">
          {caseStudies.map((cs, i) => (
            <section className="riasec-panel" key={i}>
              <h3>{cs.judul}</h3>
              <p className="riasec-hint">{cs.deskripsi}</p>

              <div className="kompetensi-subsection">
                <h4>Konteks kasus</h4>
                <p>{cs.konteks_kasus}</p>
              </div>

              <div className="kompetensi-subsection">
                <h4>Peran peserta</h4>
                <ul className="kompetensi-list">
                  {cs.peran_peserta.map((p, j) => (
                    <li key={j}><b>{p.peserta}:</b> {p.peran}</li>
                  ))}
                </ul>
              </div>

              <div className="kompetensi-subsection">
                <h4>Tujuan pembelajaran</h4>
                <ul className="kompetensi-list">
                  {cs.tujuan_pembelajaran.map((t, j) => <li key={j}>{t}</li>)}
                </ul>
              </div>

              <div className="kompetensi-subsection">
                <h4>Alur pelaksanaan</h4>
                <ol className="kompetensi-list">
                  {cs.alur_pelaksanaan.map((a, j) => <li key={j}>{a}</li>)}
                </ol>
              </div>

              <div className="kompetensi-subsection">
                <h4>Rubrik penilaian</h4>
                <div className="kompetensi-table-wrap">
                  <table className="kompetensi-table rubrik-table">
                    <thead>
                      <tr><th>Aspek</th><th>Indikator</th><th>Skala</th><th>Bobot</th></tr>
                    </thead>
                    <tbody>
                      {cs.rubrik_penilaian.map((r, j) => (
                        <tr key={j}>
                          <td>{r.aspek}</td>
                          <td>{r.indikator}</td>
                          <td>{r.skala}</td>
                          <td>{r.bobot}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <button type="button" className="riasec-go roleplay-select-btn" onClick={() => startTest(cs)}>
                Tes roleplay ini
              </button>
            </section>
          ))}
        </div>
      )}

      {step === "test" && selectedCase && (
        <section className="riasec-panel">
          <div className="roleplay-test-header">
            <div className="riasec-label">Tes roleplay — {selectedCase.judul}</div>
            <span className={`roleplay-timer ${secondsLeft <= 60 ? "low" : ""}`}>{formatTime(secondsLeft)}</span>
          </div>

          <div className="roleplay-chat-window">
            {messages.map((m, i) => (
              <div key={i} className={`roleplay-msg ${m.role}`}>{m.content}</div>
            ))}
            {chatStatus === "loading" && <div className="roleplay-msg assistant"><span className="riasec-spin" /></div>}
            <div ref={chatEndRef} />
          </div>
          {chatError && <p className="kompetensi-error">{chatError}</p>}

          <form onSubmit={handleSendChat} className="roleplay-chat-form">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Balas di sini..."
            />
            <button type="submit" className="riasec-go" disabled={chatStatus === "loading"}>Kirim</button>
          </form>

          <div className="roleplay-test-actions">
            <button type="button" className="riasec-ghost" onClick={() => setStep("select")}>
              ← Pilih skenario lain
            </button>
            <button type="button" className="riasec-go" onClick={() => setStep("final")}>
              Sesuai, lanjut ke final →
            </button>
          </div>
        </section>
      )}

      {step === "final" && selectedCase && (
        <section className="riasec-panel">
          <div className="riasec-label">Prompt final</div>
          <pre className="roleplay-final-prompt">{selectedCase.prompt}</pre>
          <button type="button" className="riasec-ghost" onClick={handleCopy}>{copyLabel}</button>

          <div className="kompetensi-subsection">
            <h4>Revisi (opsional)</h4>
            <form onSubmit={handleRevise} className="kompetensi-form">
              <input
                type="text"
                value={revisionRequest}
                onChange={(e) => setRevisionRequest(e.target.value)}
                placeholder="Misal: buat gaya bicaranya lebih santai"
              />
              <button type="submit" className="riasec-go" disabled={reviseStatus === "loading"}>
                {reviseStatus === "loading" ? <span className="riasec-spin" /> : "Revisi & tes ulang"}
              </button>
            </form>
            {reviseError && <p className="kompetensi-error">{reviseError}</p>}
            <p className="riasec-hint">Versi hasil revisi wajib dites ulang dulu sebelum final lagi.</p>
          </div>
        </section>
      )}
    </main>
  );
}