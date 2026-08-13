const BASE_URL = "https://cv-gen.gpu3.petra.ac.id";

async function parseResponse(res) {
  const data = await res.json();
  if (!res.ok || data.success === false) {
    throw new Error(data.detail || `Request gagal (${res.status})`);
  }
  return data;
}

export async function generateCv(jwt, jobTitle, extra = {}) {
  const res = await fetch(`${BASE_URL}/api/generate-cv`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      job_title: jobTitle,
      company_name: extra.companyName || null,
      source_link: extra.sourceLink || null,
      job_description: extra.jobDescription || null,
    }),
  });
  return parseResponse(res);
}

export async function getCv(jwt, jobTitle) {
  const res = await fetch(`${BASE_URL}/api/cv?job_title=${encodeURIComponent(jobTitle)}`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  if (res.status === 404) return null;
  return parseResponse(res);
}

export async function updateCv(jwt, jobTitle, cvData) {
  const res = await fetch(`${BASE_URL}/api/cv`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ job_title: jobTitle, cv_data: cvData }),
  });
  return parseResponse(res);
}

export async function getProfile(jwt) {
  const res = await fetch(`${BASE_URL}/api/profile`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  return parseResponse(res);
}

export async function saveProfile(jwt, profile) {
  const res = await fetch(`${BASE_URL}/api/profile`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${jwt}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(profile),
  });
  return parseResponse(res);
}

export async function listCvs(jwt) {
  const res = await fetch(`${BASE_URL}/api/cvs`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  return parseResponse(res);
}

export async function downloadCvPdf(jwt, jobTitle) {
  const res = await fetch(`${BASE_URL}/api/cv/pdf?job_title=${encodeURIComponent(jobTitle)}`, {
    headers: { Authorization: `Bearer ${jwt}` },
  });
  if (!res.ok) {
    let detail = `Request gagal (${res.status})`;
    try {
      const data = await res.json();
      detail = data.detail || detail;
    } catch {
      // response bukan JSON (kemungkinan PDF error dari server tanpa body JSON) -- pakai detail default
    }
    throw new Error(detail);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `CV_${jobTitle.replace(/\s+/g, "_")}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}