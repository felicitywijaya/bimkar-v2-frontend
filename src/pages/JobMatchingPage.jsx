import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../AuthContext";
import { getLatestMatch, matchJobs, searchJobsForTitle } from "../jobMatchingApi";
import "../JobMatchingPage.css";

export default function JobMatchingPage() {
  const { jwt } = useContext(AuthContext);
  const navigate = useNavigate();

  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [recommendations, setRecommendations] = useState(null);
  const [error, setError] = useState("");

  // Hasil pencarian lowongan per index rekomendasi -- { [index]: { status, jobs, error } }
  const [jobsByIndex, setJobsByIndex] = useState({});
  // Pilihan platform lamar per lowongan (beberapa lowongan punya lebih dari
  // satu apply_options -- LinkedIn/Glints/dll) -- key: "recIndex-jobIndex".
  const [selectedApplyLink, setSelectedApplyLink] = useState({});

  // Muat hasil match TERAKHIR yang tersimpan (kalau ada) pas halaman dibuka,
  // biar gak perlu klik ulang dari nol -- juga isi ulang cache lowongan
  // per-judul yang udah pernah dicari sebelumnya.
  useEffect(() => {
    (async () => {
      try {
        const cached = await getLatestMatch(jwt);
        if (cached) {
          setRecommendations(cached.recommendations);
          const restored = {};
          (cached.recommendations || []).forEach((rec, i) => {
            const jobs = cached.jobs_cache?.[rec.title];
            if (jobs) restored[i] = { status: "done", jobs, error: "" };
          });
          setJobsByIndex(restored);
          setStatus("done");
        }
      } catch {
        // gagal muat cache bukan blocker -- biarin user klik "Cari Rekomendasi Karier" biasa
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleMatch() {
    setStatus("loading");
    setError("");
    setJobsByIndex({});
    try {
      const data = await matchJobs(jwt);
      setRecommendations(data.recommendations);
      setStatus("done");
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  }

  async function handleSearchJobs(index, title) {
    setJobsByIndex((prev) => ({ ...prev, [index]: { status: "loading", jobs: [], error: "" } }));
    try {
      const data = await searchJobsForTitle(jwt, title);
      setJobsByIndex((prev) => ({ ...prev, [index]: { status: "done", jobs: data.jobs, error: "" } }));
    } catch (err) {
      setJobsByIndex((prev) => ({ ...prev, [index]: { status: "error", jobs: [], error: err.message } }));
    }
  }

  return (
    <main className="dashboard job-matching-page">
      <h1>Job Matching</h1>
      <p className="page-sub">
        Gabungin laporan Personality Analysis dan data Kompetensi kamu buat cari rekomendasi karier + lowongan asli.
      </p>

      <section className="riasec-panel">
        <button type="button" className="riasec-go" onClick={handleMatch} disabled={status === "loading"}>
          {status === "loading" ? <span className="riasec-spin" /> : "Cari Rekomendasi Karier"}
        </button>
        {status === "loading" && <p className="riasec-hint">Menggabungkan data dan menyusun rekomendasi...</p>}
        {status === "error" && <p className="kompetensi-error">{error}</p>}
      </section>

      {status === "done" && recommendations && (
        <section className="riasec-panel">
          <div className="riasec-label">Top 10 rekomendasi karier</div>
          <ol className="job-matching-recs">
            {recommendations.map((rec, i) => {
              const jobState = jobsByIndex[i];
              return (
                <li key={i} className="job-matching-rec">
                  <div className="job-matching-rec-head">
                    <span className="job-matching-rec-title">{rec.title}</span>
                    <span className="job-matching-rec-percent">{rec.match_percent}%</span>
                  </div>
                  <p className="job-matching-rec-reason">{rec.reasoning}</p>

                  <div className="job-matching-rec-btns">
                    <button
                      type="button"
                      className="riasec-ghost job-matching-search-btn"
                      onClick={() => handleSearchJobs(i, rec.title)}
                      disabled={jobState?.status === "loading"}
                    >
                      {jobState?.status === "loading" ? <span className="riasec-spin" /> : "Cari Lowongan"}
                    </button>
                    <button
                      type="button"
                      className="riasec-ghost"
                      onClick={() => navigate(`/cv-generator?job=${encodeURIComponent(rec.title)}`)}
                    >
                      Buat CV untuk posisi ini
                    </button>
                  </div>

                  {jobState?.status === "error" && <p className="kompetensi-error">{jobState.error}</p>}

                  {jobState?.status === "done" && (
                    <div className="job-matching-inline-results">
                      {jobState.jobs.some((j) => j.is_ai_suggestion) && (
                        <p className="job-matching-fallback-note">
                          ⚠️ SerpAPI gak ngasih hasil buat posisi ini -- ini saran dari AI (bukan listing lowongan yang terverifikasi), link-nya ngarahin ke pencarian LinkedIn Jobs.
                        </p>
                      )}
                      {jobState.jobs.length > 0 ? (
                        <ul className="job-matching-list">
                          {jobState.jobs.map((job, j) => (
                            <li key={j} className="job-matching-item">
                              <div className="job-matching-item-title">
                                {job.title || "(tanpa judul)"}
                                {job.is_ai_suggestion && <span className="job-matching-ai-badge">Saran AI</span>}
                              </div>
                              <div className="job-matching-item-meta">
                                {[job.company_name, job.location, job.via].filter(Boolean).join(" · ")}
                              </div>
                              {(job.salary || job.posted_at) && (
                                <div className="job-matching-item-extra">
                                  {[job.salary, job.posted_at].filter(Boolean).join(" · ")}
                                </div>
                              )}
                              {job.description && <p className="job-matching-item-desc">{job.description}</p>}
                              {job.apply_options?.length > 1 ? (
                                <div className="job-matching-apply-row">
                                  <select
                                    className="job-matching-apply-select"
                                    value={selectedApplyLink[`${i}-${j}`] || job.apply_options[0].link}
                                    onChange={(e) =>
                                      setSelectedApplyLink((prev) => ({ ...prev, [`${i}-${j}`]: e.target.value }))
                                    }
                                  >
                                    {job.apply_options.map((opt, k) => (
                                      <option key={k} value={opt.link}>
                                        {opt.title}
                                      </option>
                                    ))}
                                  </select>
                                  <a
                                    href={selectedApplyLink[`${i}-${j}`] || job.apply_options[0].link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="job-matching-item-link"
                                  >
                                    Lihat lowongan →
                                  </a>
                                </div>
                              ) : (
                                job.link && (
                                  <a
                                    href={job.link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="job-matching-item-link"
                                  >
                                    {job.is_ai_suggestion ? "Cari di LinkedIn →" : "Lihat lowongan →"}
                                  </a>
                                )
                              )}
                              <div className="job-matching-rec-btns">
                                <button
                                  type="button"
                                  className="riasec-ghost job-matching-cv-btn"
                                  onClick={() => {
                                    const resolvedLink =
                                      job.apply_options?.length > 1
                                        ? selectedApplyLink[`${i}-${j}`] || job.apply_options[0].link
                                        : job.link;
                                    const params = new URLSearchParams({ job: job.title || rec.title });
                                    if (job.company_name) params.set("company", job.company_name);
                                    if (resolvedLink) params.set("link", resolvedLink);
                                    if (job.description) params.set("desc", job.description);
                                    navigate(`/cv-generator?${params.toString()}`);
                                  }}
                                >
                                  Buat CV untuk lowongan ini
                                </button>
                                <button
                                  type="button"
                                  className="riasec-ghost"
                                  onClick={() => {
                                    const resolvedLink =
                                      job.apply_options?.length > 1
                                        ? selectedApplyLink[`${i}-${j}`] || job.apply_options[0].link
                                        : job.link;
                                    const params = new URLSearchParams({ role: job.title || rec.title });
                                    if (resolvedLink) params.set("link", resolvedLink);
                                    navigate(`/interview?${params.toString()}`);
                                  }}
                                >
                                  Mock Interview
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="riasec-hint">
                          Belum ada lowongan yang ketemu buat posisi ini — coba lagi nanti, atau masih jarang di-listing
                          untuk wilayah kamu.
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </main>
  );
}