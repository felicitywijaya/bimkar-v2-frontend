import { useContext, useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { AuthContext } from "../AuthContext";

const STORAGE_KEY = "riasec-theme";

const NAV_ITEMS = [
  { to: "/", end: true, label: "Beranda" },
  { to: "/personality", label: "Personality" },
  { to: "/kompetensi", label: "Kompetensi" },
  { to: "/riasec", label: "Riasec" },
  { to: "/interview", label: "Interview" },
  { to: "/roleplay", label: "Roleplay" },
  { to: "/llm-settings", label: "LLM Settings" },
  { to: "/job-matching", label: "Job Matching" },
  { to: "/cv-generator", label: "CV Generator" },
];

function getInitialTheme() {
  // index.html sudah menaruh data-theme di <html> sebelum React mount -- baca itu
  // supaya tombolnya sinkron sejak render pertama, tidak "lompat" sesaat.
  const fromHtml = document.documentElement.getAttribute("data-theme");
  return fromHtml === "dark" ? "dark" : "light";
}

export default function Navbar() {
  const { isAdmin } = useContext(AuthContext);
  const [theme, setTheme] = useState(getInitialTheme);
  const navItems = isAdmin ? [...NAV_ITEMS, { to: "/admin", label: "Admin" }] : NAV_ITEMS;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  function toggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  return (
    <nav className="navbar">
      <span className="navbar-brand">
        <span className="navbar-mark" aria-hidden="true">
          B
        </span>
        Bimbingan Karier
      </span>
      <div className="navbar-right">
        <ul className="navbar-menu">
          {navItems.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) => (isActive ? "navbar-link active" : "navbar-link")}
              >
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
          title={theme === "dark" ? "Mode terang" : "Mode gelap"}
        >
          {theme === "dark" ? "☀️" : "🌙"}
        </button>
      </div>
    </nav>
  );
}