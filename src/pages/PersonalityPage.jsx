import { useContext, useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AuthContext } from "../AuthContext";
import { analyzePersonality, getHealth, getLatestReport } from "../personalityApi";
import "../personalityPage.css";

const MBTI_TYPES = [
  "INTJ", "INTP", "ENTJ", "ENTP",
  "INFJ", "INFP", "ENFJ", "ENFP",
  "ISTJ", "ISFJ", "ESTJ", "ESFJ",
  "ISTP", "ISFP", "ESTP", "ESFP",
];

const RIASEC_FIELDS = [
  ["realistic", "R", "Realistic"],
  ["investigative", "I", "Investigative"],
  ["artistic", "A", "Artistic"],
  ["social", "S", "Social"],
  ["enterprising", "E", "Enterprising"],
  ["conventional", "C", "Conventional"],
];

const DISC_FIELDS = [
  ["dominance", "D", "Dominance"],
  ["influence", "I", "Influence"],
  ["steadiness", "S", "Steadiness"],
  ["conscientiousness", "C", "Conscientiousness"],
];

const MAX_PERSONAL_VALUES = 10;

const PERSONAL_VALUES = [
  "Achievement", "Adventure", "Authenticity", "Balance", "Community",
  "Compassion", "Courage", "Creativity", "Curiosity", "Determination",
  "Fairness", "Faith", "Family", "Freedom", "Friendship",
  "Growth", "Health", "Honesty", "Humor", "Independence",
  "Integrity", "Justice", "Kindness", "Knowledge", "Leadership",
  "Loyalty", "Openness", "Optimism", "Passion", "Patience",
  "Peace", "Perseverance", "Recognition", "Respect", "Responsibility",
  "Security", "Service", "Spirituality", "Stability", "Success",
  "Trustworthiness", "Wisdom",
];

function numOrNull(v) {
  return v === "" || v == null ? null : Number(v);
}

// "Nama: skor" per baris -- skor opsional, sisanya diabaikan kalau baris kosong.
function parseMultipleIntelligences(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, scorePart] = line.split(":").map((p) => p.trim());
      const score = scorePart !== undefined && scorePart !== "" ? Number(scorePart) : null;
      return { name, score: Number.isNaN(score) ? null : score };
    });
}

