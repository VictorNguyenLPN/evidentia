import { z } from 'zod';

const dateOnly = z.iso.date();

export const readAuditDate = (value: string | null) => dateOnly.safeParse(value).data;

export const getAuditTimeRange = (from?: string, through?: string) => {
  const end = through ? new Date(`${through}T00:00:00`) : undefined;
  end?.setDate(end.getDate() + 1);
  return {
    before: end?.toISOString(),
    from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
  };
};
