export type EscrowStatus = "ESCROW_LOCKED" | "FINALIZED" | "ROLLED_BACK";

export interface Item {
  id: number;
  title: string;
  category: string;
  priceCents: number;
  stockCount: number;
  imageUrl: string;
  version: number;
}

export interface EscrowOrder {
  id: number;
  itemId: number;
  buyerId: string;
  idempotencyKey: string;
  status: EscrowStatus;
  expiresAt: string;
  createdAt: string;
  replayed: boolean;
}

export interface EscrowLockApiResult {
  order: EscrowOrder;
  httpStatus: number;
  cacheHeader: string | null;
}
