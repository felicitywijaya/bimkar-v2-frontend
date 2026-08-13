const BASE_URL = "https://roleplay.gpu3.petra.ac.id";

async function parseResponse(res) {
  const data = await res.json();
  if (!res.ok || data.success === false) {
    throw new Error(data.detail || `Request gagal (${res.status})`);
  }
  return data;
}

export async function uploadPdf(file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE_URL}/api/upload-pdf`, { method: "POST", body: form });
  return parseResponse(res);
}

export async function roleplayChat(messages) {
  const res = await fetch(`${BASE_URL}/api/roleplay-chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  return parseResponse(res);
}

export async function revisePrompt(currentPrompt, revisionRequest) {
  const form = new FormData();
  form.append("current_prompt", currentPrompt);
  form.append("revision_request", revisionRequest);
  const res = await fetch(`${BASE_URL}/api/revise-prompt`, { method: "POST", body: form });
  return parseResponse(res);
}