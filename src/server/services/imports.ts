import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { ConsentStatus, ContactStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { isValidEmail, normalizeEmail } from "@/lib/audience/email";
import { mergeImportStatus } from "@/lib/audience/compliance";
import { enqueueJob, QUEUE_NAMES } from "@/lib/queue";
import { createLogger } from "@/lib/logger";
import { writeAuditLog } from "@/server/audit";
import {
  CONTACT_IMPORT_FIELDS,
  importMappingSchema,
  importOptionsSchema,
} from "@/lib/validations/audience";

const log = createLogger("imports");
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const INLINE_ROW_THRESHOLD = 200;
const SUPPORTED_IMPORT_EXTENSIONS = [".csv", ".tsv", ".txt", ".xlsx", ".xls"] as const;

type CsvRow = Record<string, string>;

type ImportErrorRow = {
  row: number;
  email?: string;
  reason: string;
};

function importsDir(organizationId: string) {
  // Prefer OS temp on serverless (Vercel /var/task is read-only). Local keeps .data.
  const root =
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
      ? path.join("/tmp", "mailflow-imports")
      : path.join(process.cwd(), ".data", "imports");
  return path.join(root, organizationId);
}

function fileExtension(filename: string) {
  return path.extname(filename).toLowerCase();
}

async function loadImportCsv(record: {
  fileContent?: string | null;
  filePath?: string | null;
}) {
  if (record.fileContent && record.fileContent.length > 0) {
    return record.fileContent;
  }
  if (record.filePath) {
    try {
      return await readFile(record.filePath, "utf8");
    } catch (error) {
      log.warn({ err: error, filePath: record.filePath }, "Import disk file missing");
    }
  }
  throw new ValidationError("Import file missing — please upload again");
}

/** Never send raw CSV payload to the browser. */
function sanitizeImportForClient<T extends { fileContent?: string | null }>(record: T) {
  const { fileContent: _fileContent, ...rest } = record;
  void _fileContent;
  return rest;
}

async function scheduleImportProcessing(importId: string) {
  const run = processContactImport(importId).catch((err) => {
    log.error({ err, importId }, "Import processing failed");
  });
  try {
    const { waitUntil } = await import("@vercel/functions");
    waitUntil(run);
  } catch {
    // Local / non-Vercel: await so the import finishes before the process exits.
    await run;
  }
}

function guessMapping(headers: string[]) {
  const mapping: Record<string, string | null> = {};
  for (const field of CONTACT_IMPORT_FIELDS) {
    mapping[field.key] = null;
  }

  for (const header of headers) {
    const normalized = header.trim().toLowerCase().replace(/[\s_-]+/g, "");
    const match = CONTACT_IMPORT_FIELDS.find((field) => {
      const key = field.key.toLowerCase();
      const label = field.label.toLowerCase().replace(/\s+/g, "");
      return normalized === key || normalized === label || normalized.includes(key);
    });
    if (match && !mapping[match.key]) {
      mapping[match.key] = header;
    }
  }
  return mapping;
}

function stringifyCell(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return String(value).trim();
}

function parseDelimitedText(content: string, delimiter?: string) {
  const parsed = Papa.parse<CsvRow>(content, {
    header: true,
    skipEmptyLines: "greedy",
    delimiter,
    transformHeader: (header) => header.trim(),
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new ValidationError("Unable to parse file", parsed.errors.slice(0, 5));
  }

  const headers = (parsed.meta.fields ?? []).map((h) => h.trim()).filter(Boolean);
  if (headers.length === 0) {
    throw new ValidationError("File must include a header row");
  }

  const rows = parsed.data.map((row) => {
    const next: CsvRow = {};
    for (const header of headers) {
      next[header] = stringifyCell(row[header]);
    }
    return next;
  });

  return { headers, rows, errors: parsed.errors };
}

function parseSpreadsheet(buffer: Buffer) {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new ValidationError("Spreadsheet has no sheets");
  }
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | Date | null | undefined)[]>(
    sheet,
    { header: 1, defval: "", raw: false },
  );

  if (!matrix.length) {
    throw new ValidationError("Spreadsheet is empty");
  }

  const headerRow = (matrix[0] ?? []).map((cell) => stringifyCell(cell));
  const headers = headerRow.filter(Boolean);
  if (headers.length === 0) {
    throw new ValidationError("Spreadsheet must include a header row");
  }

  const rows: CsvRow[] = [];
  for (let i = 1; i < matrix.length; i += 1) {
    const cells = matrix[i] ?? [];
    const row: CsvRow = {};
    let hasValue = false;
    for (let col = 0; col < headers.length; col += 1) {
      const header = headers[col]!;
      const value = stringifyCell(cells[col]);
      row[header] = value;
      if (value) hasValue = true;
    }
    if (hasValue) rows.push(row);
  }

  return { headers, rows };
}

