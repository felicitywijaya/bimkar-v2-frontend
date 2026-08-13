import { useContext, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AuthContext } from "../AuthContext";
import { generateCv, getCv, listCvs, downloadCvPdf, getProfile, saveProfile, updateCv } from "../cvGeneratorApi";
import "../CVGeneratorPage.css";

// Teks yang bisa diklik & diedit LANGSUNG ditempat (kayak dokumen beneran,
// bukan kotak input terpisah). Commit ke state pas blur (bukan tiap ketikan),
// biar gak ke-reset cursor-nya pas React re-render.
function Editable({ value, onCommit, className, placeholder, multiline }) {
  const ref = useRef(null);
  const Tag = multiline ? "div" : "span";
  return (
    <Tag
      ref={ref}
      className={`cv-editable ${className || ""} ${!value ? "cv-editable-empty" : ""}`}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      onBlur={(e) => onCommit(e.currentTarget.innerText.trim())}
      onKeyDown={(e) => {
        if (!multiline && e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    >
      {value}
    </Tag>
  );
}

export default function CVGeneratorPage() {
  const { jwt } = useContext(AuthContext);
  const [searchParams] = useSearchParams();

  const [jobTitle, setJobTitle] = useState(searchParams.get("job") || "");
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [cvData, setCvData] = useState(null);
  const [error, setError] = useState("");

  const [savedList, setSavedList] = useState([]);

  // Konteks dari Job Matching (?job=&company=&link=&desc=) -- ditampilin dulu
  // buat DIKONFIRMASI, gak langsung generate otomatis.
  const [pendingContext, setPendingContext] = useState(null);

  const [pdfStatus, setPdfStatus] = useState("idle");
  const [pdfError, setPdfError] = useState("");

  // Preview CV bisa diedit langsung -- isDirty nandain ada perubahan yang
  // BELUM dikonfirmasi/disimpen (beda dari hasil generate/CV tersimpan terakhir).
  const [isDirty, setIsDirty] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState("idle");
  const [confirmError, setConfirmError] = useState("");

  // Input kecil buat nambah item baru ke chip-list (hard_skills/soft_skills/relevant_courses).
  const [newTagInputs, setNewTagInputs] = useState({ hard_skills: "", soft_skills: "", relevant_courses: "" });

  function updateCvField(key, value) {
    setCvData((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  }

  function updateEducationField(key, value) {
    setCvData((prev) => ({ ...prev, education: { ...(prev.education || {}), [key]: value } }));
    setIsDirty(true);
  }

  function removeTagItem(key, index) {
    setCvData((prev) => ({ ...prev, [key]: (prev[key] || []).filter((_, i) => i !== index) }));
    setIsDirty(true);
  }

  function addTagItem(key, value) {
    if (!value.trim()) return;
    setCvData((prev) => ({ ...prev, [key]: [...(prev[key] || []), value.trim()] }));
    setIsDirty(true);
  }

  function updateExperienceField(index, key, value) {
    setCvData((prev) => {
      const experience = [...(prev.experience || [])];
      experience[index] = { ...experience[index], [key]: value };
      return { ...prev, experience };
    });
    setIsDirty(true);
  }

  function addExperienceRow() {
    setCvData((prev) => ({ ...prev, experience: [...(prev.experience || []), { title: "", description: "" }] }));
    setIsDirty(true);
  }

  function removeExperienceRow(index) {
    setCvData((prev) => ({ ...prev, experience: (prev.experience || []).filter((_, i) => i !== index) }));
    setIsDirty(true);
  }

  async function handleConfirmEdit() {
    setConfirmStatus("loading");
    setConfirmError("");
    try {
      await updateCv(jwt, jobTitle, cvData);
      setIsDirty(false);
      setConfirmStatus("done");
      loadSavedList();
    } catch (err) {
      setConfirmError(err.message);
      setConfirmStatus("error");
    }
  }

  // Profil kontak diinput SENDIRI oleh user (bukan dari Moodle/personality_analysis).
  const [profile, setProfile] = useState({ name: "", email: "", linkedin: "", portfolio: "", phone: "", institution: "" });
  const hasContactInfo = profile.name.trim() && profile.email.trim();
  const [profileStatus, setProfileStatus] = useState("idle");
  const [profileError, setProfileError] = useState("");

  async function showSavedCv(title) {
    setJobTitle(title);
    setPendingContext(null);
    setStatus("loading");
    setError("");
    setIsDirty(false);
    setConfirmStatus("idle");
    try {
      const result = await getCv(jwt, title);
      setCvData(result?.cv_data || null);
      setStatus("done");
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  }

  async function loadSavedList() {
    try {
      const result = await listCvs(jwt);
      setSavedList(result.cvs);
      return result.cvs;
    } catch {
      // gagal muat daftar bukan blocker
      return [];
    }
  }

  useEffect(() => {
    (async () => {
      const cvs = await loadSavedList();
      // Kalau bukan datang dari Job Matching (gak ada ?job= di URL) dan udah
      // ada CV tersimpan sebelumnya, langsung tampilin yang PALING BARU --
      // gak perlu klik apapun lagi buat lihat CV yang udah pernah dibuat.
      if (!searchParams.get("job") && cvs.length > 0) {
        showSavedCv(cvs[0].job_title);
      }
    })();
    (async () => {
      try {
        const result = await getProfile(jwt);
        setProfile({
          name: result.profile.name || "",
          email: result.profile.email || "",
          linkedin: result.profile.linkedin || "",
          portfolio: result.profile.portfolio || "",
          phone: result.profile.phone || "",
          institution: result.profile.institution || "",
        });
      } catch {
        // gagal muat profil bukan blocker -- field tetep kosong, bisa diisi manual
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Halaman ini "keep-alive" (gak pernah unmount pas pindah tab), jadi efek
    // ini WAJIB jalan tiap query param berubah -- bukan cuma sekali pas mount.
    const jobFromUrl = searchParams.get("job");
    if (!jobFromUrl) return;
    setJobTitle(jobFromUrl);

    const companyFromUrl = searchParams.get("company");
    const linkFromUrl = searchParams.get("link");
    const descFromUrl = searchParams.get("desc");

    if (companyFromUrl || linkFromUrl) {
      // Datang dari tombol "Buat CV untuk lowongan ini" -- tampilin dulu buat
      // dikonfirmasi, JANGAN langsung generate.
      setPendingContext({ jobTitle: jobFromUrl, company: companyFromUrl, link: linkFromUrl, desc: descFromUrl });
      setCvData(null);
      setStatus("idle");
      return;
    }

    setPendingContext(null);
    setStatus("loading");
    setIsDirty(false);
    setConfirmStatus("idle");
    (async () => {
      try {
        const existing = await getCv(jwt, jobFromUrl);
        setCvData(existing?.cv_data || null);
        setStatus(existing ? "done" : "idle");
      } catch {
        setStatus("idle");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function runGenerate(title, extra = {}) {
    setStatus("loading");
    setError("");
    setIsDirty(false);
    setConfirmStatus("idle");
    try {
      const result = await generateCv(jwt, title, extra);
      setCvData(result.cv_data);
      setStatus("done");
      loadSavedList();
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  }

  function handleConfirmGenerate() {
    if (!pendingContext) return;
    runGenerate(pendingContext.jobTitle, {
      companyName: pendingContext.company,
      sourceLink: pendingContext.link,
      jobDescription: pendingContext.desc,
    });
    setPendingContext(null);
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    if (!jobTitle.trim()) return;
    runGenerate(jobTitle.trim());
  }

  async function handleOpenSaved(title) {
    showSavedCv(title);
  }

  async function handleDownloadPdf() {
    setPdfStatus("loading");
    setPdfError("");
    try {
      await downloadCvPdf(jwt, jobTitle);
      setPdfStatus("idle");
    } catch (err) {
      setPdfError(err.message);
      setPdfStatus("error");
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setProfileStatus("loading");
    setProfileError("");
    try {
      await saveProfile(jwt, profile);
      setProfileStatus("done");
    } catch (err) {
      setProfileError(err.message);
      setProfileStatus("error");
    }
  }

  return (
    <main className="dashboard cv-generator-page">
      <h1>CV Generator</h1>
      <p className="page-sub">Bikin CV yang dioptimasi khusus buat satu posisi target, dari data Personality Analysis + Kompetensi kamu.</p>

      <section className="riasec-panel">
        <div className="riasec-label">Profil Kontak</div>
        <p className="riasec-hint">Diisi sendiri di sini -- gak diambil dari Moodle/Personality Analysis.</p>
        <form onSubmit={handleSaveProfile} className="cv-profile-form">
          <input
            type="text"
            value={profile.name}
            onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
            placeholder="Nama lengkap"
          />
          <input
            type="email"
            value={profile.email}
            onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
            placeholder="Email"
          />
          <input
            type="text"
            value={profile.phone}
            onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
            placeholder="No. HP (opsional)"
          />
          <input
            type="text"
            value={profile.linkedin}
            onChange={(e) => setProfile((p) => ({ ...p, linkedin: e.target.value }))}
            placeholder="Link LinkedIn (opsional)"
          />
          <input
            type="text"
            value={profile.portfolio}
            onChange={(e) => setProfile((p) => ({ ...p, portfolio: e.target.value }))}
            placeholder="Link portfolio/GitHub (opsional)"
          />
          <input
            type="text"
            value={profile.institution}
            onChange={(e) => setProfile((p) => ({ ...p, institution: e.target.value }))}
            placeholder="Nama kampus/institusi"
          />
          <button type="submit" className="riasec-go" disabled={profileStatus === "loading"}>
            {profileStatus === "loading" ? <span className="riasec-spin" /> : "Simpan Profil"}
          </button>
        </form>
        {profileStatus === "error" && <p className="kompetensi-error">{profileError}</p>}
        {profileStatus === "done" && <p className="riasec-hint">Profil tersimpan.</p>}
      </section>

      {pendingContext && (
        <section className="riasec-panel cv-confirm">
          <div className="riasec-label">Konfirmasi generate CV</div>
          <p className="cv-confirm-line">
            Posisi: <b>{pendingContext.jobTitle}</b>
            {pendingContext.company ? <> di <b>{pendingContext.company}</b></> : null}
          </p>
          {pendingContext.link && (
            <p className="cv-confirm-line">
              <a href={pendingContext.link} target="_blank" rel="noopener noreferrer">Lihat sumber lowongan →</a>
            </p>
          )}
          {!hasContactInfo && (
            <p className="kompetensi-error">Isi & simpan Nama dan Email di Profil Kontak dulu sebelum generate.</p>
          )}
          <div className="cv-confirm-btns">
            <button type="button" className="riasec-go" onClick={handleConfirmGenerate} disabled={!hasContactInfo}>
              Generate CV
            </button>
            <button type="button" className="riasec-ghost" onClick={() => setPendingContext(null)}>
              Batal
            </button>
          </div>
        </section>
      )}

      <section className="riasec-panel">
        <div className="riasec-label">Posisi target</div>
        <form onSubmit={handleManualSubmit} className="kompetensi-form">
          <input
            type="text"
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            placeholder="misal: Full Stack Developer"
          />
          <button type="submit" className="riasec-go" disabled={status === "loading" || !jobTitle.trim() || !hasContactInfo}>
            {status === "loading" ? <span className="riasec-spin" /> : "Generate CV"}
          </button>
        </form>
        {!hasContactInfo && (
          <p className="kompetensi-error">Isi & simpan Nama dan Email di Profil Kontak dulu sebelum generate.</p>
        )}
        {status === "error" && <p className="kompetensi-error">{error}</p>}
        {status === "loading" && !cvData && <p className="riasec-hint"><span className="riasec-spin" /> Memuat...</p>}
      </section>

      {savedList.length > 0 && (
        <section className="riasec-panel">
          <div className="riasec-label">CV tersimpan</div>
          <div className="cv-saved-list">
            {savedList.map((c) => (
              <button key={c.job_title} type="button" className="riasec-mode" onClick={() => handleOpenSaved(c.job_title)}>
                {c.job_title}
              </button>
            ))}
          </div>
        </section>
      )}

      {status === "done" && cvData && (
        <section className="riasec-panel cv-preview" key={jobTitle}>
          <div className="cv-doc">
            <Editable
              className="cv-doc-name"
              value={cvData.name || ""}
              placeholder="Nama lengkap"
              onCommit={(v) => updateCvField("name", v)}
            />

            <div className="cv-doc-contact">
              {[
                ["email", cvData.email, "Email"],
                ["phone", cvData.phone, "No. HP"],
                ["linkedin", cvData.linkedin, "LinkedIn"],
                ["portfolio", cvData.portfolio, "Portfolio"],
              ].map(([key, val, placeholder]) => (
                <span key={key} className="cv-doc-contact-item">
                  <Editable value={val || ""} placeholder={placeholder} onCommit={(v) => updateCvField(key, v)} />
                  {val && (
                    <button type="button" className="cv-inline-remove" onClick={() => updateCvField(key, "")} title="Hapus">✕</button>
                  )}
                </span>
              ))}
            </div>

            <div className="cv-doc-target">
              Target posisi:{" "}
              <Editable value={cvData.target_position || ""} placeholder="Posisi" onCommit={(v) => updateCvField("target_position", v)} />
              {" di "}
              <Editable value={cvData.target_company || ""} placeholder="Perusahaan (opsional)" onCommit={(v) => updateCvField("target_company", v)} />
            </div>

            {cvData.source_link && (
              <p className="cv-source">
                Dibuat berdasarkan lowongan:{" "}
                <a href={cvData.source_link} target="_blank" rel="noopener noreferrer">
                  lihat sumber lowongan →
                </a>
              </p>
            )}

            <div className="cv-doc-section">
              <h3>Ringkasan</h3>
              <Editable
                multiline
                className="cv-doc-summary"
                value={cvData.summary || ""}
                placeholder="Tulis ringkasan..."
                onCommit={(v) => updateCvField("summary", v)}
              />
            </div>

            <div className="cv-doc-section">
              <h3>Pendidikan</h3>
              <p>
                <Editable value={cvData.education?.major || ""} placeholder="Jurusan" onCommit={(v) => updateEducationField("major", v)} />
                {" — "}
                <Editable value={cvData.education?.institution || ""} placeholder="Institusi" onCommit={(v) => updateEducationField("institution", v)} />
                {" ("}
                <Editable value={cvData.education?.note || ""} placeholder="catatan, misal IPK" onCommit={(v) => updateEducationField("note", v)} />
                {")"}
              </p>
            </div>

            <div className="cv-doc-section">
              <h3>Hard Skills</h3>
              <div className="cv-chip-row">
                {(cvData.hard_skills || []).map((s, i) => (
                  <span key={i} className="cv-chip">
                    {s}
                    <button type="button" onClick={() => removeTagItem("hard_skills", i)} title="Hapus">✕</button>
                  </span>
                ))}
                <input
                  className="cv-chip-add"
                  type="text"
                  value={newTagInputs.hard_skills}
                  onChange={(e) => setNewTagInputs((p) => ({ ...p, hard_skills: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTagItem("hard_skills", newTagInputs.hard_skills);
                      setNewTagInputs((p) => ({ ...p, hard_skills: "" }));
                    }
                  }}
                  placeholder="+ Tambah"
                />
              </div>
            </div>

            <div className="cv-doc-section">
              <h3>Soft Skills</h3>
              <div className="cv-chip-row">
                {(cvData.soft_skills || []).map((s, i) => (
                  <span key={i} className="cv-chip">
                    {s}
                    <button type="button" onClick={() => removeTagItem("soft_skills", i)} title="Hapus">✕</button>
                  </span>
                ))}
                <input
                  className="cv-chip-add"
                  type="text"
                  value={newTagInputs.soft_skills}
                  onChange={(e) => setNewTagInputs((p) => ({ ...p, soft_skills: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTagItem("soft_skills", newTagInputs.soft_skills);
                      setNewTagInputs((p) => ({ ...p, soft_skills: "" }));
                    }
                  }}
                  placeholder="+ Tambah"
                />
              </div>
            </div>

            <div className="cv-doc-section">
              <h3>Pengalaman & Kegiatan</h3>
              {(cvData.experience || []).map((exp, i) => (
                <div key={i} className="cv-doc-exp-item">
                  <button type="button" className="cv-inline-remove cv-exp-remove" onClick={() => removeExperienceRow(i)} title="Hapus">✕</button>
                  <Editable className="cv-exp-title" value={exp.title || ""} placeholder="Nama kegiatan/peran" onCommit={(v) => updateExperienceField(i, "title", v)} />
                  {" — "}
                  <Editable value={exp.description || ""} placeholder="Deskripsi singkat" onCommit={(v) => updateExperienceField(i, "description", v)} />
                </div>
              ))}
              <button type="button" className="riasec-ghost cv-add-exp-btn" onClick={addExperienceRow}>+ Tambah pengalaman</button>
            </div>

            <div className="cv-doc-section">
              <h3>Mata Kuliah Relevan</h3>
              <div className="cv-chip-row">
                {(cvData.relevant_courses || []).map((c, i) => (
                  <span key={i} className="cv-chip">
                    {c}
                    <button type="button" onClick={() => removeTagItem("relevant_courses", i)} title="Hapus">✕</button>
                  </span>
                ))}
                <input
                  className="cv-chip-add"
                  type="text"
                  value={newTagInputs.relevant_courses}
                  onChange={(e) => setNewTagInputs((p) => ({ ...p, relevant_courses: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTagItem("relevant_courses", newTagInputs.relevant_courses);
                      setNewTagInputs((p) => ({ ...p, relevant_courses: "" }));
                    }
                  }}
                  placeholder="+ Tambah"
                />
              </div>
            </div>
          </div>

          <div className="cv-action-row">
            <button type="button" className="riasec-go" onClick={handleConfirmEdit} disabled={confirmStatus === "loading" || !isDirty}>
              {confirmStatus === "loading" ? <span className="riasec-spin" /> : "Konfirmasi"}
            </button>
            <button type="button" className="riasec-go cv-download-btn" onClick={handleDownloadPdf} disabled={pdfStatus === "loading"}>
              {pdfStatus === "loading" ? <span className="riasec-spin" /> : "Download PDF"}
            </button>
          </div>
          {isDirty && confirmStatus !== "loading" && (
            <p className="cv-dirty-hint">Ada perubahan belum dikonfirmasi -- PDF bakal pakai versi terakhir yang dikonfirmasi kalau belum ditekan.</p>
          )}
          {confirmStatus === "error" && <p className="kompetensi-error">{confirmError}</p>}
          {confirmStatus === "done" && !isDirty && <p className="riasec-hint">Perubahan tersimpan.</p>}
          {pdfStatus === "error" && <p className="kompetensi-error">{pdfError}</p>}
        </section>
      )}
    </main>
  );
}