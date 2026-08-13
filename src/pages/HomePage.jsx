import { Link } from "react-router-dom";

// Semua route di sini native React (bukan iframe/ToolFrame lagi) --
// masing-masing manggil API backend-nya sendiri langsung.
const TOOLS = [
  {
    to: "/personality",
    tag: "Profil kepribadian",
    title: "Personality Analysis",
    desc: "Gabungkan hasil MBTI, RIASEC, Strengths, DISC, dan Multiple Intelligence jadi satu laporan.",
    cta: "Buat laporan",
  },
  {
    to: "/kompetensi",
    tag: "Kompetensi mahasiswa",
    title: "Cek Kompetensi",
    desc: "Upload transkrip nilai, SKKK, dan CV untuk dapat ringkasan kompetensi otomatis.",
    cta: "Cek kompetensi",
  },
  {
    to: "/riasec",
    tag: "Minat karier",
    title: "RIASEC Job Matching",
    desc: "Kenali tipe minatmu lewat 6 dimensi Holland Code, lalu lihat karier yang paling cocok.",
    cta: "Mulai tes",
  },
  {
    to: "/interview",
    tag: "Simulasi wawancara",
    title: "Interview AI",
    desc: "Latihan wawancara kerja lewat simulasi suara dengan AI, lengkap dengan feedback.",
    cta: "Mulai interview",
  },
  {
    to: "/roleplay",
    tag: "Studi kasus",
    title: "Roleplay Studi Kasus",
    desc: "Upload dokumen studi kasus, dapatkan skenario roleplay siap dites & dipakai di Gemini.",
    cta: "Buat skenario",
  },
  {
    to: "/llm-settings",
    tag: "Konfigurasi",
    title: "LLM Settings",
    desc: "Pilih provider AI pribadimu (Ollama/Gemini/Groq) buat fitur-fitur yang manggil AI.",
    cta: "Atur setting",
  },
  {
    to: "/job-matching",
    tag: "Rekomendasi karier",
    title: "Job Matching",
    desc: "Gabungin laporan Personality Analysis dan Kompetensi buat cari rekomendasi karier + lowongan asli.",
    cta: "Cari rekomendasi",
  },
  {
    to: "/cv-generator",
    tag: "Dokumen lamaran",
    title: "CV Generator",
    desc: "Bikin CV yang dioptimasi khusus buat satu posisi target, dari data Personality Analysis + Kompetensi.",
    cta: "Buat CV",
  },
];

export default function HomePage() {
  return (
    <main className="dashboard home-page">
      <h1>Dashboard</h1>
      <p className="page-sub">Pilih asesmen atau tool di bawah untuk mulai.</p>
      <div className="tool-grid">
        {TOOLS.map((tool) => (
          <Link key={tool.to} to={tool.to} className="tool-card">
            <span className="tool-card-tag">{tool.tag}</span>
            <h3>{tool.title}</h3>
            <p>{tool.desc}</p>
            <span className="tool-card-cta">{tool.cta} →</span>
          </Link>
        ))}
      </div>
    </main>
  );
}