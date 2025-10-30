import { KarmaSystem } from './KarmaSystem';
import { DataStore } from '../storage/DataStore';
import { GameError, ErrorCode } from '../errors/GameErrors';

export interface CommentPower {
  id: string;
  name: string;
  description: string;
  cost: number;
  duration?: number; // in seconds, null for instant effects
  category: 'offensive' | 'defensive' | 'utility' | 'chaos';
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  cooldown?: number; // in seconds
  maxUsesPerGame?: number;
}

export interface PowerActivation {
  id: string;
  userId: string;
  powerId: string;
  sessionId: string;
  activatedAt: Date;
  expiresAt?: Date;
  used: boolean;
  effect: any;
}

export interface PlayerPowerInventory {
  userId: string;
  powers: Array<{
    powerId: string;
    quantity: number;
    purchasedAt: Date;
  }>;
  activePowers: PowerActivation[];
  lastUpdated: Date;
}

export class PowerMarketplace {
  private readonly AVAILABLE_POWERS: CommentPower[] = [
    {
      id: 'extra_time',
      name: 'Extra Time',
      description: 'Gain an additional 30 seconds for comment submission',
      cost: 25,
      duration: 30,
      category: 'utility',
      rarity: 'common',
      maxUsesPerGame: 1
    },
    {
      id: 'double_votes',
      name: 'Double Votes',
      description: 'Your votes count as 2 votes for this round',
      cost: 40,
      category: 'offensive',
      rarity: 'rare',
      maxUsesPerGame: 1
    },
    {
      id: 'chaos_trigger',
      name: 'Chaos Trigger',
      description: 'Immediately trigger a chaos event',
      cost: 50,
      category: 'chaos',
      rarity: 'epic',
      maxUsesPerGame: 1
    },
    {
      id: 'vote_shield',
      name: 'Vote Shield',
      description: 'Protect yourself from the next chaos event',
      cost: 30,
      duration: 60,
      category: 'defensive',
      rarity: 'common',
      maxUsesPerGame: 2
    },
    {
      id: 'eloquence_boost',
      name: 'Eloquence Boost',
      description: 'Increase your eloquence score by 15 points',
      cost: 35,
      category: 'utility',
      rarity: 'rare',
      maxUsesPerGame: 1
    },
    {
      id: 'vote_magnet',
      name: 'Vote Magnet',
      description: 'Attract 2 additional votes to your comment',
      cost: 45,
      category: 'offensive',
      rarity: 'epic',
      maxUsesPerGame: 1
    },
    {
      id: 'time_freeze',
      name: 'Time Freeze',
      description: 'Freeze the voting timer for 15 seconds',
      cost: 60,
      duration: 15,
      category: 'chaos',
      rarity: 'legendary',
      maxUsesPerGame: 1
    },
    {
      id: 'inspiration_strike',
      name: 'Inspiration Strike',
      description: 'Get a hint about the perfect comment approach',
      cost: 20,
      category: 'utility',
      rarity: 'common',
      maxUsesPerGame: 3
    },
    {
      id: 'vote_steal',
      name: 'Vote Steal',
      description: 'Steal 1 vote from the current leader',
      cost: 55,
      category: 'offensive',
      rarity: 'epic',
      maxUsesPerGame: 1
    },
    {
      id: 'karma_multiplier',
      name: 'Karma Multiplier',
      description: 'Double karma earned from this game',
      cost: 40,
      category: 'utility',
      rarity: 'rare',
      maxUsesPerGame: 1
    }
  ];

  constructor(
    private karmaSystem: KarmaSystem,
    private dataStore: DataStore
  ) {}

  async getAvailablePowers(): Promise<CommentPower[]> {
    return [...this.AVAILABLE_POWERS];
  }

  async getPowersByCategory(category: CommentPower['category']): Promise<CommentPower[]> {
    return this.AVAILABLE_POWERS.filter(power => power.category === category);
  }

  async getPowersByRarity(rarity: CommentPower['rarity']): Promise<CommentPower[]> {
    return this.AVAILABLE_POWERS.filter(power => power.rarity === rarity);
  }

