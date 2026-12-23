import { describe, expect, it } from "vitest";

// Needs a live project: skipped when the variables are not set (for example in CI).
const configured = Boolean(process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_PUBLISHABLE_KEY);

describe.skipIf(!configured)("Supabase public connection", () => {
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
