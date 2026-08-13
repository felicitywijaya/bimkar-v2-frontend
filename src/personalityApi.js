// Sama alasannya seperti riasecApi.js: default ke path relatif "/personality-api" supaya
// dev server (vite.config.js) yang mem-proxy ke layanan Personality Analysis di
// localhost:8001, menghindari masalah mixed-content/localhost saat dibuka lewat tunnel.
// Untuk production, set VITE_PERSONALITY_API_URL ke URL layanan yang publik.
const PERSONALITY_API_BASE = import.meta.env.VITE_PERSONALITY_API_URL || "/personality-api";

async function request(path, options = {}, jwt) {
  const headers = { "Content-Type": "application/json" };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;

  const res = await fetch(`${PERSONALITY_API_BASE}${path}`, { headers, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.detail || "Permintaan ke layanan Personality Analysis gagal");
    err.status = res.status;
    throw err;
  }
  return data;
}

// Buat transparansi model: dipanggil sekali saat halaman dibuka supaya spinner
// loading bisa nunjukkin model LLM yang lagi aktif dipakai (bisa diganti admin).
export function getHealth() {
  return request("/health");
}

// Laporan disimpan atas nama user yang login (server memakai `sub` dari JWT), jadi
// endpoint di bawah ini wajib bawa JWT internal (§13 lti-auth-middleware).
export function analyzePersonality(payload, jwt) {
  return request("/analyze", { method: "POST", body: JSON.stringify(payload) }, jwt);
}

// Laporan terakhir milik user yang login. Server balas 404 (err.status) kalau belum
// pernah generate laporan sama sekali -- itu bukan error, tinggal tampilkan form kosong.
export function getLatestReport(jwt) {
  return request("/reports/latest", {}, jwt);
}
