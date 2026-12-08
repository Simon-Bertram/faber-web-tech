import { verifyIntakeSignedToken } from "@faber-web/api/lib/intake/signed-url";

import type { ServerBindings } from "./bindings";

interface IntakeR2Request {
  body: (data: null, status?: number) => Response;
  env: ServerBindings;
  req: {
    header: (name: string) => string | undefined;
    method: string;
    param: (key: string) => string;
    raw: Request;
  };
  text: (body: string, status?: number) => Response;
}

async function handlePut(
  c: IntakeR2Request,
  payload: {
    contentType: string;
    objectKey: string;
    sizeBytes: number;
  }
): Promise<Response> {
  const contentType = c.req.header("content-type");

  if (contentType !== payload.contentType) {
    return c.text("Content-Type must match the signed upload", 400);
  }

  const contentLengthHeader = c.req.header("content-length");

  if (contentLengthHeader) {
    const length = Number(contentLengthHeader);

    if (Number.isFinite(length) && length > 0 && length !== payload.sizeBytes) {
      return c.text("Content-Length must match the signed upload", 400);
    }
  }

  const { body } = c.req.raw;

  if (!body) {
    return c.text("Empty body", 400);
  }

  await c.env.INTAKE_ASSETS.put(payload.objectKey, body, {
    httpMetadata: {
      contentType: payload.contentType,
    },
  });

  return c.body(null, 201);
}

async function handleGet(
  c: IntakeR2Request,
  payload: {
    contentType: string;
    objectKey: string;
  }
): Promise<Response> {
  const object = await c.env.INTAKE_ASSETS.get(payload.objectKey);

  if (!object) {
    return c.text("Not found", 404);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "private, no-store, max-age=0, must-revalidate");

  if (!headers.has("content-type")) {
    headers.set("content-type", payload.contentType);
  }

  if (c.req.method === "HEAD") {
    return new Response(null, { headers, status: 200 });
  }

  return new Response(object.body, { headers, status: 200 });
}

export async function handleIntakeR2(c: IntakeR2Request): Promise<Response> {
  const rawToken = c.req.param("token");

  if (!rawToken) {
    return c.text("Missing token", 400);
  }

  const token = decodeURIComponent(rawToken);

  const payload = await verifyIntakeSignedToken(
    c.env.BETTER_AUTH_SECRET,
    token
  );

  if (!payload) {
    return c.text("Invalid or expired upload link", 403);
  }

  if (c.req.method === "OPTIONS") {
    return c.body(null, 204);
  }

  if (c.req.method === "PUT") {
    if (payload.method !== "PUT") {
      return c.text("Method not allowed for this link", 405);
    }

    return handlePut(c, payload);
  }

  if (c.req.method === "GET" || c.req.method === "HEAD") {
    if (payload.method !== "GET") {
      return c.text("Method not allowed for this link", 405);
    }

    return handleGet(c, payload);
  }

  return c.text("Method not allowed", 405);
}
