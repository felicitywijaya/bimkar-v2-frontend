import { useContext, useEffect, useRef, useState } from "react";
import { AuthContext } from "../AuthContext";
import {
  createResult,
  filterByStatement,
  getHealth,
  getResult,
  listResults,
  searchCareers,
  suggestPositions,
} from "../riasecApi";

const LETTERS = [
  ["R", "Realistic"],
  ["I", "Investigative"],
  ["A", "Artistic"],
  ["S", "Social"],
  ["E", "Enterprising"],
  ["C", "Conventional"],
];
const CANON = LETTERS.map(([letter]) => letter);
const MAX_LETTERS = 6;
const PAGE = 25;
const MIN_CHARS = 20;

function codeFromScores(scores, topN) {
  return Object.keys(scores)
    .filter((l) => scores[l] !== "" && !Number.isNaN(Number(scores[l])))
    .sort((a, b) => Number(scores[b]) - Number(scores[a]) || CANON.indexOf(a) - CANON.indexOf(b))
    .slice(0, topN);
}

function initialState(overrides = {}) {
  return {
    mode: "letters",
    picked: [],
    scores: {},
    topN: 3,
    match: "contains",
    jobZone: "",
    step: 1,
    careers: [],
    total: 0,
    offset: 0,
    loading: false,
    hasSearched: false,
    error: "",
    statement: "",
    statementId: null,
    filterResult: null,
    filtering: false,
    suggestResult: null,
    suggesting: false,
    savingSuggestionIndex: null,
    finalResult: null,
    savingCode: null,
    previousResult: null,
    previousLoading: false,
    checkingPrevious: true,
    wizardOpen: false,
    ...overrides,
  };
}

