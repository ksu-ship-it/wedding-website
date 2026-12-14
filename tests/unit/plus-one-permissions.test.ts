import { describe, expect, it, vi } from "vitest";

import { submitHouseholdResponse } from "@/lib/rsvp/submission-service";
import type { Invitee, InvitationSessionPayload } from "@/lib/rsvp/types";
import { validateHouseholdSubmissionRequest } from "@/lib/rsvp/validation";

const attendanceResponses = { a1: "attending", a2: "undecided" };
const allowedInvitees = ["a1", "a2"];
const additionalGuestCounts = { a1: 2, a2: 0 };
const session: InvitationSessionPayload = {
  inviteeId: "a1",
  householdId: "h1",
  versionId: "v1",
  issuedAt: 1,
  expiresAt: 99_999_999_999_999,
};
const invitees: Invitee[] = [
  {
    id: "a1",
    householdId: "h1",
    versionId: "v1",
    firstName: "Alicia",
    lastName: "Anderson",
    normalizedFirstName: "alicia",
    normalizedLastName: "anderson",
    plusOneAllowed: true,
    additionalGuestCount: 2,
  },
  {
    id: "a2",
    householdId: "h1",
    versionId: "v1",
    firstName: "Brandon",
    lastName: "Anderson",
    normalizedFirstName: "brandon",
    normalizedLastName: "anderson",
    plusOneAllowed: false,
    additionalGuestCount: 0,
  },
];

function submission(plusOnes: unknown) {
  return {
    contactEmail: null,
    responses: attendanceResponses,
    plusOnes,
  };
}

describe("plus-one permissions", () => {
  it("requires first and last names for an attending additional guest", () => {
    expect(
      validateHouseholdSubmissionRequest(
        submission([{
          grantedToInviteeId: "a1",
          guestNumber: 1,
          guestFirstName: "Jordan",
          guestLastName: "Guest",
          status: "attending",
        }]),
        allowedInvitees,
        additionalGuestCounts,
      ).plusOnes,
    ).toEqual([{
      grantedToInviteeId: "a1",
      guestNumber: 1,
      guestFirstName: "Jordan",
      guestLastName: "Guest",
      guestName: "Jordan Guest",
      status: "attending",
    }]);

    expect(() =>
      validateHouseholdSubmissionRequest(
        submission([{
          grantedToInviteeId: "a1",
          guestNumber: 1,
          guestFirstName: "Jordan",
          guestLastName: "",
          status: "attending",
        }]),
        allowedInvitees,
        additionalGuestCounts,
      ),
    ).toThrow(/first and last name are required/i);
  });

  it("rejects a guest slot attached to an invitee without a grant", () => {
    expect(() =>
      validateHouseholdSubmissionRequest(
        submission([{ grantedToInviteeId: "a2", guestName: null, status: "attending" }]),
        allowedInvitees,
        additionalGuestCounts,
      ),
    ).toThrow(/not granted this additional guest/i);
  });

  it("rejects duplicate additional guest numbers", () => {
    expect(() =>
      validateHouseholdSubmissionRequest(
        submission([
          { grantedToInviteeId: "a1", guestNumber: 1, guestFirstName: "One", guestLastName: "Guest", status: "attending" },
          { grantedToInviteeId: "a1", guestNumber: 1, guestFirstName: "Two", guestLastName: "Guest", status: "attending" },
        ]),
        allowedInvitees,
        additionalGuestCounts,
      ),
    ).toThrow(/additional guest response is duplicated/i);
  });

  it("accepts each granted guest slot and rejects a number above the allowance", () => {
    expect(
      validateHouseholdSubmissionRequest(
        submission([
          { grantedToInviteeId: "a1", guestNumber: 1, guestFirstName: "", guestLastName: "", status: "undecided" },
          { grantedToInviteeId: "a1", guestNumber: 2, guestName: null, status: "undecided" },
        ]),
        allowedInvitees,
        additionalGuestCounts,
      ).plusOnes,
    ).toHaveLength(2);

    expect(() =>
      validateHouseholdSubmissionRequest(
        submission([
          { grantedToInviteeId: "a1", guestNumber: 3, guestName: null, status: "attending" },
        ]),
        allowedInvitees,
        additionalGuestCounts,
      ),
    ).toThrow(/not granted this additional guest/i);
  });

  it("derives grants from the current household roster before saving", async () => {
    const saveHouseholdSubmission = vi.fn(async (input: {
      householdId: string;
      versionId: string;
      respondedByInviteeId: string;
      contactEmail: string | null;
      songRequest: string | null;
      responses: Record<string, "attending" | "declining" | "undecided">;
      plusOnes: Array<{ grantedToInviteeId: string; guestNumber: number; guestFirstName: string | null; guestLastName: string | null; guestName: string | null; status: "attending" | "declining" | "undecided" }>;
    }) => ({
      id: "submission-1",
      householdId: input.householdId,
      versionId: input.versionId,
      respondedByInviteeId: input.respondedByInviteeId,
      contactEmail: input.contactEmail,
      songRequest: input.songRequest,
      submittedAt: "2026-09-30T12:00:00.000Z",
      updatedAt: "2026-09-30T12:00:00.000Z",
      responses: input.responses,
      plusOnes: input.plusOnes,
    }));
    const repository = {
      findHouseholdInvitees: vi.fn(async () => invitees),
      saveHouseholdSubmission,
    };
    const validRequest = {
      contactEmail: null,
      songRequest: "Dreams by Fleetwood Mac",
      responses: attendanceResponses,
      plusOnes: [{ grantedToInviteeId: "a1", guestNumber: 1, guestFirstName: "Jordan", guestLastName: "Guest", guestName: "Jordan Guest", status: "attending" }],
    };

    const result = await submitHouseholdResponse(session, validRequest, repository);

    expect(result.plusOnes).toEqual(validRequest.plusOnes);
    expect(saveHouseholdSubmission).toHaveBeenCalledWith(expect.objectContaining({ plusOnes: validRequest.plusOnes }));
    await expect(
      submitHouseholdResponse(session, {
        ...validRequest,
        plusOnes: [{ grantedToInviteeId: "a2", guestNumber: 1, guestFirstName: "Jordan", guestLastName: "Guest", status: "attending" }],
      }, repository),
    ).rejects.toThrow(/not granted this additional guest/i);
    expect(saveHouseholdSubmission).toHaveBeenCalledTimes(1);
  });
});
