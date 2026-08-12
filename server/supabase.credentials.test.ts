import { describe, expect, it } from "vitest";

describe("Supabase public connection", () => {
  it("can read a bounded category query through the configured public endpoint", async () => {
    const url = process.env.VITE_SUPABASE_URL;
    const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    expect(url).toMatch(/^https:\/\/[^/]+\.supabase\.co$/);
    expect(key).toMatch(/^sb_publishable_/);

    const response = await fetch(`${url}/rest/v1/categories?select=id&limit=1`, {
      headers: { apikey: key!, Authorization: `Bearer ${key}` },
    });

    expect(response.ok).toBe(true);
    expect(await response.json()).toBeInstanceOf(Array);
  });
});
