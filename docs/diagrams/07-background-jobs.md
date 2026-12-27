# Background Jobs

```mermaid
flowchart LR
 API-->Enqueue-->RedisQueue[(BullMQ/Redis)]-->Worker-->Handler
 Handler-->|fail|Retry[exponential backoff]-->RedisQueue
 Handler-->|exhausted|FailedJobs
```
