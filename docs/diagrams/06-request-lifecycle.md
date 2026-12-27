# Request Lifecycle

```mermaid
flowchart LR
 Request-->RequestId-->RateLimit-->Validation-->Auth-->Controller-->Service-->Repository-->Response
 Service-->ErrorHandler
```
