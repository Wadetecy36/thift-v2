import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { beforeUserCreated, beforeUserSignedIn } from 'firebase-functions/v2/identity';
import { withAuthenticatedRole } from './customClaims.js';
initializeApp();
export const beforeThriftedUserCreated = beforeUserCreated(() => ({
    customClaims: withAuthenticatedRole(),
}));
export const beforeThriftedUserSignedIn = beforeUserSignedIn(async (event) => {
    if (!event.data?.uid) {
        throw new Error('Firebase authentication event did not include a user UID');
    }
    const user = await getAuth().getUser(event.data.uid);
    const claims = withAuthenticatedRole(user.customClaims);
    await getAuth().setCustomUserClaims(user.uid, claims);
    return { sessionClaims: claims };
});