function parseStrengths(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

// Bungkus <table> dalam div scroll -- tabel lebar (mis. cognitive function stack MBTI)
// jangan sampai mendorong lebar halaman di layar sempit.
const MARKDOWN_COMPONENTS = {
  table: ({ node, ...props }) => (
    <div className="personality-table-wrap">
      <table {...props} />
    </div>
  ),
};

export default function PersonalityPage() {
  const { jwt, name: moodleName, email: moodleEmail, refreshJwt } = useContext(AuthContext);
  const previousFetchedRef = useRef(false);

  const [checkingPrevious, setCheckingPrevious] = useState(true);
  const [previousResult, setPreviousResult] = useState(null);
  const [wizardOpen, setWizardOpen] = useState(false);

  // Pre-filled dari data Moodle (§13 lti-auth-middleware) supaya user tidak perlu
  // ketik ulang -- tetap bisa diedit kalau nama/email Moodle-nya kurang pas.
  const [name, setName] = useState(moodleName || "");
  const [email, setEmail] = useState(moodleEmail || "");

  // AuthContext resolve-nya async (exchange/refresh) -- kalau komponen ini sempat
  // render duluan sebelum name/email dari Moodle siap, initializer di atas kebagian
  // "" dan tidak pernah ke-update lagi. Sinkronkan begitu context-nya siap, tapi
  // jangan timpa kalau user sudah sempat ngetik sendiri.
  useEffect(() => {
    if (moodleName) setName((prev) => prev || moodleName);
  }, [moodleName]);
  useEffect(() => {
    if (moodleEmail) setEmail((prev) => prev || moodleEmail);
  }, [moodleEmail]);
  const [major, setMajor] = useState("");
  const [statement, setStatement] = useState("");
  const [personalValues, setPersonalValues] = useState([]);
  const [mbti, setMbti] = useState("");
  const [riasec, setRiasec] = useState({});
  const [framework, setFramework] = useState("");
  const [strengthsText, setStrengthsText] = useState("");
  const [discPrimary, setDiscPrimary] = useState("");
  const [discSecondary, setDiscSecondary] = useState("");
  const [discScores, setDiscScores] = useState({});
  const [miText, setMiText] = useState("");

  const [status, setStatus] = useState("idle"); // idle | loading | error
  const [error, setError] = useState("");
  const [activeModel, setActiveModel] = useState(null);

  // Transparansi model: model bisa diganti admin lewat halaman Admin, jadi diambil live
  // dari /health, bukan di-hardcode -- kalau gagal, spinner tetap tampil tanpa nama model.
  useEffect(() => {
    getHealth()
      .then((data) => setActiveModel(data.model))
      .catch(() => {});
  }, []);

  // Cek sekali saat halaman dibuka: kalau user ini sudah pernah generate laporan
  // sebelumnya, tampilkan itu alih-alih langsung menyodorkan form kosong.
  useEffect(() => {
    if (!jwt || previousFetchedRef.current) return;
    previousFetchedRef.current = true;

    (async () => {
      try {
        const result = await getLatestReport(jwt);
        setPreviousResult(result);
      } catch (err) {
        // 404 = belum pernah generate laporan -- bukan error, biarkan form kosong tampil.
        // Gagal karena sebab lain juga bukan alasan memblokir pengisian baru -- diamkan saja.
      } finally {
        setCheckingPrevious(false);
      }
    })();
  }, [jwt]);

  // JWT berumur pendek (~15 menit) -- kalau kedaluwarsa di tengah proses, refresh
  // sekali lalu ulangi, sama seperti riasecApi.js.
  async function callWithAuth(apiFn, payload) {
    try {
      return await apiFn(payload, jwt);
    } catch (err) {
      if (err.status !== 401) throw err;
      const freshJwt = await refreshJwt();
      return await apiFn(payload, freshJwt);
    }
  }

  function toggleValue(v) {
    setPersonalValues((prev) => {
      if (prev.includes(v)) return prev.filter((x) => x !== v);
      if (prev.length >= MAX_PERSONAL_VALUES) return prev;
      return [...prev, v];
    });
  }

  const riasecFilled = RIASEC_FIELDS.some(([field]) => riasec[field] !== undefined && riasec[field] !== "");
  const discScoresFilled = DISC_FIELDS.some(([field]) => discScores[field] !== undefined && discScores[field] !== "");
  const topStrengths = parseStrengths(strengthsText);
  const multipleIntelligences = parseMultipleIntelligences(miText);

  const hasAnySection =
    statement.trim() ||
    personalValues.length > 0 ||
    mbti ||
    riasecFilled ||
    topStrengths.length > 0 ||
    discPrimary ||
    discSecondary ||
    discScoresFilled ||
    multipleIntelligences.length > 0;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!hasAnySection) return;

    const payload = {
      name: name.trim() || null,
      email: email.trim() || null,
      major: major.trim() || null,
      personal_statement: statement.trim() || null,
      personal_values: personalValues.length > 0 ? personalValues : null,
      mbti_type: mbti || null,
      riasec_scores: riasecFilled
        ? Object.fromEntries(RIASEC_FIELDS.map(([field]) => [field, numOrNull(riasec[field])]))
        : null,
      strength_framework: framework || null,
      top_strengths: topStrengths.length > 0 ? topStrengths : null,
      disc_primary: discPrimary || null,
      disc_secondary: discSecondary || null,
      disc_scores: discScoresFilled
        ? Object.fromEntries(DISC_FIELDS.map(([field]) => [field, numOrNull(discScores[field])]))
        : null,
      multiple_intelligences: multipleIntelligences.length > 0 ? multipleIntelligences : null,
    };

    setStatus("loading");
    setError("");
    try {
      const result = await callWithAuth(analyzePersonality, payload);
      setPreviousResult(result);
      setWizardOpen(false);
      setStatus("idle");
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  }

  if (checkingPrevious) {
    return (
      <main className="dashboard personality-page">
        <h1>Personality Analysis</h1>
        <p className="riasec-sub">Memeriksa laporan sebelumnya…</p>
      </main>
    );
  }

  if (previousResult && !wizardOpen) {
    return (
      <main className="dashboard personality-page">
        <h1>Personality Analysis</h1>
        <SavedReport
          result={previousResult}
          name={moodleName}
          email={moodleEmail}
          onRefill={() => setWizardOpen(true)}
        />
      </main>
    );
  }

  return (
    <main className="dashboard personality-page">
      <h1>Personality Analysis</h1>
      <p className="page-sub">
        Gabungkan hasil MBTI, RIASEC, CliftonStrengths/High5, DISC, dan Multiple Intelligence
        menjadi satu laporan profil kepribadian. Isi minimal satu bagian.
      </p>

      {previousResult && (
        <button type="button" className="riasec-ghost riasec-back-to-choice" onClick={() => setWizardOpen(false)}>
          ← Kembali ke laporan tersimpan
        </button>
      )}

      <form onSubmit={handleSubmit}>
        <section className="riasec-panel">
          <div className="personality-field">
            <div className="riasec-label">Identitas (opsional)</div>
            <div className="personality-identity">
              <input type="text" placeholder="Nama" value={name} onChange={(e) => setName(e.target.value)} />
              <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input type="text" placeholder="Jurusan" value={major} onChange={(e) => setMajor(e.target.value)} />
            </div>
          </div>

          <div className="personality-field">
            <div className="riasec-label">Personal statement</div>
            <textarea
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="Ceritakan tentang dirimu, minatmu, dan pengalamanmu…"
            />
          </div>

          <div className="personality-field">
            <div className="riasec-label">
              Personal values ({personalValues.length}/{MAX_PERSONAL_VALUES})
            </div>
            <div className="personality-values-grid">
              {PERSONAL_VALUES.map((v) => {
                const on = personalValues.includes(v);
                return (
                  <button
                    key={v}
                    type="button"
                    className={`personality-value-chip ${on ? "on" : ""}`}
                    disabled={!on && personalValues.length >= MAX_PERSONAL_VALUES}
                    onClick={() => toggleValue(v)}
                  >
                    {v}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="personality-field">
            <div className="riasec-label">MBTI</div>
            <select value={mbti} onChange={(e) => setMbti(e.target.value)} className="personality-select">
              <option value="">Tidak diisi</option>
              {MBTI_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div className="personality-field">
            <div className="riasec-label">RIASEC</div>
            <div className="riasec-scores">
              {RIASEC_FIELDS.map(([field, letter, label]) => (
                <label key={field} className="riasec-score">
                  <span className="glyph">{letter}</span>
                  <span className="lbl">
                    <b>{label}</b>
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={riasec[field] ?? ""}
                    onChange={(e) => setRiasec((prev) => ({ ...prev, [field]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="personality-field">
            <div className="riasec-label">Strengths (CliftonStrengths / High5)</div>
            <select value={framework} onChange={(e) => setFramework(e.target.value)} className="personality-select">
              <option value="">Tidak diisi</option>
              <option value="CliftonStrengths">CliftonStrengths</option>
              <option value="High5">High5</option>
            </select>
            <textarea
              className="personality-list-textarea"
              value={strengthsText}
              onChange={(e) => setStrengthsText(e.target.value)}
              placeholder={"Satu kekuatan per baris, terkuat lebih dulu, misal:\nAchiever\nStrategic\nLearner"}
            />
          </div>

          <div className="personality-field">
            <div className="riasec-label">DISC</div>
            <div className="personality-identity">
              <label className="riasec-field">
                <span>Primary</span>
                <select value={discPrimary} onChange={(e) => setDiscPrimary(e.target.value)}>
                  <option value="">Tidak diisi</option>
                  {DISC_FIELDS.map(([, letter, label]) => (
                    <option key={letter} value={letter}>{letter} · {label}</option>
                  ))}
                </select>
              </label>
              <label className="riasec-field">
                <span>Secondary</span>
                <select value={discSecondary} onChange={(e) => setDiscSecondary(e.target.value)}>
                  <option value="">Tidak diisi</option>
                  {DISC_FIELDS.map(([, letter, label]) => (
                    <option key={letter} value={letter}>{letter} · {label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="riasec-scores" style={{ marginTop: 10 }}>
              {DISC_FIELDS.map(([field, letter, label]) => (
                <label key={field} className="riasec-score">
                  <span className="glyph">{letter}</span>
                  <span className="lbl">
                    <b>{label}</b>
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="0"
                    value={discScores[field] ?? ""}
                    onChange={(e) => setDiscScores((prev) => ({ ...prev, [field]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="personality-field">
            <div className="riasec-label">Multiple Intelligence</div>
            <textarea
              className="personality-list-textarea"
              value={miText}
              onChange={(e) => setMiText(e.target.value)}
              placeholder={"Satu jenis per baris, terkuat lebih dulu, skor opsional, misal:\nLinguistic: 8\nLogical-Mathematical: 7\nInterpersonal"}
            />
          </div>

          {status === "error" && <p className="kompetensi-error">{error}</p>}

          <div className="personality-field riasec-controls">
            <div className="riasec-spacer" />
            <button type="submit" className="riasec-go" disabled={!hasAnySection || status === "loading"}>
              {status === "loading" ? <span className="riasec-spin" /> : "Buat laporan"}
            </button>
          </div>
        </section>
      </form>

      {status === "loading" && (
        <p className="riasec-status">
          <span className="riasec-spin" /> Menyintesis profil kepribadianmu. <b>Biasanya 15–60 detik.</b>
          {activeModel && <span className="riasec-model-tag"> Model: {activeModel}</span>}
        </p>
      )}
    </main>
  );
}

function SavedReport({ result, name, email, onRefill }) {
  const date = new Date(result.created_at).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="riasec-panel riasec-final personality-report-panel">
      <div className="riasec-label">Profile Analysis Report</div>
      {/* Diambil langsung dari Moodle (bukan dari payload beku di `result`) supaya
          tetap benar walau laporan ini dibuat sebelum name/email ikut tersimpan. */}
      {(name || email) && (
        <p className="riasec-hint" style={{ marginTop: -4, marginBottom: 12 }}>
          {name || "-"}
          {email && <> · {email}</>}
        </p>
      )}
      <div className="personality-output-markdown">
        <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
          {result.output}
        </Markdown>
      </div>
      <p className="riasec-hint" style={{ marginTop: 6 }}>Dibuat {date}</p>
      <div className="riasec-row" style={{ marginTop: 22 }}>
        <button type="button" className="riasec-go" style={{ fontWeight: 700 }} onClick={onRefill}>
          Buat laporan baru →
        </button>
      </div>
    </div>
  );
}
