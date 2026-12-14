import { describe, expect, it } from "vitest";

import { parseGuestListCsv } from "@/lib/rsvp/guest-list-import";

const header = "invitee_id,household_id,first_name,last_name,plus_one_allowed,household_label";

 describe("guest-list CSV import", () => {
  it("parses UTF-8 names, groups, and boolean plus-one grants", () => {
    const preview = parseGuestListCsv(
      `${header}\n` +
      "guest-1,party-1,Zoë,O'Neil,true,The O'Neil party\n" +
      "guest-2,party-1,Alex,O'Neil,false,The O'Neil party",
    );

    expect(preview.rowCount).toBe(2);
    expect(preview.rows).toEqual([
      {
        inviteeId: "guest-1",
        householdId: "party-1",
        firstName: "Zoë",
        lastName: "O'Neil",
        plusOneAllowed: true,
        additionalGuestCount: 1,
        householdLabel: "The O'Neil party",
      },
      {
        inviteeId: "guest-2",
        householdId: "party-1",
        firstName: "Alex",
        lastName: "O'Neil",
        plusOneAllowed: false,
        additionalGuestCount: 0,
        householdLabel: "The O'Neil party",
      },
    ]);
    expect(preview.issues).toEqual([]);
  });

  it("rejects blank surnames and detects duplicate full names", () => {
    const preview = parseGuestListCsv(
      `${header}\n` +
      "guest-1,party-1,Steve,Doe,false,Steve household\n" +
      "guest-2,party-1,Christina,Lorper,true,Steve household\n" +
      "guest-3,party-2,Alex,,false,",
    );

    expect(preview.rows).toHaveLength(2);
    expect(preview.issues).toContainEqual(
      expect.objectContaining({ rowNumber: 4, field: "last_name", message: "Last name is required." }),
    );

    const duplicate = parseGuestListCsv(
      `${header}\n` +
      "guest-1,party-1,Steve,Doe,false,First household\n" +
      "guest-2,party-2,steve,doe,false,Second household",
    );
    expect(duplicate.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: "first_name", message: "Full name is duplicated in this guest list." }),
    ]));
  });

  it("accepts a complete roster with plus-one guests", () => {
    const preview = parseGuestListCsv(
      `${header}\n` +
      "guest-1,household-1,Alex,Example,true,Example household\n" +
      "guest-2,household-2,Jordan,Example,false,Jordan household",
    );

    expect(preview.issues).toEqual([]);
    expect(preview.rows).toHaveLength(2);
    expect(preview.rows[0].plusOneAllowed).toBe(true);
  });

  it("parses bounded additional guest counts while preserving legacy boolean imports", () => {
    const preview = parseGuestListCsv(
      `${header},additional_guest_count\n` +
      "guest-1,party-1,Ada,Love,true,Love party,7\n" +
      "guest-2,party-2,Grace,Park,true,Park party,2\n" +
      "guest-3,party-3,Sam,Lee,false,Lee party,8",
    );

    expect(preview.rows.map((row) => row.additionalGuestCount)).toEqual([7, 2]);
    expect(preview.issues).toContainEqual(
      expect.objectContaining({ rowNumber: 4, field: "additional_guest_count" }),
    );
    expect(parseGuestListCsv(
      `${header}\nguest-4,party-4,Taylor,Kim,true,Kim party`,
    ).rows[0].additionalGuestCount).toBe(1);
  });

  it("reports empty, malformed, and missing-column files", () => {
    expect(parseGuestListCsv("").issues[0]).toMatchObject({ rowNumber: 1 });
    expect(parseGuestListCsv(`${header}\n\"broken`).issues[0]).toMatchObject({ rowNumber: 2 });
    expect(parseGuestListCsv("invitee_id,first_name\ng1,Ada").issues[0].message).toMatch(/missing required columns/i);
  });

  it("reports duplicate IDs and normalized names, missing households, and invalid booleans by row", () => {
    const preview = parseGuestListCsv(
      `${header}\n` +
      "guest-1,party-1,Ada,Love,true,Love party\n" +
      "guest-1,party-1,Grace,Love,false,Love party\n" +
      "guest-3,party-2,ada,love,true,Other party\n" +
      "guest-4,,Eve,Park,no,",
    );

    expect(preview.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ rowNumber: 3, field: "invitee_id" }),
      expect.objectContaining({ rowNumber: 4, field: "first_name" }),
      expect.objectContaining({ rowNumber: 5, field: "household_id" }),
      expect.objectContaining({ rowNumber: 5, field: "plus_one_allowed" }),
    ]));
    expect(preview.rows).toEqual([]);
  });

  it("flags conflicting labels for one household", () => {
    const preview = parseGuestListCsv(
      `${header}\n` +
      "guest-1,party-1,Ada,Love,true,First label\n" +
      "guest-2,party-1,Grace,Love,false,Second label",
    );

    expect(preview.issues).toContainEqual(expect.objectContaining({ rowNumber: 3, field: "household_label" }));
  });
});