  async purchasePower(
    userId: string,
    powerId: string,
    quantity: number = 1
  ): Promise<{
    success: boolean;
    transaction?: any;
    inventory?: PlayerPowerInventory;
    error?: string;
  }> {
    try {
      // Validate power exists
      const power = this.AVAILABLE_POWERS.find(p => p.id === powerId);
      if (!power) {
        return { success: false, error: 'Power not found' };
      }

      const totalCost = power.cost * quantity;

      // Validate karma balance
      const karmaValidation = await this.karmaSystem.validateKarmaSpending(userId, totalCost);
      if (!karmaValidation.valid) {
        return { success: false, error: karmaValidation.error };
      }

      // Spend karma
      const spendResult = await this.karmaSystem.spendKarma(
        userId,
        totalCost,
        `Purchased ${quantity}x ${power.name}`
      );

      if (!spendResult.success) {
        return { success: false, error: spendResult.error };
      }

      // Add to inventory
      const inventory = await this.getPlayerInventory(userId);
      const existingPower = inventory.powers.find(p => p.powerId === powerId);

      if (existingPower) {
        existingPower.quantity += quantity;
      } else {
        inventory.powers.push({
          powerId,
          quantity,
          purchasedAt: new Date()
        });
      }

      inventory.lastUpdated = new Date();
      await this.savePlayerInventory(inventory);

      return {
        success: true,
        transaction: spendResult.transaction,
        inventory
      };
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw new GameError(ErrorCode.POWER_PURCHASE_FAILED, `Failed to purchase power: ${error}`);
    }
  }

  async activatePower(
    userId: string,
    powerId: string,
    sessionId: string,
    context?: any
  ): Promise<{
    success: boolean;
    activation?: PowerActivation;
    effect?: any;
    error?: string;
  }> {
    try {
      // Validate power exists
      const power = this.AVAILABLE_POWERS.find(p => p.id === powerId);
      if (!power) {
        return { success: false, error: 'Power not found' };
      }

      // Check inventory
      const inventory = await this.getPlayerInventory(userId);
      const powerInInventory = inventory.powers.find(p => p.powerId === powerId);

      if (!powerInInventory || powerInInventory.quantity <= 0) {
        return { success: false, error: 'Power not available in inventory' };
      }

      // Check game usage limits
      const gameUsageCount = inventory.activePowers.filter(
        a => a.powerId === powerId && a.sessionId === sessionId
      ).length;

      if (power.maxUsesPerGame && gameUsageCount >= power.maxUsesPerGame) {
        return { success: false, error: `Maximum uses per game (${power.maxUsesPerGame}) exceeded` };
      }

      // Create activation
      const activation: PowerActivation = {
        id: this.generateActivationId(),
        userId,
        powerId,
        sessionId,
        activatedAt: new Date(),
        expiresAt: power.duration ? new Date(Date.now() + power.duration * 1000) : undefined,
        used: false,
        effect: await this.calculatePowerEffect(power, context)
      };

      // Update inventory
      powerInInventory.quantity -= 1;
      inventory.activePowers.push(activation);
      inventory.lastUpdated = new Date();

      await this.savePlayerInventory(inventory);

      return {
        success: true,
        activation,
        effect: activation.effect
      };
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw new GameError(ErrorCode.POWER_ACTIVATION_FAILED, `Failed to activate power: ${error}`);
    }
  }

  async getPlayerInventory(userId: string): Promise<PlayerPowerInventory> {
    try {
      const inventoryData = await this.dataStore.get(`power_inventory:${userId}`);
      
      if (!inventoryData) {
        const newInventory: PlayerPowerInventory = {
          userId,
          powers: [],
          activePowers: [],
          lastUpdated: new Date()
        };
        
        await this.savePlayerInventory(newInventory);
        return newInventory;
      }

      const inventory = JSON.parse(inventoryData);
      
      // Clean up expired activations
      inventory.activePowers = inventory.activePowers.filter((activation: PowerActivation) => {
        if (!activation.expiresAt) return true;
        return new Date(activation.expiresAt) > new Date();
      });

      return inventory;
    } catch (error) {
      throw new GameError(ErrorCode.INVENTORY_RETRIEVAL_FAILED, `Failed to get player inventory: ${error}`);
    }
  }

  async getActivePowers(userId: string, sessionId: string): Promise<PowerActivation[]> {
    try {
      const inventory = await this.getPlayerInventory(userId);
      return inventory.activePowers.filter(
        activation => activation.sessionId === sessionId && !activation.used
      );
    } catch (error) {
      throw new GameError(ErrorCode.ACTIVE_POWERS_FAILED, `Failed to get active powers: ${error}`);
    }
  }

  async consumePower(activationId: string): Promise<void> {
    try {
      // Find the activation across all inventories (this could be optimized)
      const activation = await this.findActivation(activationId);
      if (!activation) {
        throw new GameError(ErrorCode.ACTIVATION_NOT_FOUND, 'Power activation not found');
      }

      const inventory = await this.getPlayerInventory(activation.userId);
      const activationIndex = inventory.activePowers.findIndex(a => a.id === activationId);
      
      if (activationIndex !== -1) {
        inventory.activePowers[activationIndex].used = true;
        inventory.lastUpdated = new Date();
        await this.savePlayerInventory(inventory);
      }
    } catch (error) {
      if (error instanceof GameError) throw error;
      throw new GameError(ErrorCode.POWER_CONSUMPTION_FAILED, `Failed to consume power: ${error}`);
    }
  }

