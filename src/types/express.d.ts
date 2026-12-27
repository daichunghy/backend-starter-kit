import type { AccessPayload } from "../lib/tokens.js";
declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: AccessPayload;
    }
  }
}
export {};
