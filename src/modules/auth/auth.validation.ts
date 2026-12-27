import { z } from "zod";
export const registerSchema = z.object({ email: z.string().email(), name: z.string().min(1).max(100), password: z.string().min(8).max(128) });
export const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1), totpCode: z.string().length(6).optional() });
export const refreshSchema = z.object({ refreshToken: z.string().min(10) });
export const tokenSchema = z.object({ token: z.string().min(10) });
export const emailSchema = z.object({ email: z.string().email() });
export const resetSchema = z.object({ token: z.string().min(10), password: z.string().min(8).max(128) });
export const totpSchema = z.object({ code: z.string().length(6) });
