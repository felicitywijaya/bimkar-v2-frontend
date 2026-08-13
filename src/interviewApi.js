const AUTH_API_BASE = import.meta.env.VITE_API_BASE_URL;
const INTERVIEW_BASE_URL = "https://hermes-v2.gpu3.petra.ac.id";

// interview-app pakai skema token sendiri (HMAC timestamp.signature),
// BUKAN JWT internal kita. Endpoint ini yang men-generate token itu --
// lihat app/auth/interview_token.py di lti-auth-middleware.
export async function getInterviewToken(jwt) {
  const res = await fetch(`${AUTH_API_BASE}/auth/interview-token`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  if (!res.ok) throw new Error("Gagal dapat akses ke interview-app — coba refresh halaman.");
  const data = await res.json();
  return data.token;
}

async function parseResponse(res) {
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error || `Request gagal (${res.status})`);
  }
  return data;
}

export async function fetchJob(url, interviewToken) {
  const res = await fetch(`${INTERVIEW_BASE_URL}/api/fetch-job`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, token: interviewToken }),
  });
  return parseResponse(res);
}

export async function interviewChat(messages, interviewToken) {
  const res = await fetch(`${INTERVIEW_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "hermes-agent", messages, stream: false, token: interviewToken }),
  });
  const data = await parseResponse(res);
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error("Response gak ada field choices[0].message.content.");
  return content;
}