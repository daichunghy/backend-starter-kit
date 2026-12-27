import { z } from "zod";
export const createRoleSchema = z.object({ name: z.string().min(1).max(50), description: z.string().max(200).default(""), permissions: z.array(z.string()).default([]) });
export const updateRoleSchema = z.object({ description: z.string().max(200).optional(), permissions: z.array(z.string()).optional() });
