import crypto from "node:crypto";

export interface Rfc3161TimestampReceipt {
  ok: boolean;
  timestampUtc: string;
  legalStandard: "BSA_2023_SEC_63_RFC3161";
  tsaUrl: string;
  tsaProvider: string;
  digestAlgorithm: "SHA-256";
  artifactSha256Hex: string;
  nonceHex: string;
  pkiStatus: number | null;
  pkiStatusLabel: "GRANTED" | "GRANTED_WITH_MODS" | "REJECTED_OR_UNKNOWN";
  digestBoundInToken: boolean;
  nonceBoundInToken: boolean;
  tsrTokenBytes: number;
  tsrTokenSha256: string;
  tsrBase64: string;
  error?: string;
}

// ASN.1 DER constants for RFC 3161 TimeStampReq with SHA-256 (OID 2.16.840.1.101.3.4.2.1)
const DER_VERSION_V1 = Buffer.from([0x02, 0x01, 0x01]);
const DER_SHA256_ALG_ID = Buffer.from([
  0x30, 0x0d,
  0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01,
  0x05, 0x00,
]);
const DER_CERT_REQ_TRUE = Buffer.from([0x01, 0x01, 0xff]);

function derWrap(tag: number, content: Buffer): Buffer {
  const len = content.length;
  let lenBuf: Buffer;
  if (len < 0x80) {
    lenBuf = Buffer.from([len]);
  } else if (len < 0x100) {
    lenBuf = Buffer.from([0x81, len]);
  } else {
    lenBuf = Buffer.from([0x82, (len >> 8) & 0xff, len & 0xff]);
  }
  return Buffer.concat([Buffer.from([tag]), lenBuf, content]);
}

export function normalizeSha256Hex(input: { sha256Hex?: string; rawPayload?: string }): string {
  if (input.sha256Hex) {
    const clean = input.sha256Hex.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(clean)) {
      throw new Error("sha256Hex must be a valid 64-character lowercase/uppercase hex SHA-256 digest.");
    }
    return clean;
  }
  if (typeof input.rawPayload === "string" && input.rawPayload.length > 0) {
    return crypto.createHash("sha256").update(input.rawPayload, "utf8").digest("hex");
  }
  throw new Error("Provide either a 64-char sha256Hex or a non-empty rawPayload string.");
}

export function buildRfc3161TimeStampReq(sha256Hex: string): { der: Buffer; nonceBuf: Buffer; digestBuf: Buffer } {
  const digestBuf = Buffer.from(sha256Hex, "hex");
  if (digestBuf.length !== 32) {
    throw new Error("SHA-256 digest must decode to exactly 32 bytes.");
  }

  // Positive 64-bit ASN.1 INTEGER nonce (top bit forced 0, top byte >= 1 to keep minimal DER encoding)
  const nonceBuf = crypto.randomBytes(8);
  nonceBuf[0] = (nonceBuf[0] & 0x7f) | 0x01;

  const hashedMessage = derWrap(0x04, digestBuf); // OCTET STRING
  const messageImprint = derWrap(0x30, Buffer.concat([DER_SHA256_ALG_ID, hashedMessage]));
  const nonceDer = derWrap(0x02, nonceBuf); // INTEGER

  const reqDer = derWrap(
    0x30,
    Buffer.concat([DER_VERSION_V1, messageImprint, nonceDer, DER_CERT_REQ_TRUE])
  );
  return { der: reqDer, nonceBuf, digestBuf };
}

function readDerLength(buf: Buffer, offset: number): { length: number; nextOffset: number } | null {
  if (offset >= buf.length) return null;
  const first = buf[offset];
  if ((first & 0x80) === 0) {
    return { length: first, nextOffset: offset + 1 };
  }
  const numBytes = first & 0x7f;
  if (numBytes === 0 || numBytes > 4 || offset + 1 + numBytes > buf.length) return null;
  let length = 0;
  for (let i = 0; i < numBytes; i++) {
    length = (length << 8) | buf[offset + 1 + i];
  }
  return { length, nextOffset: offset + 1 + numBytes };
}

function parsePkiStatus(tsrDer: Buffer): number | null {
  // TimeStampResp ::= SEQUENCE { status PKIStatusInfo (SEQUENCE { status INTEGER, ... }), ... }
  if (tsrDer.length < 7 || tsrDer[0] !== 0x30) return null;
  const outer = readDerLength(tsrDer, 1);
  if (!outer || tsrDer[outer.nextOffset] !== 0x30) return null;
  const statusSeq = readDerLength(tsrDer, outer.nextOffset + 1);
  if (!statusSeq || tsrDer[statusSeq.nextOffset] !== 0x02) return null;
  const intLen = readDerLength(tsrDer, statusSeq.nextOffset + 1);
  if (!intLen || intLen.length !== 1 || intLen.nextOffset >= tsrDer.length) return null;
  return tsrDer[intLen.nextOffset];
}