function rowsToCsv(headers: string[], rows: CsvRow[]) {
  return Papa.unparse({
    fields: headers,
    data: rows.map((row) => headers.map((header) => row[header] ?? "")),
  });
}

function parseCsv(content: string) {
  return parseDelimitedText(content);
}

/** Accept CSV / TSV / TXT / Excel and normalize to CSV text for the import pipeline. */
function parseImportUpload(filename: string, buffer: Buffer) {
  const ext = fileExtension(filename);
  if (!SUPPORTED_IMPORT_EXTENSIONS.includes(ext as (typeof SUPPORTED_IMPORT_EXTENSIONS)[number])) {
    throw new ValidationError(
      `Unsupported file type (${ext || "unknown"}). Use .csv, .tsv, .txt, .xlsx, or .xls`,
    );
  }

  if (ext === ".xlsx" || ext === ".xls") {
    const { headers, rows } = parseSpreadsheet(buffer);
    return { headers, rows, csvText: rowsToCsv(headers, rows) };
  }

  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const delimiter = ext === ".tsv" ? "\t" : ext === ".txt" ? undefined : ",";
  const { headers, rows } = parseDelimitedText(text, delimiter);
  return { headers, rows, csvText: rowsToCsv(headers, rows) };
}

function mapRow(row: CsvRow, mapping: Record<string, string | null>) {
  const mapped: Record<string, string> = {};
  for (const [field, column] of Object.entries(mapping)) {
    if (!column) continue;
    mapped[field] = (row[column] ?? "").trim();
  }
  return mapped;
}

export async function createImportUpload(params: {
  organizationId: string;
  userId: string;
  filename: string;
  content: string | Buffer;
}) {
  const buffer = Buffer.isBuffer(params.content) ? params.content : Buffer.from(params.content, "utf8");
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new ValidationError("Import file must be 10MB or smaller");
  }

  const { headers, rows, csvText } = parseImportUpload(params.filename, buffer);
  if (rows.length === 0) {
    throw new ValidationError("File has no data rows");
  }

  // Always persist CSV in DB — required on Vercel where disk is ephemeral/read-only.
  const importRecord = await prisma.contactImport.create({
    data: {
      organizationId: params.organizationId,
      createdById: params.userId,
      filename: params.filename,
      status: "validating",
      totalRows: rows.length,
      mapping: guessMapping(headers),
      preview: {
        headers,
        rows: rows.slice(0, 20),
      },
      fileContent: csvText,
    },
  });

  let filePath: string | null = null;
  try {
    const dir = importsDir(params.organizationId);
    await mkdir(dir, { recursive: true });
    filePath = path.join(dir, `${importRecord.id}.csv`);
    await writeFile(filePath, csvText, "utf8");
  } catch (error) {
    log.warn({ err: error }, "Import disk cache skipped; using database fileContent");
  }

  const updated = await prisma.contactImport.update({
    where: { id: importRecord.id },
    data: {
      filePath,
      status: "pending",
    },
  });

  await writeAuditLog({
    action: "import.uploaded",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact_import",
    resourceId: updated.id,
    metadata: { filename: params.filename, rows: rows.length },
  });

  return sanitizeImportForClient(updated);
}

export async function getImport(organizationId: string, importId: string) {
  const record = await prisma.contactImport.findFirst({
    where: { id: importId, organizationId },
    include: { list: true },
  });
  if (!record) throw new NotFoundError("Import not found");
  return record;
}

export async function getImportForClient(organizationId: string, importId: string) {
  return sanitizeImportForClient(await getImport(organizationId, importId));
}

