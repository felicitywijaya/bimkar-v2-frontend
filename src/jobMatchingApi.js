// GANTI domain ini kalau ternyata beda dari yang di-assign nginx buat
// job-matching-app (belum diminta ke atasan pas file ini dibuat).
const BASE_URL = "https://job-matching.gpu3.petra.ac.id";

async function parseResponse(res) {
  const data = await res.json();
  if (!res.ok || data.success === false) {
    throw new Error(data.detail || `Request gagal (${res.status})`);
  }
  return data;
}

export async function getLatestMatch(jwt) {
  const res = await fetch(`${BASE_URL}/api/match/latest`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  if (res.status === 404) return null; // belum pernah match sama sekali
  return parseResponse(res);
}

export async function matchJobs(jwt) {
  const res = await fetch(`${BASE_URL}/api/match`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
  });
  return parseResponse(res);
}

export async function searchJobsForTitle(jwt, title) {
  const res = await fetch(`${BASE_URL}/api/search-jobs`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title }),
  });
  return parseResponse(res);
}