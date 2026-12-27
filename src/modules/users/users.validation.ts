import { z } from "zod";
export const createUserSchema = z.object({ email: z.string().email(), name: z.string().min(1).max(100), password: z.string().min(8).max(128), role: z.string().optional() });
export const updateUserSchema = z.object({ name: z.string().min(1).max(100).optional() });
export const assignRoleSchema = z.object({ role: z.string().min(1) });
import { paginationSchema } from "../../lib/pagination.js";
export const listQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(), // search name/email
  emailVerified: z.enum(["true","false"]).transform(v=>v==="true").optional(),
  sortBy: z.enum(["createdAt","name","email"]).default("createdAt"),
});
export type ListUsersQuery = z.infer<typeof listQuerySchema>;
