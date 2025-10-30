import { ScoreCalculationEngine, ScoreCalculationOptions } from '../ScoreCalculationEngine.js';
import { CommentSubmissionModel, VoteRecordModel } from '../../models/SessionModels.js';
import { CommentPower } from '../../types/index.js';

describe('ScoreCalculationEngine', () => {
  let scoreEngine: ScoreCalculationEngine;
  let testComments: CommentSubmissionModel[];
  let testVotes: VoteRecordModel[];

  beforeEach(() => {
    scoreEngine = new ScoreCalculationEngine();
    
    // Create test comments with varying quality
    testComments = [
      new CommentSubmissionModel({
        id: 'comment_1',
        sessionId: 'test_session',
        userId: 'user_1',
        content: 'This is a well-structured comment that demonstrates thoughtful analysis and clear expression of ideas with appropriate length and vocabulary.',
        submittedAt: new Date(Date.now() - 3000)
      }),
      new CommentSubmissionModel({
        id: 'comment_2',
        sessionId: 'test_session',
        userId: 'user_2',
        content: 'Short comment here.',
        submittedAt: new Date(Date.now() - 2000)
      }),
      new CommentSubmissionModel({
        id: 'comment_3',
        sessionId: 'test_session',
        userId: 'user_3',
        content: 'This comment has a power effect and should receive bonus points for the special ability.',
        hasPower: true,
        powerType: CommentPower.DOUBLE_VOTES,
        submittedAt: new Date(Date.now() - 1000)
      })
    ];

    // Create test votes
    testVotes = [
      new VoteRecordModel({
        id: 'vote_1',
        sessionId: 'test_session',
        voterId: 'voter_1',
        commentId: 'comment_1',
        isDoubleVote: false
      }),
      new VoteRecordModel({
        id: 'vote_2',
        sessionId: 'test_session',
        voterId: 'voter_2',
        commentId: 'comment_1',
        isDoubleVote: true
      }),
      new VoteRecordModel({
        id: 'vote_3',
        sessionId: 'test_session',
        voterId: 'voter_3',
        commentId: 'comment_2',
        isDoubleVote: false
      }),
      new VoteRecordModel({
        id: 'vote_4',
        sessionId: 'test_session',
        voterId: 'voter_4',
        commentId: 'comment_3',
        isDoubleVote: false
      }),
      new VoteRecordModel({
        id: 'vote_5',
        sessionId: 'test_session',
        voterId: 'voter_5',
        commentId: 'comment_3',
        isDoubleVote: false
      })
    ];
  });

  describe('calculateSessionScores', () => {
    it('should calculate scores for all comments', async () => {
      const result = await scoreEngine.calculateSessionScores(testComments, testVotes);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(3);
      
      // Verify all users are represented
      const userIds = result.data!.map(entry => entry.userId);
      expect(userIds).toContain('user_1');
      expect(userIds).toContain('user_2');
      expect(userIds).toContain('user_3');
    });

    it('should assign correct rankings', async () => {
      const result = await scoreEngine.calculateSessionScores(testComments, testVotes);
      
      expect(result.success).toBe(true);
      
      // Verify rankings are sequential
      const ranks = result.data!.map(entry => entry.rank).sort((a, b) => a - b);
      expect(ranks).toEqual([1, 2, 3]);
      
      // Verify highest score gets rank 1
      const winner = result.data!.find(entry => entry.rank === 1);
      const allScores = result.data!.map(entry => entry.score);
      expect(winner!.score).toBe(Math.max(...allScores));
    });

    it('should include eloquence scores by default', async () => {
      const result = await scoreEngine.calculateSessionScores(testComments, testVotes);
      
      expect(result.success).toBe(true);
      result.data!.forEach(entry => {
        expect(entry.eloquenceScore).toBeGreaterThan(0);
        expect(entry.eloquenceScore).toBeLessThanOrEqual(100);
      });
    });

    it('should handle empty comment array', async () => {
      const result = await scoreEngine.calculateSessionScores([], testVotes);
      
      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });

    it('should calculate scores with custom options', async () => {
      const options: ScoreCalculationOptions = {
        includeEloquenceBonus: false,
        includeTimingBonus: true,
        includePowerEffects: true
      };

      const result = await scoreEngine.calculateSessionScores(testComments, testVotes, options);
      
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(3);
    });
  });

  describe('calculateDetailedScore', () => {
    it('should calculate detailed score breakdown', async () => {
      const comment = testComments[0]; // comment_1 with 3 total votes (1 regular + 1 double)
      const commentVotes = testVotes.filter(vote => vote.commentId === comment.id);
      
      const options: ScoreCalculationOptions = {
        includeEloquenceBonus: true,
        includeTimingBonus: true,
        includePowerEffects: true
      };

      const result = await scoreEngine.calculateDetailedScore(
        comment, 
        testVotes, 
        options, 
        { voteWeight: 10, eloquenceWeight: 0.5, timingWeight: 0.2, powerWeight: 5 }
      );
      
      expect(result.baseScore).toBe(30); // 3 votes * 10 weight
      expect(result.eloquenceBonus).toBeGreaterThan(0);
      expect(result.timingBonus).toBeGreaterThan(0);
      expect(result.powerBonus).toBe(0); // comment_1 has no power
      expect(result.finalScore).toBeGreaterThan(result.baseScore);
      
      expect(result.breakdown.totalVotes).toBe(3);
      expect(result.breakdown.doubleVotes).toBe(1);
      expect(result.breakdown.eloquenceScore).toBeGreaterThan(0);
    });

    it('should calculate power bonus correctly', async () => {
      const comment = testComments[2]; // comment_3 with power
      const options: ScoreCalculationOptions = {
        includePowerEffects: true
      };

      const result = await scoreEngine.calculateDetailedScore(
        comment, 
        testVotes, 
        options, 
        { voteWeight: 10, eloquenceWeight: 0.5, timingWeight: 0.2, powerWeight: 5 }
      );
      
      expect(result.powerBonus).toBeGreaterThan(0);
      expect(result.breakdown.powerEffects).toContain(CommentPower.DOUBLE_VOTES);
    });

    it('should exclude bonuses when options are disabled', async () => {
      const comment = testComments[0];
      const options: ScoreCalculationOptions = {
        includeEloquenceBonus: false,
        includeTimingBonus: false,
        includePowerEffects: false
      };

      const result = await scoreEngine.calculateDetailedScore(
        comment, 
        testVotes, 
        options, 
        { voteWeight: 10, eloquenceWeight: 0.5, timingWeight: 0.2, powerWeight: 5 }
      );
      
      expect(result.eloquenceBonus).toBe(0);
      expect(result.timingBonus).toBe(0);
      expect(result.powerBonus).toBe(0);
      expect(result.finalScore).toBe(result.baseScore);
    });
  });

  describe('calculateWinnerWithTieBreaking', () => {
    it('should determine winner without ties', async () => {
      const result = scoreEngine.calculateWinnerWithTieBreaking(testComments, testVotes);
      
      expect(result.success).toBe(true);
      expect(result.data?.winner).toBeDefined();
      expect(result.data?.tieBreakingCriteria).toContain('highest_score');
      expect(result.data?.eliminatedComments.length).toBe(2);
    });

    it('should handle ties with eloquence tie-breaking', async () => {
      // Create comments with same vote count but different eloquence
      const tiedComments = [
        new CommentSubmissionModel({
          id: 'tied_1',
          sessionId: 'test_session',
          userId: 'user_tied_1',
          content: 'Short comment.',
          submittedAt: new Date(Date.now() - 2000)
        }),
        new CommentSubmissionModel({
          id: 'tied_2',
          sessionId: 'test_session',
          userId: 'user_tied_2',
          content: 'This is a much more eloquent and well-structured comment that demonstrates superior writing ability.',
          submittedAt: new Date(Date.now() - 1000)
        })
      ];

      const tiedVotes = [
        new VoteRecordModel({
          id: 'tied_vote_1',
          sessionId: 'test_session',
          voterId: 'voter_1',
          commentId: 'tied_1'
        }),
        new VoteRecordModel({
          id: 'tied_vote_2',
          sessionId: 'test_session',
          voterId: 'voter_2',
          commentId: 'tied_2'
        })
      ];

      const result = scoreEngine.calculateWinnerWithTieBreaking(tiedComments, tiedVotes);
      
      expect(result.success).toBe(true);
      expect(result.data?.winner.id).toBe('tied_2'); // More eloquent comment
      expect(result.data?.tieBreakingCriteria).toContain('highest_eloquence');
    });

    it('should handle ties with timing tie-breaking', async () => {
      // Create comments with same score and eloquence but different timing
      const earlierComment = new CommentSubmissionModel({
        id: 'earlier',
        sessionId: 'test_session',
        userId: 'user_early',
        content: 'Standard comment with normal length and structure.',
        submittedAt: new Date(Date.now() - 3000)
      });

      const laterComment = new CommentSubmissionModel({
        id: 'later',
        sessionId: 'test_session',
        userId: 'user_late',
        content: 'Standard comment with normal length and structure.',
        submittedAt: new Date(Date.now() - 1000)
      });

      const tiedVotes = [
        new VoteRecordModel({
          id: 'vote_early',
          sessionId: 'test_session',
          voterId: 'voter_1',
          commentId: 'earlier'
        }),
        new VoteRecordModel({
          id: 'vote_late',
          sessionId: 'test_session',
          voterId: 'voter_2',
          commentId: 'later'
        })
      ];

      const result = scoreEngine.calculateWinnerWithTieBreaking([earlierComment, laterComment], tiedVotes);
      
      expect(result.success).toBe(true);
      expect(result.data?.winner.id).toBe('earlier');
      expect(result.data?.tieBreakingCriteria).toContain('earliest_submission');
    });

    it('should handle empty comments array', () => {
      const result = scoreEngine.calculateWinnerWithTieBreaking([], testVotes);
      
      expect(result.success).toBe(false);
      expect(result.error).toContain('No comments provided');
    });
  });

  describe('utility methods', () => {
    let sampleEntries: any[];

    beforeEach(async () => {
      const scoresResult = await scoreEngine.calculateSessionScores(testComments, testVotes);
      sampleEntries = scoresResult.data!;
    });

    it('should calculate score distribution', () => {
      const distribution = scoreEngine.getScoreDistribution(sampleEntries);
      
      expect(distribution).toHaveProperty('high');
      expect(distribution).toHaveProperty('medium');
      expect(distribution).toHaveProperty('low');
      
      const total = distribution.high + distribution.medium + distribution.low;
      expect(total).toBe(sampleEntries.length);
    });

    it('should calculate average score', () => {
      const average = scoreEngine.calculateAverageScore(sampleEntries);
      
      expect(average).toBeGreaterThan(0);
      expect(typeof average).toBe('number');
      
      // Verify calculation
      const expectedAverage = Math.round(
        sampleEntries.reduce((sum, entry) => sum + entry.score, 0) / sampleEntries.length
      );
      expect(average).toBe(expectedAverage);
    });

    it('should handle empty array for average score', () => {
      const average = scoreEngine.calculateAverageScore([]);
      expect(average).toBe(0);
    });

    it('should identify outliers', () => {
      // Create entries with clear outliers
      const entriesWithOutliers = [
        { userId: 'user1', username: 'user1', score: 10, rank: 1 },
        { userId: 'user2', username: 'user2', score: 50, rank: 2 },
        { userId: 'user3', username: 'user3', score: 55, rank: 3 },
        { userId: 'user4', username: 'user4', score: 60, rank: 4 },
        { userId: 'user5', username: 'user5', score: 150, rank: 5 } // High outlier
      ];

      const outliers = scoreEngine.identifyOutliers(entriesWithOutliers);
      
      expect(outliers.high.length).toBeGreaterThan(0);
      expect(outliers.low.length).toBeGreaterThan(0);
    });

    it('should handle insufficient data for outlier detection', () => {
      const smallDataset = [
        { userId: 'user1', username: 'user1', score: 50, rank: 1 },
        { userId: 'user2', username: 'user2', score: 60, rank: 2 }
      ];

      const outliers = scoreEngine.identifyOutliers(smallDataset);
      
      expect(outliers.high).toEqual([]);
      expect(outliers.low).toEqual([]);
    });
  });

  describe('custom weights', () => {
    it('should use custom weights in calculations', async () => {
      const customWeights = {
        voteWeight: 20, // Double the default
        eloquenceWeight: 1.0, // Double the default
        timingWeight: 0.4, // Double the default
        powerWeight: 10 // Double the default
      };

      const customEngine = new ScoreCalculationEngine(customWeights);
      const result = await customEngine.calculateSessionScores(testComments, testVotes);
      
      expect(result.success).toBe(true);
      
      // Scores should be higher due to increased weights
      const defaultResult = await scoreEngine.calculateSessionScores(testComments, testVotes);
      
      result.data!.forEach((entry, index) => {
        expect(entry.score).toBeGreaterThan(defaultResult.data![index].score);
      });
    });
  });
});