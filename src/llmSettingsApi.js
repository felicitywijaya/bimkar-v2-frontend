const API_BASE = import.meta.env.VITE_API_BASE_URL;

async function parseResponse(res) {
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error || `Request gagal (${res.status})`);
  }
  return data;
}

export async function getActiveSetting(jwt) {
  const res = await fetch(`${API_BASE}/user/llm-settings`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  if (res.status === 404) return null; // belum pernah nyimpen setting apapun
  return parseResponse(res);
}

export async function saveSetting(jwt, { provider, apiKey }) {
  const res = await fetch(`${API_BASE}/user/llm-settings`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      provider,
      api_key: apiKey || null,
    }),
  });
  return parseResponse(res);
}

export async function testChat(jwt, messages) {
  const res = await fetch(`${API_BASE}/user/chat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messages }),
  });
  return parseResponse(res);
}

export async function getSerpApiKeyStatus(jwt) {
  const res = await fetch(`${API_BASE}/user/serpapi-key`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  return parseResponse(res);
}

export async function saveSerpApiKey(jwt, apiKey) {
  const res = await fetch(`${API_BASE}/user/serpapi-key`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ api_key: apiKey }),
  });
  return parseResponse(res);
}

export async function deleteSerpApiKey(jwt) {
  const res = await fetch(`${API_BASE}/user/serpapi-key`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${jwt}` },
  });
  return parseResponse(res);
}