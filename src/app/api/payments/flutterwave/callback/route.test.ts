import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  credit: vi.fn(),
  verify: vi.fn(),
}));

vi.mock("@/lib/payments/credit", () => ({ creditVerifiedPayment: mocks.credit }));
vi.mock("@/lib/payments/flutterwave", () => ({ verifyFlutterwaveTransaction: mocks.verify }));
vi.mock("@/lib/firebase/admin", () => ({ adminDb: vi.fn() }));

import { GET } from "./route";

describe("Flutterwave browser callback", () => {
  beforeEach(() => {
    mocks.credit.mockReset().mockResolvedValue({ duplicate: false });
    mocks.verify.mockReset().mockResolvedValue({ id: 123, status: "successful", amount: 200, currency: "NGN", tx_ref: "flw_reference_12345678" });
  });

  it("verifies and sends a successful callback through the shared atomic finalizer", async () => {
    const request = new Request("https://socialbooster.test/api/payments/flutterwave/callback?transaction_id=123&tx_ref=flw_reference_12345678");
    const response = await GET(request);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("payment=success");
    expect(mocks.credit).toHaveBeenCalledWith(expect.objectContaining({
      provider: "flutterwave",
      providerTransactionId: "123",
      reference: "flw_reference_12345678",
      amountMinor: 20_000,
      currency: "NGN",
      source: "browser_callback",
    }));
  });

  it.each(["", "&transaction_id=not-a-number", "&transaction_id=0", "&transaction_id=-1"])("preserves the payment reference if the transaction ID is unavailable (%s)", async (suffix) => {
    const response = await GET(new Request(`https://socialbooster.test/api/payments/flutterwave/callback?status=failed&tx_ref=flw_reference_12345678${suffix}`));
    expect(response.headers.get("location")).toContain("payment=pending&reference=flw_reference_12345678");
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.credit).not.toHaveBeenCalled();
  });

  it("does not claim cancellation or verify on a return with no usable reference", async () => {
    const response = await GET(new Request("https://socialbooster.test/api/payments/flutterwave/callback?transaction_id=123"));
    expect(new URL(response.headers.get("location")!).search).toBe("");
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("preserves recovery when verification and the diagnostic write both fail", async () => {
    mocks.verify.mockRejectedValueOnce(new Error("synthetic provider outage"));
    const response = await GET(new Request("https://socialbooster.test/api/payments/flutterwave/callback?transaction_id=123&tx_ref=flw_reference_12345678"));
    expect(response.headers.get("location")).toContain("payment=pending&reference=flw_reference_12345678");
    expect(mocks.credit).not.toHaveBeenCalled();
  });
});
