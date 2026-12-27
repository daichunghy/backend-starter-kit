# System Architecture

```mermaid
flowchart LR
 Client-->|HTTPS|API[Express API]
 API-->PG[(PostgreSQL)]
 API-->Redis[(Redis)]
 API-->Queue[BullMQ]
 Queue-->Worker
 Worker-->SMTP
 API-->S3[(S3 storage)]
```
