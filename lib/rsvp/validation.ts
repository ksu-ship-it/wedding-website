import type {
  AttendanceStatus,
  GuestLookupRequest,
  HouseholdSubmissionRequest,
} from "./types";

export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  "attending",
  "declining",
  "undecided",
];

export const MAX_NAME_LENGTH = 80;
export const MAX_SONG_REQUEST_LENGTH = 250;
export const MAX_ADDITIONAL_GUESTS = 7;

export function normalizeGuestName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

export function isValidName(value: unknown, fieldName = "name"): string | null {
  if (typeof value !== "string") {
    return `${fieldName} must be a text value.`;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return `${fieldName} is required.`;
  }

  if (trimmed.length > MAX_NAME_LENGTH) {
    return `${fieldName} must be ${MAX_NAME_LENGTH} characters or fewer.`;
  }

  return null;
}

export function validateContactEmail(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new Error("Email must be a string or empty.");
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw new Error("Email is not a valid address.");
  }

  return trimmed;
}

export function validateAttendanceStatus(value: unknown): AttendanceStatus {
  if (typeof value !== "string") {
    throw new Error("Attendance status must be a string.");
  }

  const normalized = value.trim().toLowerCase();
  if (!ATTENDANCE_STATUSES.includes(normalized as AttendanceStatus)) {
    throw new Error(`Unsupported attendance status: ${value}`);
  }

  return normalized as AttendanceStatus;
}

export function validateSongRequest(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new Error("Song request must be text or empty.");
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.length > MAX_SONG_REQUEST_LENGTH) {
    throw new Error(`Song request must be ${MAX_SONG_REQUEST_LENGTH} characters or fewer.`);
  }

  return trimmed;
}

export function assertNoUnexpectedFields(
  record: Record<string, unknown>,
  allowedFields: string[],
): void {
  const unexpected = Object.keys(record).filter(
    (key) => !allowedFields.includes(key),
  );

  if (unexpected.length > 0) {
    throw new Error(`Unexpected fields in request: ${unexpected.join(", ")}`);
  }
}

export function parseGuestLookupRequest(input: unknown): GuestLookupRequest {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("Guest lookup request must be an object.");
  }

  const record = input as Record<string, unknown>;
  assertNoUnexpectedFields(record, ["firstName", "lastName"]);

  const firstNameError = isValidName(record.firstName, "First name");
  if (firstNameError) {
    throw new Error(firstNameError);
  }

  const firstName = String(record.firstName).trim();
  const lastNameValue = record.lastName;
  if (typeof lastNameValue !== "string") {
    throw new Error("Last name must be a text value.");
  }
  const lastNameError = isValidName(lastNameValue, "Last name");
  if (lastNameError) {
    throw new Error(lastNameError);
  }
  const lastName = lastNameValue.trim();

  return {
    firstName,
    lastName,
  };
}

export function validateHouseholdSubmissionRequest(
  input: unknown,
  householdInviteeIds: readonly string[],
  additionalGuestCounts: Readonly<Record<string, number>> = {},
): HouseholdSubmissionRequest {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("Household submission request must be an object.");
  }

  const record = input as Record<string, unknown>;
  assertNoUnexpectedFields(record, ["contactEmail", "songRequest", "responses", "plusOnes"]);

  const songRequest = validateSongRequest(record.songRequest);

  const responses = record.responses;
  if (typeof responses !== "object" || responses === null || Array.isArray(responses)) {
    throw new Error("Submission responses must be an object keyed by invitee id.");
  }

  const normalizedResponses: Record<string, AttendanceStatus> = {};
  for (const [inviteeId, statusValue] of Object.entries(responses)) {
    if (!householdInviteeIds.includes(inviteeId)) {
      throw new Error(`Submitted person is not a household invitee: ${inviteeId}`);
    }

    normalizedResponses[inviteeId] = validateAttendanceStatus(statusValue);
  }

  if (
    Object.keys(normalizedResponses).length !== householdInviteeIds.length ||
    !householdInviteeIds.every((inviteeId) => inviteeId in normalizedResponses)
  ) {
    throw new Error("Every invited household member requires a response.");
  }

  const plusOnesValue = record.plusOnes ?? [];
  if (!Array.isArray(plusOnesValue)) {
    throw new Error("Plus-one responses must be a list.");
  }

  const seenPlusOnes = new Set<string>();
  const normalizedPlusOnes = plusOnesValue.map((value) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new Error("Plus-one data must be an object.");
    }

    const plusOneRecord = value as Record<string, unknown>;
    assertNoUnexpectedFields(plusOneRecord, [
      "grantedToInviteeId",
      "guestNumber",
      "guestFirstName",
      "guestLastName",
      "guestName",
      "status",
    ]);

    const grantedToInviteeId = String(plusOneRecord.grantedToInviteeId ?? "");
    if (!householdInviteeIds.includes(grantedToInviteeId)) {
      throw new Error("Plus-one grant must reference a household invitee.");
    }
    const guestNumber = plusOneRecord.guestNumber ?? 1;
    if (
      typeof guestNumber !== "number" ||
      !Number.isInteger(guestNumber) ||
      guestNumber < 1 ||
      guestNumber > (additionalGuestCounts[grantedToInviteeId] ?? 0)
    ) {
      throw new Error("This invitee is not granted this additional guest.");
    }
    const guestKey = `${grantedToInviteeId}:${guestNumber}`;
    if (seenPlusOnes.has(guestKey)) {
      throw new Error("An additional guest response is duplicated.");
    }
    seenPlusOnes.add(guestKey);

    const guestFirstNameValue = plusOneRecord.guestFirstName ?? "";
    const guestLastNameValue = plusOneRecord.guestLastName ?? "";
    if (typeof guestFirstNameValue !== "string" || typeof guestLastNameValue !== "string") {
      throw new Error("Additional guest first and last names must be text or empty.");
    }
    const guestFirstName = guestFirstNameValue.trim();
    const guestLastName = guestLastNameValue.trim();
    if (guestFirstName.length > MAX_NAME_LENGTH || guestLastName.length > MAX_NAME_LENGTH) {
      throw new Error(`Additional guest names must be ${MAX_NAME_LENGTH} characters or fewer.`);
    }
    const status = validateAttendanceStatus(plusOneRecord.status);
    if (status === "attending" && (!guestFirstName || !guestLastName)) {
      throw new Error("First and last name are required for an attending additional guest.");
    }

    const legacyGuestName = plusOneRecord.guestName;
    if (legacyGuestName !== undefined && legacyGuestName !== null && typeof legacyGuestName !== "string") {
      throw new Error("Additional guest name must be text or empty.");
    }
    const normalizedLegacyGuestName = typeof legacyGuestName === "string"
      ? legacyGuestName.trim() || null
      : null;
    if (normalizedLegacyGuestName && normalizedLegacyGuestName.length > MAX_NAME_LENGTH) {
      throw new Error(`Additional guest name must be ${MAX_NAME_LENGTH} characters or fewer.`);
    }
    const guestName = guestFirstName && guestLastName
      ? `${guestFirstName} ${guestLastName}`
      : normalizedLegacyGuestName;

    return {
      grantedToInviteeId,
      guestNumber,
      guestFirstName: guestFirstName || null,
      guestLastName: guestLastName || null,
      guestName,
      status,
    };
  });

  return {
    contactEmail: validateContactEmail(record.contactEmail),
    songRequest,
    responses: normalizedResponses,
    plusOnes: normalizedPlusOnes,
  };
}
