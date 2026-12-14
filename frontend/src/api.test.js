import { describe, it, expect, vi, afterEach } from "vitest";
import { api, CONNECTION_MESSAGE, setToken } from "./api";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); setToken(null); });

describe("sign-in errors", () => {
  it("explains an unreachable API or proxy failure", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ ok: false, status: 502 });
    vi.stubGlobal("fetch", fetchMock);
    await expect(api.auth.login("test@example.test", "test-password")).rejects.toThrow(CONNECTION_MESSAGE);
    await expect(api.auth.login("test@example.test", "test-password")).rejects.toThrow(CONNECTION_MESSAGE);
  });

  it("shows invalid credentials without broadcasting session expiry", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false, status: 401, json: async () => ({ detail: "Incorrect email or password." }),
    }));
    const listener = vi.fn();
    window.addEventListener("auth:unauthorized", listener);
    try {
      await expect(api.auth.login("test@example.test", "test-password")).rejects.toThrow("Incorrect email or password.");
      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("auth:unauthorized", listener);
    }
  });
});

describe("authenticated downloads", () => {
  it("sends credentials in a header, never the URL", async () => {
    setToken("private-token");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["report"]) });
    vi.stubGlobal("fetch", fetchMock);
    URL.createObjectURL = vi.fn(() => "blob:download");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await api.downloadReport(42);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain("/api/reports/42/download");
    expect(url).not.toContain("token");
    expect(options.headers.Authorization).toBe("Bearer private-token");
  });

  it("notifies the auth gate when a download session expires", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ detail: "Expired" }) }));
    const listener = vi.fn();
    window.addEventListener("auth:unauthorized", listener);
    await expect(api.downloadCleaned("sales.csv")).rejects.toThrow("Expired");
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener("auth:unauthorized", listener);
  });
});
