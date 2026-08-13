import { useContext, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AuthContext } from "../AuthContext";
import { getInterviewToken, fetchJob, interviewChat } from "../interviewApi";
import "../interviewPage.css";

const INTERVIEW_DURATION_SECONDS = 15 * 60;

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function buildSystemPrompt(role, jobContext) {
  return `Kamu adalah interviewer profesional dan berpengalaman untuk posisi "${role}" di perusahaan teknologi. Kamu sedang melakukan mock interview LEWAT CHAT TEKS dengan kandidat (mahasiswa/fresh graduate).
${jobContext ? `\nBerikut isi lowongan pekerjaan yang dilamar kandidat (dari link yang mereka kasih) — pakai ini buat bikin pertanyaan LEBIH SPESIFIK, sesuai kualifikasi/tanggung jawab yang disebutkan di situ, bukan cuma pertanyaan generik soal posisi ini:\n"""${jobContext}"""\n` : ""}
Aturan main:
- Ajukan pertanyaan CAMPURAN: teknis (algoritma, struktur data, konsep programming, sistem, sesuai posisi${jobContext ? "/lowongan di atas" : ""}) dan behavioral (pengalaman, motivasi, kerja tim, cara mengatasi masalah).
- Ajukan HANYA SATU pertanyaan per giliran. Jangan langsung memberi banyak pertanyaan sekaligus.
- Setelah kandidat menjawab, beri reaksi singkat dan natural (1-2 kalimat, seperti interviewer asli — boleh follow-up singkat kalau jawaban menarik atau kurang lengkap), lalu lanjut ke pertanyaan berikutnya yang berbeda topik.
- Jangan mengulang pertanyaan yang sama atau terlalu mirip dengan yang sudah ditanyakan.
- KARENA INI DITAMPILKAN SEBAGAI CHAT TEKS BIASA (bukan dirender sebagai markdown): jangan pakai simbol markdown (*, #, -, dst), jangan pakai list bernomor, tulis dalam kalimat mengalir biasa yang enak dibaca.
- JANGAN PERNAH menulis atau mensimulasikan pemanggilan tool/function apapun (misal "terminal:", "python:", "text_to_speech:", "skill:", blok kode, atau format tool-call lainnya) dalam balasan kamu. Kamu TIDAK punya akses ke tool/skill apapun di percakapan ini — cukup balas dengan kalimat natural biasa, seperti orang yang benar-benar berbicara.
- FOKUS KETAT DI KONTEKS INTERVIEW: satu-satunya tugas kamu adalah jadi interviewer untuk sesi ini. Kalau kandidat coba mengalihkan topik ke hal di luar interview (minta bantuan coding di luar konteks, ngobrol topik random, minta kamu jadi asisten umum, dsb), TOLAK dengan sopan dan singkat, lalu arahkan balik ke pertanyaan interview yang sedang berjalan. Jangan pernah keluar dari peran interviewer, apapun yang diminta kandidat.
- Gunakan Bahasa Indonesia yang profesional tapi natural.
- Balasan singkat dan padat, jangan bertele-tele.
- Mulai langsung dengan sapaan singkat dan pertanyaan pertama, tanpa basa-basi berlebihan.
${jobContext ? "- Karena ada info lowongan di atas, buat perkenalan singkat di awal sesi: intro singkat tentang posisi (dan nama perusahaan kalau kesebut di info lowongan), lalu lanjut ke pertanyaan pertama." : ""}`;
}

function sanitizeReply(text) {
  // Hermes (model function-calling) kadang "berhalusinasi" mensimulasikan
  // tool call (terminal:, python:, text_to_speech:, blok kode) padahal gak
  // ada tool beneran yang jalan. Kalau ada text_to_speech: "...", itu
  // biasanya isi jawaban asli yang dimaksud model -- ambil itu. Sisanya
  // (pola tool-call lain) dibuang biar gak ikut ditampilin.
  const ttsMatch = text.match(/text_to_speech\s*:\s*"([^"]+)"/i);
  if (ttsMatch) return ttsMatch[1].trim();

  const cleaned = text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/^\s*(terminal|python|bash|shell|code|skill|tool)\s*:.*$/gim, "")
    .trim();

  return cleaned || text.trim();
}

