# Erd

```mermaid
erDiagram
 User||--o{Session:has
 User||--o{OneTimeToken:has
 User||--o{Notification:has
 User||--o{FileRecord:owns
 User||--o{AuditLog:acts
 User}o--o{Role:UserRole
 Role}o--o{Permission:RolePermission
```
