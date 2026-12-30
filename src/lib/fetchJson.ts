/** fetch + JSON with the API's own error message when a request is rejected. */
export async function fetchJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(
    url,
    body === undefined
      ? undefined
      : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  );
  const data = await res.json();
  if (!res.ok) {
    const fields = Object.values((data.error?.fields ?? {}) as Record<string, string>);
    throw new Error(fields.join(". ") || data.error?.message || res.statusText);
  }
  return data as T;
}
