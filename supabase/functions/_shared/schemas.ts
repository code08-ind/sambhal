import { z } from 'zod';
import { PUSHABLE_TABLES } from './config.ts';

// Request shapes for sync (03_API_DESIGN.md section 4). Column-level rules (lengths, ranges,
// "ends after it starts") are enforced by the database and reported per change.

const row = z.looseObject({
  id: z.uuid(),
  updated_at: z.iso.datetime({ offset: true }).optional(),
});

export const pushBody = z.object({
  device_id: z.uuid(),
  schema_version: z.number().int().min(0),
  changes: z
    .array(
      z.object({
        table: z.enum(PUSHABLE_TABLES),
        op: z.enum(['upsert', 'delete']),
        base_seq: z.number().int().min(0),
        // The fields the device changed, as they were before (none from older apps)
        base: z.record(z.string(), z.unknown()).nullish(),
        row,
      }),
    )
    .min(1)
    .max(200),
});

export const pullQuery = z.object({
  since: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(1000).default(500),
  vault_id: z.uuid().optional(),
  schema_version: z.coerce.number().int().min(0).optional(),
});

/** `{ fields: { 'changes.0.row.id': 'Invalid UUID' } }` for the error's details */
export function fieldErrors(error: z.ZodError): { fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join('.') || '(body)'] = issue.message;
  return { fields };
}
