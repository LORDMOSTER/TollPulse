const API_BASE_URL = "http://localhost:8000";

async function parseJsonResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data?.detail || `HTTP ${response.status}`;
    throw new Error(detail);
  }
  return data;
}

export async function checkHealth() {
  const response = await fetch(`${API_BASE_URL}/api/health`);
  return parseJsonResponse(response);
}

export async function dispatchTollEvent(payload) {
  const response = await fetch(`${API_BASE_URL}/api/toll-event`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(response);
}

export async function dispatchCorruptEvent() {
  const response = await fetch(`${API_BASE_URL}/api/toll-event/corrupt`, {
    method: "POST",
  });
  return parseJsonResponse(response);
}