export async function analyzeImport(params: {
  organizationId: string;
  importId: string;
  mapping: Record<string, string | null>;
}) {
  const mapping = importMappingSchema.parse(params.mapping);
  if (!mapping.email) {
    throw new ValidationError("Email column mapping is required");
  }

  const record = await getImport(params.organizationId, params.importId);
  const content = await loadImportCsv(record);
  const { rows } = parseCsv(content);

  const emails = new Set<string>();
  let invalidCount = 0;
  let duplicateInFile = 0;
  const invalidSamples: ImportErrorRow[] = [];
  const duplicateSamples: ImportErrorRow[] = [];

  for (let index = 0; index < rows.length; index += 1) {
    const mapped = mapRow(rows[index], mapping);
    const email = normalizeEmail(mapped.email ?? "");
    if (!email || !isValidEmail(email)) {
      invalidCount += 1;
      if (invalidSamples.length < 25) {
        invalidSamples.push({ row: index + 2, email, reason: "Invalid email" });
      }
      continue;
    }
    if (emails.has(email)) {
      duplicateInFile += 1;
      if (duplicateSamples.length < 25) {
        duplicateSamples.push({ row: index + 2, email, reason: "Duplicate in file" });
      }
      continue;
    }
    emails.add(email);
  }

  const existing = await prisma.contact.findMany({
    where: {
      organizationId: params.organizationId,
      email: { in: Array.from(emails) },
    },
    select: {
      email: true,
      status: true,
      suppressed: true,
      consentStatus: true,
    },
  });

  const existingMap = new Map(existing.map((item) => [item.email, item]));
  let existingMatches = 0;
  let protectedMatches = 0;
  for (const email of emails) {
    const match = existingMap.get(email);
    if (!match) continue;
    existingMatches += 1;
    const merged = mergeImportStatus({ existing: match });
    if (merged.status === match.status && (match.suppressed || match.consentStatus === "opted_out")) {
      protectedMatches += 1;
    }
  }

  const analysis = {
    totalRows: rows.length,
    uniqueEmails: emails.size,
    invalidCount,
    duplicateInFile,
    existingMatches,
    protectedMatches,
    invalidSamples,
    duplicateSamples,
  };

  const updated = await prisma.contactImport.update({
    where: { id: params.importId },
    data: {
      mapping,
      invalidCount,
      duplicateCount: duplicateInFile + existingMatches,
      summary: { analysis },
    },
  });

  return { import: sanitizeImportForClient(updated), analysis };
}

export async function startImport(params: {
  organizationId: string;
  userId: string;
  importId: string;
  mapping: Record<string, string | null>;
  options: unknown;
}) {
  const mapping = importMappingSchema.parse(params.mapping);
  const options = importOptionsSchema.parse(params.options);
  if (!mapping.email) throw new ValidationError("Email column mapping is required");

  if (options.listId) {
    const list = await prisma.contactList.findFirst({
      where: { id: options.listId, organizationId: params.organizationId },
    });
    if (!list) throw new ValidationError("Destination list not found");
  }

  if (options.tagIds.length) {
    const tagCount = await prisma.tag.count({
      where: { organizationId: params.organizationId, id: { in: options.tagIds } },
    });
    if (tagCount !== options.tagIds.length) {
      throw new ValidationError("One or more tags were not found");
    }
  }

  const record = await getImport(params.organizationId, params.importId);
  if (!["pending", "validating", "failed"].includes(record.status)) {
    throw new ValidationError("Import cannot be started in its current state");
  }

  const updated = await prisma.contactImport.update({
    where: { id: params.importId },
    data: {
      status: "pending",
      mapping,
      options,
      listId: options.listId || null,
      processedRows: 0,
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      errorCount: 0,
      completedAt: null,
      errorReport: undefined,
    },
  });

  await writeAuditLog({
    action: "import.started",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "contact_import",
    resourceId: params.importId,
  });

  const jobPayload = {
    organizationId: params.organizationId,
    importId: params.importId,
    userId: params.userId,
  };

  let queued = false;
  try {
    await enqueueJob(QUEUE_NAMES.contactImport, "process-contact-import", jobPayload, {
      jobId: `import-${params.importId}`,
    });
    queued = true;
  } catch (error) {
    log.warn({ err: error }, "Redis/BullMQ unavailable — processing import inline");
  }

  // Process inline when Redis is unavailable, or for small files for snappy UX.
  // On Vercel, waitUntil keeps the work alive after the action response returns.
  if (!queued || (record.totalRows ?? 0) <= INLINE_ROW_THRESHOLD) {
    await scheduleImportProcessing(params.importId);
  }

  return sanitizeImportForClient(updated);
}

