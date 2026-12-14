import assert from 'node:assert/strict';
import test from 'node:test';
import type { User } from 'firebase/auth';
import type { Tables, TablesInsert, TablesUpdate } from '../src/types/database.types';
import {
  createProfileService,
  type EditableUserProfile,
  type UserProfile,
} from '../src/lib/supabase/profile';

type FirebaseIdentity = Pick<User, 'uid' | 'email' | 'displayName' | 'photoURL'>;

class MemoryProfileBackend {
  readonly profiles = new Map<string, UserProfile>();
  readonly inserts: TablesInsert<'profiles'>[] = [];
  readonly updates: { id: string; changes: EditableUserProfile }[] = [];
  failure: Error | null = null;

  async findById(id: string): Promise<UserProfile | null> {
    if (this.failure) throw this.failure;
    return this.profiles.get(id) ?? null;
  }

  async createIfMissing(profile: TablesInsert<'profiles'>): Promise<void> {
    if (this.failure) throw this.failure;
    this.inserts.push(profile);
    if (!this.profiles.has(profile.id)) {
      this.profiles.set(profile.id, makeProfile(profile.id, profile));
    }
  }

  async syncProviderMetadataById(
    id: string,
    metadata: Pick<TablesUpdate<'profiles'>, 'email' | 'avatar_url'>
  ): Promise<UserProfile | null> {
    if (this.failure) throw this.failure;
    const profile = this.profiles.get(id);
    if (!profile) return null;
    const updated = { ...profile, ...metadata };
    this.profiles.set(id, updated);
    return updated;
  }

  async updateById(id: string, changes: EditableUserProfile): Promise<UserProfile | null> {
    if (this.failure) throw this.failure;
    this.updates.push({ id, changes });
    const profile = this.profiles.get(id);
    if (!profile) return null;
    const updated = { ...profile, ...changes };
    this.profiles.set(id, updated);
    return updated;
  }
}

function makeProfile(id: string, values: Partial<TablesInsert<'profiles'>> = {}): UserProfile {
  return {
    id,
    full_name: values.full_name ?? 'THRIFTED User',
    email: values.email ?? null,
    avatar_url: values.avatar_url ?? null,
    phone: values.phone ?? null,
    default_location: values.default_location ?? null,
    bio: values.bio ?? null,
    created_at: '2026-12-05T00:00:00.000Z',
    updated_at: '2026-12-05T00:00:00.000Z',
  };
}

function makeService(user: FirebaseIdentity | null, backend = new MemoryProfileBackend()) {
  return {
    service: createProfileService({ getCurrentUser: () => user, backend }),
    backend,
  };
}

test('creates a Firebase profile with provider details and safe name fallback', async () => {
  const { service, backend } = makeService({
    uid: 'firebase-user-a',
    email: 'alex@example.com',
    displayName: ' ',
    photoURL: 'https://images.example.com/avatar.webp',
  });

  const profile = await service.synchronize();
  assert.equal(profile.id, 'firebase-user-a');
  assert.equal(profile.full_name, 'alex');
  assert.equal(profile.email, 'alex@example.com');
  assert.equal(profile.avatar_url, 'https://images.example.com/avatar.webp');
  assert.equal(backend.inserts.length, 1);
});

test('uses a stable fallback when Firebase has no usable name or email', async () => {
  const { service } = makeService({
    uid: 'firebase-user-b',
    email: null,
    displayName: null,
    photoURL: null,
  });

  const profile = await service.synchronize();
  assert.equal(profile.full_name, 'THRIFTED User');
  assert.equal(profile.email, null);
  assert.equal(profile.avatar_url, null);
});

test('retrieves an existing profile without replacing user-edited fields', async () => {
  const backend = new MemoryProfileBackend();
  backend.profiles.set('firebase-user-a', makeProfile('firebase-user-a', {
    full_name: 'Chosen Name',
    phone: '0245550001',
    default_location: 'Kumasi',
  }));
  const { service } = makeService({
    uid: 'firebase-user-a',
    email: 'new@example.com',
    displayName: 'Provider Name',
    photoURL: 'https://images.example.com/new.webp',
  }, backend);

  const profile = await service.synchronize();
  assert.equal(profile.full_name, 'Chosen Name');
  assert.equal(profile.phone, '0245550001');
  assert.equal(profile.default_location, 'Kumasi');
  assert.equal(profile.email, 'new@example.com');
  assert.equal(profile.avatar_url, 'https://images.example.com/new.webp');
  assert.equal(backend.inserts.length, 0);
});

test('repeated synchronization is idempotent and keeps later profile edits', async () => {
  const { service, backend } = makeService({
    uid: 'firebase-user-a',
    email: 'a@example.com',
    displayName: 'Initial Name',
    photoURL: null,
  });

  await service.synchronize();
  await backend.updateById('firebase-user-a', { full_name: 'Edited Name' });
  const nextLogin = await service.synchronize();

  assert.equal(backend.inserts.length, 1);
  assert.equal(nextLogin.full_name, 'Edited Name');
});

test('updates only the current Firebase user and whitelisted profile fields', async () => {
  const backend = new MemoryProfileBackend();
  backend.profiles.set('firebase-user-a', makeProfile('firebase-user-a'));
  const { service } = makeService({
    uid: 'firebase-user-a',
    email: null,
    displayName: null,
    photoURL: null,
  }, backend);
  const hostileUpdates = {
    full_name: 'Updated Name',
    id: 'firebase-user-b',
  } as TablesUpdate<'profiles'>;

  const profile = await service.update(hostileUpdates);
  assert.equal(profile.id, 'firebase-user-a');
  assert.equal(backend.updates[0]?.id, 'firebase-user-a');
  assert.deepEqual(backend.updates[0]?.changes, { full_name: 'Updated Name' });
});

test('persists a personal bio on the current Firebase profile', async () => {
  const backend = new MemoryProfileBackend();
  backend.profiles.set('firebase-user-a', makeProfile('firebase-user-a'));
  const { service } = makeService({
    uid: 'firebase-user-a',
    email: null,
    displayName: null,
    photoURL: null,
  }, backend);

  const profile = await service.update({ bio: 'A personal profile bio.' });

  assert.equal(profile.bio, 'A personal profile bio.');
  assert.deepEqual(backend.updates[0]?.changes, { bio: 'A personal profile bio.' });
});

test('rejects unauthenticated profile access without calling the backend', async () => {
  const { service, backend } = makeService(null);

  await assert.rejects(service.synchronize(), /Sign in to access your profile/);
  await assert.rejects(service.update({ full_name: 'Updated Name' }), /Sign in to access your profile/);
  assert.equal(backend.inserts.length, 0);
  assert.equal(backend.updates.length, 0);
});

test('surfaces profile backend failures', async () => {
  const backend = new MemoryProfileBackend();
  backend.failure = new Error('database unavailable');
  const { service } = makeService({
    uid: 'firebase-user-a',
    email: null,
    displayName: null,
    photoURL: null,
  }, backend);

  await assert.rejects(service.synchronize(), /database unavailable/);
});
