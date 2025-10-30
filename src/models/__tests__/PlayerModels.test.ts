import { 
  PlayerModel, 
  PowerEffectModel, 
  LeaderboardEntryModel, 
  TimeCapsuleModel,
  ScoringUtils 
} from '../PlayerModels.js';
import { PlayerRole, CommentPower, ValidationError } from '../../types/index.js';

describe('PlayerModel', () => {
  describe('constructor and validation', () => {
    it('should create a valid player with default values', () => {
      const player = new PlayerModel({
        userId: 'user_123',
        username: 'testuser'
      });

      expect(player.userId).toBe('user_123');
      expect(player.username).toBe('testuser');
      expect(player.role).toBe(PlayerRole.NEWCOMER);
      expect(player.karmaBalance).toBe(100);
      expect(player.stats.totalGames).toBe(0);
    });

    it('should throw validation error for missing username', () => {
      expect(() => {
        new PlayerModel({
          userId: 'user_123',
          username: ''
        });
      }).toThrow(ValidationError);
    });

    it('should throw validation error for negative karma', () => {
      expect(() => {
        new PlayerModel({
          userId: 'user_123',
          username: 'testuser',
          karmaBalance: -10
        });
      }).toThrow(ValidationError);
    });
  });

  describe('role evolution', () => {
    let player: PlayerModel;

    beforeEach(() => {
      player = new PlayerModel({
        userId: 'user_123',
        username: 'testuser'
      });
    });

    it('should evolve from NEWCOMER to WORDSMITH after first win', () => {
      player.stats.wins = 1;
      expect(player.canEvolveRole()).toBe(PlayerRole.WORDSMITH);
    });

    it('should evolve from WORDSMITH to DEBATE_MASTER with requirements', () => {
      player.role = PlayerRole.WORDSMITH;
      player.stats.wins = 5;
      player.stats.averageEloquenceScore = 70;
      expect(player.canEvolveRole()).toBe(PlayerRole.DEBATE_MASTER);
    });

    it('should evolve from DEBATE_MASTER to LEGEND with requirements', () => {
      player.role = PlayerRole.DEBATE_MASTER;
      player.stats.wins = 15;
      player.stats.bestWinStreak = 3;
      player.stats.averageEloquenceScore = 85;
      expect(player.canEvolveRole()).toBe(PlayerRole.LEGEND);
    });

    it('should not evolve without meeting requirements', () => {
      player.role = PlayerRole.WORDSMITH;
      player.stats.wins = 2; // Not enough wins
      expect(player.canEvolveRole()).toBeNull();
    });
  });

  describe('game statistics', () => {
    let player: PlayerModel;

    beforeEach(() => {
      player = new PlayerModel({
        userId: 'user_123',
        username: 'testuser'
      });
    });

    it('should calculate win rate correctly', () => {
      player.stats.totalGames = 10;
      player.stats.wins = 3;
      expect(player.getWinRate()).toBe(0.3);
    });

    it('should handle zero games for win rate', () => {
      expect(player.getWinRate()).toBe(0);
    });

    it('should update stats on win', () => {
      const initialKarma = player.karmaBalance;
      player.addWin(75);

      expect(player.stats.wins).toBe(1);
      expect(player.stats.winStreak).toBe(1);
      expect(player.stats.totalGames).toBe(1);
      expect(player.karmaBalance).toBe(initialKarma + 50);
    });

    it('should reset win streak on loss', () => {
      player.stats.winStreak = 3;
      const initialKarma = player.karmaBalance;
      player.addLoss();

      expect(player.stats.winStreak).toBe(0);
      expect(player.karmaBalance).toBe(initialKarma + 10);
    });
  });

  describe('karma management', () => {
    let player: PlayerModel;

    beforeEach(() => {
      player = new PlayerModel({
        userId: 'user_123',
        username: 'testuser',
        karmaBalance: 100
      });
    });

    it('should spend karma successfully', () => {
      const result = player.spendKarma(30);
      expect(result).toBe(true);
      expect(player.karmaBalance).toBe(70);
    });

    it('should fail to spend insufficient karma', () => {
      const result = player.spendKarma(150);
      expect(result).toBe(false);
      expect(player.karmaBalance).toBe(100);
    });

    it('should award karma', () => {
      player.awardKarma(25);
      expect(player.karmaBalance).toBe(125);
    });
  });

  describe('serialization', () => {
    it('should serialize and deserialize correctly', () => {
      const original = new PlayerModel({
        userId: 'user_123',
        username: 'testuser',
        role: PlayerRole.WORDSMITH,
        karmaBalance: 150
      });

      const json = original.toJSON();
      const restored = PlayerModel.fromJSON(json);

      expect(restored.userId).toBe(original.userId);
      expect(restored.username).toBe(original.username);
      expect(restored.role).toBe(original.role);
      expect(restored.karmaBalance).toBe(original.karmaBalance);
    });
  });
});

describe('PowerEffectModel', () => {
  describe('constructor and validation', () => {
    it('should create a valid power effect', () => {
      const power = new PowerEffectModel({
        type: CommentPower.DOUBLE_VOTES,
        description: 'Double vote power',
        karmaCost: 30
      });

      expect(power.type).toBe(CommentPower.DOUBLE_VOTES);
      expect(power.description).toBe('Double vote power');
      expect(power.karmaCost).toBe(30);
    });

    it('should throw validation error for negative karma cost', () => {
      expect(() => {
        new PowerEffectModel({
          type: CommentPower.DOUBLE_VOTES,
          description: 'Test power',
          karmaCost: -10
        });
      }).toThrow(ValidationError);
    });
  });

  describe('available powers', () => {
    it('should return all available powers', () => {
      const powers = PowerEffectModel.getAvailablePowers();
      expect(powers).toHaveLength(3);
      expect(powers.map(p => p.type)).toContain(CommentPower.DOUBLE_VOTES);
      expect(powers.map(p => p.type)).toContain(CommentPower.EXTRA_TIME);
      expect(powers.map(p => p.type)).toContain(CommentPower.CHAOS_TRIGGER);
    });
  });
});

