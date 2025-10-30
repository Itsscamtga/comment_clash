import { GameResponse, GameConfig } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
export interface ChaosEventDefinition {
    id: string;
    name: string;
    description: string;
    probability: number;
    effect: ChaosEffectType;
    parameters: Record<string, any>;
    duration?: number;
    canTriggerMultiple?: boolean;
}
export declare enum ChaosEffectType {
    TIME_EXTENSION = "time_extension",
    TIME_REDUCTION = "time_reduction",
    VOTE_MULTIPLIER = "vote_multiplier",
    COMMENT_LIMIT_CHANGE = "comment_limit_change",
    ANONYMOUS_MODE = "anonymous_mode",
    REVERSE_SCORING = "reverse_scoring",
    POWER_BOOST = "power_boost",
    RANDOM_ELIMINATION = "random_elimination",
    DOUBLE_TROUBLE = "double_trouble",
    WORD_LIMIT_CHAOS = "word_limit_chaos"
}
export interface ActiveChaosEvent {
    event: ChaosEventDefinition;
    triggeredAt: Date;
    expiresAt?: Date;
    triggeredBy?: string;
    sessionId: string;
    isActive: boolean;
}
export interface ChaosEventResult {
    triggered: boolean;
    event?: ActiveChaosEvent;
    previousConfig?: GameConfig;
    newConfig?: GameConfig;
    notifications: string[];
}
export declare class ChaosEventSystem {
    private dataStore;
    private chaosEvents;
    constructor(dataStore: DataStore);
    checkAndTriggerChaosEvent(sessionId: string): Promise<GameResponse<ChaosEventResult>>;
    triggerChaosEvent(sessionId: string, eventId: string, triggeredBy?: string): Promise<GameResponse<ChaosEventResult>>;
    getActiveEvents(sessionId: string): Promise<GameResponse<ActiveChaosEvent[]>>;
    expireEvents(sessionId: string): Promise<GameResponse<number>>;
    private initializeChaosEvents;
    private getAvailableEvents;
    private selectRandomEvent;
    private canTriggerEvent;
    private applyChaosEffect;
    private revertChaosEffect;
    private eliminateRandomComment;
    private storeActiveEvent;
    private generateEventNotifications;
    isEventActive(sessionId: string, eventType: ChaosEffectType): Promise<boolean>;
    getEventParameter(sessionId: string, eventType: ChaosEffectType, parameterName: string): Promise<any>;
    getChaosEventHistory(sessionId: string): Promise<GameResponse<ActiveChaosEvent[]>>;
}
