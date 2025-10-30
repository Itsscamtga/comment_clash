import { KarmaSystem } from './KarmaSystem';
import { DataStore } from '../storage/DataStore';
export interface CommentPower {
    id: string;
    name: string;
    description: string;
    cost: number;
    duration?: number;
    category: 'offensive' | 'defensive' | 'utility' | 'chaos';
    rarity: 'common' | 'rare' | 'epic' | 'legendary';
    cooldown?: number;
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
export declare class PowerMarketplace {
    private karmaSystem;
    private dataStore;
    private readonly AVAILABLE_POWERS;
    constructor(karmaSystem: KarmaSystem, dataStore: DataStore);
    getAvailablePowers(): Promise<CommentPower[]>;
    getPowersByCategory(category: CommentPower['category']): Promise<CommentPower[]>;
    getPowersByRarity(rarity: CommentPower['rarity']): Promise<CommentPower[]>;
    purchasePower(userId: string, powerId: string, quantity?: number): Promise<{
        success: boolean;
        transaction?: any;
        inventory?: PlayerPowerInventory;
        error?: string;
    }>;
    activatePower(userId: string, powerId: string, sessionId: string, context?: any): Promise<{
        success: boolean;
        activation?: PowerActivation;
        effect?: any;
        error?: string;
    }>;
    getPlayerInventory(userId: string): Promise<PlayerPowerInventory>;
    getActivePowers(userId: string, sessionId: string): Promise<PowerActivation[]>;
    consumePower(activationId: string): Promise<void>;
    getPowerMarketplaceStats(): Promise<{
        totalPowersAvailable: number;
        powersByCategory: Record<string, number>;
        powersByRarity: Record<string, number>;
        averageCost: number;
        mostPopular: string[];
    }>;
    getRecommendedPowers(userId: string, gameMode: string, karmaBalance: number): Promise<CommentPower[]>;
    private calculatePowerEffect;
    private generateHint;
    private findActivation;
    private savePlayerInventory;
    private generateActivationId;
}
