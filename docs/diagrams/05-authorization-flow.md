# Authorization Flow

```mermaid
flowchart TD
 Request-->RequireAuth-->RequirePermission{permission?}
 RequirePermission-->|yes|Handler
 RequirePermission-->|no|Forbidden403
 Handler-->ResourceCheck{owner or permission?}
```
