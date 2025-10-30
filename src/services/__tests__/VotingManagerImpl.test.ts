import { VotingManagerImpl } from '../VotingManagerImpl.js';
import { DataStore } from '../../storage/DataStore.js';
import { SessionStateModel, CommentSubmissionModel } from '../../models/SessionModels.js';
import { GamePhase } from '../../types/index.js';

// Mock DataStore (extended from previous tests)
class MockDataStore extends DataStore {
  private sessions: Map<string, any> = new Map();
  private comments: Map<string, Map<string, any>> = new Map();
  private votes: Map<string, Map<string, any>> = new Map();
  private participants: Map<string, Set<string>> = new Map();
  private counters: Map<string, number> = new Map();
  private keyValueStore: Map<string, string> = new Map();
  private expiringKeys: Map<string, number> = new Map();

  constructor() {
    super(null as any);
  }

  async setSession(sessionId: string, data: any): Promise<void> {
    this.sessions.set(sessionId, data);
  }

  async getSession(sessionId: string): Promise<any | null> {
    return this.sessions.get(sessionId) || null;
  }

  async addComment(sessionId: string, commentId: string, data: any): Promise<void> {
    if (!this.comments.has(sessionId)) {
      this.comments.set(sessionId, new Map());
    }
    this.comments.get(sessionId)!.set(commentId, data);
  }

  async getComments(sessionId: string): Promise<Record<string, any>> {
    const sessionComments = this.comments.get(sessionId) || new Map();
    const result: Record<string, any> = {};
    sessionComments.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }

  async getComment(sessionId: string, commentId: string): Promise<any | null> {
    return this.comments.get(sessionId)?.get(commentId) || null;
  }

  async addVote(sessionId: string, voteId: string, data: any): Promise<void> {
    if (!this.votes.has(sessionId)) {
      this.votes.set(sessionId, new Map());
    }
    this.votes.get(sessionId)!.set(voteId, data);
  }

  async getVotes(sessionId: string): Promise<Record<string, any>> {
    const sessionVotes = this.votes.get(sessionId) || new Map();
    const result: Record<string, any> = {};
    sessionVotes.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }

  async get(key: string): Promise<string | null> {
    return this.keyValueStore.get(key) || null;
  }

  async increment(key: string): Promise<number> {
    const current = this.counters.get(key) || 0;
    const newValue = current + 1;
    this.counters.set(key, newValue);
    return newValue;
  }

  async setWithExpiry(key: string, value: string, expirySeconds: number): Promise<void> {
    this.keyValueStore.set(key, value);
    this.expiringKeys.set(key, Date.now() + expirySeconds * 1000);
  }

  async exists(key: string): Promise<boolean> {
    if (this.expiringKeys.has(key)) {
      const expiry = this.expiringKeys.get(key)!;
      if (Date.now() > expiry) {
        this.keyValueStore.delete(key);
        this.expiringKeys.delete(key);
        return false;
      }
    }
    return this.keyValueStore.has(key);
  }
}

