import { z } from "zod";
import { createOrganization, listOrganizations } from "../services/queue.service.js";

const createOrgSchema = z.object({
  name: z.string().min(2),
  type: z.string().min(2),
  avgServiceMinutes: z.number().int().positive().max(120).default(5),
  bankServiceMinutes: z.record(z.string(), z.number().positive()).optional(),
});

export async function createOrg(req, res, next) {
  try {
    const payload = createOrgSchema.parse(req.body);
    const organization = await createOrganization(payload);
    res.status(201).json(organization);
  } catch (error) {
    next(error);
  }
}

export async function getOrgs(_req, res, next) {
  try {
    const organizations = await listOrganizations();
    res.json(organizations);
  } catch (error) {
    next(error);
  }
}
