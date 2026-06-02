import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function logAudit({
  userId,
  action,
  entityType,
  entityId,
  metadata = {}
}: {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        user_id: userId ?? null,
        action,
        entity_type: entityType,
        entity_id: entityId ?? null,
        metadata: metadata as Prisma.InputJsonValue
      }
    });
  } catch (error) {
    console.error("audit.log.failed", action, error);
  }
}