export default function RiasecPage() {
  const [s, setS] = useState(initialState);
  const patch = (fields) => setS((prev) => ({ ...prev, ...fields }));
  const { jwt, refreshJwt } = useContext(AuthContext);
  const previousFetchedRef = useRef(false);
  const [activeModel, setActiveModel] = useState(null);

  const effectiveMatch = s.picked.length > 3 ? "any" : s.match;

  // Transparansi model: model bisa diganti admin lewat halaman Admin, jadi diambil live
  // dari /health, bukan di-hardcode -- kalau gagal, spinner tetap tampil tanpa nama model.
  useEffect(() => {
    getHealth()
      .then((data) => setActiveModel(data.model))
      .catch(() => {});
  }, []);

  // Cek sekali saat halaman dibuka: kalau user ini sudah pernah menyelesaikan tes RIASEC
  // sebelumnya, tampilkan hasil terakhirnya di atas alih-alih langsung menyodorkan tes baru.
  useEffect(() => {
    if (!jwt || previousFetchedRef.current) return;
    previousFetchedRef.current = true;

    (async () => {
      patch({ previousLoading: true });
      try {
        const list = await listResults(jwt, 1);
        if (list.length) {
          const detail = await getResult(list[0].id);
          patch({ previousResult: detail });
        }
      } catch {
        // gagal cek riwayat bukan alasan memblokir tes baru -- diamkan saja
      } finally {
        patch({ previousLoading: false, checkingPrevious: false });
      }
    })();
  }, [jwt]);

  // Endpoint yang menyimpan data (filter statement, pilih karier) butuh JWT internal
  // untuk tahu siapa yang login. JWT berumur pendek (~15 menit) -- kalau kedaluwarsa di
  // tengah proses (mis. saat menulis personal statement), refresh sekali lalu ulangi.
  async function callWithAuth(apiFn, payload) {
    try {
      return await apiFn(payload, jwt);
    } catch (err) {
      if (err.status !== 401) throw err;
      const freshJwt = await refreshJwt();
      return await apiFn(payload, freshJwt);
    }
  }

  useEffect(() => {
    if (s.mode !== "scores") return;
    const letters = codeFromScores(s.scores, s.topN);
    patch({ picked: letters });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.mode, s.scores, s.topN]);

  function switchMode(next) {
    patch({ mode: next, picked: [], scores: {} });
  }

  function toggleLetter(letter) {
    if (s.mode !== "letters") return;
    setS((prev) => {
      const at = prev.picked.indexOf(letter);
      if (at >= 0) return { ...prev, picked: prev.picked.filter((l) => l !== letter) };
      if (prev.picked.length >= MAX_LETTERS) return prev;
      return { ...prev, picked: [...prev.picked, letter] };
    });
  }

  async function search(append, overrides = {}) {
    const match = overrides.match ?? effectiveMatch;
    const jobZone = overrides.jobZone ?? s.jobZone;
    if (!s.picked.length) return;

    const nextOffset = append ? s.offset : 0;
    patch({ loading: true, error: "", hasSearched: true });
    try {
      const data = await searchCareers({
        code: s.picked.join(""),
        match,
        jobZone: jobZone || undefined,
        limit: PAGE,
        offset: nextOffset,
      });
      setS((prev) => ({
        ...prev,
        total: data.total,
        offset: nextOffset + data.results.length,
        careers: append ? [...prev.careers, ...data.results] : data.results,
        loading: false,
      }));
    } catch (err) {
      patch({ error: err.message, loading: false, careers: append ? s.careers : [] });
    }
  }

  function onMatchChange(value) {
    patch({ match: value });
    if (s.picked.length) search(false, { match: s.picked.length > 3 ? "any" : value });
  }

  function onJobZoneChange(value) {
    patch({ jobZone: value });
    if (s.picked.length) search(false, { jobZone: value });
  }

  function goToStatement() {
    patch({ step: 2 });
  }

  function backToPicker() {
    patch({ step: 1, filterResult: null, suggestResult: null });
  }

  async function submitStatement() {
    patch({ filtering: true, error: "", suggestResult: null });
    try {
      const body = {
        code: s.picked.join(""),
        statement: s.statement.trim(),
        match: effectiveMatch,
        shortlist: 25,
      };
      if (s.jobZone) body.job_zone = Number(s.jobZone);
      const data = await callWithAuth(filterByStatement, body);
      patch({ filtering: false, statementId: data.id, filterResult: data });
    } catch (err) {
      patch({ filtering: false, error: err.message });
    }
  }

  // Melengkapi hasil filter: minta LLM mengarang posisi lebih spesifik, di luar daftar O*NET,
  // dari tipe RIASEC + statement yang sama. Opt-in lewat tombol, tidak otomatis.
  async function requestSuggestions() {
    patch({ suggesting: true, error: "" });
    try {
      const body = {
        code: s.picked.join(""),
        statement: s.statement.trim(),
        match: effectiveMatch,
        limit: 6,
      };
      if (s.jobZone) body.job_zone = Number(s.jobZone);
      const data = await callWithAuth(suggestPositions, body);
      patch({ suggesting: false, suggestResult: data });
    } catch (err) {
      patch({ suggesting: false, error: err.message });
    }
  }

  async function selectSuggestion(index) {
    patch({ savingSuggestionIndex: index, error: "" });
    try {
      const body = {
        code: s.picked.join(""),
        suggestion_id: s.suggestResult.id,
        suggestion_index: index,
      };
      const data = await callWithAuth(createResult, body);
      patch({ savingSuggestionIndex: null, finalResult: data, step: 3 });
    } catch (err) {
      patch({ savingSuggestionIndex: null, error: err.message });
    }
  }

  async function selectJob(career) {
    patch({ savingCode: career.onet_soc_code, error: "" });
    try {
      const body = { code: s.picked.join(""), onet_soc_code: career.onet_soc_code };
      if (s.statementId) body.statement_id = s.statementId;
      const data = await callWithAuth(createResult, body);
      patch({ savingCode: null, finalResult: data, step: 3 });
    } catch (err) {
      patch({ savingCode: null, error: err.message });
    }
  }

  // Setelah selesai memilih, "restart" tidak mengulang dari nol -- pilihan yang baru saja
  // dibuat langsung jadi "pilihan saat ini", wizard disembunyikan lagi sampai user memang
  // minta cari karier lain.
  function restart() {
    setS(initialState({ previousResult: s.finalResult, checkingPrevious: false }));
  }

  // Buka wizard tes dari keadaan "hanya tampilkan pilihan" -- mulai bersih supaya tidak
  // ada sisa pencarian/statement lama yang membingungkan.
  function openWizard() {
    setS((prev) =>
      initialState({
        previousResult: prev.previousResult,
        checkingPrevious: false,
        wizardOpen: true,
      })
    );
  }

  if (s.checkingPrevious) {
    return (
      <main className="dashboard riasec-page">
        <h1>Riasec</h1>
        <p className="riasec-sub">Memeriksa riwayat tesmu…</p>
      </main>
    );
  }

  if (s.step === 3 && s.finalResult) {
    return (
      <main className="dashboard riasec-page">
        <FinalResult result={s.finalResult} onRestart={restart} />
      </main>
    );
  }

  if (s.previousResult && !s.wizardOpen) {
    return (
      <main className="dashboard riasec-page">
        <h1>Riasec</h1>
        <ChosenResult result={s.previousResult} onFindJobs={openWizard} />
      </main>
    );
  }

  return (
    <main className="dashboard riasec-page">
      <h1>Riasec</h1>
      <p className="riasec-sub">
        Pilih huruf hasil tesmu, lalu persempit dengan cerita tentang dirimu sendiri.
      </p>

      {s.previousResult && (
        <button type="button" className="riasec-ghost riasec-back-to-choice" onClick={() => patch({ wizardOpen: false })}>
          ← Kembali ke pilihanmu
        </button>
      )}

      <div className="riasec-steps">
        <span className={`riasec-step ${s.step === 1 ? "on" : "done"}`}>1 · Tipe RIASEC</span>
        <span className={`riasec-step ${s.step === 2 ? "on" : ""}`}>2 · Personal statement</span>
        <span className="riasec-step">3 · Hasil akhir</span>
      </div>

      {s.step === 1 && (
        <div className="riasec-panel">
          <div className="riasec-modes">
            <button
              type="button"
              className={`riasec-mode ${s.mode === "letters" ? "on" : ""}`}
              onClick={() => switchMode("letters")}
            >
              Pilih huruf
            </button>
            <button
              type="button"
              className={`riasec-mode ${s.mode === "scores" ? "on" : ""}`}
              onClick={() => switchMode("scores")}
            >
              Masukkan skor
            </button>
          </div>

          {s.mode === "letters" ? (
            <>
              <div className="riasec-label">Hasil tesmu: klik 1–6 huruf, urut sesuai peringkat</div>
              <div className="riasec-letters">
                {LETTERS.map(([letter, name]) => {
                  const rank = s.picked.indexOf(letter);
                  const on = rank >= 0;
                  return (
                    <button
                      key={letter}
                      type="button"
                      className={`riasec-letter ${on ? "on" : ""}`}
                      disabled={!on && s.picked.length >= MAX_LETTERS}
                      onClick={() => toggleLetter(letter)}
                    >
                      <span className="glyph">{letter}</span>
                      <span className="name">{name}</span>
                      {on && <span className="rank">{rank + 1}</span>}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="riasec-label">Masukkan skor RIASEC-mu</div>
              <div className="riasec-scores">
                {LETTERS.map(([letter, name]) => (
                  <label key={letter} className="riasec-score">
                    <span className="glyph">{letter}</span>
                    <span className="lbl">
                      <b>{name}</b>
                      <span>{letter}</span>
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={s.scores[letter] ?? ""}
                      onChange={(e) =>
                        patch({ scores: { ...s.scores, [letter]: e.target.value } })
                      }
                    />
                  </label>
                ))}
              </div>
              <label className="riasec-field" style={{ marginTop: 16 }}>
                <span>Ambil berapa huruf teratas</span>
                <select value={s.topN} onChange={(e) => patch({ topN: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} huruf{n === 6 ? " (semua)" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <div className="riasec-controls">
            <label className="riasec-field">
              <span>Pencocokan</span>
              <select value={s.match} onChange={(e) => onMatchChange(e.target.value)}>
                <option value="contains">Memuat semua huruf</option>
                <option value="exact">Persis huruf ini saja</option>
                <option value="any">Minimal satu huruf</option>
              </select>
            </label>
            <label className="riasec-field">
              <span>Job zone</span>
              <select value={s.jobZone} onChange={(e) => onJobZoneChange(e.target.value)}>
                <option value="">Semua</option>
                <option value="1">1 · Tanpa persiapan</option>
                <option value="2">2 · Sedikit</option>
                <option value="3">3 · Menengah</option>
                <option value="4">4 · Cukup banyak</option>
                <option value="5">5 · Sangat banyak</option>
              </select>
            </label>
            <div className="riasec-spacer" />
            <div className="riasec-code-echo">
              {s.picked.length ? (
                <>
                  kode = <b>{s.picked.join("")}</b>
                  {s.picked.length > 3 && (
                    <span style={{ opacity: 0.7 }}>
                      {" "}
                      · ≥4 huruf: dicocokkan &ldquo;minimal satu huruf&rdquo;
                    </span>
                  )}
                </>
              ) : (
                s.mode === "scores" && "isi minimal satu skor"
              )}
            </div>
            <button
              type="button"
              className="riasec-go"
              disabled={!s.picked.length || s.loading}
              onClick={() => search(false)}
            >
              Cari karier
            </button>
          </div>
        </div>
      )}

      {s.step === 2 && (
        <div className="riasec-panel" style={{ marginTop: 14 }}>
          <div className="riasec-label">Ceritakan tentang dirimu</div>
          <textarea
            value={s.statement}
            onChange={(e) => patch({ statement: e.target.value })}
            placeholder="Contoh: Saya suka bekerja dengan tangan dan mesin, senang membongkar lalu memperbaiki barang yang rusak. Saya kurang nyaman kalau harus duduk di belakang meja seharian. Saya lulusan SMK jurusan otomotif."
          />
          <p className="riasec-hint">
            Ceritakan yang kamu suka, yang kamu hindari, dan latar pendidikanmu. Makin spesifik
            ceritamu, makin tepat hasil penyaringannya.{" "}
            {s.statement.trim().length < MIN_CHARS &&
              `Minimal ${MIN_CHARS} karakter (${s.statement.trim().length}).`}
          </p>
          <div className="riasec-controls">
            <button type="button" className="riasec-ghost" onClick={backToPicker}>
              Kembali
            </button>
            <div className="riasec-spacer" />
            <button
              type="button"
              className="riasec-go"
              disabled={s.statement.trim().length < MIN_CHARS || s.filtering}
              onClick={submitStatement}
            >
              {s.filtering ? "Menyaring…" : "Saring karier"}
            </button>
          </div>
        </div>
      )}

      {s.error && <div className="riasec-card riasec-empty">{s.error}</div>}

      {s.filtering && (
        <p className="riasec-status">
          <span className="riasec-spin" /> Menganalisis ceritamu untuk menilai kandidat terbaik.{" "}
          <b>Biasanya 15–60 detik.</b>
          {activeModel && <span className="riasec-model-tag"> Model: {activeModel}</span>}
        </p>
      )}

      {!s.filterResult && s.step === 1 && (
        <RawCareerResults
          state={s}
          onLoadMore={() => search(true)}
          onSelect={selectJob}
          onContinue={goToStatement}
        />
      )}

      {s.filterResult && (
        <FilteredResults
          result={s.filterResult}
          onSelect={selectJob}
          savingCode={s.savingCode}
          suggestions={s.suggestResult}
          suggesting={s.suggesting}
          onRequestSuggestions={requestSuggestions}
          onSelectSuggestion={selectSuggestion}
          savingSuggestionIndex={s.savingSuggestionIndex}
          activeModel={activeModel}
        />
      )}
    </main>
  );
}

function CareerCard({ career, pickedLetters, onSelect, saving, fit, reason, faded }) {
  const [open, setOpen] = useState(false);
  const matched = career.matched_letters?.length ? career.matched_letters : pickedLetters;
  return (
    <div className={`riasec-card ${faded ? "faded" : ""}`}>
      <div className="riasec-card-top">
        <h3>{career.title}</h3>
        <span className="riasec-code">
          {[...career.interest_code].map((l, i) => (
            <span key={i} className={matched.includes(l) ? "hit" : "miss"}>
              {l}
            </span>
          ))}
        </span>
      </div>
      <div className="riasec-meta">
        <span className="riasec-bar">
          <i style={{ width: `${Math.round(career.match_score * 100)}%` }} />
        </span>
        <span>RIASEC {Math.round(career.match_score * 100)}%</span>
        {fit != null && <span className="riasec-fit">{fit}% cocok</span>}
        {career.job_zone && (
          <span className="riasec-zone">
            Zone {career.job_zone} · {career.job_zone_name}
          </span>
        )}
        <span>{career.onet_soc_code}</span>
      </div>
      {reason && <p className="riasec-reason">{reason}</p>}
      <p className={`riasec-desc ${open ? "open" : ""}`} onClick={() => setOpen((v) => !v)}>
        {career.description || ""}
      </p>
      <div className="riasec-card-actions">
        <button
          type="button"
          className="riasec-pick"
          disabled={saving}
          onClick={() => onSelect(career)}
        >
          {saving ? "Menyimpan…" : "Pilih pekerjaan ini →"}
        </button>
      </div>
    </div>
  );
}

function RawCareerResults({ state: s, onLoadMore, onSelect, onContinue }) {
  if (!s.hasSearched) return null;
  if (s.loading && !s.careers.length) {
    return <p className="riasec-status">Mencari…</p>;
  }
  if (!s.loading && s.total === 0) {
    return (
      <div className="riasec-card riasec-empty">
        Tidak ada karier yang memuat <b>{s.picked.join("")}</b>. Coba mode pencocokan lain.
      </div>
    );
  }
  if (s.careers.length === 0) return null;

  return (
    <div>
      <p className="riasec-status">
        <b>{s.total}</b> karier memuat{" "}
        {s.picked.map((l, i) => (
          <span key={l}>
            {i > 0 && " + "}
            <b>{l}</b>
          </span>
        ))}{" "}
        · menampilkan {s.offset}
      </p>
      {s.careers.map((c) => (
        <CareerCard
          key={c.onet_soc_code}
          career={c}
          pickedLetters={s.picked}
          onSelect={onSelect}
          saving={s.savingCode === c.onet_soc_code}
        />
      ))}
      {s.offset < s.total && (
        <button type="button" className="riasec-more" onClick={onLoadMore} disabled={s.loading}>
          Tampilkan {Math.min(PAGE, s.total - s.offset)} lagi
        </button>
      )}
      <div className="riasec-cta">
        <div>
          <strong>Terlalu banyak pilihan?</strong>
          <span>Ceritakan dirimu, dan daftar ini disaring lagi sesuai apa yang kamu tulis.</span>
        </div>
        <button type="button" className="riasec-go" onClick={onContinue}>
          Lanjut →
        </button>
      </div>
    </div>
  );
}

function FilteredResults({
  result,
  onSelect,
  savingCode,
  suggestions,
  suggesting,
  onRequestSuggestions,
  onSelectSuggestion,
  savingSuggestionIndex,
  activeModel,
}) {
  const c = result.criteria || {};
  const [showDropped, setShowDropped] = useState(false);
  return (
    <div>
      <p className="riasec-status">
        Dari <b>{result.riasec_candidates}</b> karier bertipe <b>{result.code}</b>, kami menilai{" "}
        <b>{result.judged}</b> kandidat teratas dan menemukan <b>{result.kept.length}</b> yang
        cocok dengan ceritamu.
      </p>

      <div className="riasec-card">
        <div className="riasec-label">Yang kami tangkap dari ceritamu</div>
        <p style={{ margin: "0 0 4px" }}>{c.summary || "-"}</p>
        <div className="riasec-chips">
          {(c.keywords || []).map((k) => (
            <span key={k} className="riasec-chip">
              {k}
            </span>
          ))}
          {(c.preferred_job_zones || []).map((z) => (
            <span key={z} className="riasec-chip">
              job zone {z}
            </span>
          ))}
          {(c.avoid || []).map((a) => (
            <span key={a} className="riasec-chip no">
              {a}
            </span>
          ))}
        </div>
      </div>

      {!result.kept.length && (
        <div className="riasec-card riasec-empty">
          Belum ada yang cocok. Coba tulis lebih spesifik, atau kurangi hal yang ingin kamu
          hindari.
        </div>
      )}
      {result.kept.map((r) => (
        <CareerCard
          key={r.onet_soc_code}
          career={r}
          pickedLetters={[...result.code]}
          onSelect={onSelect}
          saving={savingCode === r.onet_soc_code}
          fit={r.fit}
          reason={r.reason}
        />
      ))}

      {result.dropped.length > 0 && !showDropped && (
        <button type="button" className="riasec-more" onClick={() => setShowDropped(true)}>
          Lihat {result.dropped.length} yang disingkirkan model
        </button>
      )}
      {showDropped &&
        result.dropped.map((r) => (
          <CareerCard
            key={r.onet_soc_code}
            career={r}
            pickedLetters={[...result.code]}
            onSelect={onSelect}
            saving={savingCode === r.onet_soc_code}
            fit={r.fit}
            reason={r.reason}
            faded
          />
        ))}

      <div style={{ marginTop: 28 }}>
        {!suggestions && !suggesting && (
          <div className="riasec-cta">
            <div>
              <strong>Ingin posisi yang lebih spesifik?</strong>
              <span>
                Berdasarkan tipe RIASEC dan ceritamu, AI bisa mengusulkan beberapa jabatan yang
                lebih detail, di luar daftar utama.
              </span>
            </div>
            <button type="button" className="riasec-go" onClick={onRequestSuggestions}>
              Minta saran AI →
            </button>
          </div>
        )}

        {suggesting && (
          <p className="riasec-status">
            <span className="riasec-spin" /> Menyusun usulan posisi untukmu…
            {activeModel && <span className="riasec-model-tag"> Model: {activeModel}</span>}
          </p>
        )}

        {suggestions && (
          <>
            <div className="riasec-sug-head">
              <span className="riasec-ai-badge">AI · di luar daftar utama</span>
              <h3>Posisi lebih spesifik untukmu</h3>
            </div>
            <p className="riasec-hint">
              Disusun dari tipe <b>{suggestions.code}</b> dan ceritamu. Ini bukan daftar resmi,
              jadi tetap cek ulang sebelum dijadikan acuan.
            </p>
            {!suggestions.suggestions.length && (
              <div className="riasec-card riasec-empty">
                Belum ada usulan yang pas. Coba tulis lebih spesifik.
              </div>
            )}
            {suggestions.suggestions.map((sug, i) => (
              <SuggestionCard
                key={i}
                suggestion={sug}
                onSelect={() => onSelectSuggestion(i)}
                saving={savingSuggestionIndex === i}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function SuggestionCard({ suggestion, onSelect, saving }) {
  return (
    <div className="riasec-card riasec-sug">
      <div className="riasec-card-top">
        <h3>{suggestion.title}</h3>
        <span className="riasec-fit">{suggestion.fit}% cocok</span>
      </div>
      {suggestion.field && (
        <div className="riasec-meta">
          <span className="riasec-zone">{suggestion.field}</span>
        </div>
      )}
      {suggestion.reason && <p className="riasec-reason">{suggestion.reason}</p>}
      {suggestion.based_on && (
        <p className="riasec-hint">
          Spesialisasi dari: <b>{suggestion.based_on}</b>
        </p>
      )}
      {suggestion.key_skills?.length > 0 && (
        <div className="riasec-chips" style={{ marginTop: 8 }}>
          {suggestion.key_skills.map((k) => (
            <span key={k} className="riasec-chip">
              {k}
            </span>
          ))}
        </div>
      )}
      <div className="riasec-card-actions">
        <button type="button" className="riasec-pick" disabled={saving} onClick={onSelect}>
          {saving ? "Menyimpan…" : "Pilih posisi ini →"}
        </button>
      </div>
    </div>
  );
}

// Isi yang sama dipakai baik saat baru saja disimpan (FinalResult) maupun saat menampilkan
// pilihan lama (ChosenResult) -- keduanya harus bisa menampilkan dua sumber: karier dari
// database (source "onet") ATAU posisi karangan AI di luar database ("ai_suggestion").
function ResultBody({ result }) {
  const career = result.career;
  const suggested = result.suggested_position;
  const ps = result.personal_statement;
  const isAi = result.source === "ai_suggestion";

  return (
    <>
      <h2>{isAi ? suggested?.title : career?.title}</h2>
      <div className="riasec-row" style={{ marginBottom: 14 }}>
        {!isAi && career?.onet_soc_code && <span className="riasec-soc">{career.onet_soc_code}</span>}
        <span className="riasec-code">{result.riasec?.code}</span>
        {!isAi && career?.job_zone && (
          <span className="riasec-zone">
            Zone {career.job_zone.job_zone} · {career.job_zone.name}
          </span>
        )}
        {isAi && suggested?.field && <span className="riasec-zone">{suggested.field}</span>}
        {isAi && <span className="riasec-chip no">AI · di luar daftar utama</span>}
      </div>
      {ps?.reason && (
        <p className="riasec-reason">
          {ps.reason}
          {ps.fit != null && <b> ({ps.fit}% cocok)</b>}
        </p>
      )}
      {isAi ? (
        <>
          {suggested?.based_on && (
            <p className="riasec-hint">
              Spesialisasi dari: <b>{suggested.based_on}</b>
            </p>
          )}
          {suggested?.key_skills?.length > 0 && (
            <div className="riasec-chips" style={{ marginTop: 10 }}>
              {suggested.key_skills.map((k) => (
                <span key={k} className="riasec-chip">
                  {k}
                </span>
              ))}
            </div>
          )}
          <p className="riasec-hint" style={{ marginTop: 10 }}>
            Posisi ini disusun oleh AI dan belum ada di daftar utama kami, jadi tetap cek ulang
            sebelum dipakai.
          </p>
        </>
      ) : (
        career?.description && (
          <p className="riasec-desc open" style={{ color: "#1a1a1a", marginTop: 14 }}>
            {career.description}
          </p>
        )
      )}
    </>
  );
}

function FinalResult({ result, onRestart }) {
  return (
    <div className="riasec-panel riasec-final">
      <div className="riasec-banner">✓ Hasil akhir tersimpan</div>
      <ResultBody result={result} />
      <div className="riasec-row" style={{ marginTop: 22 }}>
        <button type="button" className="riasec-ghost" onClick={onRestart}>
          Mulai lagi
        </button>
      </div>
    </div>
  );
}

function ChosenResult({ result, onFindJobs }) {
  const date = new Date(result.created_at).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="riasec-panel riasec-final">
      <div className="riasec-label">Pilihan kariermu saat ini</div>
      <ResultBody result={result} />
      <p className="riasec-hint" style={{ marginTop: -6 }}>Dipilih {date}</p>
      <div className="riasec-row" style={{ marginTop: 22 }}>
        <button type="button" className="riasec-go" style={{ fontWeight: 700 }} onClick={onFindJobs}>
          Cari karier lagi →
        </button>
      </div>
    </div>
  );
}