export async function requestRfc3161Timestamp(params: {
  sha256Hex?: string;
  rawPayload?: string;
  tsaUrl?: string;
  timeoutMs?: number;
}): Promise<Rfc3161TimestampReceipt> {
  const artifactSha256Hex = normalizeSha256Hex(params);
  const { der, nonceBuf, digestBuf } = buildRfc3161TimeStampReq(artifactSha256Hex);
  const nonceHex = nonceBuf.toString("hex");

  const configuredTsa = (
    params.tsaUrl ||
    process.env.EMUDHRA_TSA_URL ||
    process.env.RFC3161_TSA_URL ||
    "https://freetsa.org/tsr"
  ).trim();

  const candidateUrls = Array.from(
    new Set([configuredTsa, "https://freetsa.org/tsr", "http://timestamp.digicert.com"])
  );

  const authHeader =
    process.env.EMUDHRA_TSA_AUTH_HEADER?.trim() ||
    (process.env.EMUDHRA_TSA_USER && process.env.EMUDHRA_TSA_PASSWORD
      ? `Basic ${Buffer.from(`${process.env.EMUDHRA_TSA_USER}:${process.env.EMUDHRA_TSA_PASSWORD}`).toString("base64")}`
      : undefined);

  let lastError = "No TSA endpoints attempted.";

  for (const url of candidateUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 12000);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/timestamp-query",
        Accept: "application/timestamp-reply",
      };
      if (authHeader && url === configuredTsa) {
        headers.Authorization = authHeader;
      }

      const res = await fetch(url, {
        method: "POST",
        headers,
        body: new Uint8Array(der),
        signal: controller.signal,
      });

      if (!res.ok) {
        lastError = `TSA ${url} returned HTTP ${res.status}`;
        continue;
      }

      const tsrBuf = Buffer.from(await res.arrayBuffer());
      const pkiStatus = parsePkiStatus(tsrBuf);
      const pkiStatusLabel: Rfc3161TimestampReceipt["pkiStatusLabel"] =
        pkiStatus === 0 ? "GRANTED" : pkiStatus === 1 ? "GRANTED_WITH_MODS" : "REJECTED_OR_UNKNOWN";

      const digestBoundInToken = tsrBuf.includes(digestBuf);
      const nonceBoundInToken = tsrBuf.includes(nonceBuf);
      const ok = (pkiStatus === 0 || pkiStatus === 1) && digestBoundInToken && nonceBoundInToken;

      const tsaProvider = /emudhra/i.test(url)
        ? "eMudhra_India_CCA_TSA"
        : /freetsa/i.test(url)
        ? "FreeTSA_Public_RFC3161"
        : /digicert/i.test(url)
        ? "DigiCert_Public_RFC3161"
        : "Custom_RFC3161_TSA";

      return {
        ok,
        timestampUtc: new Date().toISOString(),
        legalStandard: "BSA_2023_SEC_63_RFC3161",
        tsaUrl: url,
        tsaProvider,
        digestAlgorithm: "SHA-256",
        artifactSha256Hex,
        nonceHex,
        pkiStatus,
        pkiStatusLabel,
        digestBoundInToken,
        nonceBoundInToken,
        tsrTokenBytes: tsrBuf.length,
        tsrTokenSha256: crypto.createHash("sha256").update(tsrBuf).digest("hex"),
        tsrBase64: tsrBuf.toString("base64"),
        error: ok ? undefined : `TSA status=${pkiStatus}, digestBound=${digestBoundInToken}, nonceBound=${nonceBoundInToken}`,
      };
    } catch (err) {
      lastError = `${url}: ${err instanceof Error ? err.message : "Network error"}`;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    timestampUtc: new Date().toISOString(),
    legalStandard: "BSA_2023_SEC_63_RFC3161",
    tsaUrl: configuredTsa,
    tsaProvider: "UNREACHABLE",
    digestAlgorithm: "SHA-256",
    artifactSha256Hex,
    nonceHex,
    pkiStatus: null,
    pkiStatusLabel: "REJECTED_OR_UNKNOWN",
    digestBoundInToken: false,
    nonceBoundInToken: false,
    tsrTokenBytes: 0,
    tsrTokenSha256: "",
    tsrBase64: "",
    error: lastError,
  };
}
