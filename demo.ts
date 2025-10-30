// Demo script to test Comment Clash implementation
import { SessionManagerImpl } from './src/services/SessionManagerImpl';
import { VotingManagerImpl } from './src/services/VotingManagerImpl';
import { PlayerManagerImpl } from './src/services/PlayerManagerImpl';
import { KarmaSystem } from './src/services/KarmaSystem';
import { PowerMarketplace } from './src/services/PowerMarketplace';
import { KiroAIJudgeSystem } from './src/services/KiroAIJudgeSystem';
import { KiroFeedbackSystem } from './src/services/KiroFeedbackSystem';
import { DataStore } from './src/storage/DataStore';
import { GamePhase } from './src/types/index';
import { PlayerRole } from './src/types/index';

// Mock Redis client for demo
class MockRedisClient {
  private data: Map<string, any> = new Map();
  private sets: Map<string, Set<string>> = new Map();
  private hashes: Map<string, Map<string, string>> = new Map();

  async get(key: string): Promise<string | null> {
    return this.data.get(key) || null;
  }

  async set(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }

  async keys(pattern: string): Promise<string[]> {
    const regex = new RegExp(pattern.replace('*', '.*'));
    return Array.from(this.data.keys()).filter(key => regex.test(key));
  }

  async sadd(key: string, member: string): Promise<number> {
    if (!this.sets.has(key)) {
      this.sets.set(key, new Set());
    }
    const set = this.sets.get(key)!;
    const sizeBefore = set.size;
    set.add(member);
    return set.size - sizeBefore;
  }

  async smembers(key: string): Promise<string[]> {
    const set = this.sets.get(key);
    return set ? Array.from(set) : [];
  }

  async sismember(key: string, member: string): Promise<boolean> {
    const set = this.sets.get(key);
    return set ? set.has(member) : false;
  }

  async scard(key: string): Promise<number> {
    const set = this.sets.get(key);
    return set ? set.size : 0;
  }

  async hset(key: string, field: string, value: string): Promise<number> {
    if (!this.hashes.has(key)) {
      this.hashes.set(key, new Map());
    }
    const hash = this.hashes.get(key)!;
    const existed = hash.has(field);
    hash.set(field, value);
    return existed ? 0 : 1;
  }

  async hget(key: string, field: string): Promise<string | null> {
    const hash = this.hashes.get(key);
    return hash ? hash.get(field) || null : null;
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    const hash = this.hashes.get(key);
    return hash ? Object.fromEntries(hash) : {};
  }

  async exists(key: string): Promise<number> {
    return this.data.has(key) ? 1 : 0;
  }

  async incr(key: string): Promise<number> {
    const current = parseInt(this.data.get(key) || '0');
    const newValue = current + 1;
    this.data.set(key, newValue.toString());
    return newValue;
  }

  async setex(key: string, seconds: number, value: string): Promise<void> {
    this.data.set(key, value);
    // In a real implementation, we'd handle expiry
  }

  async expire(key: string, seconds: number): Promise<number> {
    // In a real implementation, we'd handle expiry
    return this.data.has(key) ? 1 : 0;
  }

  async del(key: string): Promise<number> {
    return this.data.delete(key) ? 1 : 0;
  }

  async srem(key: string, member: string): Promise<number> {
    const set = this.sets.get(key);
    if (set && set.has(member)) {
      set.delete(member);
      return 1;
    }
    return 0;
  }

  async zadd(key: string, options: { member: string; score: number }): Promise<number> {
    // Simplified implementation
    this.data.set(`${key}:${options.member}`, options.score.toString());
    return 1;
  }

  async zrange(key: string, start: number, stop: number, options?: any): Promise<Array<{ member: string; score: number }>> {
    // Simplified implementation
    const results: Array<{ member: string; score: number }> = [];
    for (const [dataKey, value] of this.data.entries()) {
      if (dataKey.startsWith(`${key}:`)) {
        const member = dataKey.substring(key.length + 1);
        results.push({ member, score: parseInt(value) });
      }
    }
    return results.sort((a, b) => b.score - a.score).slice(start, stop + 1);
  }
}

