const API_BASE = import.meta.env.VITE_API_BASE_URL;

async function parseResponse(res) {
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Request gagal (${res.status})`);
  }
  return data;
}

export async function getLlmSettings(jwt) {
  const res = await fetch(`${API_BASE}/admin/llm-settings`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  if (res.status === 404) return null; // belum pernah diset
  return parseResponse(res);
}

export async function setLlmSettings(jwt, { model, base_url }) {
  const res = await fetch(`${API_BASE}/admin/llm-settings`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify({ model, base_url }),
  });
  return parseResponse(res);
}

export async function uploadKurikulum(jwt, file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_BASE}/admin/kurikulum`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body: form,
  });
  return parseResponse(res);
}
