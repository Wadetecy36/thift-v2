import { Client, TablesDB, Users } from 'node-appwrite';
import { createGoogleJwksProvider } from './crypto.js';
import { createAuthBridgeHandler } from './handler.js';
function requireEnv(name, fallbackName) {
    const value = (process.env[name] ?? (fallbackName ? process.env[fallbackName] : undefined))?.trim();
    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value;
}
function parseAllowedOrigins(raw) {
    if (!raw)
        return [];
    return raw
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0 && origin !== '*');
}
function parseOptionalInt(raw, fallback) {
    if (!raw)
        return fallback;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
function buildHandler() {
    const endpoint = requireEnv('APPWRITE_FUNCTION_API_ENDPOINT', 'APPWRITE_ENDPOINT');
    const projectId = requireEnv('APPWRITE_FUNCTION_PROJECT_ID', 'APPWRITE_PROJECT_ID');
    const apiKey = requireEnv('APPWRITE_API_KEY');
    const databaseId = process.env.APPWRITE_DATABASE_ID?.trim() || 'thrifted_messaging';
    const rateLimitsTableId = process.env.APPWRITE_RATE_LIMITS_TABLE_ID?.trim() || 'rate_limits';
    const firebaseProjectId = requireEnv('FIREBASE_PROJECT_ID');
    const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
    const client = new Client()
        .setEndpoint(endpoint)
        .setProject(projectId)
        .setKey(apiKey);
    const usersApi = new Users(client);
    const tablesDB = new TablesDB(client);
    const rateLimitStore = {
        async getRow(rowId) {
            return await tablesDB.getRow({
                databaseId,
                tableId: rateLimitsTableId,
                rowId,
            });
        },
        async createRow(rowId, data) {
            return await tablesDB.createRow({
                databaseId,
                tableId: rateLimitsTableId,
                rowId,
                data,
                permissions: [],
            });
        },
        async incrementRequestCount(rowId) {
            return await tablesDB.incrementRowColumn({
                databaseId,
                tableId: rateLimitsTableId,
                rowId,
                column: 'requestCount',
                value: 1,
            });
        },
        async resetWindow(rowId, data) {
            return await tablesDB.updateRow({
                databaseId,
                tableId: rateLimitsTableId,
                rowId,
                data,
                permissions: [],
            });
        },
    };
    return createAuthBridgeHandler({
        firebaseProjectId,
        allowedOrigins,
        jwksProvider: createGoogleJwksProvider(),
        requireEmailVerified: process.env.REQUIRE_EMAIL_VERIFIED === 'true',
        tokenTtlSeconds: parseOptionalInt(process.env.TOKEN_TTL_SECONDS, 300),
        ipRateLimitMax: parseOptionalInt(process.env.IP_RATE_LIMIT_MAX, 20),
        ipRateLimitWindowSeconds: parseOptionalInt(process.env.IP_RATE_LIMIT_WINDOW_SECONDS, 60),
        uidRateLimitMax: parseOptionalInt(process.env.UID_RATE_LIMIT_MAX, 10),
        uidRateLimitWindowSeconds: parseOptionalInt(process.env.UID_RATE_LIMIT_WINDOW_SECONDS, 3600),
        rateLimitStore,
        users: {
            async getUser(userId) {
                try {
                    const user = await usersApi.get({ userId });
                    return {
                        $id: user.$id,
                        name: user.name,
                        prefs: user.prefs,
                    };
                }
                catch (err) {
                    if (err?.code === 404)
                        return null;
                    throw err;
                }
            },
            async createShadowUser(userId, name) {
                const user = await usersApi.create({ userId, name });
                return {
                    $id: user.$id,
                    name: user.name,
                    prefs: user.prefs,
                };
            },
            async updatePrefs(userId, prefs) {
                await usersApi.updatePrefs({ userId, prefs });
            },
            async createToken(userId, length, expireSeconds) {
                const token = await usersApi.createToken({
                    userId,
                    length,
                    expire: expireSeconds,
                });
                return {
                    $id: token.$id,
                    secret: token.secret,
                    userId: token.userId,
                };
            },
        },
    });
}
let cachedHandler = null;
export default async function main(context) {
    if (!cachedHandler) {
        cachedHandler = buildHandler();
    }
    return cachedHandler(context);
}
