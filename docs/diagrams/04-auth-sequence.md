# Auth Sequence

```mermaid
sequenceDiagram
 Client->>API: POST /auth/login
 API->>DB: verify bcrypt hash
 API-->>Client: access + refresh tokens
 Client->>API: POST /auth/refresh
 API->>DB: rotate + reuse detection
 API-->>Client: new token pair
```
