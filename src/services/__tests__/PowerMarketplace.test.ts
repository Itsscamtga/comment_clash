import { PowerMarketplace, CommentPower, PlayerPowerInventory } from '../PowerMarketplace';
import { KarmaSystem } from '../KarmaSystem';
import { DataStore } from '../../storage/DataStore';
import { GameError } from '../../errors/GameErrors';

// Mock dependencies
jest.mock('../KarmaSystem');
jest.mock('../../storage/DataStore');

const MockKarmaSystem = KarmaSystem as jest.MockedClass<typeof KarmaSystem>;
const MockDataStore = DataStore as jest.MockedClass<typeof DataStore>;

describe('PowerMarketplace', () => {
  let powerMarketplace: PowerMarketplace;
  let mockKarmaSystem: jest.Mocked<KarmaSystem>;
  let mockDataStore: jest.Mocked<DataStore>;

  beforeEach(() => {
    mockKarmaSystem = new MockKarmaSystem() as jest.Mocked<KarmaSystem>;
    mockDataStore = new MockDataStore() as jest.Mocked<DataStore>;
    powerMarketplace = new PowerMarketplace(mockKarmaSystem, mockDataStore);
  });

  describe('getAvailablePowers', () => {
    it('should return all available powers', async () => {
      const powers = await powerMarketplace.getAvailablePowers();
      
      expect(powers.length).toBeGreaterThan(0);
      expect(powers[0]).toHaveProperty('id');
      expect(powers[0]).toHaveProperty('name');
      expect(powers[0]).toHaveProperty('cost');
      expect(powers[0]).toHaveProperty('category');
    });
  });

  describe('getPowersByCategory', () => {
    it('should filter powers by category', async () => {
      const offensivePowers = await powerMarketplace.getPowersByCategory('offensive');
      
      expect(offensivePowers.every(p => p.category === 'offensive')).toBe(true);
      expect(offensivePowers.length).toBeGreaterThan(0);
    });
  });

  describe('getPowersByRarity', () => {
    it('should filter powers by rarity', async () => {
      const rarePowers = await powerMarketplace.getPowersByRarity('rare');
      
      expect(rarePowers.every(p => p.rarity === 'rare')).toBe(true);
      expect(rarePowers.length).toBeGreaterThan(0);
    });
  });

  describe('purchasePower', () => {
    it('should purchase power successfully', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [],
        activePowers: [],
        lastUpdated: new Date()
      };

      mockKarmaSystem.validateKarmaSpending.mockResolvedValue({
        valid: true,
        currentBalance: 100
      });

      mockKarmaSystem.spendKarma.mockResolvedValue({
        success: true,
        transaction: {
          id: 'txn1',
          userId: 'user123',
          amount: -25,
          type: 'spent',
          reason: 'Power purchase',
          timestamp: new Date(),
          balanceAfter: 75
        }
      });

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));
      mockDataStore.set.mockResolvedValue();

      const result = await powerMarketplace.purchasePower('user123', 'extra_time', 1);

      expect(result.success).toBe(true);
      expect(result.inventory?.powers).toHaveLength(1);
      expect(result.inventory?.powers[0].powerId).toBe('extra_time');
      expect(result.inventory?.powers[0].quantity).toBe(1);
    });

    it('should fail with insufficient karma', async () => {
      mockKarmaSystem.validateKarmaSpending.mockResolvedValue({
        valid: false,
        currentBalance: 10,
        error: 'Insufficient balance'
      });

      const result = await powerMarketplace.purchasePower('user123', 'extra_time', 1);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Insufficient balance');
    });

    it('should fail for non-existent power', async () => {
      const result = await powerMarketplace.purchasePower('user123', 'invalid_power', 1);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Power not found');
    });

    it('should add to existing power quantity', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [
          {
            powerId: 'extra_time',
            quantity: 2,
            purchasedAt: new Date()
          }
        ],
        activePowers: [],
        lastUpdated: new Date()
      };

      mockKarmaSystem.validateKarmaSpending.mockResolvedValue({
        valid: true,
        currentBalance: 100
      });

      mockKarmaSystem.spendKarma.mockResolvedValue({
        success: true,
        transaction: {
          id: 'txn1',
          userId: 'user123',
          amount: -50,
          type: 'spent',
          reason: 'Power purchase',
          timestamp: new Date(),
          balanceAfter: 50
        }
      });

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));
      mockDataStore.set.mockResolvedValue();

      const result = await powerMarketplace.purchasePower('user123', 'extra_time', 2);

      expect(result.success).toBe(true);
      expect(result.inventory?.powers[0].quantity).toBe(4);
    });
  });

  describe('activatePower', () => {
    it('should activate power successfully', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [
          {
            powerId: 'extra_time',
            quantity: 1,
            purchasedAt: new Date()
          }
        ],
        activePowers: [],
        lastUpdated: new Date()
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));
      mockDataStore.set.mockResolvedValue();

      const result = await powerMarketplace.activatePower('user123', 'extra_time', 'session123');

      expect(result.success).toBe(true);
      expect(result.activation?.powerId).toBe('extra_time');
      expect(result.activation?.sessionId).toBe('session123');
      expect(result.effect?.timeExtension).toBe(30);
    });

    it('should fail when power not in inventory', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [],
        activePowers: [],
        lastUpdated: new Date()
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));

      const result = await powerMarketplace.activatePower('user123', 'extra_time', 'session123');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Power not available in inventory');
    });

    it('should respect max uses per game limit', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [
          {
            powerId: 'extra_time',
            quantity: 2,
            purchasedAt: new Date()
          }
        ],
        activePowers: [
          {
            id: 'act1',
            userId: 'user123',
            powerId: 'extra_time',
            sessionId: 'session123',
            activatedAt: new Date(),
            used: true,
            effect: {}
          }
        ],
        lastUpdated: new Date()
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));

      const result = await powerMarketplace.activatePower('user123', 'extra_time', 'session123');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Maximum uses per game');
    });
  });

  describe('getPlayerInventory', () => {
    it('should return existing inventory', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [
          {
            powerId: 'extra_time',
            quantity: 2,
            purchasedAt: new Date()
          }
        ],
        activePowers: [],
        lastUpdated: new Date()
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));

      const inventory = await powerMarketplace.getPlayerInventory('user123');

      expect(inventory).toEqual(mockInventory);
    });

    it('should create new inventory for new player', async () => {
      mockDataStore.get.mockResolvedValue(null);
      mockDataStore.set.mockResolvedValue();

      const inventory = await powerMarketplace.getPlayerInventory('user123');

      expect(inventory.userId).toBe('user123');
      expect(inventory.powers).toEqual([]);
      expect(inventory.activePowers).toEqual([]);
    });

    it('should clean up expired activations', async () => {
      const expiredDate = new Date(Date.now() - 120000); // 2 minutes ago
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [],
        activePowers: [
          {
            id: 'act1',
            userId: 'user123',
            powerId: 'vote_shield',
            sessionId: 'session123',
            activatedAt: expiredDate,
            expiresAt: new Date(Date.now() - 60000), // Expired 1 minute ago
            used: false,
            effect: {}
          }
        ],
        lastUpdated: new Date()
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));

      const inventory = await powerMarketplace.getPlayerInventory('user123');

      expect(inventory.activePowers).toHaveLength(0);
    });
  });

  describe('getActivePowers', () => {
    it('should return active powers for session', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [],
        activePowers: [
          {
            id: 'act1',
            userId: 'user123',
            powerId: 'vote_shield',
            sessionId: 'session123',
            activatedAt: new Date(),
            used: false,
            effect: {}
          },
          {
            id: 'act2',
            userId: 'user123',
            powerId: 'extra_time',
            sessionId: 'session456',
            activatedAt: new Date(),
            used: false,
            effect: {}
          }
        ],
        lastUpdated: new Date()
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));

      const activePowers = await powerMarketplace.getActivePowers('user123', 'session123');

      expect(activePowers).toHaveLength(1);
      expect(activePowers[0].sessionId).toBe('session123');
    });
  });

  describe('getPowerMarketplaceStats', () => {
    it('should return marketplace statistics', async () => {
      const stats = await powerMarketplace.getPowerMarketplaceStats();

      expect(stats.totalPowersAvailable).toBeGreaterThan(0);
      expect(stats.powersByCategory).toHaveProperty('offensive');
      expect(stats.powersByCategory).toHaveProperty('defensive');
      expect(stats.powersByRarity).toHaveProperty('common');
      expect(stats.averageCost).toBeGreaterThan(0);
      expect(stats.mostPopular).toBeInstanceOf(Array);
    });
  });

  describe('getRecommendedPowers', () => {
    it('should recommend affordable powers', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [],
        activePowers: [],
        lastUpdated: new Date()
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));

      const recommendations = await powerMarketplace.getRecommendedPowers('user123', 'regular', 50);

      expect(recommendations.length).toBeGreaterThan(0);
      expect(recommendations.every(p => p.cost <= 50)).toBe(true);
    });

    it('should prioritize chaos powers for chaos mode', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [],
        activePowers: [],
        lastUpdated: new Date()
      };

      mockDataStore.get.mockResolvedValue(JSON.stringify(mockInventory));

      const recommendations = await powerMarketplace.getRecommendedPowers('user123', 'chaosRound', 100);

      // Should have chaos powers first if available and affordable
      const chaosRecommendations = recommendations.filter(p => p.category === 'chaos');
      expect(chaosRecommendations.length).toBeGreaterThan(0);
    });
  });

  describe('consumePower', () => {
    it('should mark power as used', async () => {
      const mockInventory: PlayerPowerInventory = {
        userId: 'user123',
        powers: [],
        activePowers: [
          {
            id: 'act123',
            userId: 'user123',
            powerId: 'extra_time',
            sessionId: 'session123',
            activatedAt: new Date(),
            used: false,
            effect: {}
          }
        ],
        lastUpdated: new Date()
      };

      // Mock finding the activation
      mockDataStore.keys.mockResolvedValue(['power_inventory:user123']);
      mockDataStore.get
        .mockResolvedValueOnce(JSON.stringify(mockInventory)) // For findActivation
        .mockResolvedValueOnce(JSON.stringify(mockInventory)); // For getPlayerInventory
      mockDataStore.set.mockResolvedValue();

      await powerMarketplace.consumePower('act123');

      expect(mockDataStore.set).toHaveBeenCalled();
    });

    it('should handle non-existent activation', async () => {
      mockDataStore.keys.mockResolvedValue([]);

      await expect(powerMarketplace.consumePower('invalid_id'))
        .rejects.toThrow(GameError);
    });
  });
});