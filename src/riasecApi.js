// Default ke path relatif "/riasec-api": dev server (vite.config.js) mem-proxy ini ke
// layanan RIASEC di localhost:8000. Ini menghindari dua masalah saat frontend dibuka
// dari mesin/domain lain (mis. lewat tunnel https://ui-bimkar...): "localhost" di URL
// absolut akan merujuk ke mesin pemanggil, bukan server; dan browser memblokir fetch
// http:// biasa dari halaman https (mixed content). Sama origin = kedua masalah hilang.
// Untuk production (build statis, tanpa vite dev server), set VITE_RIASEC_API_URL ke
// URL layanan RIASEC yang publik, ATAU arahkan reverse proxy /riasec-api ke container-nya.
const RIASEC_API_BASE = import.meta.env.VITE_RIASEC_API_URL || "/riasec-api";

async function request(path, options = {}, jwt) {
  const headers = { "Content-Type": "application/json" };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;

  const res = await fetch(`${RIASEC_API_BASE}${path}`, { headers, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.detail || "Permintaan ke layanan Riasec gagal");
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

// Pencarian karier tidak menyimpan apa pun milik user, jadi tidak perlu JWT.
export function searchCareers({ code, match = "contains", jobZone, limit = 25, offset = 0 }) {
  const params = new URLSearchParams({ code, match, limit, offset });
  if (jobZone) params.set("job_zone", jobZone);
  return request(`/careers?${params}`);
}

// Endpoint di bawah ini menyimpan data atas nama user yang login, jadi wajib bawa JWT
// internal (§13 lti-auth-middleware) supaya service RIASEC tahu siapa pemiliknya.
export function filterByStatement(payload, jwt) {
  return request("/personal-statement/filter", { method: "POST", body: JSON.stringify(payload) }, jwt);
}

// Melengkapi /filter: LLM mengarang posisi LEBIH spesifik di luar daftar O*NET, dari tipe
// RIASEC + statement yang sama. Opt-in (tombol terpisah) supaya tidak menambah latensi /filter.
export function suggestPositions(payload, jwt) {
  return request("/personal-statement/suggest", { method: "POST", body: JSON.stringify(payload) }, jwt);
}

export function createResult(payload, jwt) {
  return request("/results", { method: "POST", body: JSON.stringify(payload) }, jwt);
}

// Riwayat pilihan milik user yang login (server memfilter berdasarkan JWT).
export function listResults(jwt, limit = 5) {
  return request(`/results?${new URLSearchParams({ limit })}`, {}, jwt);
}

export function getResult(id) {
  return request(`/results/${id}`);
}
