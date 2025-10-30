import { CommentPower, PowerEffect, GameResponse, CommentSubmission } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
import { PowerEffectModel } from '../models/PlayerModels.js';
import { CommentSubmissionModel } from '../models/SessionModels.js';
import { ChaosEventSystem } from './ChaosEventSystem.js';
export interface PowerActivationRequest {
    sessionId: string;
    userId: string;
    powerType: CommentPower;
    targetCommentId?: string;
}
export interface PowerActivationResult {
    success: boolean;
    powerUsed: PowerEffect;
    effectsApplied: string[];
    karmaSpent: number;
    expiresAt?: Date;
}
export interface ActivePower {
    id: string;
    userId: string;
    sessionId: string;
    powerType: CommentPower;
    activatedAt: Date;
    expiresAt?: Date;
    targetCommentId?: string;
    effectsApplied: string[];
    isActive: boolean;
}
export declare class CommentPowerSystem {
    private dataStore;
    private chaosEventSystem;
    private powerDefinitions;
    constructor(dataStore: DataStore, chaosEventSystem: ChaosEventSystem);
    activatePower(request: PowerActivationRequest): Promise<GameResponse<PowerActivationResult>>;
    assignRandomPower(comment: CommentSubmissionModel): Promise<GameResponse<CommentSubmission>>;
    getActivePowers(sessionId: string, userId?: string): Promise<GameResponse<ActivePower[]>>;
    isPowerActive(sessionId: string, userId: string, powerType: CommentPower): Promise<boolean>;
    expirePowers(sessionId: string): Promise<GameResponse<number>>;
    getPowerEffectForVoting(sessionId: string, userId: string): Promise<{
        isDoubleVote: boolean;
        voteMultiplier: number;
    }>;
    getExtraTimeForUser(sessionId: string, userId: string): Promise<number>;
    canTriggerChaos(sessionId: string, userId: string): Promise<boolean>;
    private initializePowerDefinitions;
    private validatePowerActivation;
    private checkKarmaBalance;
    private applyPowerEffects;
    private applyExtraTime;
    private triggerChaosEvent;
    private deductKarma;
    private storeActivePower;
    private getPowerExpiry;
    private revertPowerEffects;
    getPowerStatistics(sessionId: string): Promise<GameResponse<any>>;
    getAvailablePowers(): Promise<PowerEffectModel[]>;
    getPowerDefinition(powerType: CommentPower): Promise<PowerEffectModel | null>;
}
