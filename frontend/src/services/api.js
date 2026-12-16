const API_URL = "http://localhost:8000";

export async function apiRequest(
  path,
  method = "GET",
  body = null,
  token = null,
) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Please check the information you entered.",
    );
  }

  return data;
}
