import type { AuditLog, FileRecord, Notification, OneTimeToken, Permission, Role, Session, User } from "./store.js";
/** Map untyped Prisma rows (client generated at deploy time) to domain types.
 *  Rows arrive as unknown-shaped records; fields are narrowed defensively
 *  instead of using `any`. */
type Row = Record<string, unknown>;
const s=(v:unknown)=>typeof v==="string"?v:"";
const n=(v:unknown)=>typeof v==="number"?v:0;
const b=(v:unknown)=>v===true;
const d=(v:unknown)=>v instanceof Date?v:new Date(s(v)||Date.now());
const ids=(v:unknown,key:string):string[]=>Array.isArray(v)?v.flatMap(x=>{const r=x as Row;const nested=r[key.slice(0,-2)] as Row|undefined;const id=r[key]??nested?.id;return typeof id==="string"?[id]:[];}):[];
export const toUser=(r:Row):User=>({id:s(r.id),email:s(r.email),name:s(r.name),passwordHash:s(r.passwordHash),emailVerified:b(r.emailVerified),failedLogins:n(r.failedLogins),lockedUntil:r.lockedUntil?d(r.lockedUntil):null,totpSecret:typeof r.totpSecret==="string"?r.totpSecret:null,totpEnabled:b(r.totpEnabled),roleIds:ids(r.roles,"roleId"),createdAt:d(r.createdAt),updatedAt:d(r.updatedAt)});
export const userInclude={roles:true} as const;
export const userData=(u:User)=>({email:u.email,name:u.name,passwordHash:u.passwordHash,emailVerified:u.emailVerified,failedLogins:u.failedLogins,lockedUntil:u.lockedUntil,totpSecret:u.totpSecret,totpEnabled:u.totpEnabled});
export const toRole=(r:Row):Role=>({id:s(r.id),name:s(r.name),description:s(r.description),permissionIds:ids(r.permissions,"permissionId"),createdAt:d(r.createdAt)});
export const roleInclude={permissions:true} as const;
export const toPermission=(r:Row):Permission=>({id:s(r.id),name:s(r.name),description:s(r.description)});
export const toSession=(r:Row):Session=>({id:s(r.id),userId:s(r.userId),refreshTokenHash:s(r.refreshTokenHash),familyId:s(r.familyId),revoked:b(r.revoked),expiresAt:d(r.expiresAt),userAgent:s(r.userAgent),ip:s(r.ip),createdAt:d(r.createdAt),lastUsedAt:d(r.lastUsedAt)});
export const toToken=(r:Row):OneTimeToken=>({id:s(r.id),userId:s(r.userId),type:(s(r.type)==="password_reset"?"password_reset":"email_verify"),tokenHash:s(r.tokenHash),expiresAt:d(r.expiresAt),usedAt:r.usedAt?d(r.usedAt):null});
export const toNotification=(r:Row):Notification=>({id:s(r.id),userId:s(r.userId),title:s(r.title),body:s(r.body),read:b(r.read),createdAt:d(r.createdAt)});
export const toFile=(r:Row):FileRecord=>({id:s(r.id),ownerId:s(r.ownerId),filename:s(r.filename),mimeType:s(r.mimeType),size:n(r.size),checksum:s(r.checksum),storageKey:s(r.storageKey),content:null,createdAt:d(r.createdAt)});
export const toAudit=(r:Row):AuditLog=>({id:s(r.id),actorId:typeof r.actorId==="string"?r.actorId:null,action:s(r.action),resource:s(r.resource),meta:(r.meta&&typeof r.meta==="object"?r.meta:{}) as Record<string,unknown>,createdAt:d(r.createdAt)});