describe('LeaderboardEntryModel', () => {
  describe('constructor and validation', () => {
    it('should create a valid leaderboard entry', () => {
      const entry = new LeaderboardEntryModel({
        userId: 'user_123',
        username: 'testuser',
        score: 85,
        rank: 1,
        eloquenceScore: 75
      });

      expect(entry.userId).toBe('user_123');
      expect(entry.score).toBe(85);
      expect(entry.rank).toBe(1);
      expect(entry.eloquenceScore).toBe(75);
    });

    it('should throw validation error for invalid rank', () => {
      expect(() => {
        new LeaderboardEntryModel({
          userId: 'user_123',
          username: 'testuser',
          score: 85,
          rank: 0 // Invalid rank
        });
      }).toThrow(ValidationError);
    });
  });
});

describe('TimeCapsuleModel', () => {
  describe('constructor and validation', () => {
    it('should create a valid time capsule', () => {
      const capsule = new TimeCapsuleModel({
        weekOf: new Date('2023-01-01')
      });

      expect(capsule.weekOf).toEqual(new Date('2023-01-01'));
      expect(capsule.topComments).toEqual([]);
      expect(capsule.topicTags).toEqual([]);
    });

    it('should generate correct week key', () => {
      const capsule = new TimeCapsuleModel({
        weekOf: new Date('2023-01-01')
      });

      const weekKey = capsule.getWeekKey();
      expect(weekKey).toMatch(/^\d{4}_W\d{2}$/);
    });
  });

  describe('content management', () => {
    let capsule: TimeCapsuleModel;

    beforeEach(() => {
      capsule = new TimeCapsuleModel({});
    });

    it('should add comments successfully', () => {
      const comment = { id: 'comment_1', content: 'Test comment' };
      capsule.addComment(comment);
      expect(capsule.topComments).toContain(comment);
    });

    it('should add topic tags successfully', () => {
      capsule.addTopicTag('technology');
      expect(capsule.topicTags).toContain('technology');
    });

    it('should prevent duplicate topic tags', () => {
      capsule.addTopicTag('technology');
      capsule.addTopicTag('technology');
      expect(capsule.topicTags.filter(tag => tag === 'technology')).toHaveLength(1);
    });
  });
});

describe('ScoringUtils', () => {
  describe('score calculation', () => {
    it('should calculate final score correctly', () => {
      const score = ScoringUtils.calculateFinalScore(5, 80);
      expect(score).toBe(90); // 5 * 10 + 80 * 0.5
    });

    it('should calculate score without eloquence', () => {
      const score = ScoringUtils.calculateFinalScore(3);
      expect(score).toBe(30); // 3 * 10
    });
  });

  describe('eloquence scoring', () => {
    it('should score well-structured content highly', () => {
      const content = 'This is a well-structured comment with appropriate length and good vocabulary diversity. It demonstrates clear thinking and articulate expression.';
      const score = ScoringUtils.calculateEloquenceScore(content);
      expect(score).toBeGreaterThan(70);
    });

    it('should score short content lower', () => {
      const content = 'Short comment.';
      const score = ScoringUtils.calculateEloquenceScore(content);
      expect(score).toBeLessThan(70);
    });
  });

  describe('winner determination', () => {
    it('should determine winner by highest score', () => {
      const entries = [
        new LeaderboardEntryModel({ userId: 'user1', username: 'user1', score: 80, rank: 1 }),
        new LeaderboardEntryModel({ userId: 'user2', username: 'user2', score: 90, rank: 1 }),
        new LeaderboardEntryModel({ userId: 'user3', username: 'user3', score: 70, rank: 1 })
      ];

      const winner = ScoringUtils.determineWinner(entries);
      expect(winner?.userId).toBe('user2');
    });

    it('should handle tie-breaking with eloquence score', () => {
      const entries = [
        new LeaderboardEntryModel({ userId: 'user1', username: 'user1', score: 80, rank: 1, eloquenceScore: 70 }),
        new LeaderboardEntryModel({ userId: 'user2', username: 'user2', score: 80, rank: 1, eloquenceScore: 85 })
      ];

      const winner = ScoringUtils.determineWinner(entries);
      expect(winner?.userId).toBe('user2');
    });
  });

  describe('ranking calculation', () => {
    it('should calculate rankings correctly', () => {
      const entries = [
        new LeaderboardEntryModel({ userId: 'user1', username: 'user1', score: 70, rank: 1 }),
        new LeaderboardEntryModel({ userId: 'user2', username: 'user2', score: 90, rank: 1 }),
        new LeaderboardEntryModel({ userId: 'user3', username: 'user3', score: 80, rank: 1 })
      ];

      const ranked = ScoringUtils.calculateRankings(entries);
      expect(ranked[0].rank).toBe(1); // user2 (90 points)
      expect(ranked[1].rank).toBe(2); // user3 (80 points)
      expect(ranked[2].rank).toBe(3); // user1 (70 points)
    });
  });
});