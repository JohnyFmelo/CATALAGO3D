# Security Specification — Criar Studio 3D

## 1. Data Invariants
1. Public visitors can read `/products/{productId}`, `/categories/{categoryId}`, and `/settings/store`, but NEVER write to any collection or read `/settings/pricing` (internal margins/costs) or `/admins/{uid}` (PII/RBAC).
2. Only a verified admin/owner (`request.auth.token.email_verified == true` and bootstrapped owner email or `/admins/{uid}` document) may create, update, or delete products, categories, and store/pricing settings.
3. Every product document must have strict allowed keys, validated types (including optional `manualPrice` boolean, optional bounded `colors` array `<= 20`, and `contactKey` limited to `johny` or `karol` on new products), bounded string lengths (`photo <= 180000`, `name <= 120`, `description <= 1200`), valid section category ID (`^[a-zA-Z0-9_-]+$`), valid numeric bounds, immutable `createdAt`, and server-enforced `request.time` timestamps.
4. Every category document must have strict allowed keys (`label`, `order`, optional `icon`, `createdAt`, `updatedAt`), bounded `label` (`1..60`), optional bounded `icon` (`0..40`), valid numeric `order` (`0..10000`), and server-enforced `request.time` timestamps.
5. All document IDs (`productId`, `categoryId`, `orderId`, `uid`) must match `^[a-zA-Z0-9_-]+$` and be `<= 128` characters.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated product/category creation (`request.auth == null`) -> `PERMISSION_DENIED`.
2. Non-owner authenticated user attempting product/category creation -> `PERMISSION_DENIED`.
3. Owner email spoof without `email_verified == true` -> `PERMISSION_DENIED`.
4. Shadow field injection on product or category create (`isFeatured: true` extra key) -> `PERMISSION_DENIED`.
5. Shadow field injection on product/category update -> `PERMISSION_DENIED`.
6. Invalid section/category ID containing `/` or spaces -> `PERMISSION_DENIED`.
7. Negative or zero price (`price: -10`) or negative category order (`order: -1`) -> `PERMISSION_DENIED`.
8. Oversized photo payload (> 180,000 chars) or category label (> 60 chars) -> `PERMISSION_DENIED`.
9. Oversized/malicious document ID (`productId`/`categoryId` > 128 chars or containing `/`) -> `PERMISSION_DENIED`.
10. Client-forged `createdAt` or `updatedAt` timestamp != `request.time` -> `PERMISSION_DENIED`.
11. Unauthenticated or non-owner read of `/settings/pricing` (private profit margin) -> `PERMISSION_DENIED`.
12. Privilege escalation write to `/admins/{uid}` by non-admin -> `PERMISSION_DENIED`.