const inFlightImports = new Set<string>();

export async function processContactImport(importId: string) {
  if (inFlightImports.has(importId)) return;
  inFlightImports.add(importId);

  try {
    const claimed = await prisma.contactImport.updateMany({
      where: {
        id: importId,
        status: { in: ["pending", "failed"] },
        completedAt: null,
      },
      data: { status: "processing" },
    });
    if (claimed.count === 0) return;

    const record = await prisma.contactImport.findUnique({ where: { id: importId } });
    if (!record) return;

    const mapping = (record.mapping ?? {}) as Record<string, string | null>;
    const options = importOptionsSchema.parse(record.options ?? {});
    const content = await loadImportCsv(record);
    const { rows } = parseCsv(content);

    const errors: ImportErrorRow[] = [];
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let processedRows = 0;
    const seen = new Set<string>();

    await prisma.contactImport.update({
      where: { id: importId },
      data: { status: "processing", totalRows: rows.length },
    });

    for (let index = 0; index < rows.length; index += 1) {
    processedRows += 1;
    const mapped = mapRow(rows[index], mapping);
    const email = normalizeEmail(mapped.email ?? "");

    if (!email || !isValidEmail(email)) {
      skippedCount += 1;
      errors.push({ row: index + 2, email, reason: "Invalid email" });
      continue;
    }

    if (seen.has(email)) {
      skippedCount += 1;
      errors.push({ row: index + 2, email, reason: "Duplicate in file" });
      continue;
    }
    seen.add(email);

    try {
      const existing = await prisma.contact.findUnique({
        where: {
          organizationId_email: {
            organizationId: record.organizationId,
            email,
          },
        },
      });

      const incomingStatus = (mapped.status as ContactStatus | undefined) || undefined;
      const incomingConsent = (mapped.consentStatus as ConsentStatus | undefined) || options.consentStatus;
      const merged = mergeImportStatus({
        existing,
        incomingStatus,
        incomingConsent,
      });

      if (existing && isProtected(existing) && !options.updateExisting) {
        skippedCount += 1;
        errors.push({
          row: index + 2,
          email,
          reason: "Protected contact skipped (unsubscribed/suppressed)",
        });
        continue;
      }

      const birthday = mapped.birthday ? new Date(mapped.birthday) : null;
      const consentAt = mapped.consentAt ? new Date(mapped.consentAt) : existing?.consentAt ?? new Date();

      if (existing) {
        if (!options.updateExisting) {
          skippedCount += 1;
          continue;
        }

        const wasProtected = isProtected(existing);
        await prisma.contact.update({
          where: { id: existing.id },
          data: {
            firstName: mapped.firstName || existing.firstName,
            lastName: mapped.lastName || existing.lastName,
            phone: mapped.phone || existing.phone,
            company: mapped.company || existing.company,
            address: mapped.address || existing.address,
            birthday: birthday && !Number.isNaN(birthday.getTime()) ? birthday : existing.birthday,
            source: mapped.source || existing.source || options.source,
            // Never silently reactivate
            status: wasProtected ? existing.status : merged.status,
            consentStatus: wasProtected ? existing.consentStatus : merged.consentStatus,
            consentSource: wasProtected
              ? existing.consentSource
              : mapped.consentSource || options.consentSource,
            consentAt: wasProtected ? existing.consentAt : consentAt,
            suppressed: wasProtected ? true : merged.suppressed,
            lastActivityAt: new Date(),
          },
        });

        if (wasProtected) {
          skippedCount += 1;
          errors.push({
            row: index + 2,
            email,
            reason: "Existing unsubscribed/suppressed contact preserved (profile fields may update)",
          });
        } else {
          updatedCount += 1;
        }

        await attachMemberships({
          organizationId: record.organizationId,
          contactId: existing.id,
          listId: options.listId,
          tagIds: options.tagIds,
        });
      } else {
        const created = await prisma.contact.create({
          data: {
            organizationId: record.organizationId,
            email,
            firstName: mapped.firstName || null,
            lastName: mapped.lastName || null,
            phone: mapped.phone || null,
            company: mapped.company || null,
            address: mapped.address || null,
            birthday: birthday && !Number.isNaN(birthday.getTime()) ? birthday : null,
            source: mapped.source || options.source,
            status: merged.status,
            consentStatus: merged.consentStatus,
            consentSource: mapped.consentSource || options.consentSource,
            consentAt,
            suppressed: merged.suppressed,
            subscribedAt: merged.status === "subscribed" ? new Date() : null,
            lastActivityAt: new Date(),
          },
        });

        await prisma.consentEvent.create({
          data: {
            organizationId: record.organizationId,
            contactId: created.id,
            status: merged.consentStatus,
            source: mapped.consentSource || options.consentSource,
          },
        });

        await prisma.contactEvent.create({
          data: {
            organizationId: record.organizationId,
            contactId: created.id,
            type: "imported",
            title: "Contact imported",
            description: `Imported from ${record.filename}`,
            metadata: { importId },
          },
        });

        await attachMemberships({
          organizationId: record.organizationId,
          contactId: created.id,
          listId: options.listId,
          tagIds: options.tagIds,
        });

        createdCount += 1;
      }
    } catch (error) {
      skippedCount += 1;
      errors.push({
        row: index + 2,
        email,
        reason: error instanceof Error ? error.message : "Unknown import error",
      });
    }

    if (processedRows % 25 === 0 || processedRows === rows.length) {
      await prisma.contactImport.update({
        where: { id: importId },
        data: {
          processedRows,
          createdCount,
          updatedCount,
          skippedCount,
          errorCount: errors.length,
        },
      });
    }
  }

  await prisma.contactImport.update({
    where: { id: importId },
    data: {
      status: "completed",
      processedRows,
      createdCount,
      updatedCount,
      skippedCount,
      errorCount: errors.length,
      errorReport: errors as unknown as Prisma.InputJsonValue,
      summary: {
        createdCount,
        updatedCount,
        skippedCount,
        errorCount: errors.length,
      },
      completedAt: new Date(),
    },
  });

    await prisma.activity.create({
      data: {
        organizationId: record.organizationId,
        type: "contact.imported",
        title: "CSV import completed",
        description: `${createdCount} created, ${updatedCount} updated, ${skippedCount} skipped`,
        metadata: { importId },
      },
    });
  } catch (error) {
    log.error({ err: error, importId }, "Import job failed");
    await prisma.contactImport.update({
      where: { id: importId },
      data: {
        status: "failed",
        summary: {
          error: error instanceof Error ? error.message : "Import failed",
        },
      },
    });
    throw error;
  } finally {
    inFlightImports.delete(importId);
  }
}

