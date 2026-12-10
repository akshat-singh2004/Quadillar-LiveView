import crypto from "node:crypto";
import zlib from "node:zlib";

export interface BcfViewpointInput {
  component_ifc_guid: string;
  title: string;
  description: string;
  defect_point_world_m?: [number, number, number];
  design_point_world_m?: [number, number, number];
  perspective_camera: {
    camera_view_point: [number, number, number];
    camera_direction: [number, number, number];
    camera_up_vector: [number, number, number];
    field_of_view: number;
  };
}

export interface BcfExportRequest {
  projectName?: string;
  ifcFileName?: string;
  author?: string;
  viewpoints: BcfViewpointInput[];
  snapshotPng?: Buffer | null;
}

interface ZipEntry {
  name: string;
  data: Buffer;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, "/"), "utf8");
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });
    const checksum = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed (2.0)
    localHeader.writeUInt16LE(0, 6); // Flags
    localHeader.writeUInt16LE(8, 8); // Compression: Deflate
    localHeader.writeUInt16LE(0, 10); // Mod time
    localHeader.writeUInt16LE(0x5a21, 12); // Mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field len

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0, 8); // Flags
    centralHeader.writeUInt16LE(8, 10); // Compression: Deflate
    centralHeader.writeUInt16LE(0, 12); // Mod time
    centralHeader.writeUInt16LE(0x5a21, 14); // Mod date
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra len
    centralHeader.writeUInt16LE(0, 32); // Comment len
    centralHeader.writeUInt16LE(0, 34); // Disk start
    centralHeader.writeUInt16LE(0, 36); // Internal attrs
    centralHeader.writeUInt32LE(0, 38); // External attrs
    centralHeader.writeUInt32LE(offset, 42); // Local header offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central dir signature
  eocd.writeUInt16LE(0, 4); // Disk number
  eocd.writeUInt16LE(0, 6); // Central dir start disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // Comment len

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, "&" + "amp;")
    .replace(/</g, "&" + "lt;")
    .replace(/>/g, "&" + "gt;")
    .replace(/"/g, "&" + "quot;")
    .replace(/'/g, "&" + "apos;");
}

function deterministicUuid(seed: string): string {
  const h = crypto.createHash("sha256").update(seed).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function buildBcf3ZipPackage(req: BcfExportRequest): {
  zipBuffer: Buffer;
  topicCount: number;
  sha256: string;
} {
  const nowIso = new Date().toISOString();
  const projectName = req.projectName || "Quadillar LiveView — Vanguard Tower A";
  const author = req.author || "akshat.rathore@quadillarcontech.me";
  const projectGuid = deterministicUuid(`quadillar-project:${projectName}`);

  const entries: ZipEntry[] = [
    {
      name: "bcf.version",
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?>\n<Version VersionId="3.0" />\n`,
        "utf8"
      ),
    },
    {
      name: "project.bcfp",
      data: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?>\n<ProjectInfo>\n  <Project ProjectId="${projectGuid}">\n    <Name>${xmlEscape(projectName)}</Name>\n  </Project>\n</ProjectInfo>\n`,
        "utf8"
      ),
    },
  ];

  const viewpoints = req.viewpoints || [];
  viewpoints.forEach((vp, idx) => {
    const topicGuid = deterministicUuid(`topic:${vp.component_ifc_guid}:${idx}`);
    const vpGuid = deterministicUuid(`vp:${vp.component_ifc_guid}:${idx}`);
    const [cx, cy, cz] = vp.perspective_camera.camera_view_point;
    const [dx, dy, dz] = vp.perspective_camera.camera_direction;
    const [ux, uy, uz] = vp.perspective_camera.camera_up_vector;
    const fov = Number(vp.perspective_camera.field_of_view || 60);

    const hasSnap = Boolean(req.snapshotPng && req.snapshotPng.length > 0);
    const snapTag = hasSnap ? "\n      <Snapshot>snapshot.png</Snapshot>" : "";
    const fileRefXml = req.ifcFileName
      ? `\n    <Files>\n      <File IfcProject="${projectGuid}" IsExternal="true">\n        <Filename>${xmlEscape(req.ifcFileName)}</Filename>\n        <Date>${nowIso}</Date>\n      </File>\n    </Files>`
      : "";

    const markupXml = `<?xml version="1.0" encoding="UTF-8"?>
<Markup>
  <Header>${fileRefXml}
  </Header>
  <Topic Guid="${topicGuid}" TopicType="Error" TopicStatus="Open">
    <Title>${xmlEscape(vp.title)}</Title>
    <Priority>Critical</Priority>
    <Index>${idx + 1}</Index>
    <Labels>
      <Label>Quadillar-NCR</Label>
      <Label>IS-456-Escrow-Hold</Label>
    </Labels>
    <CreationDate>${nowIso}</CreationDate>
    <CreationAuthor>${xmlEscape(author)}</CreationAuthor>
    <Description>${xmlEscape(vp.description)}</Description>
    <Viewpoints>
      <ViewPoint Guid="${vpGuid}">
        <Viewpoint>viewpoint.bcfv</Viewpoint>${snapTag}
        <Index>0</Index>
      </ViewPoint>
    </Viewpoints>
  </Topic>
</Markup>
`;

    const viewpointXml = `<?xml version="1.0" encoding="UTF-8"?>
<VisualizationInfo Guid="${vpGuid}">
  <Components>
    <Selection>
      <Component IfcGuid="${xmlEscape(vp.component_ifc_guid)}" />
    </Selection>
    <Coloring>
      <Color Color="FFE52D2D">
        <Component IfcGuid="${xmlEscape(vp.component_ifc_guid)}" />
      </Color>
    </Coloring>
  </Components>
  <PerspectiveCamera>
    <CameraViewPoint>
      <X>${cx}</X>
      <Y>${cy}</Y>
      <Z>${cz}</Z>
    </CameraViewPoint>
    <CameraDirection>
      <X>${dx}</X>
      <Y>${dy}</Y>
      <Z>${dz}</Z>
    </CameraDirection>
    <CameraUpVector>
      <X>${ux}</X>
      <Y>${uy}</Y>
      <Z>${uz}</Z>
    </CameraUpVector>
    <FieldOfView>${fov}</FieldOfView>
    <AspectRatio>1.7778</AspectRatio>
  </PerspectiveCamera>
</VisualizationInfo>
`;

    entries.push({ name: `${topicGuid}/markup.bcf`, data: Buffer.from(markupXml, "utf8") });
    entries.push({ name: `${topicGuid}/viewpoint.bcfv`, data: Buffer.from(viewpointXml, "utf8") });
    if (hasSnap && req.snapshotPng) {
      entries.push({ name: `${topicGuid}/snapshot.png`, data: req.snapshotPng });
    }
  });

  const zipBuffer = buildZipBuffer(entries);
  const sha256 = crypto.createHash("sha256").update(zipBuffer).digest("hex");
  return { zipBuffer, topicCount: viewpoints.length, sha256 };
}