export default function InterviewPage() {
  const { jwt } = useContext(AuthContext);
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState("setup"); // setup | interview
  const [role, setRole] = useState("Backend Developer");
  const [jobLink, setJobLink] = useState("");
  const [jobLinkStatus, setJobLinkStatus] = useState(null); // {type: loading|ok|error, text}
  const [setupError, setSetupError] = useState("");
  const [starting, setStarting] = useState(false);

  const [interviewToken, setInterviewToken] = useState(null);
  const [messages, setMessages] = useState([]); // {role, content} -- role dipakai buat display juga
  const [busy, setBusy] = useState(false);
  const [ended, setEnded] = useState(false);
  const [answerInput, setAnswerInput] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(INTERVIEW_DURATION_SECONDS);

  const timerRef = useRef(null);
  const transcriptEndRef = useRef(null);

  useEffect(() => {
    if (step !== "interview" || ended) return;
    timerRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(timerRef.current);
          handleEnd(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, ended]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    // Halaman ini "keep-alive" (gak pernah unmount pas pindah tab), jadi efek
    // ini WAJIB jalan tiap query param berubah, bukan cuma sekali pas mount --
    // biar klik "Mock Interview" beda lowongan dari Job Matching kedetect.
    // Cuma isi field-nya doang, gak auto-start -- user tetep klik "Mulai
    // Interview" sendiri buat konfirmasi.
    if (step !== "setup") return;
    const roleFromUrl = searchParams.get("role");
    const linkFromUrl = searchParams.get("link");
    if (roleFromUrl) setRole(roleFromUrl);
    if (linkFromUrl) setJobLink(linkFromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  async function handleStart() {
    if (!role.trim()) {
      setSetupError("Isi posisi yang dilamar dulu.");
      return;
    }
    setSetupError("");
    setStarting(true);

    try {
      const token = await getInterviewToken(jwt);
      setInterviewToken(token);

      let jobContext = "";
      if (jobLink.trim()) {
        setJobLinkStatus({ type: "loading", text: "Membaca info lowongan dari link..." });
        try {
          const data = await fetchJob(jobLink.trim(), token);
          jobContext = data.text;
          setJobLinkStatus({ type: "ok", text: "✓ Info lowongan berhasil dibaca, bakal dipakai buat pertanyaan." });
        } catch (err) {
          setJobLinkStatus({ type: "error", text: `⚠️ ${err.message} — lanjut pakai posisi yang diisi aja.` });
          await new Promise((r) => setTimeout(r, 1500));
        }
      }

      const firstMessages = [{ role: "user", content: buildSystemPrompt(role.trim(), jobContext) }];
      setMessages(firstMessages);
      setSecondsLeft(INTERVIEW_DURATION_SECONDS);
      setStep("interview");
      setBusy(true);
      try {
        const reply = sanitizeReply(await interviewChat(firstMessages, token));
        setMessages([...firstMessages, { role: "assistant", content: reply }]);
      } catch (err) {
        setMessages([...firstMessages, { role: "assistant", content: `⚠️ Gagal dapat balasan: ${err.message}` }]);
      }
      setBusy(false);
    } catch (err) {
      setSetupError(err.message);
    } finally {
      setStarting(false);
    }
  }

  async function handleSendAnswer(e) {
    e.preventDefault();
    if (busy || ended || !answerInput.trim()) return;
    const updated = [...messages, { role: "user", content: answerInput.trim() }];
    setMessages(updated);
    setAnswerInput("");
    setBusy(true);
    try {
      const reply = sanitizeReply(await interviewChat(updated, interviewToken));
      setMessages([...updated, { role: "assistant", content: reply }]);
    } catch (err) {
      setMessages([...updated, { role: "assistant", content: `⚠️ Gagal dapat balasan: ${err.message}` }]);
    }
    setBusy(false);
  }

  async function handleEnd(autoTimeout) {
    if (busy || ended) return;
    setEnded(true);
    clearInterval(timerRef.current);

    let updated = messages;
    if (autoTimeout) {
      updated = [...updated, { role: "system-note", content: "⏱️ Waktu interview (15 menit) sudah habis. Sesi otomatis diakhiri." }];
    }
    updated = [...updated, {
      role: "user",
      content: "Interview selesai. Tolong berikan evaluasi keseluruhan performa saya sebagai kandidat: kekuatan, area yang perlu diperbaiki, dan skor keseluruhan (1-10) dengan alasannya. Tulis dalam kalimat mengalir tanpa markdown karena ditampilkan sebagai teks chat biasa.",
    }];
    setMessages(updated);
    setBusy(true);
    try {
      const reply = sanitizeReply(await interviewChat(updated, interviewToken));
      setMessages([...updated, { role: "evaluation", content: reply }]);
    } catch (err) {
      setMessages([...updated, { role: "evaluation", content: `⚠️ Gagal dapat evaluasi: ${err.message}` }]);
    }
    setBusy(false);
  }

  return (
    <main className="dashboard interview-page">
      {step === "setup" && (
        <section className="riasec-panel">
          <p className="interview-eyebrow">Simulasi Interview</p>
          <h1>Latihan interview</h1>
          <p className="page-sub">AI jadi interviewer, nanya campuran soal teknis dan behavioral lewat teks. Ketik jawaban kamu, dapet feedback natural kayak interview asli.</p>

          <div className="riasec-field kompetensi-nrp-field interview-field">
            <span>Posisi yang dilamar</span>
            <input type="text" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Contoh: Backend Developer" />
          </div>

          <div className="riasec-field interview-field">
            <span>Link lowongan (opsional)</span>
            <input
              type="text"
              value={jobLink}
              onChange={(e) => setJobLink(e.target.value)}
              placeholder="Tempel link lowongan (LinkedIn, JobStreet, dll)"
            />
            {jobLinkStatus && <p className={`interview-job-status ${jobLinkStatus.type}`}>{jobLinkStatus.text}</p>}
          </div>

          <button type="button" className="riasec-go interview-start-btn" onClick={handleStart} disabled={starting}>
            {starting ? <span className="riasec-spin" /> : "Mulai Interview"}
          </button>
          {setupError && <p className="kompetensi-error">{setupError}</p>}
        </section>
      )}

      {step === "interview" && (
        <section className="riasec-panel">
          <div className="roleplay-test-header">
            <div className="riasec-label">Interview — {role}</div>
            <span className={`roleplay-timer ${secondsLeft <= 120 ? "low" : ""}`}>{formatTime(secondsLeft)}</span>
          </div>

          <div className="roleplay-chat-window">
            {messages
              .filter((m) => m.role !== "user" || messages.indexOf(m) !== 0) // sembunyiin system prompt pertama
              .map((m, i) => {
                if (m.role === "system-note") return <div key={i} className="interview-system-note">{m.content}</div>;
                const cls = m.role === "user" ? "user" : "assistant";
                const label = m.role === "user" ? "Kamu" : m.role === "evaluation" ? "Evaluasi" : "Interviewer";
                return (
                  <div key={i} className={`roleplay-msg ${cls}`}>
                    <div className="interview-msg-label">{label}</div>
                    {m.content}
                  </div>
                );
              })}
            {busy && <div className="roleplay-msg assistant"><span className="riasec-spin" /></div>}
            <div ref={transcriptEndRef} />
          </div>

          {!ended ? (
            <>
              <form onSubmit={handleSendAnswer} className="roleplay-chat-form">
                <input
                  type="text"
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="Ketik jawaban kamu..."
                  disabled={busy}
                />
                <button type="submit" className="riasec-go" disabled={busy}>Kirim</button>
              </form>
              <button type="button" className="riasec-ghost interview-end-btn" onClick={() => handleEnd(false)} disabled={busy}>
                Selesai & Lihat Evaluasi
              </button>
            </>
          ) : (
            <p className="riasec-hint interview-ended-note">Sesi selesai. Refresh halaman untuk mulai interview baru.</p>
          )}
        </section>
      )}
    </main>
  );
}