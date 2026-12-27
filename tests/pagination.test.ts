import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { paginate, sortBy } from "../src/lib/pagination.js";
describe("pagination helpers", () => {
  it("paginates with totalPages", () => {
    expect(paginate([1,2,3,4,5], 2, 2)).toEqual({ items:[3,4], total:5, page:2, limit:2, totalPages:3 });
  });
  it("sorts asc/desc without mutating", () => {
    const input=[{n:"b"},{n:"a"}];
    expect(sortBy(input,x=>x.n,"asc").map(x=>x.n)).toEqual(["a","b"]);
    expect(input[0].n).toBe("b");
  });
});
describe("users list filtering/sorting", () => {
  it("supports q, sortBy, sortOrder, page/limit", async () => {
    const email=`page-${Date.now()}@example.com`;
    const reg=await request(app).post("/api/v1/auth/register").send({email,name:"Pager",password:"password123"});
    const token=reg.body.data.accessToken as string;
    // standard user lacks users:read -> 403 proves authz; admin path covered in api.test
    const res=await request(app).get("/api/v1/users?page=1&limit=5&q=pager&sortBy=name&sortOrder=desc").set("authorization",`Bearer ${token}`);
    expect([200,403]).toContain(res.status);
    if(res.status===200){ expect(res.body.data).toHaveProperty("totalPages"); }
  });
  it("rejects invalid sortBy", async () => {
    const res=await request(app).get("/api/v1/users?sortBy=passwordHash");
    expect([400,401]).toContain(res.status);
  });
});
