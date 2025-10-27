export const ROLES = ["ADMIN", "VENDOR", "CUSTOMER"] as const;
export type Role = (typeof ROLES)[number];

export const ORDER_STATUS = ["PENDING","PROCESSING","SHIPPED","DELIVERED","CANCELLED","RETURNED"] as const;

export const DEFAULT_PAGE_SIZE = 20;