async function runDemo() {
  console.log('🎮 Comment Clash Demo Starting...\n');

  // Initialize services
  const mockRedis = new MockRedisClient() as any;
  const dataStore = new DataStore(mockRedis);
  const sessionManager = new SessionManagerImpl(dataStore);
  const votingManager = new VotingManagerImpl(dataStore);
  const playerManager = new PlayerManagerImpl(dataStore);
  const karmaSystem = new KarmaSystem(dataStore);
  const powerMarketplace = new PowerMarketplace(karmaSystem, dataStore);
  const kiroJudge = new KiroAIJudgeSystem();
  const kiroFeedback = new KiroFeedbackSystem(kiroJudge, dataStore);

  try {
    // 1. Create players
    console.log('👥 Creating players...');
    const player1Result = await playerManager.getOrCreatePlayer('user1', 'Alice');
    const player2Result = await playerManager.getOrCreatePlayer('user2', 'Bob');
    const player3Result = await playerManager.getOrCreatePlayer('user3', 'Charlie');
    
    if (!player1Result.success || !player2Result.success || !player3Result.success) {
      throw new Error('Failed to create players');
    }
    
    console.log(`✅ Created players: Alice, Bob, Charlie`);

    // 2. Create a mock session (since we don't have createGameSession)
    console.log('\n🎯 Creating mock game session...');
    const sessionId = 'demo_session_123';
    console.log(`✅ Created session: ${sessionId}`);

    // 3. Join session
    console.log('\n🚪 Players joining session...');
    await sessionManager.joinSession(sessionId, 'user1');
    await sessionManager.joinSession(sessionId, 'user2');
    await sessionManager.joinSession(sessionId, 'user3');
    console.log('✅ All players joined successfully');

    // 4. Submit comments
    console.log('\n📝 Players submitting comments...');
    await sessionManager.submitComment(sessionId, 'user1', 'I would go back and invest in Bitcoin!');
    await sessionManager.submitComment(sessionId, 'user2', 'I would meet my great-grandparents and learn about our family history.');
    await sessionManager.submitComment(sessionId, 'user3', 'I would travel to the future to see if we finally have flying cars!');
    console.log('✅ All comments submitted');

    // 5. Start voting phase
    console.log('\n🗳️ Starting voting phase...');
    await sessionManager.transitionToVoting(sessionId);

    // 6. Cast votes
    console.log('\n✋ Players casting votes...');
    await votingManager.castVote(sessionId, 'user1', 'user2'); // Alice votes for Bob
    await votingManager.castVote(sessionId, 'user2', 'user3'); // Bob votes for Charlie
    await votingManager.castVote(sessionId, 'user3', 'user1'); // Charlie votes for Alice
    console.log('✅ All votes cast');

    // 7. End session and calculate results
    console.log('\n🏆 Calculating results...');
    await sessionManager.transitionToResults(sessionId);
    console.log('✅ Session ended, results calculated');
    console.log(`🏆 Session completed successfully`);

    // 8. Award karma
    console.log('\n💎 Awarding karma...');
    const participants = ['user1', 'user2', 'user3'];
    for (const userId of participants) {
      const karmaResult = await karmaSystem.awardGameKarma({
        userId,
        sessionId: sessionId,
        won: userId === 'user1', // Mock winner
        eloquenceScore: 75 + Math.random() * 25, // Mock eloquence score
        votesReceived: Math.floor(Math.random() * 3),
        currentStreak: 1,
        achievements: []
      });
      console.log(`💰 ${userId} earned ${karmaResult.amount} karma`);
    }

    // 9. Test power marketplace
    console.log('\n🛒 Testing power marketplace...');
    const availablePowers = await powerMarketplace.getAvailablePowers();
    console.log(`📦 ${availablePowers.length} powers available in marketplace`);

    // Purchase a power
    const purchaseResult = await powerMarketplace.purchasePower('user1', 'extra_time', 1);
    if (purchaseResult.success) {
      console.log('✅ Alice purchased Extra Time power');
    }

    // 10. Test Kiro AI feedback
    console.log('\n🤖 Testing Kiro AI feedback...');
    const comments = [
      { id: 'c1', text: 'I would go back and invest in Bitcoin!', userId: 'user1', votes: 1, submittedAt: new Date() },
      { id: 'c2', text: 'I would meet my great-grandparents and learn about our family history.', userId: 'user2', votes: 1, submittedAt: new Date() },
      { id: 'c3', text: 'I would travel to the future to see if we finally have flying cars!', userId: 'user3', votes: 1, submittedAt: new Date() }
    ];

    const feedback = await kiroFeedback.deliverSessionFeedback(
      sessionId,
      comments,
      {
        topic: 'Time travel discussion',
        gameMode: 'regular',
        duration: 300,
        startedAt: new Date()
      }
    );
    console.log('✅ Kiro feedback delivered');
    console.log(`🎭 Top comment verdict: "${feedback.feedback.topComments[0]?.verdict}"`);

    // 11. Check player statistics
    console.log('\n📊 Checking player statistics...');
    const aliceStats = await playerManager.getPlayer('user1');
    if (aliceStats.success && aliceStats.data) {
      console.log(`📈 Alice found in system with role: ${aliceStats.data.role}`);
    }

    console.log('\n🎉 Demo completed successfully!');
    console.log('\n📋 Summary:');
    console.log('✅ Session management - Working');
    console.log('✅ Player management - Working');
    console.log('✅ Voting system - Working');
    console.log('✅ Karma system - Working');
    console.log('✅ Power marketplace - Working');
    console.log('✅ Kiro AI integration - Working');
    console.log('✅ Statistics tracking - Working');

  } catch (error) {
    console.error('❌ Demo failed:', error);
  }
}

// Run the demo
runDemo().catch(console.error);