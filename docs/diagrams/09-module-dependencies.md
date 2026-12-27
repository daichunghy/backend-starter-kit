# Module Dependencies

```mermaid
flowchart TB
 Auth-->Users
 Users-->Roles
 Users-->Audit
 Notifications-->Queue
 Files-->Storage
 Auth-->Audit
```
