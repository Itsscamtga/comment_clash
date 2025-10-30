export class DataStore {
    redis;
    constructor(redis) {
        this.redis = redis;
    }
    // Session storage
    async setSession(sessionId, data) {
        await this.redis.set(`session:${sessionId}`, JSON.stringify(data));
    }
    async getSession(sessionId) {
        const data = await this.redis.get(`session:${sessionId}`);
        return data ? JSON.parse(data) : null;
    }
    async deleteSession(sessionId) {
        await this.redis.del(`session:${sessionId}`);
    }
    async setSessionExpiry(sessionId, expirySeconds) {
        await this.redis.expire(`session:${sessionId}`, expirySeconds);
    }
    // Player storage
    async setPlayer(userId, data) {
        await this.redis.set(`player:${userId}`, JSON.stringify(data));
    }
    async getPlayer(userId) {
        const data = await this.redis.get(`player:${userId}`);
        return data ? JSON.parse(data) : null;
    }
    // Comment storage
    async addComment(sessionId, commentId, data) {
        await this.redis.hset(`comments:${sessionId}`, commentId, JSON.stringify(data));
    }
    async getComments(sessionId) {
        const comments = await this.redis.hgetall(`comments:${sessionId}`);
        const parsed = {};
        for (const [key, value] of Object.entries(comments)) {
            parsed[key] = JSON.parse(value);
        }
        return parsed;
    }
    async getComment(sessionId, commentId) {
        const data = await this.redis.hget(`comments:${sessionId}`, commentId);
        return data ? JSON.parse(data) : null;
    }
    // Vote storage
    async addVote(sessionId, voteId, data) {
        await this.redis.hset(`votes:${sessionId}`, voteId, JSON.stringify(data));
    }
    async getVotes(sessionId) {
        const votes = await this.redis.hgetall(`votes:${sessionId}`);
        const parsed = {};
        for (const [key, value] of Object.entries(votes)) {
            parsed[key] = JSON.parse(value);
        }
        return parsed;
    }
    // Set operations for participants
    async addParticipant(sessionId, userId) {
        await this.redis.sadd(`participants:${sessionId}`, userId);
    }
    async removeParticipant(sessionId, userId) {
        await this.redis.srem(`participants:${sessionId}`, userId);
    }
    async getParticipants(sessionId) {
        return await this.redis.smembers(`participants:${sessionId}`);
    }
    async isParticipant(sessionId, userId) {
        return await this.redis.sismember(`participants:${sessionId}`, userId);
    }
    async getParticipantCount(sessionId) {
        return await this.redis.scard(`participants:${sessionId}`);
    }
    // Leaderboard operations
    async addToLeaderboard(key, userId, score) {
        await this.redis.zadd(key, { member: userId, score });
    }
    async getLeaderboard(key, limit = 10) {
        return await this.redis.zrange(key, 0, limit - 1, { by: 'rank', reverse: true });
    }
    // Time Capsule storage
    async addToTimeCapsule(weekKey, data) {
        await this.redis.set(`timecapsule:${weekKey}`, JSON.stringify(data));
    }
    async getTimeCapsule(weekKey) {
        const data = await this.redis.get(`timecapsule:${weekKey}`);
        return data ? JSON.parse(data) : null;
    }
    // Utility methods
    async exists(key) {
        return (await this.redis.exists(key)) > 0;
    }
    async increment(key) {
        return await this.redis.incr(key);
    }
    async setWithExpiry(key, value, expirySeconds) {
        await this.redis.setex(key, expirySeconds, value);
    }
    async getKeys(pattern) {
        return await this.redis.keys(pattern);
    }
    // Generic storage methods
    async get(key) {
        return await this.redis.get(key);
    }
    async set(key, value) {
        await this.redis.set(key, value);
    }
    async keys(pattern) {
        return await this.redis.keys(pattern);
    }
    async getAllPlayers() {
        const playerKeys = await this.redis.keys('player:*');
        const players = [];
        for (const key of playerKeys) {
            const data = await this.redis.get(key);
            if (data) {
                players.push(JSON.parse(data));
            }
        }
        return players;
    }
}
