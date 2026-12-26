import { describe, it, expect } from "vitest";
import { assertSafeUrl, isForbiddenIp } from "./url-guard";

describe("SSRF guard", () => {
  it.each(["127.0.0.1","10.1.2.3","172.16.0.1","192.168.1.1","169.254.169.254","100.64.0.1","0.0.0.0","::1","fd00::1","fe80::1","::ffff:127.0.0.1"])(
    "forbids %s", ip => expect(isForbiddenIp(ip)).toBe(true));
  it.each(["8.8.8.8","93.184.216.34","2606:4700::1111"])("allows %s", ip => expect(isForbiddenIp(ip)).toBe(false));

  it("blocks bad schemes, localhost, credentials and metadata", async () => {
    for (const u of ["file:///etc/passwd","ftp://x.com","http://localhost/","http://user:pw@example.com/","http://169.254.169.254/latest/meta-data","http://[::1]/"])
      await expect(assertSafeUrl(u, async () => ["93.184.216.34"])).rejects.toThrow();
  });
  it("blocks DNS names that resolve to private IPs (rebinding style)", async () => {
    await expect(assertSafeUrl("https://evil.example/", async () => ["93.184.216.34", "10.0.0.5"])).rejects.toThrow("Blocked address");
  });
  it("allows normal public URLs", async () => {
    const u = await assertSafeUrl("https://shop.example/policy", async () => ["93.184.216.34"]);
    expect(u.hostname).toBe("shop.example");
  });
});
