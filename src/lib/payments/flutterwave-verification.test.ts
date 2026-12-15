import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyFlutterwaveTransaction, verifyFlutterwaveTransactionByReference } from "./flutterwave";

const reference = "flw_reference_12345678";
const verifiedData = { id: 123, status: "successful", amount: 200, currency: "NGN", tx_ref: reference };

describe("Flutterwave wallet verification responses", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("requires only authoritative payment fields and does not use optional customer metadata", async () => {
    vi.stubEnv("FLUTTERWAVE_SECRET_KEY", "synthetic-test-key");
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "success", data: { ...verifiedData, customer: { email: null } } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(verifyFlutterwaveTransaction(123)).resolves.toEqual(verifiedData);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("https://api.flutterwave.com/v3/transactions/123/verify", expect.objectContaining({
      cache: "no-store", signal: expect.any(AbortSignal),
    }));
  });

  it("requires the response reference to match the server verification request", async () => {
    vi.stubEnv("FLUTTERWAVE_SECRET_KEY", "synthetic-test-key");
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "success", data: { ...verifiedData, tx_ref: "different_reference" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(verifyFlutterwaveTransactionByReference(reference)).rejects.toThrow("Flutterwave transaction reference mismatch");
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(new URL(`https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${reference}`), expect.objectContaining({
      cache: "no-store", signal: expect.any(AbortSignal),
    }));
  });
});
