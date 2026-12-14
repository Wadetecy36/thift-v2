import type { User } from 'firebase/auth';
import type { Tables, TablesInsert, TablesUpdate } from '../../types/database.types';
import { getFirebaseAuth } from '../firebase/client';
import { getSupabaseClient } from './client';

export type UserProfile = Tables<'profiles'>;
export type EditableUserProfile = Pick<
  TablesUpdate<'profiles'>,
  'full_name' | 'phone' | 'default_location' | 'bio'
>;

type FirebaseProfileIdentity = Pick<User, 'uid' | 'email' | 'displayName' | 'photoURL'>;

interface ProfileBackend {
  findById(id: string): Promise<UserProfile | null>;
  createIfMissing(profile: TablesInsert<'profiles'>): Promise<void>;
  syncProviderMetadataById(
    id: string,
    metadata: Pick<TablesUpdate<'profiles'>, 'email' | 'avatar_url'>
  ): Promise<UserProfile | null>;
  updateById(id: string, updates: EditableUserProfile): Promise<UserProfile | null>;
}

interface ProfileServiceDependencies {
  getCurrentUser(): FirebaseProfileIdentity | null;
  backend: ProfileBackend;
}

function getInitialName(user: FirebaseProfileIdentity): string {
  const displayName = user.displayName?.trim();
  if (displayName && displayName.length >= 2) return displayName.slice(0, 120);

  const emailName = user.email?.split('@', 1)[0]?.trim();
  if (emailName && emailName.length >= 2) return emailName.slice(0, 120);
  return 'THRIFTED User';
}

export function createProfileService(dependencies: ProfileServiceDependencies) {
  function requireCurrentUser(): FirebaseProfileIdentity {
    const user = dependencies.getCurrentUser();
    if (!user) throw new Error('Sign in to access your profile.');
    return user;
  }

  return {
    async synchronize(): Promise<UserProfile> {
      const user = requireCurrentUser();
      const existing = await dependencies.backend.findById(user.uid);
      const metadata = {
        email: user.email,
        avatar_url: user.photoURL?.startsWith('https://') ? user.photoURL : null,
      };
      if (existing) {
        if (existing.email === metadata.email && existing.avatar_url === metadata.avatar_url) {
          return existing;
        }
        const updated = await dependencies.backend.syncProviderMetadataById(user.uid, metadata);
        if (updated) return updated;
        const latest = await dependencies.backend.findById(user.uid);
        if (!latest) throw new Error('The profile could not be loaded after synchronization.');
        return latest;
      }

      await dependencies.backend.createIfMissing({
        id: user.uid,
        full_name: getInitialName(user),
        ...metadata,
      });

      const profile = await dependencies.backend.findById(user.uid);
      if (!profile) throw new Error('The profile could not be loaded after synchronization.');
      return profile;
    },

    async update(updates: EditableUserProfile): Promise<UserProfile> {
      const user = requireCurrentUser();
      const safeUpdates: EditableUserProfile = {};
      if (updates.full_name !== undefined) safeUpdates.full_name = updates.full_name;
      if (updates.phone !== undefined) safeUpdates.phone = updates.phone;
      if (updates.default_location !== undefined) {
        safeUpdates.default_location = updates.default_location;
      }
      if (updates.bio !== undefined) safeUpdates.bio = updates.bio;

      const profile = await dependencies.backend.updateById(user.uid, safeUpdates);
      if (!profile) throw new Error('Your profile was not found or could not be updated.');
      return profile;
    },
  };
}

const profileService = createProfileService({
  getCurrentUser: () => getFirebaseAuth().currentUser,
  backend: {
    async findById(id) {
      const { data, error } = await getSupabaseClient()
        .from('profiles')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async createIfMissing(profile) {
      const { error } = await getSupabaseClient()
        .from('profiles')
        .upsert(profile, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw error;
    },
    async syncProviderMetadataById(id, metadata) {
      const { data, error } = await getSupabaseClient()
        .from('profiles')
        .update(metadata)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async updateById(id, updates) {
      const { data, error } = await getSupabaseClient()
        .from('profiles')
        .update(updates)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  },
});

export const synchronizeCurrentProfile = () => profileService.synchronize();
export const updateCurrentProfile = (updates: EditableUserProfile) => profileService.update(updates);
