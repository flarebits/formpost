/** Parses JSON, urlencoded or multipart bodies into [name, value] pairs. File fields are dropped. */
export async function parseBody(body: ArrayBuffer, type: string): Promise<[string, string][]> {
  if (type.includes("application/json")) {
    const data: unknown = JSON.parse(new TextDecoder().decode(body));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new TypeError("expected a JSON object");
    return Object.entries(data).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]);
  }
  const form = await new Response(body, { headers: { "content-type": type } }).formData();
  return [...form].filter((e): e is [string, string] => typeof e[1] === "string");
}
