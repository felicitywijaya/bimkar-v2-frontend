import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { exchangeCode, refreshSession } from "./api";
import { AuthContext } from "./AuthContext";
import Navbar from "./components/Navbar";
import AdminPage from "./pages/AdminPage";
import CVGeneratorPage from "./pages/CVGeneratorPage";
import HomePage from "./pages/HomePage";
import InterviewPage from "./pages/InterviewPage";
import JobMatchingPage from "./pages/JobMatchingPage";
import KompetensiPage from "./pages/KompetensiPage";
import LLMSettingsPage from "./pages/LLMSettingsPage";
import PersonalityPage from "./pages/PersonalityPage";
import RiasecPage from "./pages/RiasecPage";
import RoleplayPage from "./pages/RoleplayPage";

// Semua halaman di bawah ini di-render BARENGAN dan TETAP ke-mount
// sepanjang sesi -- pindah tab cuma toggle CSS display, komponennya
// gak pernah unmount/remount. Ini yang bikin state tiap halaman (data
// yang udah di-fetch, form yang lagi diisi, progress Roleplay/Interview,
// dst) gak reset tiap ganti tab. Timer di Roleplay/Interview tetap aman
// dari ini karena dua-duanya udah butuh klik tombol ("Tes roleplay ini" /
// "Mulai Interview") sebelum timer-nya jalan -- gak ada yang auto-start
// cuma karena komponennya di-mount.
const KEEP_ALIVE_PAGES = [
  { path: "/", Component: HomePage },
  { path: "/riasec", Component: RiasecPage },
  { path: "/interview", Component: InterviewPage },
  { path: "/kompetensi", Component: KompetensiPage },
  { path: "/roleplay", Component: RoleplayPage },
  { path: "/personality", Component: PersonalityPage },
  { path: "/llm-settings", Component: LLMSettingsPage },
  { path: "/job-matching", Component: JobMatchingPage },
  { path: "/cv-generator", Component: CVGeneratorPage },
];

export default function App() {
  const [status, setStatus] = useState("checking"); // checking | authenticated | blocked
  const [jwt, setJwt] = useState(null);
  const [profile, setProfile] = useState({ name: null, email: null });
  const [isAdmin, setIsAdmin] = useState(false);
  const ranRef = useRef(false);
  const location = useLocation();

  async function refreshJwt() {
    const data = await refreshSession();
    setJwt(data.jwt);
    setProfile({ name: data.name ?? null, email: data.email ?? null });
    setIsAdmin(Boolean(data.is_admin));
    return data.jwt;
  }

  useEffect(() => {
    // code dari Moodle sekali pakai -- cegah double-invoke React StrictMode
    // (dev mode) memicu exchangeCode() dua kali dengan code yang sama.
    if (ranRef.current) return;
    ranRef.current = true;

    const code = new URLSearchParams(window.location.search).get("code");

    (async () => {
      try {
        if (code) {
          const data = await exchangeCode(code);
          setJwt(data.jwt);
          setProfile({ name: data.name ?? null, email: data.email ?? null });
          setIsAdmin(Boolean(data.is_admin));
          window.history.replaceState({}, "", window.location.pathname);
        } else {
          const data = await refreshSession();
          setJwt(data.jwt);
          setProfile({ name: data.name ?? null, email: data.email ?? null });
          setIsAdmin(Boolean(data.is_admin));
        }
        setStatus("authenticated");
      } catch {
        setStatus("blocked");
      }
    })();
  }, []);

  if (status === "checking") {
    return (
      <main className="dashboard">
        <p>Menyiapkan halaman…</p>
      </main>
    );
  }

  if (status === "blocked") {
    return (
      <main className="dashboard">
        <h1>Sesi tidak ditemukan</h1>
        <p>Buka halaman ini lewat Moodle supaya sesi kamu bisa diverifikasi.</p>
      </main>
    );
  }

  return (
    <AuthContext.Provider value={{ jwt, name: profile.name, email: profile.email, isAdmin, refreshJwt }}>
      <Navbar />

      {KEEP_ALIVE_PAGES.map(({ path, Component }) => (
        <div key={path} style={{ display: location.pathname === path ? "block" : "none" }}>
          <Component />
        </div>
      ))}

      {/* Admin & redirect-doang routes -- gak perlu keep-alive, isinya bukan state berat. */}
      {location.pathname === "/admin" && (isAdmin ? <AdminPage /> : <Navigate to="/" replace />)}
      {/* Middleware redirect launch LTI ke sini (FRONTEND_URL=.../lti-entry) -- arahkan ke beranda. */}
      {location.pathname === "/lti-entry" && <Navigate to="/" replace />}
    </AuthContext.Provider>
  );
}