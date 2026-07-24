/**
 * Phase 8.5 — Google Drive client via Lovable Connector Gateway.
 *
 * The gateway proxies requests to Drive v3 with the developer's OAuth token
 * (workspace-level connection). All families share that one Drive account.
 */

const GATEWAY_BASE = "https://connector-gateway.lovable.dev/google_drive";
const DRIVE_V3 = `${GATEWAY_BASE}/drive/v3`;
const DRIVE_UPLOAD = `${GATEWAY_BASE}/upload/drive/v3`;

export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  parents?: string[];
};

function gatewayHeaders() {
  const lovable = process.env.LOVABLE_API_KEY;
  const drive = process.env.GOOGLE_DRIVE_API_KEY;
  if (!lovable) throw new Error("drive-missing-LOVABLE_API_KEY");
  if (!drive) throw new Error("drive-missing-GOOGLE_DRIVE_API_KEY");
  return {
    Authorization: `Bearer ${lovable}`,
    "X-Connection-Api-Key": drive,
  } as const;
}

/** List PDF files inside a Drive folder (non-trashed). */
export async function listInboxPdfs(folderId: string): Promise<DriveFile[]> {
  const q = `'${folderId}' in parents and mimeType='application/pdf' and trashed=false`;
  const url = new URL(`${DRIVE_V3}/files`);
  url.searchParams.set("q", q);
  url.searchParams.set("fields", "files(id,name,mimeType,size,modifiedTime,parents)");
  url.searchParams.set("pageSize", "50");
  url.searchParams.set("orderBy", "modifiedTime");
  const res = await fetch(url, { headers: gatewayHeaders() });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`drive-list-failed [${res.status}]: ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as { files?: DriveFile[] };
  return data.files ?? [];
}

/** Phase 3 (Recovery Scan) — semantic alias; same Drive call, used to list
 *  PDFs that already live in the Processed folder. */
export const listFolderPdfs = listInboxPdfs;

/** Download a file's binary content. */
export async function downloadFile(fileId: string): Promise<{ bytes: Uint8Array; mimeType: string }> {
  const url = `${DRIVE_V3}/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetch(url, { headers: gatewayHeaders() });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`drive-download-failed [${res.status}]: ${body.slice(0, 200)}`);
  }
  const mimeType = res.headers.get("content-type") ?? "application/pdf";
  const buf = new Uint8Array(await res.arrayBuffer());
  return { bytes: buf, mimeType };
}

/** Fetch a file's metadata (id, name, parents). Used by move to read FRESH parents. */
export async function getFileMetadata(fileId: string): Promise<DriveFile> {
  const url = new URL(`${DRIVE_V3}/files/${encodeURIComponent(fileId)}`);
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,name,mimeType,size,modifiedTime,parents");
  const res = await fetch(url, { headers: gatewayHeaders() });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`drive-get-failed [${res.status}]: ${text.slice(0, 200)}`);
  }
  return (await res.json()) as DriveFile;
}

/** Typed error so callers / cron logs can distinguish move failures. */
export class DriveMoveError extends Error {
  readonly fileId: string;
  readonly fromFolderId: string;
  readonly toFolderId: string;
  readonly stage: "fetch-parents" | "patch" | "verify";
  /** HTTP status from the gateway when the failure originated from a fetch
   *  (currently only populated for the `patch` stage). Used by the UI to
   *  detect scope-blocked moves (403) without parsing English error strings. */
  readonly httpStatus?: number;
  constructor(stage: "fetch-parents" | "patch" | "verify", message: string, ctx: {
    fileId: string; fromFolderId: string; toFolderId: string; httpStatus?: number;
  }) {
    super(`drive-move-${stage}: ${message}`);
    this.name = "DriveMoveError";
    this.stage = stage;
    this.fileId = ctx.fileId;
    this.fromFolderId = ctx.fromFolderId;
    this.toFolderId = ctx.toFolderId;
    this.httpStatus = ctx.httpStatus;
  }
}

/**
 * Move a file to another folder and (optionally) rename it.
 * Drive's "move" = patch with addParents/removeParents.
 *
 * Phase 2.4 — ALWAYS fetches fresh parents from Drive immediately before
 * the move so we never rely on a stale list passed in by the caller. Some
 * upstream listings (especially across shared drives) omit `parents`, which
 * previously caused the PATCH to send neither `addParents` nor
 * `removeParents` and silently leave the file in the inbox.
 */
export async function moveAndRenameFile(input: {
  fileId: string;
  fromFolderId: string;
  toFolderId: string;
  newName?: string;
  /** Optional hint — ignored if it doesn't include either folder; we always
   *  re-fetch when in doubt to make the move robust. */
  currentParents?: string[];
}): Promise<void> {
  const ctx = {
    fileId: input.fileId,
    fromFolderId: input.fromFolderId,
    toFolderId: input.toFolderId,
  };

  // Step 1 — fresh parents.
  let parents: string[];
  try {
    const meta = await getFileMetadata(input.fileId);
    parents = meta.parents ?? [];
  } catch (err) {
    throw new DriveMoveError("fetch-parents", (err as Error).message, ctx);
  }

  // Step 2 — compute add/remove from the FRESH list.
  const needsAdd = !parents.includes(input.toFolderId);
  const needsRemove = parents.includes(input.fromFolderId);

  // Already moved? Nothing to do.
  if (!needsAdd && !needsRemove && !input.newName) {
    console.log("[drive-move] NOOP — already in target folder", { ...ctx, parents });
    return;
  }

  const url = new URL(`${DRIVE_V3}/files/${encodeURIComponent(input.fileId)}`);
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,name,parents");
  if (needsAdd) url.searchParams.set("addParents", input.toFolderId);
  if (needsRemove) url.searchParams.set("removeParents", input.fromFolderId);

  const body = JSON.stringify(input.newName ? { name: input.newName } : {});
  console.log("[drive-move] PATCH", {
    ...ctx,
    freshParents: parents,
    addParents: needsAdd ? input.toFolderId : null,
    removeParents: needsRemove ? input.fromFolderId : null,
    newName: input.newName ?? null,
  });

  const res = await fetch(url, {
    method: "PATCH",
    headers: { ...gatewayHeaders(), "Content-Type": "application/json" },
    body,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error("[drive-move] PATCH FAILED", {
      ...ctx,
      status: res.status,
      statusText: res.statusText,
      body: text.slice(0, 500),
    });
    throw new DriveMoveError(
      "patch",
      `[${res.status}] ${text.slice(0, 200)}`,
      { ...ctx, httpStatus: res.status },
    );
  }

  const out = (await res.json().catch(() => ({}))) as { parents?: string[]; name?: string };
  const resultParents = out.parents ?? [];
  console.log("[drive-move] OK", {
    ...ctx,
    resultParents,
    resultName: out.name ?? null,
  });
  if (!resultParents.includes(input.toFolderId) || resultParents.includes(input.fromFolderId)) {
    throw new DriveMoveError(
      "verify",
      `parents=${JSON.stringify(resultParents)} expected to include ${input.toFolderId} and exclude ${input.fromFolderId}`,
      ctx,
    );
  }
}

/** Surface URL constants for callers that want to log them. */
export const DRIVE_GATEWAY = { DRIVE_V3, DRIVE_UPLOAD };