function isProtected(contact: {
  status: ContactStatus;
  suppressed: boolean;
  consentStatus: ConsentStatus;
}) {
  return (
    contact.suppressed ||
    contact.status === "unsubscribed" ||
    contact.status === "bounced" ||
    contact.status === "cleaned" ||
    contact.status === "complained" ||
    contact.status === "suppressed" ||
    contact.consentStatus === "opted_out"
  );
}

async function attachMemberships(params: {
  organizationId: string;
  contactId: string;
  listId?: string | null;
  tagIds: string[];
}) {
  if (params.listId) {
    await prisma.contactListMember.createMany({
      data: [{ listId: params.listId, contactId: params.contactId }],
      skipDuplicates: true,
    });
  }
  if (params.tagIds.length) {
    await prisma.contactTag.createMany({
      data: params.tagIds.map((tagId) => ({ tagId, contactId: params.contactId })),
      skipDuplicates: true,
    });
  }
}

export function buildImportErrorCsv(errorReport: unknown) {
  const rows = Array.isArray(errorReport) ? (errorReport as ImportErrorRow[]) : [];
  const header = "row,email,reason";
  const lines = rows.map(
    (row) =>
      `${row.row},"${(row.email ?? "").replaceAll('"', '""')}","${row.reason.replaceAll('"', '""')}"`,
  );
  return `${header}\n${lines.join("\n")}\n`;
}
