import crypto from "node:crypto";

const APS_BASE = "https://developer.api.autodesk.com";

export const MIN_S3_PART_BYTES = 5 * 1024 * 1024; // 5 MiB AWS S3 multipart minimum (except final part)
export const LARGE_S3_PART_BYTES = 10 * 1024 * 1024; // 10 MiB chunks for > 100 MiB models
export const MAX_DIRECT_S3_BIM_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB ceiling
export const MAX_SIGNED_URLS_PER_BATCH = 25; // Autodesk OSS signeds3upload max parts per call

export const ALLOWED_BIM_EXTENSIONS = new Set([
  ".rvt",
  ".dwg",
  ".ifc",
  ".nwd",
  ".nwc",
  ".rfa",
  ".dxf",
  ".fbx",
  ".obj",
  ".zip",
]);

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

export function validateBimFileDescriptor(fileName: string, fileSizeBytes: number) {
  const clean = String(fileName || "").trim();
  if (!clean) throw new Error("fileName is required.");
  const dotIdx = clean.lastIndexOf(".");
  const ext = dotIdx >= 0 ? clean.slice(dotIdx).toLowerCase() : "";
  if (!ALLOWED_BIM_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported BIM file extension '${ext || "none"}'. Allowed: ${Array.from(ALLOWED_BIM_EXTENSIONS).join(", ")}.`
    );
  }
  const size = Math.floor(Number(fileSizeBytes) || 0);
  if (size <= 0) throw new Error("fileSizeBytes must be greater than 0.");
  if (size > MAX_DIRECT_S3_BIM_BYTES) {
    throw new Error(`File size (${size} bytes) exceeds 2 GB Direct-to-S3 limit.`);
  }
  return { fileName: clean, ext, fileSizeBytes: size };
}

export function computeDirectS3MultipartPlan(fileName: string, fileSizeBytes: number) {
  const validated = validateBimFileDescriptor(fileName, fileSizeBytes);
  const size = validated.fileSizeBytes;
  const chunkSizeBytes =
    size <= MIN_S3_PART_BYTES
      ? size
      : size <= 100 * 1024 * 1024
      ? MIN_S3_PART_BYTES
      : LARGE_S3_PART_BYTES;
  const totalParts = Math.max(1, Math.ceil(size / chunkSizeBytes));
  const signingBatches = Math.ceil(totalParts / MAX_SIGNED_URLS_PER_BATCH);

  return {
    engine: "AUTODESK_APS_DIRECT_S3_MULTIPART_V2" as const,
    fileName: validated.fileName,
    extension: validated.ext,
    fileSizeBytes: size,
    fileSizeMb: Math.round((size / (1024 * 1024)) * 100) / 100,
    chunkSizeBytes,
    chunkSizeMb: Math.round((chunkSizeBytes / (1024 * 1024)) * 100) / 100,
    totalParts,
    maxUrlsPerBatch: MAX_SIGNED_URLS_PER_BATCH,
    signingBatches,
    bypassesVercelPayloadCap: true,
    maxSupportedMb: Math.round(MAX_DIRECT_S3_BIM_BYTES / (1024 * 1024)),
  };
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
    body: JSON.stringify({ bucketKey, policyKey: "transient" }),
  });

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

export async function initDirectS3ApsUpload(params: {
  projectId: string;
  fileName: string;
  fileSizeBytes: number;
  minutesExpiration?: number;
}) {
  const plan = computeDirectS3MultipartPlan(params.fileName, params.fileSizeBytes);
  const cfg = getApsConfig();
  const { accessToken } = await getApsAccessToken();
  await ensureApsTransientBucket(accessToken, cfg.bucketKey);

  const safeName = plan.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 96);
  const objectKey = `${params.projectId}-${Date.now()}-${safeName}`;
  const encodedKey = encodeURIComponent(objectKey);
  const firstBatchCount = Math.min(plan.totalParts, MAX_SIGNED_URLS_PER_BATCH);
  const mins = Math.min(60, Math.max(5, Math.floor(Number(params.minutesExpiration) || 30)));

  const signRes = await fetch(
    `${APS_BASE}/oss/v2/buckets/${cfg.bucketKey}/objects/${encodedKey}/signeds3upload?parts=${firstBatchCount}&firstPart=1&minutesExpiration=${mins}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const signJson = await signRes.json().catch(() => ({}));
  if (!signRes.ok || !signJson.uploadKey || !Array.isArray(signJson.urls) || signJson.urls.length !== firstBatchCount) {
    throw new Error(
      `APS direct S3 init failed (HTTP ${signRes.status}): ${signJson.reason || signJson.developerMessage || "No signed URLs returned"}`
    );
  }

  return {
    ...plan,
    bucketKey: cfg.bucketKey,
    objectKey,
    uploadKey: String(signJson.uploadKey),
    firstPart: 1,
    batchPartsSigned: signJson.urls.length,
    urls: signJson.urls as string[],
    urlExpiration: signJson.urlExpiration || null,
    uploadExpiration: signJson.uploadExpiration || null,
  };
}

export async function signNextDirectS3PartBatch(params: {
  objectKey: string;
  uploadKey: string;
  firstPart: number;
  parts: number;
  minutesExpiration?: number;
}) {
  const cfg = getApsConfig();
  const { accessToken } = await getApsAccessToken();
  const firstPart = Math.max(1, Math.floor(Number(params.firstPart) || 1));
  const parts = Math.min(MAX_SIGNED_URLS_PER_BATCH, Math.max(1, Math.floor(Number(params.parts) || 1)));
  const mins = Math.min(60, Math.max(5, Math.floor(Number(params.minutesExpiration) || 30)));
  const encodedKey = encodeURIComponent(params.objectKey);

  const signRes = await fetch(
    `${APS_BASE}/oss/v2/buckets/${cfg.bucketKey}/objects/${encodedKey}/signeds3upload?parts=${parts}&firstPart=${firstPart}&uploadKey=${encodeURIComponent(params.uploadKey)}&minutesExpiration=${mins}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const signJson = await signRes.json().catch(() => ({}));
  if (!signRes.ok || !Array.isArray(signJson.urls) || signJson.urls.length === 0) {
    throw new Error(
      `APS part batch signing failed (HTTP ${signRes.status}): ${signJson.reason || signJson.developerMessage || "Invalid uploadKey or part range"}`
    );
  }

  return {
    bucketKey: cfg.bucketKey,
    objectKey: params.objectKey,
    uploadKey: String(signJson.uploadKey || params.uploadKey),
    firstPart,
    batchPartsSigned: signJson.urls.length,
    urls: signJson.urls as string[],
    urlExpiration: signJson.urlExpiration || null,
  };
}

export async function completeDirectS3ApsUpload(params: {
  objectKey: string;
  uploadKey: string;
  triggerSvf2?: boolean;
}) {
  const cfg = getApsConfig();
  const { accessToken } = await getApsAccessToken();
  const encodedKey = encodeURIComponent(params.objectKey);

  const finRes = await fetch(
    `${APS_BASE}/oss/v2/buckets/${cfg.bucketKey}/objects/${encodedKey}/signeds3upload`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ uploadKey: params.uploadKey }),
    }
  );
  const finJson = await finRes.json().catch(() => ({}));
  if (!finRes.ok || !finJson.objectId) {
    throw new Error(
      `APS direct S3 finalization failed (HTTP ${finRes.status}): ${finJson.reason || finJson.developerMessage || JSON.stringify(finJson)}`
    );
  }

  const urn = encodeUrn(String(finJson.objectId));
  let translationResult = "skipped";

  if (params.triggerSvf2 !== false) {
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
      throw new Error(`APS Model Derivative SVF2 job failed (HTTP ${jobRes.status}): ${JSON.stringify(jobJson)}`);
    }
    translationResult = String(jobJson.result || "created");
  }

  return {
    engine: "AUTODESK_APS_DIRECT_S3_MULTIPART_V2" as const,
    bucketKey: cfg.bucketKey,
    objectKey: params.objectKey,
    objectId: String(finJson.objectId),
    assembledSizeBytes: Number(finJson.size || 0),
    urn,
    translationResult,
  };
}

export async function deleteApsObjectBestEffort(objectKey: string): Promise<{ deleted: boolean; status: number }> {
  try {
    const cfg = getApsConfig();
    const { accessToken } = await getApsAccessToken();
    const res = await fetch(
      `${APS_BASE}/oss/v2/buckets/${cfg.bucketKey}/objects/${encodeURIComponent(objectKey)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    return { deleted: res.ok || res.status === 404, status: res.status };
  } catch {
    return { deleted: false, status: 500 };
  }
}

export async function uploadAndTranslateApsModel(params: {
  projectId: string;
  fileName: string;
  fileBytes: Buffer;
}) {
  const init = await initDirectS3ApsUpload({
    projectId: params.projectId,
    fileName: params.fileName,
    fileSizeBytes: params.fileBytes.length,
    minutesExpiration: 15,
  });

  const putRes = await fetch(init.urls[0], {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: new Uint8Array(params.fileBytes),
  });
  if (!putRes.ok) {
    throw new Error(`APS binary upload failed (HTTP ${putRes.status})`);
  }

  const done = await completeDirectS3ApsUpload({
    objectKey: init.objectKey,
    uploadKey: init.uploadKey,
    triggerSvf2: true,
  });

  return {
    ...done,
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
