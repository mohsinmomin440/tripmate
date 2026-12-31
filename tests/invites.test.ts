import { describe, expect, it } from "vitest";
import {
  buildInviteShareMessage,
  explainInviteError,
  invitePreviewSchema,
  parseInviteCode,
} from "../src/core/invites";

describe("invites core helpers", () => {
  it("extracts and validates 10-char invite codes from raw codes, URLs, and deep links", () => {
    expect(parseInviteCode("abcd2345ef")).toBe("ABCD2345EF");
    expect(parseInviteCode(" abcd-2345-ef ")).toBe("ABCD2345EF");
    expect(parseInviteCode("tripmate://join/ABCD2345EF")).toBe("ABCD2345EF");
    expect(
      parseInviteCode(
        "https://mohsinmomin440.github.io/tripmate/invite/#ABCD2345EF",
      ),
    ).toBe("ABCD2345EF");
  });

  it("rejects ambiguous characters (0, 1, I, O) and malformed codes", () => {
    expect(parseInviteCode("enter")).toBeNull();
    expect(parseInviteCode("ABCD0123IO")).toBeNull();
    expect(parseInviteCode("SHORT")).toBeNull();
    expect(parseInviteCode("")).toBeNull();
  });

  it("validates get_invite RPC preview rows with Zod", () => {
    const parsed = invitePreviewSchema.parse({
      trip_id: "00000000-0000-4000-8000-000000000011",
      name: "Goa",
      start_date: "2026-06-01",
      end_date: "2026-06-03",
      joined: false,
      free_people: [
        { id: "00000000-0000-4000-8000-000000000022", name: "Mira" },
      ],
    });
    expect(parsed.name).toBe("Goa");
    expect(parsed.free_people).toHaveLength(1);
  });

  it("formats share text and explains invite RPC errors clearly", () => {
    const msg = buildInviteShareMessage("Goa", "ABCD2345EF");
    expect(msg).toContain("https://mohsinmomin440.github.io/tripmate/invite/#ABCD2345EF");
    expect(msg).toContain("ABCD2345EF");
    expect(explainInviteError(new Error("invite_invalid"))).toContain("expired");
    expect(explainInviteError({ message: "name_taken" })).toContain("already took");
    expect(explainInviteError("sign_in_first")).toContain("Sign in");
  });
});
