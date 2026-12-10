import { AppError } from "./config.js";

export async function readBody(req) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") throw new AppError("Request body must be JSON.");
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(body.workspace || "")) throw new AppError("Missing or invalid workspace id.");
  return body;
}

export const text = (value) => (typeof value === "string" ? value.trim() : "");

export function fail(route, err) {
  const known = err instanceof AppError;
  console.error(`[${route}] ${known ? err.message : err.stack}`);
  return Response.json(
    { error: known ? err.message : "Unexpected server error." },
    { status: known ? err.status : 500 },
  );
}
