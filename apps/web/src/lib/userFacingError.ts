import type { UserFacingErrorDetails } from '@grandprixpicks/shared/userFacingError';
import {
  errorMessageText,
  userFacingErrorFromMessage,
} from '@grandprixpicks/shared/userFacingError';

/**
 * Maps raw server/Convex errors to short, user-friendly messages.
 * Convex errors often include stack traces and request IDs in the message.
 */
export function toUserFacingErrorDetails(
  error: unknown,
  fallbackMessage: string,
): UserFacingErrorDetails {
  return userFacingErrorFromMessage(errorMessageText(error), fallbackMessage);
}

export function toUserFacingMessage(
  error: unknown,
  fallbackMessage: string,
): string {
  return toUserFacingErrorDetails(error, fallbackMessage).message;
}