  async getPowerMarketplaceStats(): Promise<{
    totalPowersAvailable: number;
    powersByCategory: Record<string, number>;
    powersByRarity: Record<string, number>;
    averageCost: number;
    mostPopular: string[];
  }> {
    try {
      const powers = this.AVAILABLE_POWERS;
      
      const powersByCategory = powers.reduce((acc, power) => {
        acc[power.category] = (acc[power.category] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      const powersByRarity = powers.reduce((acc, power) => {
        acc[power.rarity] = (acc[power.rarity] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      const averageCost = powers.reduce((sum, power) => sum + power.cost, 0) / powers.length;

      // This would typically come from usage analytics
      const mostPopular = ['extra_time', 'double_votes', 'vote_shield'];

      return {
        totalPowersAvailable: powers.length,
        powersByCategory,
        powersByRarity,
        averageCost,
        mostPopular
      };
    } catch (error) {
      throw new GameError(ErrorCode.MARKETPLACE_STATS_FAILED, `Failed to get marketplace stats: ${error}`);
    }
  }

  async getRecommendedPowers(
    userId: string,
    gameMode: string,
    karmaBalance: number
  ): Promise<CommentPower[]> {
    try {
      const inventory = await this.getPlayerInventory(userId);
      const ownedPowerIds = inventory.powers.map(p => p.powerId);
      
      // Filter powers by affordability and game mode suitability
      let recommendations = this.AVAILABLE_POWERS.filter(power => {
        // Must be affordable
        if (power.cost > karmaBalance) return false;
        
        // Recommend powers not already owned in large quantities
        const owned = inventory.powers.find(p => p.powerId === power.id);
        if (owned && owned.quantity >= 3) return false;
        
        return true;
      });

      // Sort by game mode relevance and cost
      recommendations = recommendations.sort((a, b) => {
        // Prioritize by game mode
        if (gameMode === 'chaosRound' && a.category === 'chaos' && b.category !== 'chaos') return -1;
        if (gameMode === 'chaosRound' && b.category === 'chaos' && a.category !== 'chaos') return 1;
        
        // Then by cost (cheaper first for accessibility)
        return a.cost - b.cost;
      });

      return recommendations.slice(0, 5); // Top 5 recommendations
    } catch (error) {
      throw new GameError(ErrorCode.RECOMMENDATIONS_FAILED, `Failed to get power recommendations: ${error}`);
    }
  }

  private async calculatePowerEffect(power: CommentPower, context?: any): Promise<any> {
    switch (power.id) {
      case 'extra_time':
        return { timeExtension: 30 };
      
      case 'double_votes':
        return { voteMultiplier: 2 };
      
      case 'chaos_trigger':
        return { triggerChaos: true };
      
      case 'vote_shield':
        return { chaosProtection: true, duration: 60 };
      
      case 'eloquence_boost':
        return { eloquenceBonus: 15 };
      
      case 'vote_magnet':
        return { bonusVotes: 2 };
      
      case 'time_freeze':
        return { freezeTimer: 15 };
      
      case 'inspiration_strike':
        return { hint: this.generateHint(context) };
      
      case 'vote_steal':
        return { stealVotes: 1, target: 'leader' };
      
      case 'karma_multiplier':
        return { karmaMultiplier: 2 };
      
      default:
        return {};
    }
  }

  private generateHint(context?: any): string {
    const hints = [
      "Try adding a personal anecdote to make it relatable",
      "Consider using wordplay or puns for humor",
      "Think about the opposite perspective for contrast",
      "Add a surprising twist to your comment",
      "Use vivid imagery to paint a picture",
      "Reference current events or pop culture",
      "Ask a thought-provoking question",
      "Use alliteration or rhyme for memorability"
    ];

    return hints[Math.floor(Math.random() * hints.length)];
  }

  private async findActivation(activationId: string): Promise<PowerActivation | null> {
    // This is a simplified search - in production, you'd maintain an activation index
    try {
      const keys = await this.dataStore.keys('power_inventory:*');
      
      for (const key of keys) {
        const inventoryData = await this.dataStore.get(key);
        if (inventoryData) {
          const inventory = JSON.parse(inventoryData);
          const activation = inventory.activePowers.find((a: PowerActivation) => a.id === activationId);
          if (activation) return activation;
        }
      }
      
      return null;
    } catch (error) {
      console.error('Error finding activation:', error);
      return null;
    }
  }

  private async savePlayerInventory(inventory: PlayerPowerInventory): Promise<void> {
    await this.dataStore.set(`power_inventory:${inventory.userId}`, JSON.stringify(inventory));
  }

  private generateActivationId(): string {
    return `act_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}