import { z } from 'zod';

export const SERVICE_MODEL_ROLES = [
  'orchestrator',
  'executor',
  'auditor',
  'flash',
  'embedding',
  'decision',
] as const;
export type ServiceModelRole = (typeof SERVICE_MODEL_ROLES)[number];

const serviceModelRefSchema = z
  .object({ model: z.string().trim().min(1).max(256), provider: z.string().trim().min(1).max(256) })
  .strict();

export type ServiceModelRef = z.infer<typeof serviceModelRefSchema>;
export const serviceModelSelectionSchema = z.partialRecord(
  z.enum(SERVICE_MODEL_ROLES),
  serviceModelRefSchema.nullable(),
);

export type ServiceModelSelection = z.infer<typeof serviceModelSelectionSchema>;
export type ServiceModels = Record<ServiceModelRole, ServiceModelRef>;
