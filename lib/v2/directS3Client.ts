export interface DirectS3UploadProgress {
  phase: "INIT" | "UPLOADING" | "FINALIZING" | "DONE";
  percent: number;
  uploadedBytes: number;
  totalBytes: number;
  completedParts: number;
  totalParts: number;
  chunkSizeMb: number;
}

export interface DirectS3UploadOutcome {
  ok: boolean;
  urn: string;
  objectKey: string;
  objectId: string;
  assembledSizeBytes: number;
  translationResult: string;
  totalParts: number;
  ledgerEntryId?: string;
}

async function putChunkWithRetry(url: string, chunk: Blob, maxAttempts = 3): Promise<void> {
  let lastErr: Error | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: "PUT",
        body: chunk,
      });
      if (res.ok) return;
      if (res.status !== 429 && res.status < 500) {
        throw new Error(`Direct S3 chunk PUT failed with HTTP ${res.status}`);
      }
      lastErr = new Error(`Transient S3 HTTP ${res.status}`);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error("S3 chunk transfer error");
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 600 * attempt));
    }
  }
  throw lastErr || new Error("S3 chunk transfer failed after retries.");
}

export async function uploadLargeBimDirectToS3(
  file: File,
  onProgress?: (p: DirectS3UploadProgress) => void
): Promise<DirectS3UploadOutcome> {
  onProgress?.({
    phase: "INIT",
    percent: 1,
    uploadedBytes: 0,
    totalBytes: file.size,
    completedParts: 0,
    totalParts: 1,
    chunkSizeMb: 5,
  });

  const initRes = await fetch("/api/v2/autodesk-aps", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "INIT_DIRECT_S3_UPLOAD",
      fileName: file.name,
      fileSizeBytes: file.size,
    }),
  });
  const initJson = await initRes.json().catch(() => ({}));
  if (!initRes.ok || !initJson.uploadKey || !Array.isArray(initJson.urls)) {
    throw new Error(initJson.error || `Direct S3 init failed (HTTP ${initRes.status})`);
  }

  const objectKey = String(initJson.objectKey);
  const uploadKey = String(initJson.uploadKey);
  const chunkSizeBytes = Number(initJson.chunkSizeBytes);
  const totalParts = Number(initJson.totalParts);
  const maxBatch = Number(initJson.maxUrlsPerBatch || 25);
  const chunkSizeMb = Number(initJson.chunkSizeMb || 5);

  let currentBatchStart = 1;
  let currentUrls: string[] = initJson.urls;
  let uploadedBytes = 0;

  for (let partNum = 1; partNum <= totalParts; partNum++) {
    const idxInBatch = partNum - currentBatchStart;
    if (idxInBatch >= currentUrls.length) {
      const remaining = totalParts - partNum + 1;
      const batchRes = await fetch("/api/v2/autodesk-aps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SIGN_PART_BATCH",
          objectKey,
          uploadKey,
          firstPart: partNum,
          parts: Math.min(remaining, maxBatch),
        }),
      });
      const batchJson = await batchRes.json().catch(() => ({}));
      if (!batchRes.ok || !Array.isArray(batchJson.urls) || batchJson.urls.length === 0) {
        throw new Error(batchJson.error || `Failed to sign S3 batch starting at part ${partNum}`);
      }
      currentBatchStart = partNum;
      currentUrls = batchJson.urls;
    }

    const startByte = (partNum - 1) * chunkSizeBytes;
    const endByte = Math.min(file.size, startByte + chunkSizeBytes);
    const slice = file.slice(startByte, endByte);
    const signedUrl = currentUrls[partNum - currentBatchStart];

    await putChunkWithRetry(signedUrl, slice);
    uploadedBytes = endByte;
    onProgress?.({
      phase: "UPLOADING",
      percent: Math.min(95, Math.round((uploadedBytes / file.size) * 95)),
      uploadedBytes,
      totalBytes: file.size,
      completedParts: partNum,
      totalParts,
      chunkSizeMb,
    });
  }

  onProgress?.({
    phase: "FINALIZING",
    percent: 97,
    uploadedBytes: file.size,
    totalBytes: file.size,
    completedParts: totalParts,
    totalParts,
    chunkSizeMb,
  });

  const finRes = await fetch("/api/v2/autodesk-aps", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "COMPLETE_DIRECT_S3_UPLOAD",
      objectKey,
      uploadKey,
      fileName: file.name,
      totalParts,
      chunkSizeBytes,
      triggerSvf2: true,
      persistToLedger: true,
    }),
  });
  const finJson = await finRes.json().catch(() => ({}));
  if (!finRes.ok || !finJson.urn) {
    throw new Error(finJson.error || `Direct S3 finalization failed (HTTP ${finRes.status})`);
  }

  onProgress?.({
    phase: "DONE",
    percent: 100,
    uploadedBytes: file.size,
    totalBytes: file.size,
    completedParts: totalParts,
    totalParts,
    chunkSizeMb,
  });

  return {
    ok: true,
    urn: String(finJson.urn),
    objectKey,
    objectId: String(finJson.objectId),
    assembledSizeBytes: Number(finJson.assembledSizeBytes || file.size),
    translationResult: String(finJson.translationResult || "created"),
    totalParts,
    ledgerEntryId: finJson.ledgerEntry?.entryId,
  };
}
