import type { AppError } from "../errors/AppError";

type SanitizedError = {
  name: string;
  message: string;
  code?: string;
};

export function sanitizeError(error: unknown): SanitizedError {
  if (typeof error === "object" && error !== null) {
    const candidate = error as Partial<Error & AppError>;

    return {
      name: candidate.name ?? "Error",
      message: candidate.message ?? "Unknown error",
      code: candidate.code
    };
  }

  return {
    name: "Error",
    message: String(error)
  };
}
