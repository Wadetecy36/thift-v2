export function withAuthenticatedRole(existingClaims = null) {
    return {
        ...(existingClaims ?? {}),
        role: 'authenticated',
    };
}
