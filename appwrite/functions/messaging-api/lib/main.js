import { Account, Client, Query, Storage, TablesDB } from 'node-appwrite';
import { isNotFoundError } from './domain.js';
import { createMessagingApiHandler } from './handler.js';
import { createSupabaseListingVerifier } from './listingVerifier.js';
import { createMessagingService, } from './service.js';
function requireEnv(name, fallbackName) {
    const value = (process.env[name] ?? (fallbackName ? process.env[fallbackName] : undefined))?.trim();
    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }
    return value;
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
    const conversationsTableId = process.env.APPWRITE_CONVERSATIONS_TABLE_ID?.trim() || 'conversations';
    const messagesTableId = process.env.APPWRITE_MESSAGES_TABLE_ID?.trim() || 'messages';
    const rateLimitsTableId = process.env.APPWRITE_RATE_LIMITS_TABLE_ID?.trim() || 'rate_limits';
    const bucketId = process.env.APPWRITE_ATTACHMENTS_BUCKET_ID?.trim() || 'chat-attachments';
    const supabaseUrl = requireEnv('SUPABASE_URL');
    const supabasePublishableKey = requireEnv('SUPABASE_PUBLISHABLE_KEY');
    const adminClient = new Client()
        .setEndpoint(endpoint)
        .setProject(projectId)
        .setKey(apiKey);
    const tablesDB = new TablesDB(adminClient);
    const storageApi = new Storage(adminClient);
    const store = {
        async createTransaction(ttlSeconds) {
            const tx = await tablesDB.createTransaction({ ttl: ttlSeconds });
            return { id: tx.$id, createdAt: tx.$createdAt };
        },
        async commitTransaction(transactionId) {
            await tablesDB.updateTransaction({ transactionId, commit: true });
        },
        async rollbackTransaction(transactionId) {
            await tablesDB.updateTransaction({ transactionId, rollback: true });
        },
        async getConversation(conversationId, transactionId) {
            try {
                return await tablesDB.getRow({
                    databaseId,
                    tableId: conversationsTableId,
                    rowId: conversationId,
                    transactionId,
                });
            }
            catch (err) {
                if (isNotFoundError(err))
                    return null;
                throw err;
            }
        },
        async createConversation(rowId, data, permissions) {
            return await tablesDB.createRow({
                databaseId,
                tableId: conversationsTableId,
                rowId,
                data,
                permissions,
            });
        },
        async updateConversation(rowId, data, transactionId) {
            return await tablesDB.updateRow({
                databaseId,
                tableId: conversationsTableId,
                rowId,
                data,
                transactionId: transactionId ?? null,
            });
        },
        async incrementUnread(conversationId, column, amount, transactionId) {
            return await tablesDB.incrementRowColumn({
                databaseId,
                tableId: conversationsTableId,
                rowId: conversationId,
                column,
                value: amount,
                transactionId: transactionId ?? null,
            });
        },
        async decrementUnread(conversationId, column, amount, transactionId) {
            return await tablesDB.decrementRowColumn({
                databaseId,
                tableId: conversationsTableId,
                rowId: conversationId,
                column,
                value: amount,
                min: 0,
                transactionId: transactionId ?? null,
            });
        },
        async getMessage(messageId, transactionId) {
            try {
                return await tablesDB.getRow({
                    databaseId,
                    tableId: messagesTableId,
                    rowId: messageId,
                    transactionId,
                });
            }
            catch (err) {
                if (isNotFoundError(err))
                    return null;
                throw err;
            }
        },
        async findMessageByAttachment(attachmentFileId) {
            const result = await tablesDB.listRows({
                databaseId,
                tableId: messagesTableId,
                queries: [Query.equal('attachmentFileId', attachmentFileId), Query.limit(1)],
                total: false,
            });
            return result.rows[0] ?? null;
        },
        async createMessage(rowId, data, permissions, transactionId) {
            return await tablesDB.createRow({
                databaseId,
                tableId: messagesTableId,
                rowId,
                data,
                permissions,
                transactionId: transactionId ?? null,
            });
        },
        async listUnreadMessagesForRecipient({ conversationId, recipientAppwriteId, readUpToCreatedAt, limit, transactionId, }) {
            const result = await tablesDB.listRows({
                databaseId,
                tableId: messagesTableId,
                queries: [
                    Query.equal('conversationId', conversationId),
                    Query.equal('recipientAppwriteId', recipientAppwriteId),
                    Query.notEqual('deliveryState', 'read'),
                    Query.lessThanEqual('$createdAt', readUpToCreatedAt),
                    Query.orderAsc('$createdAt'),
                    Query.limit(limit),
                ],
                transactionId,
                total: false,
            });
            return result.rows;
        },
        async updateMessage(rowId, data, transactionId) {
            return await tablesDB.updateRow({
                databaseId,
                tableId: messagesTableId,
                rowId,
                data,
                transactionId: transactionId ?? null,
            });
        },
        async getRateLimit(rowId) {
            return await tablesDB.getRow({
                databaseId,
                tableId: rateLimitsTableId,
                rowId,
            });
        },
        async createRateLimit(rowId, data) {
            return await tablesDB.createRow({
                databaseId,
                tableId: rateLimitsTableId,
                rowId,
                data,
                permissions: [],
            });
        },
        async incrementRateLimit(rowId) {
            return await tablesDB.incrementRowColumn({
                databaseId,
                tableId: rateLimitsTableId,
                rowId,
                column: 'requestCount',
                value: 1,
            });
        },
        async resetRateLimit(rowId, data) {
            return await tablesDB.updateRow({
                databaseId,
                tableId: rateLimitsTableId,
                rowId,
                data,
                permissions: [],
            });
        },
    };
    const storage = {
        async getFile(fileId) {
            try {
                const file = await storageApi.getFile({ bucketId, fileId });
                return {
                    $id: file.$id,
                    $permissions: file.$permissions,
                    mimeType: file.mimeType,
                    sizeOriginal: file.sizeOriginal,
                };
            }
            catch (err) {
                if (isNotFoundError(err))
                    return null;
                throw err;
            }
        },
        async downloadFileBytes(fileId) {
            const buffer = await storageApi.getFileDownload({ bucketId, fileId });
            return new Uint8Array(buffer);
        },
        async updateFilePermissions(fileId, permissions) {
            await storageApi.updateFile({ bucketId, fileId, permissions });
        },
        async deleteFile(fileId) {
            await storageApi.deleteFile({ bucketId, fileId });
        },
    };
    const verifyListing = createSupabaseListingVerifier({
        supabaseUrl,
        supabasePublishableKey,
    });
    const service = createMessagingService({
        store,
        storage,
        verifyListing,
        sendRateLimitMax: parseOptionalInt(process.env.SEND_RATE_LIMIT_MAX, 20),
        sendRateLimitWindowSeconds: parseOptionalInt(process.env.SEND_RATE_LIMIT_WINDOW_SECONDS, 60),
    });
    return createMessagingApiHandler({
        service,
        // Authenticate caller using a fresh JWT-bound client (no server API key).
        async verifyAppwriteJwt(jwt) {
            const userClient = new Client()
                .setEndpoint(endpoint)
                .setProject(projectId)
                .setJWT(jwt);
            const account = await new Account(userClient).get();
            return {
                $id: account.$id,
                prefs: account.prefs,
            };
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
