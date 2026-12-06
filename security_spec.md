# Security Specification — Oficina 3D

## 1. Data Invariants
1. Public visitors can read `/products/{productId}` and `/settings/store`, but NEVER write to any collection or read `/settings/pricing` (internal margins/costs) or `/admins/{uid}` (PII/RBAC).
2. Only a verified admin/owner (`request.auth.token.email_verified == true` and bootstrapped owner email or `/admins/{uid}` document) may create, update, or delete products and store/pricing settings.
3. Every product document must have strict allowed keys, validated types, bounded string lengths (`photo <= 180000`, `name <= 120`, `description <= 1200`), valid section enum (`Natal`, `Playstation`, `Starlink`, `DJI`, `FIMI`), valid numeric bounds, immutable `createdAt`, and server-enforced `request.time` timestamps.
4. All document IDs (`productId`, `uid`) must match `^[a-zA-Z0-9_-]+$` and be `<= 128` characters.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated product creation (`request.auth == null`) -> `PERMISSION_DENIED`.
2. Non-owner authenticated user attempting product creation -> `PERMISSION_DENIED`.
3. Owner email spoof without `email_verified == true` -> `PERMISSION_DENIED`.
4. Shadow field injection on product create (`isFeatured: true` extra key) -> `PERMISSION_DENIED`.
5. Shadow field injection on product update (`clicks: 9999, extraFlag: true`) -> `PERMISSION_DENIED`.
6. Invalid section enum (`section: "Other"`) -> `PERMISSION_DENIED`.
7. Negative or zero price (`price: -10`) -> `PERMISSION_DENIED`.
8. Oversized photo payload (> 180,000 chars) -> `PERMISSION_DENIED`.
9. Oversized/malicious document ID (`productId` > 128 chars or containing `/`) -> `PERMISSION_DENIED`.
10. Client-forged `createdAt` or `updatedAt` timestamp != `request.time` -> `PERMISSION_DENIED`.
11. Unauthenticated or non-owner read of `/settings/pricing` (private profit margin) -> `PERMISSION_DENIED`.
12. Privilege escalation write to `/admins/{uid}` by non-admin -> `PERMISSION_DENIED`.
