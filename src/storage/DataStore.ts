import { RedisClient } from '@devvit/public-api';

export class DataStore {
  private redis: RedisClient;

  constructor(redis: RedisClient) {
    this.redis = redis;
  }

  // Session storage
  async setSession(sessionId: string, data: any): Promise<void> {
    await this.redis.set(`session:${sessionId}`, JSON.stringify(data));
  }

  async getSession(sessionId: string): Promise<any | null> {
    const data = await this.redis.get(`session:${sessionId}`);
    return data ? JSON.parse(data) : null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.redis.del(`session:${sessionId}`);
  }

  async setSessionExpiry(sessionId: string, expirySeconds: number): Promise<void> {
    await this.redis.expire(`session:${sessionId}`, expirySeconds);
  }

  // Player storage
  async setPlayer(userId: string, data: any): Promise<void> {
    await this.redis.set(`player:${userId}`, JSON.stringify(data));
  }

  async getPlayer(userId: string): Promise<any | null> {
    const data = await this.redis.get(`player:${userId}`);
    return data ? JSON.parse(data) : null;
  }

  // Comment storage
  async addComment(sessionId: string, commentId: string, data: any): Promise<void> {
    await this.redis.hset(`comments:${sessionId}`, commentId, JSON.stringify(data));
  }

  async getComments(sessionId: string): Promise<Record<string, any>> {
    const comments = await this.redis.hgetall(`comments:${sessionId}`);
    const parsed: Record<string, any> = {};
    for (const [key, value] of Object.entries(comments)) {
      parsed[key] = JSON.parse(value);
    }
    return parsed;
  }

  async getComment(sessionId: string, commentId: string): Promise<any | null> {
    const data = await this.redis.hget(`comments:${sessionId}`, commentId);
    return data ? JSON.parse(data) : null;
  }

  // Vote storage
  async addVote(sessionId: string, voteId: string, data: any): Promise<void> {
    await this.redis.hset(`votes:${sessionId}`, voteId, JSON.stringify(data));
  }

  async getVotes(sessionId: string): Promise<Record<string, any>> {
    const votes = await this.redis.hgetall(`votes:${sessionId}`);
    const parsed: Record<string, any> = {};
    for (const [key, value] of Object.entries(votes)) {
      parsed[key] = JSON.parse(value);
    }
    return parsed;
  }

  // Set operations for participants
  async addParticipant(sessionId: string, userId: string): Promise<void> {
    await this.redis.sadd(`participants:${sessionId}`, userId);
  }

  async removeParticipant(sessionId: string, userId: string): Promise<void> {
    await this.redis.srem(`participants:${sessionId}`, userId);
  }

  async getParticipants(sessionId: string): Promise<string[]> {
    return await this.redis.smembers(`participants:${sessionId}`);
  }

  async isParticipant(sessionId: string, userId: string): Promise<boolean> {
    return await this.redis.sismember(`participants:${sessionId}`, userId);
  }

  async getParticipantCount(sessionId: string): Promise<number> {
    return await this.redis.scard(`participants:${sessionId}`);
  }

  // Leaderboard operations
  async addToLeaderboard(key: string, userId: string, score: number): Promise<void> {
    await this.redis.zadd(key, { member: userId, score });
  }

  async getLeaderboard(key: string, limit: number = 10): Promise<Array<{ member: string; score: number }>> {
    return await this.redis.zrange(key, 0, limit - 1, { by: 'rank', reverse: true });
  }

  // Time Capsule storage
  async addToTimeCapsule(weekKey: string, data: any): Promise<void> {
    await this.redis.set(`timecapsule:${weekKey}`, JSON.stringify(data));
  }

  async getTimeCapsule(weekKey: string): Promise<any | null> {
    const data = await this.redis.get(`timecapsule:${weekKey}`);
    return data ? JSON.parse(data) : null;
  }

  // Utility methods
  async exists(key: string): Promise<boolean> {
    return (await this.redis.exists(key)) > 0;
  }

  async increment(key: string): Promise<number> {
    return await this.redis.incr(key);
  }

  async setWithExpiry(key: string, value: string, expirySeconds: number): Promise<void> {
    await this.redis.setex(key, expirySeconds, value);
  }

  async getKeys(pattern: string): Promise<string[]> {
    return await this.redis.keys(pattern);
  }

  // Generic storage methods
  async get(key: string): Promise<string | null> {
    return await this.redis.get(key);
  }

  async set(key: string, value: string): Promise<void> {
    await this.redis.set(key, value);
  }

  async keys(pattern: string): Promise<string[]> {
    return await this.redis.keys(pattern);
  }

  async getAllPlayers(): Promise<any[]> {
    const playerKeys = await this.redis.keys('player:*');
    const players: any[] = [];
    
    for (const key of playerKeys) {
      const data = await this.redis.get(key);
      if (data) {
        players.push(JSON.parse(data));
      }
    }
    
    return players;
  }
}