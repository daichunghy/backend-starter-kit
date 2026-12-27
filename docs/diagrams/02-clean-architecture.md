# Clean Architecture

```mermaid
flowchart TB
 Routes-->Controllers-->Services-->Repositories-->Prisma[(PostgreSQL)]
 Validators-->Routes
 DTOs-->Controllers
 Middleware-->Routes
```
