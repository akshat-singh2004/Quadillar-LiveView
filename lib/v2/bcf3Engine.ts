import { buildZipStore } from "@/lib/v2/zipCore";
import crypto from "node:crypto";

export interface BcfTopicInput {
  guid?: string;
  title: string;
  description: string;
  topicType?: "Error" | "Warning" | "Request" | "Info" | "Clash";
  topicStatus?: "Open" | "InProgress" | "Resolved" | "Closed";
  priority?: "Critical" | "High" | "Normal" | "Low";
  author?: string;
  assignedTo?: string;
  stage?: string;
  labels?: string[];
  ifcGlobalIds?: string[];
  highlightHex?: string; // 6 or 8 hex chars e.g. "EF4444"
  cameraPosition?: { x: number; y: number; z: number };
  cameraTarget?: { x: number; y: number; z: number };
}

export interface Bcf3PackageResult {
  engine: "QUADILLAR_BCF_3_0_ENGINE";
  bcfVersion: "3.0";
  fileName: string;
  topicCount: number;
  topicGuids: string[];
  byteLength: number;
  sha256: string;
  archiveBase64: string;
}

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();


function xmlEsc(str: string): string {
  return String(str || "")
    .replace(/&/g, "&" + "amp;")
    .replace(/</g, "&" + "lt;")
    .replace(/>/g, "&" + "gt;")
    .replace(/"/g, "&" + "quot;")
    .replace(/'/g, "&" + "apos;");
}


function buildMarkupXml(topic: BcfTopicInput, guid: string, viewpointGuid: string, nowIso: string, index: number): string {
  const labelsXml = (topic.labels || ["QuadillarLiveView", "IDS-Audit"])
    .map((l) => `      <Label>${xmlEsc(l)}</Label>`)
    .join("\n");

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<Markup xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`,
    `  <Topic Guid="${guid}" TopicType="${xmlEsc(topic.topicType || "Error")}" TopicStatus="${xmlEsc(topic.topicStatus || "Open")}">`,
    `    <Title>${xmlEsc(topic.title)}</Title>`,
    `    <Priority>${xmlEsc(topic.priority || "Critical")}</Priority>`,
    `    <Index>${index}</Index>`,
    `    <Labels>`,
    labelsXml,
    `    </Labels>`,
    `    <CreationDate>${nowIso}</CreationDate>`,
    `    <CreationAuthor>${xmlEsc(topic.author || "quadillar-liveview@quadillarcontech.me")}</CreationAuthor>`,
    ...(topic.assignedTo ? [`    <AssignedTo>${xmlEsc(topic.assignedTo)}</AssignedTo>`] : []),
    ...(topic.stage ? [`    <Stage>${xmlEsc(topic.stage)}</Stage>`] : []),
    `    <Description>${xmlEsc(topic.description)}</Description>`,
    `    <Viewpoints>`,
    `      <ViewPoint Guid="${viewpointGuid}">`,
    `        <Viewpoint>viewpoint.bcfv</Viewpoint>`,
    `      </ViewPoint>`,
    `    </Viewpoints>`,
    `  </Topic>`,
    `</Markup>`,
  ].join("\n");
}

function buildViewpointXml(topic: BcfTopicInput, viewpointGuid: string): string {
  const guids = (topic.ifcGlobalIds || []).map((g) => g.trim()).filter(Boolean);
  const colorHex = (topic.highlightHex || "EF4444").replace(/^#/, "").toUpperCase();
  const pos = topic.cameraPosition || { x: 12, y: 12, z: 8 };
  const tgt = topic.cameraTarget || { x: 0, y: 0, z: 0 };
  const dx = tgt.x - pos.x;
  const dy = tgt.y - pos.y;
  const dz = tgt.z - pos.z;
  const mag = Math.hypot(dx, dy, dz) || 1;

  const compXml = guids.map((g) => `      <Component IfcGuid="${xmlEsc(g)}" />`).join("\n");
  const coloringXml =
    guids.length > 0
      ? [
          `    <Coloring>`,
          `      <Color Color="${xmlEsc(colorHex)}">`,
          `        <Components>`,
          ...guids.map((g) => `          <Component IfcGuid="${xmlEsc(g)}" />`),
          `        </Components>`,
          `      </Color>`,
          `    </Coloring>`,
        ].join("\n")
      : "";

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<VisualizationInfo Guid="${viewpointGuid}">`,
    `  <Components>`,
    `    <Selection>`,
    compXml,
    `    </Selection>`,
    coloringXml,
    `  </Components>`,
    `  <PerspectiveCamera>`,
    `    <CameraViewPoint><X>${pos.x}</X><Y>${pos.y}</Y><Z>${pos.z}</Z></CameraViewPoint>`,
    `    <CameraDirection><X>${(dx / mag).toFixed(4)}</X><Y>${(dy / mag).toFixed(4)}</Y><Z>${(dz / mag).toFixed(4)}</Z></CameraDirection>`,
    `    <CameraUpVector><X>0</X><Y>0</Y><Z>1</Z></CameraUpVector>`,
    `    <FieldOfView>60</FieldOfView>`,
    `  </PerspectiveCamera>`,
    `</VisualizationInfo>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildBcf3Package(
  projectId: string,
  topics: BcfTopicInput[]
): { meta: Bcf3PackageResult; buffer: Buffer } {
  const nowIso = new Date().toISOString();
  const entries: Array<{ name: string; content: Buffer }> = [
    {
      name: "bcf.version",
      content: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?>\n<Version VersionId="3.0" />\n`,
        "utf8"
      ),
    },
  ];

  const topicGuids: string[] = [];
  topics.forEach((topic, idx) => {
    const guid = (topic.guid && topic.guid.trim()) || crypto.randomUUID();
    const vpGuid = crypto.randomUUID();
    topicGuids.push(guid);
    entries.push({
      name: `${guid}/markup.bcf`,
      content: Buffer.from(buildMarkupXml(topic, guid, vpGuid, nowIso, idx + 1), "utf8"),
    });
    entries.push({
      name: `${guid}/viewpoint.bcfv`,
      content: Buffer.from(buildViewpointXml(topic, vpGuid), "utf8"),
    });
  });

  const buffer = buildZipStore(entries);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  const safeProj = projectId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 48) || "project";
  const fileName = `${safeProj}-bcf3-${Date.now()}.bcf`;

  return {
    buffer,
    meta: {
      engine: "QUADILLAR_BCF_3_0_ENGINE",
      bcfVersion: "3.0",
      fileName,
      topicCount: topics.length,
      topicGuids,
      byteLength: buffer.length,
      sha256,
      archiveBase64: buffer.toString("base64"),
    },
  };
}
