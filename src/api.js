const API_BASE = import.meta.env.VITE_API_BASE_URL;

export async function exchangeCode(code) {
  const res = await fetch(`${API_BASE}/auth/exchange`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) throw new Error("exchange failed");
  return res.json(); // { jwt, name, email }
}

export async function refreshSession() {
  const res = await fetch(`${API_BASE}/lti/refresh`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) throw new Error("refresh failed");
  return res.json(); // { jwt, name, email }
}
