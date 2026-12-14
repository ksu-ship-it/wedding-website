import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GuestRsvpLookup } from "@/components/rsvp/guest-rsvp";

const household = {
  householdId: "h1",
  members: [
    { id: "a1", firstName: "Alicia", lastName: "Anderson", plusOneAllowed: true, additionalGuestCount: 2 },
    { id: "a2", firstName: "Brandon", lastName: "Anderson", plusOneAllowed: false, additionalGuestCount: 0 },
  ],
};

describe("GuestRsvpLookup plus-one controls", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it("shows the rostered guest slots only for granted invitees and requires names when attending", async () => {
    const fetchMock = vi.mocked(globalThis.fetch as typeof fetch);
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ household, responses: null, plusOnes: [] }),
    } as Response);
    render(<GuestRsvpLookup />);

    fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: "Alicia" } });
    fireEvent.change(screen.getByLabelText(/last name/i), { target: { value: "Anderson" } });
    fireEvent.click(screen.getByRole("button", { name: /find my invitation/i }));

    expect(await screen.findByRole("group", { name: "Additional guests for Alicia Anderson" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Bring guest 1 for Alicia Anderson" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Bring guest 2 for Alicia Anderson" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Bring guest 1 for Brandon Anderson")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Bring guest 2 for Alicia Anderson" }));
    const firstName = screen.getByLabelText("Guest 2 of Alicia Anderson first name");
    const lastName = screen.getByLabelText("Guest 2 of Alicia Anderson last name");
    fireEvent.click(screen.getByRole("radio", { name: "Guest 2 of Alicia Anderson: Undecided" }));
    expect(firstName).not.toBeRequired();
    expect(lastName).not.toBeRequired();
    fireEvent.click(screen.getByRole("radio", { name: "Guest 2 of Alicia Anderson: Attending" }));
    expect(firstName).toBeRequired();
    expect(lastName).toBeRequired();
  });
});
