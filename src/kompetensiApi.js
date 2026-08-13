const BASE_URL = "https://kompetensi.gpu3.petra.ac.id";

async function parseResponse(res) {
  const data = await res.json();
  if (!res.ok || data.success === false) {
    throw new Error(data.detail || `Request gagal (${res.status})`);
  }
  return data;
}

export async function scrapeSim(username, password, jwt) {
  const form = new FormData();
  form.append("username", username);
  form.append("password", password);
  const res = await fetch(`${BASE_URL}/api/scrape-sim`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body: form,
  });
  return parseResponse(res);
}

export async function uploadCv(file, jwt) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE_URL}/api/upload-cv`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body: form,
  });
  return parseResponse(res);
}

export async function uploadTranskrip(file, jwt) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE_URL}/api/upload-transkrip`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body: form,
  });
  return parseResponse(res);
}

export async function uploadSkkk(file, jwt) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE_URL}/api/upload-skkk`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body: form,
  });
  return parseResponse(res);
}

export async function generateKompetensi(jwt) {
  const res = await fetch(`${BASE_URL}/api/generate-kompetensi`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
  });
  return parseResponse(res);
}

export async function getKompetensi(jwt) {
  const res = await fetch(`${BASE_URL}/api/kompetensi`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  return parseResponse(res);
}