import { nanoid } from "nanoid";

export function buildTokenNumber(orgId, queueType) {
  const prefix = queueType === "EMERGENCY" ? "E" : queueType === "PRIORITY" ? "P" : "N";
  return `${prefix}-${orgId.slice(0, 4).toUpperCase()}-${nanoid(6).toUpperCase()}`;
}
