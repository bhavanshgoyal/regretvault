import type { EscrowLockApiResult, EscrowOrder, Item } from "@/types/escrow";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8080";

interface ApiErrorPayload {
  message?: string;
  error?: string;
}

async function parseErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const payload = (await response.json()) as ApiErrorPayload;
    return payload.message || payload.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchItems(): Promise<Item[]> {
  const response = await fetch(`${API_BASE_URL}/api/items`);
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, `Failed to load items (${response.status})`));
  }
  return (await response.json()) as Item[];
}

export async function fetchHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/actuator/health`);
    if (!response.ok) {
      return false;
    }
    const data = (await response.json()) as { status?: string };
    return data.status === "UP";
  } catch {
    return false;
  }
}

export async function lockEscrowOrder(
  itemId: number,
  idempotencyKey: string,
  buyerId = "vault-buyer-web"
): Promise<EscrowLockApiResult> {
  const response = await fetch(`${API_BASE_URL}/api/orders/escrow`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ itemId, buyerId }),
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, `Escrow lock failed (${response.status})`)
    );
  }

  const order = (await response.json()) as EscrowOrder;
  return {
    order,
    httpStatus: response.status,
    cacheHeader: response.headers.get("X-Idempotency-Cache"),
  };
}

export function formatPriceCents(priceCents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(priceCents / 100);
}
