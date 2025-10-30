import { KarmaSystem, KarmaTransaction, KarmaBalance } from '../KarmaSystem';
import { DataStore } from '../../storage/DataStore';
import { GameError } from '../../errors/GameErrors';

// Mock DataStore
jest.mock('../../storage/DataStore');
const MockDataStore = DataStore as jest.MockedClass<typeof DataStore>;

describe('KarmaSystem', () => {
  let karmaSystem: KarmaSystem;
  let mockDataStore: jest.Mocked<DataStore>;

  beforeEach(() => {
    mockDataStore = new MockDataStore() as jest.Mocked<DataStore>;
    karmaSystem = new KarmaSystem(mockDataStore);
  });

  describe('getKarmaBalance', () => {
    it('should return existing karma balance', async () => {
      const mockBalance: KarmaBalance = {
        userId: 'user123',
        currentBalance: 100,
        totalEarned: 150,
        totalSpent: 50,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockBalance));

      const balance = await karmaSystem.getKarmaBalance('user123');
      expect(balance).toEqual(mockBalance);
    });

    it('should create new balance for new user', async () => {
      mockDataStore.get.mockResolvedValue(null);
      mockDataStore.set.mockResolvedValue();

      const balance = await karmaSystem.getKarmaBalance('user123');
      
      expect(balance.userId).toBe('user123');
      expect(balance.currentBalance).toBe(0);
      expect(balance.totalEarned).toBe(0);
      expect(balance.totalSpent).toBe(0);
      expect(mockDataStore.set).toHaveBeenCalled();
    });
  });

  describe('earnKarma', () => {
    it('should earn karma successfully', async () => {
      const mockBalance: KarmaBalance = {
        userId: 'user123',
        currentBalance: 50,
        totalEarned: 50,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockBalance));
      mockDataStore.set.mockResolvedValue();

      const transaction = await karmaSystem.earnKarma('user123', 25, 'Test reward');

      expect(transaction.amount).toBe(25);
      expect(transaction.type).toBe('earned');
      expect(transaction.reason).toBe('Test reward');
      expect(transaction.balanceAfter).toBe(75);
      expect(mockDataStore.set).toHaveBeenCalled();
    });

    it('should reject negative karma amounts', async () => {
      await expect(karmaSystem.earnKarma('user123', -10, 'Invalid'))
        .rejects.toThrow(GameError);
    });
  });

  describe('spendKarma', () => {
    it('should spend karma when sufficient balance', async () => {
      const mockBalance: KarmaBalance = {
        userId: 'user123',
        currentBalance: 100,
        totalEarned: 100,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockBalance));
      mockDataStore.set.mockResolvedValue();

      const result = await karmaSystem.spendKarma('user123', 30, 'Power purchase');

      expect(result.success).toBe(true);
      expect(result.transaction?.amount).toBe(-30);
      expect(result.transaction?.balanceAfter).toBe(70);
    });

    it('should fail when insufficient balance', async () => {
      const mockBalance: KarmaBalance = {
        userId: 'user123',
        currentBalance: 20,
        totalEarned: 20,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockBalance));

      const result = await karmaSystem.spendKarma('user123', 30, 'Power purchase');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Insufficient karma balance');
    });
  });

  describe('calculateGameKarma', () => {
    it('should calculate karma for winning game', async () => {
      const gameResult = {
        userId: 'user123',
        sessionId: 'session1',
        won: true,
        eloquenceScore: 85,
        votesReceived: 5,
        currentStreak: 4,
        achievements: ['first_win']
      };

      const calculation = await karmaSystem.calculateGameKarma(gameResult);

      expect(calculation.totalKarma).toBeGreaterThan(0);
      expect(calculation.breakdown.participation).toBe(10);
      expect(calculation.breakdown.winBonus).toBe(25);
      expect(calculation.breakdown.eloquenceBonus).toBeGreaterThan(0);
      expect(calculation.breakdown.votesBonus).toBe(25); // 5 votes * 5
      expect(calculation.breakdown.streakBonus).toBeGreaterThan(0);
      expect(calculation.breakdown.achievementBonus).toBe(50);
    });

    it('should calculate karma for losing game', async () => {
      const gameResult = {
        userId: 'user123',
        sessionId: 'session1',
        won: false,
        eloquenceScore: 60,
        votesReceived: 2,
        currentStreak: 0,
        achievements: []
      };

      const calculation = await karmaSystem.calculateGameKarma(gameResult);

      expect(calculation.totalKarma).toBe(20); // Only participation (10) + votes (10)
      expect(calculation.breakdown.participation).toBe(10);
      expect(calculation.breakdown.winBonus).toBeUndefined();
      expect(calculation.breakdown.eloquenceBonus).toBeUndefined();
    });
  });

  describe('awardGameKarma', () => {
    it('should award karma based on game performance', async () => {
      const mockBalance: KarmaBalance = {
        userId: 'user123',
        currentBalance: 50,
        totalEarned: 50,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockBalance));
      mockDataStore.set.mockResolvedValue();

      const gameResult = {
        userId: 'user123',
        sessionId: 'session1',
        won: true,
        eloquenceScore: 75,
        votesReceived: 3,
        currentStreak: 2,
        achievements: []
      };

      const transaction = await karmaSystem.awardGameKarma(gameResult);

      expect(transaction.type).toBe('earned');
      expect(transaction.sessionId).toBe('session1');
      expect(transaction.amount).toBeGreaterThan(0);
    });
  });

  describe('validateKarmaSpending', () => {
    it('should validate sufficient balance', async () => {
      const mockBalance: KarmaBalance = {
        userId: 'user123',
        currentBalance: 100,
        totalEarned: 100,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockBalance));

      const validation = await karmaSystem.validateKarmaSpending('user123', 50);

      expect(validation.valid).toBe(true);
      expect(validation.currentBalance).toBe(100);
    });

    it('should reject insufficient balance', async () => {
      const mockBalance: KarmaBalance = {
        userId: 'user123',
        currentBalance: 30,
        totalEarned: 30,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockBalance));

      const validation = await karmaSystem.validateKarmaSpending('user123', 50);

      expect(validation.valid).toBe(false);
      expect(validation.error).toContain('Insufficient balance');
    });
  });

  describe('transferKarma', () => {
    it('should transfer karma between users', async () => {
      const senderBalance: KarmaBalance = {
        userId: 'sender',
        currentBalance: 100,
        totalEarned: 100,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      const receiverBalance: KarmaBalance = {
        userId: 'receiver',
        currentBalance: 50,
        totalEarned: 50,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get
        .mockResolvedValueOnce(JSON.stringify(senderBalance))
        .mockResolvedValueOnce(JSON.stringify(senderBalance))
        .mockResolvedValueOnce(JSON.stringify(receiverBalance));
      mockDataStore.set.mockResolvedValue();

      const result = await karmaSystem.transferKarma('sender', 'receiver', 25, 'Gift');

      expect(result.success).toBe(true);
      expect(result.transactions).toHaveLength(2);
      expect(result.transactions![0].amount).toBe(-25);
      expect(result.transactions![1].amount).toBe(25);
    });
  });

  describe('getKarmaLeaderboard', () => {
    it('should return sorted leaderboard', async () => {
      const balances = [
        {
          userId: 'user1',
          currentBalance: 150,
          totalEarned: 200,
          totalSpent: 50,
          lastUpdated: new Date(),
          transactions: []
        },
        {
          userId: 'user2',
          currentBalance: 100,
          totalEarned: 100,
          totalSpent: 0,
          lastUpdated: new Date(),
          transactions: []
        }
      ];

      mockDataStore.keys.mockResolvedValue(['karma:user1', 'karma:user2']);
      mockDataStore.get
        .mockResolvedValueOnce(JSON.stringify(balances[0]))
        .mockResolvedValueOnce(JSON.stringify(balances[1]));

      const leaderboard = await karmaSystem.getKarmaLeaderboard(2);

      expect(leaderboard).toHaveLength(2);
      expect(leaderboard[0].userId).toBe('user1');
      expect(leaderboard[0].rank).toBe(1);
      expect(leaderboard[1].userId).toBe('user2');
      expect(leaderboard[1].rank).toBe(2);
    });
  });

  describe('awardDailyLoginBonus', () => {
    it('should award daily login bonus', async () => {
      const mockBalance: KarmaBalance = {
        userId: 'user123',
        currentBalance: 50,
        totalEarned: 50,
        totalSpent: 0,
        lastUpdated: new Date(),
        transactions: []
      };

      mockDataStore.get
        .mockResolvedValueOnce(null) // No previous login
        .mockResolvedValueOnce(JSON.stringify(mockBalance));
      mockDataStore.set.mockResolvedValue();

      const transaction = await karmaSystem.awardDailyLoginBonus('user123');

      expect(transaction).not.toBeNull();
      expect(transaction!.amount).toBe(5);
      expect(transaction!.reason).toBe('Daily login bonus');
    });

    it('should not award bonus twice in same day', async () => {
      const today = new Date().toDateString();
      mockDataStore.get.mockResolvedValue(today);

      const transaction = await karmaSystem.awardDailyLoginBonus('user123');

      expect(transaction).toBeNull();
    });
  });
});