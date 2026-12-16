import { z } from 'zod';

export const EVIDENTIA_SERVICE_MODEL_ROLES = ['llm', 'flash', 'embedding', 'decision'] as const;

// Legacy roles remain readable for stored preferences and internal legacy callers.
export const SERVICE_MODEL_ROLES = [
  ...EVIDENTIA_SERVICE_MODEL_ROLES,
  'orchestrator',
  'executor',
  'auditor',
] as const;
export type ServiceModelRole = (typeof SERVICE_MODEL_ROLES)[number];

export const serviceModelRefSchema = z
  .object({ model: z.string().trim().min(1).max(256), provider: z.string().trim().min(1).max(256) })
  .strict();

export type ServiceModelRef = z.infer<typeof serviceModelRefSchema>;
export const evidentiaServiceModelSelectionSchema = z.partialRecord(
  z.enum(EVIDENTIA_SERVICE_MODEL_ROLES),
  serviceModelRefSchema.nullable(),
);
export const serviceModelSelectionSchema = z.partialRecord(
  z.enum(SERVICE_MODEL_ROLES),
  serviceModelRefSchema.nullable(),
);

export type ServiceModelSelection = z.infer<typeof serviceModelSelectionSchema>;
export type ServiceModels = Record<ServiceModelRole, ServiceModelRef>;
export type ServiceModelRecommendations = Partial<Record<ServiceModelRole, ServiceModelRef>>;
