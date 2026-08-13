import { useContext, useEffect, useState } from "react";
import { AuthContext } from "../AuthContext";
import {
  getActiveSetting,
  saveSetting,
  testChat,
  getSerpApiKeyStatus,
  saveSerpApiKey,
  deleteSerpApiKey,
} from "../llmSettingsApi";
import "../LLMSettingsPage.css";

// Model DIKUNCI per provider -- samain persis dengan FIXED_MODELS di
// app/user/routes.py. Ini cuma buat DITAMPILIN, gak pernah dikirim ke
// server (backend yang nentuin model-nya sendiri berdasarkan provider).
// Ollama gak butuh input apapun (needsKey: false) -- selalu pakai instance
// Ollama dedicated dari server, user cuma tinggal pilih doang.
const PROVIDERS = [
  { id: "ollama", label: "Ollama", model: "qwen3:14b", needsKey: false },
  { id: "gemini", label: "Gemini", model: "gemini-2.5-flash", needsKey: true },
  { id: "groq", label: "Groq", model: "openai/gpt-oss-120b", needsKey: true },
];

export default function LLMSettingsPage() {
  const { jwt } = useContext(AuthContext);

  const [provider, setProvider] = useState("ollama");
  const [apiKey, setApiKey] = useState("");
  const [saveStatus, setSaveStatus] = useState("idle"); // idle | loading | done | error
  const [saveError, setSaveError] = useState("");

  const [active, setActive] = useState(null);
  const [activeStatus, setActiveStatus] = useState("idle");

  // Field key provider dikunci (disabled) kalau provider yang lagi dipilih
  // itu SAMA PERSIS dengan provider yang lagi aktif DAN emang udah punya
  // key tersimpan -- klik "Edit" buat buka kuncinya.
  const [llmKeyEditing, setLlmKeyEditing] = useState(false);

  const [testStatus, setTestStatus] = useState("idle");
  const [testResult, setTestResult] = useState("");
  const [testError, setTestError] = useState("");

  // SerpAPI key -- terpisah dari provider LLM di atas, dipakai job-matching-app.
  const [serpApiKey, setSerpApiKey] = useState("");
  const [hasSerpApiKey, setHasSerpApiKey] = useState(false);
  const [serpKeyLength, setSerpKeyLength] = useState(null);
  const [serpKeyEditing, setSerpKeyEditing] = useState(false);
  const [serpSaveStatus, setSerpSaveStatus] = useState("idle");
  const [serpSaveError, setSerpSaveError] = useState("");

  const currentProvider = PROVIDERS.find((p) => p.id === provider);
  const hasKeyForCurrentProvider = active?.provider === provider && active?.has_api_key;
  const llmKeyLocked = hasKeyForCurrentProvider && !llmKeyEditing;
  const serpKeyLocked = hasSerpApiKey && !serpKeyEditing;

  async function loadActive() {
    setActiveStatus("loading");
    try {
      const result = await getActiveSetting(jwt);
      setActive(result);
      if (result) setProvider(result.provider);
      setActiveStatus("done");
    } catch {
      setActiveStatus("error");
    }
  }

  async function loadSerpApiKeyStatus() {
    try {
      const result = await getSerpApiKeyStatus(jwt);
      setHasSerpApiKey(result.has_api_key);
      setSerpKeyLength(result.key_length);
    } catch {
      // gagal muat status bukan blocker
    }
  }

  useEffect(() => {
    loadActive();
    loadSerpApiKeyStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSelectProvider(id) {
    setProvider(id);
    setApiKey("");
    setLlmKeyEditing(false);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaveStatus("loading");
    setSaveError("");
    try {
      await saveSetting(jwt, { provider, apiKey });
      setApiKey(""); // gak perlu disimpan di state lagi setelah kekirim
      setLlmKeyEditing(false);
      setSaveStatus("done");
      loadActive();
    } catch (err) {
      setSaveError(err.message);
      setSaveStatus("error");
    }
  }

  async function handleClearLlmKey() {
    setSaveStatus("loading");
    setSaveError("");
    try {
      // Simpan ulang provider yang sama tapi api_key kosong -- baris baru
      // tanpa key personal, otomatis fallback ke key server (kalau ada).
      await saveSetting(jwt, { provider, apiKey: "" });
      setLlmKeyEditing(false);
      setSaveStatus("idle");
      loadActive();
    } catch (err) {
      setSaveError(err.message);
      setSaveStatus("error");
    }
  }

  async function handleTest() {
    setTestStatus("loading");
    setTestError("");
    try {
      const result = await testChat(jwt, [{ role: "user", content: "Halo, coba jawab singkat aja buat tes koneksi." }]);
      setTestResult(result.reply);
      setTestStatus("done");
    } catch (err) {
      setTestError(err.message);
      setTestStatus("error");
    }
  }

  async function handleSaveSerpApiKey(e) {
    e.preventDefault();
    const trimmed = serpApiKey.trim();
    if (!trimmed) return;
    setSerpSaveStatus("loading");
    setSerpSaveError("");
    try {
      await saveSerpApiKey(jwt, trimmed);
      setSerpApiKey("");
      setHasSerpApiKey(true);
      setSerpKeyLength(trimmed.length);
      setSerpKeyEditing(false);
      setSerpSaveStatus("done");
    } catch (err) {
      setSerpSaveError(err.message);
      setSerpSaveStatus("error");
    }
  }

  async function handleDeleteSerpApiKey() {
    setSerpSaveStatus("loading");
    setSerpSaveError("");
    try {
      await deleteSerpApiKey(jwt);
      setHasSerpApiKey(false);
      setSerpKeyLength(null);
      setSerpKeyEditing(false);
      setSerpSaveStatus("idle");
    } catch (err) {
      setSerpSaveError(err.message);
      setSerpSaveStatus("error");
    }
  }

  return (
    <main className="dashboard llm-settings-page">
      <h1>LLM Settings</h1>
      <p className="page-sub">Pilih provider AI pribadimu, dipakai buat fitur-fitur yang manggil AI.</p>

      {activeStatus === "done" && (
        <section className="riasec-panel">
          <div className="riasec-label">Model aktif sekarang</div>
          {active ? (
            <p className="riasec-hint">
              <b>{active.provider}</b> — <b>{active.model}</b>
              {active.has_api_key ? " (pakai API key personal)" : " (gak ada API key tersimpan)"}
            </p>
          ) : (
            <p className="riasec-hint">Belum ada setting tersimpan.</p>
          )}
        </section>
      )}

      <section className="riasec-panel">
        <div className="riasec-label">Provider</div>
        <div className="llm-provider-modes">
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`riasec-mode ${provider === p.id ? "on" : ""}`}
              onClick={() => handleSelectProvider(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="kompetensi-form llm-settings-form">
          <div className="llm-field-label">
            Model
            <div className="llm-fixed-model">{currentProvider.model}</div>
          </div>

          {currentProvider.needsKey && (
            <label className="llm-field-label">
              API Key personal <span className="llm-optional">(opsional kalau server udah ada default)</span>
              <div className="llm-key-row">
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  disabled={llmKeyLocked}
                  placeholder={llmKeyLocked ? "•".repeat(active?.key_length || 12) : "API key kamu"}
                />
                {llmKeyLocked && (
                  <>
                    <button type="button" className="riasec-ghost" onClick={() => setLlmKeyEditing(true)}>
                      Edit
                    </button>
                    <button type="button" className="riasec-ghost" onClick={handleClearLlmKey} disabled={saveStatus === "loading"}>
                      Hapus (pakai punya server)
                    </button>
                  </>
                )}
              </div>
            </label>
          )}

          {!llmKeyLocked && (
            <div className="llm-key-actions">
              <button type="submit" className="riasec-go" disabled={saveStatus === "loading"}>
                {saveStatus === "loading" ? <span className="riasec-spin" /> : "Simpan"}
              </button>
              {hasKeyForCurrentProvider && llmKeyEditing && (
                <button
                  type="button"
                  className="riasec-ghost"
                  onClick={() => {
                    setLlmKeyEditing(false);
                    setApiKey("");
                  }}
                >
                  Batal
                </button>
              )}
            </div>
          )}
        </form>
        {saveStatus === "error" && <p className="kompetensi-error">{saveError}</p>}
        {saveStatus === "done" && <p className="riasec-hint">Tersimpan dan langsung jadi aktif.</p>}
      </section>

      <section className="riasec-panel">
        <div className="riasec-label">SerpAPI Key (buat Job Matching)</div>
        <p className="riasec-hint">
          {hasSerpApiKey ? "Kamu udah punya SerpAPI key personal tersimpan." : "Belum ada SerpAPI key personal -- Job Matching bakal pakai key server bersama."}
        </p>
        <form onSubmit={handleSaveSerpApiKey} className="kompetensi-form llm-settings-form">
          <label className="llm-field-label">
            API Key SerpAPI
            <div className="llm-key-row">
              <input
                type="password"
                value={serpApiKey}
                onChange={(e) => setSerpApiKey(e.target.value)}
                disabled={serpKeyLocked}
                placeholder={serpKeyLocked ? "•".repeat(serpKeyLength || 12) : "API key SerpAPI kamu"}
              />
              {serpKeyLocked && (
                <button type="button" className="riasec-ghost" onClick={() => setSerpKeyEditing(true)}>
                  Edit
                </button>
              )}
            </div>
          </label>

          {!serpKeyLocked && (
            <div className="llm-key-actions">
              <button type="submit" className="riasec-go" disabled={serpSaveStatus === "loading" || !serpApiKey.trim()}>
                {serpSaveStatus === "loading" ? <span className="riasec-spin" /> : "Simpan"}
              </button>
              {hasSerpApiKey && serpKeyEditing && (
                <button
                  type="button"
                  className="riasec-ghost"
                  onClick={() => {
                    setSerpKeyEditing(false);
                    setSerpApiKey("");
                  }}
                >
                  Batal
                </button>
              )}
            </div>
          )}

          {hasSerpApiKey && (
            <button
              type="button"
              className="riasec-ghost"
              onClick={handleDeleteSerpApiKey}
              disabled={serpSaveStatus === "loading"}
            >
              Hapus (pakai punya server)
            </button>
          )}
        </form>
        {serpSaveStatus === "error" && <p className="kompetensi-error">{serpSaveError}</p>}
        {serpSaveStatus === "done" && <p className="riasec-hint">Tersimpan.</p>}
      </section>

      <section className="riasec-panel">
        <div className="riasec-label">Tes koneksi</div>
        <button type="button" className="riasec-ghost" onClick={handleTest} disabled={testStatus === "loading"}>
          {testStatus === "loading" ? <span className="riasec-spin" /> : "Kirim pesan tes"}
        </button>
        {testStatus === "error" && <p className="kompetensi-error">{testError}</p>}
        {testStatus === "done" && <p className="riasec-reason">{testResult}</p>}
      </section>
    </main>
  );
}