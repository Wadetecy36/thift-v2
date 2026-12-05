export function withAuthenticatedRole(
  existingClaims: Record<string, unknown> | null | undefined = null
): Record<string, unknown> {
  return {
    ...(existingClaims ?? {}),
    role: 'authenticated',
  };
}
