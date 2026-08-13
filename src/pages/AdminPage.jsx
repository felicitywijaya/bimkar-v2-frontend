import { useContext, useEffect, useState } from "react";
import { AuthContext } from "../AuthContext";
import { getLlmSettings, setLlmSettings, uploadKurikulum } from "../adminApi";
import "../adminPage.css";

export default function AdminPage() {
  const { jwt } = useContext(AuthContext);

  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [loadStatus, setLoadStatus] = useState("loading"); // loading | done | error
  const [loadError, setLoadError] = useState("");

  const [saveStatus, setSaveStatus] = useState("idle"); // idle | loading | done | error
  const [saveError, setSaveError] = useState("");
  const [savedAt, setSavedAt] = useState(null);

  const [kurikulumFile, setKurikulumFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState("idle");
  const [uploadError, setUploadError] = useState("");
  const [uploadResult, setUploadResult] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const current = await getLlmSettings(jwt);
        if (current) {
          setModel(current.model);
          setBaseUrl(current.base_url);
        }
        setLoadStatus("done");
      } catch (err) {
        setLoadError(err.message);
        setLoadStatus("error");
      }
    })();
  }, [jwt]);

  async function handleSaveSettings(e) {
    e.preventDefault();
    if (!model.trim() || !baseUrl.trim()) return;
    setSaveStatus("loading");
    setSaveError("");
    try {
      const result = await setLlmSettings(jwt, { model: model.trim(), base_url: baseUrl.trim() });
      setSavedAt(result.updated_at);
      setSaveStatus("done");
    } catch (err) {
      setSaveError(err.message);
      setSaveStatus("error");
    }
  }

  async function handleUploadKurikulum(e) {
    e.preventDefault();
    if (!kurikulumFile) return;
    setUploadStatus("loading");
    setUploadError("");
    try {
      const result = await uploadKurikulum(jwt, kurikulumFile);
      setUploadResult(result);
      setUploadStatus("done");
    } catch (err) {
      setUploadError(err.message);
      setUploadStatus("error");
    }
  }

  return (
    <main className="dashboard admin-page">
      <h1>Admin</h1>
      <p className="page-sub">Setting default LLM untuk semua layanan, dan upload dokumen kurikulum.</p>

      <section className="riasec-panel">
        <div className="riasec-label">LLM default</div>
        {loadStatus === "loading" && <p className="riasec-hint">Memuat setting saat ini…</p>}
        {loadStatus === "error" && <p className="admin-error">{loadError}</p>}
        {loadStatus === "done" && (
          <form onSubmit={handleSaveSettings} className="admin-form">
            <label>
              Model
              <input
                type="text"
                placeholder="mis. gpt-oss:20b"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </label>
            <label>
              Base URL
              <input
                type="text"
                placeholder="mis. https://ollama-local.gpu3.petra.ac.id (host polos, tanpa /v1)"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
            </label>
            <button type="submit" className="riasec-go" disabled={saveStatus === "loading"}>
              {saveStatus === "loading" ? <span className="riasec-spin" /> : "Simpan"}
            </button>
          </form>
        )}
        {saveStatus === "error" && <p className="admin-error">{saveError}</p>}
        {saveStatus === "done" && (
          <p className="riasec-hint">
            Tersimpan. Layanan akan memakai setting baru dalam ~1 menit (cache internal).
          </p>
        )}
        <p className="admin-note">
          Berlaku untuk Personality Analysis, RIASEC, dan Kompetensi. Interview dan Roleplay
          pakai agent terpisah dan tidak terpengaruh setting ini.
        </p>
      </section>

      <section className="riasec-panel">
        <div className="riasec-label">Dokumen kurikulum (PDF)</div>
        <form onSubmit={handleUploadKurikulum} className="admin-form">
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => setKurikulumFile(e.target.files?.[0] || null)}
          />
          <button type="submit" className="riasec-go" disabled={uploadStatus === "loading"}>
            {uploadStatus === "loading" ? <span className="riasec-spin" /> : "Upload"}
          </button>
        </form>
        {uploadStatus === "error" && <p className="admin-error">{uploadError}</p>}
        {uploadStatus === "done" && uploadResult && (
          <p className="riasec-hint">
            Tersimpan — <b>{uploadResult.filename}</b> ({uploadResult.text_length} karakter teks diekstrak).
          </p>
        )}
      </section>
    </main>
  );
}