describe('VotingManagerImpl', () => {
  let votingManager: VotingManagerImpl;
  let dataStore: MockDataStore;
  let testSession: SessionStateModel;
  let testComments: CommentSubmissionModel[];

  beforeEach(async () => {
    dataStore = new MockDataStore();
    votingManager = new VotingManagerImpl(dataStore);
    
    // Create test session in voting phase
    testSession = new SessionStateModel({
      id: 'test_session_123',
      subredditId: 'test_subreddit',
      phase: GamePhase.VOTING
    });
    
    testSession.addParticipant('user_123');
    testSession.addParticipant('user_456');
    testSession.addParticipant('user_789');
    
    await dataStore.setSession(testSession.id, testSession.toJSON());

    // Create test comments
    testComments = [
      new CommentSubmissionModel({
        id: 'comment_1',
        sessionId: testSession.id,
        userId: 'user_123',
        content: 'This is the first test comment with enough characters'
      }),
      new CommentSubmissionModel({
        id: 'comment_2',
        sessionId: testSession.id,
        userId: 'user_456',
        content: 'This is the second test comment with different content'
      })
    ];

    // Store test comments
    for (const comment of testComments) {
      await dataStore.addComment(testSession.id, comment.id, comment.toJSON());
    }
  });

  describe('castVote', () => {
    it('should allow valid vote casting', async () => {
      const result = await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      
      expect(result.success).toBe(true);
      expect(result.data?.sessionId).toBe(testSession.id);
      expect(result.data?.voterId).toBe('user_789');
      expect(result.data?.commentId).toBe('comment_1');
      expect(result.data?.isDoubleVote).toBe(false);
    });

    it('should allow double vote casting', async () => {
      const result = await votingManager.castVote(testSession.id, 'user_789', 'comment_1', true);
      
      expect(result.success).toBe(true);
      expect(result.data?.isDoubleVote).toBe(true);
    });

    it('should prevent duplicate votes from same user', async () => {
      // First vote
      await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      
      // Second vote attempt
      const result = await votingManager.castVote(testSession.id, 'user_789', 'comment_2');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('DUPLICATE_VOTE');
    });

    it('should prevent self-voting', async () => {
      const result = await votingManager.castVote(testSession.id, 'user_123', 'comment_1');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('cannot vote for their own comments');
    });

    it('should prevent voting when session is not in voting phase', async () => {
      testSession.phase = GamePhase.RESULTS;
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('VOTING_CLOSED');
    });

    it('should prevent voting from non-participants', async () => {
      const result = await votingManager.castVote(testSession.id, 'non_participant', 'comment_1');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not a participant');
    });

    it('should prevent voting for non-existent comments', async () => {
      const result = await votingManager.castVote(testSession.id, 'user_789', 'non_existent_comment');
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should prevent voting for non-existent session', async () => {
      const result = await votingManager.castVote('non_existent_session', 'user_789', 'comment_1');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });
  });

  describe('getSessionVotes', () => {
    beforeEach(async () => {
      // Add some votes
      await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      await votingManager.castVote(testSession.id, 'user_456', 'comment_1', true); // Double vote
    });

    it('should return all votes for session', async () => {
      const result = await votingManager.getSessionVotes(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.data![0].commentId).toBe('comment_1');
      expect(result.data![1].commentId).toBe('comment_1');
    });

    it('should return votes sorted by time', async () => {
      const result = await votingManager.getSessionVotes(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data![0].votedAt.getTime()).toBeLessThanOrEqual(result.data![1].votedAt.getTime());
    });

    it('should return empty array for session with no votes', async () => {
      const emptySession = new SessionStateModel({
        id: 'empty_session',
        subredditId: 'test_subreddit',
        phase: GamePhase.VOTING
      });
      await dataStore.setSession(emptySession.id, emptySession.toJSON());

      const result = await votingManager.getSessionVotes(emptySession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should return error for non-existent session', async () => {
      const result = await votingManager.getSessionVotes('non_existent');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });
  });

  describe('getCommentVoteCount', () => {
    beforeEach(async () => {
      // Add votes to comment_1
      await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      await votingManager.castVote(testSession.id, 'user_456', 'comment_1', true); // Double vote
    });

    it('should return correct vote count including double votes', async () => {
      const result = await votingManager.getCommentVoteCount('comment_1');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(3); // 1 regular + 2 from double vote
    });

    it('should return 0 for comment with no votes', async () => {
      const result = await votingManager.getCommentVoteCount('comment_2');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(0);
    });
  });

  describe('hasUserVoted', () => {
    it('should return false for user who has not voted', async () => {
      const result = await votingManager.hasUserVoted(testSession.id, 'user_789');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });

    it('should return true for user who has voted', async () => {
      await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      
      const result = await votingManager.hasUserVoted(testSession.id, 'user_789');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(true);
    });
  });

  describe('calculateScores', () => {
    beforeEach(async () => {
      // Add votes: comment_1 gets 3 votes (1 regular + 1 double), comment_2 gets 1 vote
      await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      await votingManager.castVote(testSession.id, 'user_456', 'comment_1', true);
      
      // Need to add another participant and comment for user_789 to vote on comment_2
      testSession.addParticipant('user_999');
      await dataStore.setSession(testSession.id, testSession.toJSON());
      
      const comment3 = new CommentSubmissionModel({
        id: 'comment_3',
        sessionId: testSession.id,
        userId: 'user_999',
        content: 'Third comment for testing vote distribution'
      });
      await dataStore.addComment(testSession.id, comment3.id, comment3.toJSON());
      
      await votingManager.castVote(testSession.id, 'user_123', 'comment_3');
    });

    it('should calculate scores correctly', async () => {
      const result = await votingManager.calculateScores(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(3);
      
      // Find comment_1 score (should be highest due to more votes)
      const comment1Score = result.data!.find(entry => entry.userId === 'user_123');
      const comment3Score = result.data!.find(entry => entry.userId === 'user_999');
      
      expect(comment1Score!.score).toBeGreaterThan(comment3Score!.score);
    });

    it('should include eloquence scores', async () => {
      const result = await votingManager.calculateScores(testSession.id);
      
      expect(result.success).toBe(true);
      result.data!.forEach(entry => {
        expect(entry.eloquenceScore).toBeGreaterThan(0);
        expect(entry.eloquenceScore).toBeLessThanOrEqual(100);
      });
    });

    it('should assign correct rankings', async () => {
      const result = await votingManager.calculateScores(testSession.id);
      
      expect(result.success).toBe(true);
      
      // Verify rankings are assigned correctly (1, 2, 3, etc.)
      const ranks = result.data!.map(entry => entry.rank).sort((a, b) => a - b);
      expect(ranks).toEqual([1, 2, 3]);
    });
  });

  describe('determineWinner', () => {
    beforeEach(async () => {
      // Set up votes so comment_1 is clearly the winner
      await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      await votingManager.castVote(testSession.id, 'user_456', 'comment_1', true);
    });

    it('should determine winner correctly', async () => {
      const result = await votingManager.determineWinner(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data?.userId).toBe('user_123'); // Owner of comment_1
      expect(result.data?.rank).toBe(1);
    });

    it('should handle sessions with no votes', async () => {
      const emptySession = new SessionStateModel({
        id: 'empty_session',
        subredditId: 'test_subreddit',
        phase: GamePhase.VOTING
      });
      await dataStore.setSession(emptySession.id, emptySession.toJSON());

      const result = await votingManager.determineWinner(emptySession.id);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('No winner could be determined');
    });
  });

  describe('getRealTimeVoteCounts', () => {
    beforeEach(async () => {
      await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      await votingManager.castVote(testSession.id, 'user_456', 'comment_1', true);
    });

    it('should return real-time vote counts for all comments', async () => {
      const result = await votingManager.getRealTimeVoteCounts(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('comment_1');
      expect(result.data).toHaveProperty('comment_2');
      expect(result.data!['comment_1']).toBe(3); // 1 regular + 2 from double
      expect(result.data!['comment_2']).toBe(0);
    });

    it('should return error for non-existent session', async () => {
      const result = await votingManager.getRealTimeVoteCounts('non_existent');
      
      expect(result.success).toBe(false);
      expect(result.code).toBe('SESSION_NOT_FOUND');
    });
  });

  describe('canVote', () => {
    it('should return true for eligible voter', async () => {
      const result = await votingManager.canVote(testSession.id, 'user_789', 'comment_1');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(true);
    });

    it('should return false for non-participant', async () => {
      const result = await votingManager.canVote(testSession.id, 'non_participant', 'comment_1');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });

    it('should return false for self-voting attempt', async () => {
      const result = await votingManager.canVote(testSession.id, 'user_123', 'comment_1');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });

    it('should return false for user who already voted', async () => {
      await votingManager.castVote(testSession.id, 'user_789', 'comment_1');
      
      const result = await votingManager.canVote(testSession.id, 'user_789', 'comment_2');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });

    it('should return false for non-existent comment', async () => {
      const result = await votingManager.canVote(testSession.id, 'user_789', 'non_existent');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });

    it('should return false when session is not in voting phase', async () => {
      testSession.phase = GamePhase.RESULTS;
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await votingManager.canVote(testSession.id, 'user_789', 'comment_1');
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(false);
    });
  });

  describe('handleTieBreaker', () => {
    it('should handle single comment (no tie)', async () => {
      const result = await votingManager.handleTieBreaker(testSession.id, [testComments[0]]);
      
      expect(result.success).toBe(true);
      expect(result.data?.id).toBe(testComments[0].id);
    });

    it('should break ties using eloquence score', async () => {
      // Create comments with different eloquence potential
      const shortComment = new CommentSubmissionModel({
        id: 'short_comment',
        sessionId: testSession.id,
        userId: 'user_short',
        content: 'Short comment here'
      });

      const eloquentComment = new CommentSubmissionModel({
        id: 'eloquent_comment',
        sessionId: testSession.id,
        userId: 'user_eloquent',
        content: 'This is a much more eloquent and well-structured comment that demonstrates superior writing ability and thoughtful expression of ideas'
      });

      const result = await votingManager.handleTieBreaker(testSession.id, [shortComment, eloquentComment]);
      
      expect(result.success).toBe(true);
      expect(result.data?.id).toBe(eloquentComment.id);
    });

    it('should break ties using submission time when eloquence is equal', async () => {
      const earlierComment = new CommentSubmissionModel({
        id: 'earlier_comment',
        sessionId: testSession.id,
        userId: 'user_early',
        content: 'This comment was submitted earlier with standard length',
        submittedAt: new Date(Date.now() - 1000)
      });

      const laterComment = new CommentSubmissionModel({
        id: 'later_comment',
        sessionId: testSession.id,
        userId: 'user_late',
        content: 'This comment was submitted later with standard length',
        submittedAt: new Date()
      });

      const result = await votingManager.handleTieBreaker(testSession.id, [laterComment, earlierComment]);
      
      expect(result.success).toBe(true);
      expect(result.data?.id).toBe(earlierComment.id);
    });

    it('should handle empty comment array', async () => {
      const result = await votingManager.handleTieBreaker(testSession.id, []);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('No comments provided');
    });
  });

  describe('voting period management', () => {
    beforeEach(async () => {
      testSession.phase = GamePhase.COMMENTING;
      await dataStore.setSession(testSession.id, testSession.toJSON());
    });

    it('should start voting period successfully', async () => {
      const result = await votingManager.startVotingPeriod(testSession.id, 300);
      
      expect(result.success).toBe(true);
      
      // Verify session phase changed
      const updatedSession = await dataStore.getSession(testSession.id);
      expect(updatedSession.phase).toBe(GamePhase.VOTING);
    });

    it('should close voting period successfully', async () => {
      // First start voting
      await votingManager.startVotingPeriod(testSession.id, 300);
      
      const result = await votingManager.closeVotingPeriod(testSession.id);
      
      expect(result.success).toBe(true);
      
      // Verify session phase changed
      const updatedSession = await dataStore.getSession(testSession.id);
      expect(updatedSession.phase).toBe(GamePhase.RESULTS);
    });

    it('should check voting period activity', async () => {
      // Start voting period
      await votingManager.startVotingPeriod(testSession.id, 300);
      
      const result = await votingManager.isVotingPeriodActive(testSession.id);
      
      expect(result.success).toBe(true);
      expect(result.data).toBe(true);
    });

    it('should prevent starting voting from wrong phase', async () => {
      testSession.phase = GamePhase.RESULTS;
      await dataStore.setSession(testSession.id, testSession.toJSON());

      const result = await votingManager.startVotingPeriod(testSession.id, 300);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('Cannot start voting from phase');
    });
  });
});