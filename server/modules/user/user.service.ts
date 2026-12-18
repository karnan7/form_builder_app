import type { UpdateProfileBody } from "./user.schema.ts";
import type { PublicUser } from "../../types/user.ts";
import * as userRepository from "./user.repository.ts";
import { AppError } from "../../utils/AppError.ts";
import { env } from "../../config/env.ts";

const ACCOUNT_GONE = "Account no longer exists";

const assertSelf = (callerId: string, targetId: string): void => {
  if (callerId !== targetId) {
    throw AppError.forbidden("You can only modify your own account");
  }
};

const assertNotDemo = (email: string, action: string): void => {
  if (env.demoEmail && email.toLowerCase() === env.demoEmail) {
    throw AppError.forbidden(`The demo account cannot be ${action}`);
  }
};

export async function updateProfile(
  callerId: string,
  targetId: string,
  patch: UpdateProfileBody,
): Promise<PublicUser> {
  assertSelf(callerId, targetId);

  const existing = await userRepository.findById(callerId);
  if (!existing) throw AppError.unauthorized(ACCOUNT_GONE);

  assertNotDemo(existing.email, "edited");

  const updated = await userRepository.updateUser(callerId, patch);

  // Deleted in the window between the lookup above and this write.
  if (!updated) throw AppError.unauthorized(ACCOUNT_GONE);

  return updated;
}

/**
 * Deletes the account outright.
 *
 * No soft delete, no grace period, and no separate session revocation: the
 * cascade in db/migrations/ takes the sessions with the row, so every device is
 * signed out as a side effect of the account ceasing to exist. The controller
 * still clears the refresh cookie, so the browser stops presenting a token
 * there is no longer a row to match.
 *
 * Note what this does not ask for: the user's password. The confirm dialog is
 * the only gate, which is the right weight for an account holding the user's
 * own forms, but it does mean a stolen access token is enough to erase one.
 * TODO: re-prompt for the password here if that trade stops looking right.
 */
export async function deleteAccount(
  callerId: string,
  targetId: string,
): Promise<void> {
  assertSelf(callerId, targetId);

  const existing = await userRepository.findById(callerId);
  if (!existing) throw AppError.unauthorized(ACCOUNT_GONE);

  assertNotDemo(existing.email, "deleted");

  const deleted = await userRepository.deleteUser(callerId);
  if (!deleted) throw AppError.unauthorized(ACCOUNT_GONE);
}
