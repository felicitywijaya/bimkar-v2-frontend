import { useContext, useEffect, useState } from "react";
import { AuthContext } from "../AuthContext";
import { scrapeSim, uploadCv, uploadTranskrip, uploadSkkk, generateKompetensi, getKompetensi } from "../kompetensiApi";
import "../kompetensiPage.css";

export default function KompetensiPage() {
  const { jwt } = useContext(AuthContext);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [scrapeStatus, setScrapeStatus] = useState("idle"); // idle | loading | done | error
  const [scrapeResult, setScrapeResult] = useState(null);
  const [scrapeError, setScrapeError] = useState("");

  const [cvFile, setCvFile] = useState(null);
  const [cvStatus, setCvStatus] = useState("idle");
  const [cvError, setCvError] = useState("");

  // Alternatif buat SIM Petra scraping -- proyek ini gak cuma buat UK Petra,
  // jadi mahasiswa kampus lain bisa upload PDF transkrip/SKKK mereka sendiri.
  const [transkripFile, setTranskripFile] = useState(null);
  const [transkripStatus, setTranskripStatus] = useState("idle");
  const [transkripResult, setTranskripResult] = useState(null);
  const [transkripError, setTranskripError] = useState("");

  const [skkkFile, setSkkkFile] = useState(null);
  const [skkkStatus, setSkkkStatus] = useState("idle");
  const [skkkResult, setSkkkResult] = useState(null);
  const [skkkError, setSkkkError] = useState("");

  const [summaryStatus, setSummaryStatus] = useState("idle");
  const [summaryError, setSummaryError] = useState("");

  // Data yang UDAH ADA di database (bukan hasil action barusan) --
  // dimuat otomatis pas halaman dibuka, dan di-refresh lagi tiap habis
  // scrape/upload/generate biar selalu sinkron. Hasil CV & ringkasan
  // ditampilin dari SINI (data.cv / data.kompetensi), bukan dari state
  // transient -- biar tetap keliatan permanen di section masing-masing,
  // baik abis baru generate maupun abis reload halaman.
  const [data, setData] = useState(null);
  const [dataStatus, setDataStatus] = useState("idle");
  const [dataError, setDataError] = useState("");

  async function loadData() {
    setDataStatus("loading");
    setDataError("");
    try {
      const result = await getKompetensi(jwt);
      setData(result);
      setDataStatus("done");
    } catch (err) {
      setDataError(err.message);
      setDataStatus("error");
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleScrape(e) {
    e.preventDefault();
    if (!username || !password) return;
    setScrapeStatus("loading");
    setScrapeError("");
    try {
      const result = await scrapeSim(username, password, jwt);
      setScrapeResult(result);
      setScrapeStatus("done");
      loadData();
    } catch (err) {
      setScrapeError(err.message);
      setScrapeStatus("error");
    }
  }

  async function handleUploadCv(e) {
    e.preventDefault();
    if (!cvFile) return;
    setCvStatus("loading");
    setCvError("");
    try {
      await uploadCv(cvFile, jwt);
      setCvStatus("done");
      loadData();
    } catch (err) {
      setCvError(err.message);
      setCvStatus("error");
    }
  }

  async function handleUploadTranskrip(e) {
    e.preventDefault();
    if (!transkripFile) return;
    setTranskripStatus("loading");
    setTranskripError("");
    try {
      const result = await uploadTranskrip(transkripFile, jwt);
      setTranskripResult(result);
      setTranskripStatus("done");
      loadData();
    } catch (err) {
      setTranskripError(err.message);
      setTranskripStatus("error");
    }
  }

  async function handleUploadSkkk(e) {
    e.preventDefault();
    if (!skkkFile) return;
    setSkkkStatus("loading");
    setSkkkError("");
    try {
      const result = await uploadSkkk(skkkFile, jwt);
      setSkkkResult(result);
      setSkkkStatus("done");
      loadData();
    } catch (err) {
      setSkkkError(err.message);
      setSkkkStatus("error");
    }
  }

  async function handleGenerateSummary() {
    setSummaryStatus("loading");
    setSummaryError("");
    try {
      await generateKompetensi(jwt);
      setSummaryStatus("done");
      loadData();
    } catch (err) {
      setSummaryError(err.message);
      setSummaryStatus("error");
    }
  }

  // NRP diambil dari data yang sudah tersimpan (server-derived), bukan
  // diketik manual -- ini cuma buat ditampilin, bukan input.
  const detectedNrp =
    data?.transkrip?.[0]?.nrp || data?.skkk?.[0]?.nrp || data?.cv?.nrp || data?.kompetensi?.nrp || null;

  return (
    <main className="dashboard kompetensi-page">
      <h1>Kompetensi Mahasiswa</h1>
      <p className="page-sub">Ambil data SIM Petra (atau upload PDF kalau bukan mahasiswa Petra), upload CV, lalu buat ringkasan kompetensi.</p>

      <section className="riasec-panel">
        <div className="riasec-label">1. Ambil data SIM Petra</div>
        <form onSubmit={handleScrape} className="kompetensi-form">
          <input
            type="text"
            placeholder="Username SIM Petra"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <input
            type="password"
            placeholder="Password SIM Petra"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="submit" className="riasec-go" disabled={scrapeStatus === "loading"}>
            {scrapeStatus === "loading" ? <span className="riasec-spin" /> : "Scrape SIM Petra"}
          </button>
        </form>
        {scrapeStatus === "error" && <p className="kompetensi-error">{scrapeError}</p>}
        {scrapeStatus === "done" && scrapeResult && (
          <p className="riasec-hint">
            Berhasil — <b>{scrapeResult.transkrip_count}</b> mata kuliah, <b>{scrapeResult.skkk_count}</b> kegiatan SKKK tersimpan.
          </p>
        )}

        <div className="kompetensi-alt-divider">atau, kalau bukan mahasiswa UK Petra (gak punya akses SIM Petra):</div>

        <div className="kompetensi-alt-upload">
          <div className="kompetensi-alt-upload-item">
            <span className="kompetensi-alt-upload-label">Upload PDF Transkrip Nilai</span>
            <form onSubmit={handleUploadTranskrip} className="kompetensi-form">
              <input type="file" accept="application/pdf" onChange={(e) => setTranskripFile(e.target.files?.[0] || null)} />
              <button type="submit" className="riasec-ghost" disabled={transkripStatus === "loading"}>
                {transkripStatus === "loading" ? <span className="riasec-spin" /> : "Upload & Parse"}
              </button>
            </form>
            {transkripStatus === "error" && <p className="kompetensi-error">{transkripError}</p>}
            {transkripStatus === "done" && transkripResult && (
              <p className="riasec-hint">Berhasil — <b>{transkripResult.transkrip_count}</b> mata kuliah tersimpan.</p>
            )}
          </div>

          <div className="kompetensi-alt-upload-item">
            <span className="kompetensi-alt-upload-label">Upload PDF SKKK / Kegiatan Kemahasiswaan</span>
            <form onSubmit={handleUploadSkkk} className="kompetensi-form">
              <input type="file" accept="application/pdf" onChange={(e) => setSkkkFile(e.target.files?.[0] || null)} />
              <button type="submit" className="riasec-ghost" disabled={skkkStatus === "loading"}>
                {skkkStatus === "loading" ? <span className="riasec-spin" /> : "Upload & Parse"}
              </button>
            </form>
            {skkkStatus === "error" && <p className="kompetensi-error">{skkkError}</p>}
            {skkkStatus === "done" && skkkResult && (
              <p className="riasec-hint">Berhasil — <b>{skkkResult.skkk_count}</b> kegiatan tersimpan.</p>
            )}
          </div>
        </div>
      </section>

      <section className="riasec-panel">
        <div className="riasec-label">2. Upload CV (PDF)</div>
        <form onSubmit={handleUploadCv} className="kompetensi-form">
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => setCvFile(e.target.files?.[0] || null)}
          />
          <button type="submit" className="riasec-go" disabled={cvStatus === "loading"}>
            {cvStatus === "loading" ? <span className="riasec-spin" /> : "Upload & Parse CV"}
          </button>
        </form>
        {cvStatus === "error" && <p className="kompetensi-error">{cvError}</p>}

        {data?.cv && (
          <div className="kompetensi-cv-result">
            <p><b>Hard skill:</b> {data.cv.hard_skill || "-"}</p>
            <p><b>Soft skill:</b> {data.cv.soft_skill || "-"}</p>
            <p><b>Pengalaman organisasi:</b> {data.cv.pengalaman_organisasi || "-"}</p>
          </div>
        )}
      </section>

      <section className="riasec-panel">
        <div className="riasec-label">3. Ringkasan kompetensi</div>
        <button
          type="button"
          className="riasec-go"
          onClick={handleGenerateSummary}
          disabled={summaryStatus === "loading"}
        >
          {summaryStatus === "loading" ? <span className="riasec-spin" /> : "Generate ringkasan"}
        </button>
        {summaryStatus === "error" && <p className="kompetensi-error">{summaryError}</p>}

        {data?.kompetensi && <p className="riasec-reason">{data.kompetensi.ringkasan}</p>}
      </section>

      {dataStatus === "loading" && !data && <p className="riasec-hint"><span className="riasec-spin" /> Memuat data...</p>}
      {dataStatus === "error" && <p className="kompetensi-error">{dataError}</p>}

      {dataStatus === "done" && data && (
        <section className="riasec-panel">
          <div className="riasec-label">
            Data akademik tersimpan{detectedNrp ? ` — NRP terdeteksi: ${detectedNrp}` : ""}
          </div>

          <div className="kompetensi-subsection">
            <h4>Transkrip nilai ({data.transkrip.length} mata kuliah)</h4>
            {data.transkrip.length > 0 ? (
              <div className="kompetensi-table-wrap">
                <table className="kompetensi-table">
                  <thead>
                    <tr>
                      <th>Mata Kuliah</th>
                      <th>Smt</th>
                      <th>SKS</th>
                      <th>Nilai</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transkrip.map((r) => (
                      <tr key={r.kode_matkul}>
                        <td>{r.mata_kuliah}</td>
                        <td>{r.smt}</td>
                        <td>{r.sks}</td>
                        <td>{r.nilai}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="riasec-hint">Belum ada data transkrip.</p>
            )}
          </div>

          <div className="kompetensi-subsection">
            <h4>SKKK ({data.skkk.length} kegiatan)</h4>
            {data.skkk.length > 0 ? (
              <ul className="kompetensi-list">
                {data.skkk.map((s) => (
                  <li key={s.nama_kegiatan}>
                    {s.nama_kegiatan} — {s.poin} poin
                  </li>
                ))}
              </ul>
            ) : (
              <p className="riasec-hint">Belum ada data SKKK.</p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}