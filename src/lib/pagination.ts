import { z } from "zod";
/** Shared pagination/filtering/sorting contract for list endpoints. */
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sortOrder: z.enum(["asc","desc"]).default("asc"),
});
export type Pagination = z.infer<typeof paginationSchema>;
export interface Page<T>{items:T[];total:number;page:number;limit:number;totalPages:number}
export function paginate<T>(all:T[],page:number,limit:number):Page<T>{
  const total=all.length;
  return {items:all.slice((page-1)*limit,page*limit),total,page,limit,totalPages:Math.max(1,Math.ceil(total/limit))};
}
export function sortBy<T>(items:T[],key:(i:T)=>string|number|Date,order:"asc"|"desc"):T[]{
  const dir=order==="asc"?1:-1;
  return [...items].sort((a,b)=>{const x=key(a),y=key(b);return (x<y?-1:x>y?1:0)*dir;});
}
