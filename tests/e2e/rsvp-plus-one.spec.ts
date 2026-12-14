import { expect, test } from "@playwright/test";

const household = {
  householdId: "h1",
  members: [
    { id: "a1", firstName: "Alicia", lastName: "Anderson", plusOneAllowed: true, additionalGuestCount: 2 },
    { id: "a2", firstName: "Brandon", lastName: "Anderson", plusOneAllowed: false, additionalGuestCount: 0 },
  ],
};

async function openInvitation(page: import("@playwright/test").Page) {
  await page.goto("/#RSVP");
  await page.getByRole("textbox", { name: "Secret word" }).pressSequentially("lenny");
  await page.getByRole("button", { name: "Enter" }).click();
  await page.getByLabel("First name").fill("Alicia");
  await page.getByLabel("Last name").fill("Anderson");
  await page.getByRole("button", { name: /find my invitation/i }).click();
  await expect(page.getByRole("group", { name: "Additional guests for Alicia Anderson" })).toBeVisible();
}

test.describe("granted plus-one RSVP", () => {
  test("submits each selected additional guest only for the granted invitee", async ({ page }) => {
    await page.route("**/api/rsvp/lookup", (route) => route.fulfill({
      json: { household, responses: null, plusOnes: [] },
    }));
    let submittedPlusOnes: unknown;
    await page.route("**/api/rsvp/submission", async (route) => {
      const body = route.request().postDataJSON() as { responses: Record<string, string>; plusOnes: unknown };
      submittedPlusOnes = body.plusOnes;
      await route.fulfill({
        json: {
          confirmation: {
            submissionId: "submission-1",
            submittedAt: new Date().toISOString(),
            responses: body.responses,
            plusOnes: body.plusOnes,
          },
        },
      });
    });

    await openInvitation(page);
    await expect(page.getByRole("group", { name: "Additional guests for Alicia Anderson" })).toBeVisible();
    await expect(page.getByLabel("Bring guest 2 for Alicia Anderson")).toBeVisible();
    await expect(page.getByLabel("Bring guest 1 for Brandon Anderson")).toHaveCount(0);
    await page.getByRole("radio", { name: "Alicia Anderson: Attending" }).check();
    await page.getByRole("radio", { name: "Brandon Anderson: Undecided" }).check();
    await page.getByRole("checkbox", { name: "Bring guest 1 for Alicia Anderson" }).check();
    await page.getByRole("checkbox", { name: "Bring guest 2 for Alicia Anderson" }).check();
    await page.getByRole("radio", { name: "Guest 1 of Alicia Anderson: Attending" }).check();
    await page.getByRole("radio", { name: "Guest 2 of Alicia Anderson: Attending" }).check();
    await page.getByLabel("Guest 1 of Alicia Anderson first name").fill("Jordan");
    await page.getByLabel("Guest 1 of Alicia Anderson last name").fill("Smith");
    await page.getByLabel("Guest 2 of Alicia Anderson first name").fill("Taylor");
    await page.getByLabel("Guest 2 of Alicia Anderson last name").fill("Jones");
    await page.getByRole("button", { name: /submit rsvp/i }).click();

    await expect(page.getByRole("status")).toContainText("Your response is saved");
    expect(submittedPlusOnes).toEqual([
      { grantedToInviteeId: "a1", guestNumber: 1, guestFirstName: "Jordan", guestLastName: "Smith", status: "attending" },
      { grantedToInviteeId: "a1", guestNumber: 2, guestFirstName: "Taylor", guestLastName: "Jones", status: "attending" },
    ]);
  });

  test("shows a server rejection when a request adds an ungranted guest", async ({ page }) => {
    await page.route("**/api/rsvp/lookup", (route) => route.fulfill({
      json: { household, responses: null, plusOnes: [] },
    }));
    await page.route("**/api/rsvp/submission", async (route) => {
      await route.fulfill({
        status: 400,
        json: { message: "The plus-one is not granted to this invitee." },
      });
    });

    await openInvitation(page);
    await page.getByRole("radio", { name: "Alicia Anderson: Attending" }).check();
    await page.getByRole("radio", { name: "Brandon Anderson: Undecided" }).check();
    await page.getByRole("checkbox", { name: "Bring guest 1 for Alicia Anderson" }).check();
    await page.getByRole("radio", { name: "Guest 1 of Alicia Anderson: Attending" }).check();
    await page.getByLabel("Guest 1 of Alicia Anderson first name").fill("Jordan");
    await page.getByLabel("Guest 1 of Alicia Anderson last name").fill("Smith");
    await page.getByRole("button", { name: /submit rsvp/i }).click();

    await expect(page.locator("#RSVP p[role='alert']")).toContainText(/plus-one is not granted/i);
    await expect(page.getByRole("radio", { name: "Brandon Anderson: Undecided" })).toBeChecked();
  });
});
