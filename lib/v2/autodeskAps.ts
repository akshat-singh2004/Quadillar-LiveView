import crypto from "node:crypto";

const APS_BASE = "https://developer.api.autodesk.com";

function isValidSecret(val?: string): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return trimmed.length >= 10 && !trimmed.includes("<YOUR_") && trimmed !== "[SENSITIVE]";
}

export function getApsConfig() {
  const clientId = process.env.APS_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.APS_CLIENT_SECRET?.trim() || "";
  const configured = isValidSecret(clientId) && isValidSecret(clientSecret);
  const bucketKey = configured
    ? `qdl-lv-${crypto.createHash("sha256").update(clientId).digest("hex").slice(0, 14)}`
    : "";
  return { configured, clientId, clientSecret, bucketKey };
}

export async function getApsAccessToken(
  scope = "data:read data:write data:create bucket:create bucket:read viewables:read"
): Promise<{ accessToken: string; expiresIn: number; tokenType: string }> {
  const cfg = getApsConfig();
  if (!cfg.configured) {
    throw new Error("Autodesk APS credentials (APS_CLIENT_ID / APS_CLIENT_SECRET) are not configured.");
  }

  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");
  const body = new URLSearchParams({ grant_type: "client_credentials", scope });

  const res = await fetch(`${APS_BASE}/authentication/v2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basic}`,
    },
    body: body.toString(),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`Autodesk APS OAuth2 failed (HTTP ${res.status}): ${data.error_description || data.developerMessage || "Invalid credentials"}`);
  }

  return {
    accessToken: String(data.access_token),
    expiresIn: Number(data.expires_in || 3599),
    tokenType: String(data.token_type || "Bearer"),
  };
}

export async function ensureApsTransientBucket(accessToken: string, bucketKey: string): Promise<void> {
  const res = await fetch(`${APS_BASE}/oss/v2/buckets`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "x-ads-region": "US",
    },
    body: JSON.stringify({ bucketKey, policyKey: "transient" }), // 24-hour auto-cleanup ($0 storage)
  });

  // 200 = created, 409 = already exists
  if (!res.ok && res.status !== 409) {
    const err = await res.text().catch(() => "");
    throw new Error(`APS bucket creation failed (HTTP ${res.status}): ${err}`);
  }
}

export function encodeUrn(objectId: string): string {
  return Buffer.from(objectId)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function uploadAndTranslateApsModel(params: {
  projectId: string;
  fileName: string;
  fileBytes: Buffer;
}) {
  const cfg = getApsConfig();
  const { accessToken } = await getApsAccessToken();
  await ensureApsTransientBucket(accessToken, cfg.bucketKey);

  const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 96);
  const objectKey = `${params.projectId}-${Date.now()}-${safeName}`;
  const encodedKey = encodeURIComponent(objectKey);

  // 1) Request OSS Direct-to-S3 signed upload URL
  const signRes = await fetch(
    `${APS_BASE}/oss/v2/buckets/${cfg.bucketKey}/objects/${encodedKey}/signeds3upload?minutesExpiration=10`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const signJson = await signRes.json().catch(() => ({}));
  if (!signRes.ok || !signJson.uploadKey || !Array.isArray(signJson.urls) || !signJson.urls[0]) {
    throw new Error(`APS signed S3 upload request failed (HTTP ${signRes.status})`);
  }

  // 2) PUT raw .rvt/.dwg/.ifc bytes directly to Autodesk S3
  const putRes = await fetch(signJson.urls[0], {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: new Uint8Array(params.fileBytes),
  });
  if (!putRes.ok) {
    throw new Error(`APS binary upload failed (HTTP ${putRes.status})`);
  }

  // 3) Finalize OSS object
  const finRes = await fetch(
    `${APS_BASE}/oss/v2/buckets/${cfg.bucketKey}/objects/${encodedKey}/signeds3upload`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ uploadKey: signJson.uploadKey }),
    }
  );
  const finJson = await finRes.json().catch(() => ({}));
  if (!finRes.ok || !finJson.objectId) {
    throw new Error(`APS upload finalization failed (HTTP ${finRes.status})`);
  }

  const urn = encodeUrn(String(finJson.objectId));

  // 4) Submit Model Derivative SVF2 translation job (2D + 3D views + model properties)
  const jobRes = await fetch(`${APS_BASE}/modelderivative/v2/designdata/job`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "x-ads-force": "true",
    },
    body: JSON.stringify({
      input: { urn },
      output: {
        formats: [{ type: "svf2", views: ["2d", "3d"] }],
      },
    }),
  });
  const jobJson = await jobRes.json().catch(() => ({}));
  if (!jobRes.ok) {
    throw new Error(`APS Model Derivative job failed (HTTP ${jobRes.status}): ${JSON.stringify(jobJson)}`);
  }

  return {
    engine: "AUTODESK_APS_MODEL_DERIVATIVE_V2",
    bucketKey: cfg.bucketKey,
    objectKey,
    objectId: finJson.objectId,
    urn,
    translationResult: jobJson.result || "created",
    sha256: crypto.createHash("sha256").update(params.fileBytes).digest("hex"),
  };
}

export async function getApsManifest(urn: string) {
  const { accessToken } = await getApsAccessToken();
  const res = await fetch(`${APS_BASE}/modelderivative/v2/designdata/${encodeURIComponent(urn)}/manifest`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function getApsMetadataAndProperties(urn: string) {
  const { accessToken } = await getApsAccessToken();
  const metaRes = await fetch(`${APS_BASE}/modelderivative/v2/designdata/${encodeURIComponent(urn)}/metadata`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const metaJson = await metaRes.json().catch(() => ({}));
  const views = metaJson?.data?.metadata || [];
  if (!metaRes.ok || views.length === 0) {
    return { ok: metaRes.ok, status: metaRes.status, views, propertiesSample: [] };
  }

  const firstGuid = views[0].guid;
  const propRes = await fetch(
    `${APS_BASE}/modelderivative/v2/designdata/${encodeURIComponent(urn)}/metadata/${encodeURIComponent(firstGuid)}/properties`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const propJson = await propRes.json().catch(() => ({}));
  const collection = propJson?.data?.collection || [];
  return {
    ok: propRes.ok,
    status: propRes.status,
    viewName: views[0].name,
    viewGuid: firstGuid,
    totalObjects: collection.length,
    propertiesSample: collection.slice(0, 40),
  };
}
