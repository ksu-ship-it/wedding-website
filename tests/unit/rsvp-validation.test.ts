import { describe, expect, it } from "vitest";

import { parseGuestLookupRequest } from "@/lib/rsvp/validation";

describe("guest lookup validation", () => {
  it("requires a nonblank last name", () => {
    expect(parseGuestLookupRequest({ firstName: " Steve ", lastName: " Doe " })).toEqual({
      firstName: "Steve",
      lastName: "Doe",
    });
    expect(() => parseGuestLookupRequest({ firstName: "Steve", lastName: " " }))
      .toThrow("Last name is required.");
    expect(() => parseGuestLookupRequest({ firstName: "Steve" }))
      .toThrow("Last name must be a text value.");
  });
});