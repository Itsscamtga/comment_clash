import { CommentPower, ValidationError, SessionError, SessionNotFoundError, InsufficientKarmaError } from '../types/index.js';
import { PowerEffectModel } from '../models/PlayerModels.js';
import { SessionStateModel } from '../models/SessionModels.js';
import { ChaosEffectType } from './ChaosEventSystem.js';
import { ErrorHandler } from '../errors/GameErrors.js';
export class CommentPowerSystem {
    dataStore;
    chaosEventSystem;
    powerDefinitions;
    constructor(dataStore, chaosEventSystem) {
        this.dataStore = dataStore;
        this.chaosEventSystem = chaosEventSystem;
        this.powerDefinitions = this.initializePowerDefinitions();
    }
    async activatePower(request) {
        try {
            // Validate session and user
            const validationResult = await this.validatePowerActivation(request);
            if (!validationResult.success) {
                return validationResult;
            }
            // Get power definition
            const powerDefinition = this.powerDefinitions.get(request.powerType);
            if (!powerDefinition) {
                throw new ValidationError(`Unknown power type: ${request.powerType}`);
            }
            // Check karma balance
            const karmaCheck = await this.checkKarmaBalance(request.userId, powerDefinition.karmaCost);
            if (!karmaCheck.success) {
                return karmaCheck;
            }
            // Apply power effects
            const effectResult = await this.applyPowerEffects(request, powerDefinition);
            if (!effectResult.success) {
                return effectResult;
            }
            // Deduct karma
            await this.deductKarma(request.userId, powerDefinition.karmaCost);
            // Store active power
            const activePower = await this.storeActivePower(request, powerDefinition, effectResult.data);
            return {
                success: true,
                data: {
                    success: true,
                    powerUsed: powerDefinition,
                    effectsApplied: effectResult.data.effectsApplied,
                    karmaSpent: powerDefinition.karmaCost,
                    expiresAt: activePower.expiresAt
                }
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async assignRandomPower(comment) {
        try {
            const sessionData = await this.dataStore.getSession(comment.sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(comment.sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            // Check if chaos event is boosting power probability
            const isPowerBoosted = await this.chaosEventSystem.isEventActive(comment.sessionId, ChaosEffectType.POWER_BOOST);
            let powerProbability = session.config.commentPowerProbability;
            if (isPowerBoosted) {
                const boostedProbability = await this.chaosEventSystem.getEventParameter(comment.sessionId, ChaosEffectType.POWER_BOOST, 'newPowerProbability');
                powerProbability = boostedProbability || powerProbability;
            }
            // Check if power should be assigned (20% base probability)
            const shouldAssignPower = Math.random() < powerProbability;
            if (!shouldAssignPower) {
                return {
                    success: true,
                    data: comment
                };
            }
            // Select random power
            const availablePowers = Array.from(this.powerDefinitions.keys());
            const randomPower = availablePowers[Math.floor(Math.random() * availablePowers.length)];
            // Assign power to comment
            comment.hasPower = true;
            comment.powerType = randomPower;
            // Update comment in storage
            await this.dataStore.addComment(comment.sessionId, comment.id, comment.toJSON());
            return {
                success: true,
                data: comment
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getActivePowers(sessionId, userId) {
        try {
            const key = userId ? `active_powers:${sessionId}:${userId}` : `active_powers:${sessionId}`;
            const powersData = await this.dataStore.get(key);
            if (!powersData) {
                return {
                    success: true,
                    data: []
                };
            }
            const powers = JSON.parse(powersData);
            // Filter out expired powers
            const activePowers = powers.filter(power => {
                if (!power.expiresAt)
                    return true;
                return new Date(power.expiresAt) > new Date();
            });
            return {
                success: true,
                data: activePowers
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async isPowerActive(sessionId, userId, powerType) {
        const activePowersResult = await this.getActivePowers(sessionId, userId);
        if (!activePowersResult.success)
            return false;
        return activePowersResult.data.some(power => power.powerType === powerType && power.isActive);
    }
    async expirePowers(sessionId) {
        try {
            const activePowersResult = await this.getActivePowers(sessionId);
            if (!activePowersResult.success) {
                return activePowersResult;
            }
            const activePowers = activePowersResult.data;
            let expiredCount = 0;
            for (const power of activePowers) {
                if (power.expiresAt && new Date(power.expiresAt) <= new Date()) {
                    await this.revertPowerEffects(power);
                    expiredCount++;
                }
            }
            // Update stored powers (remove expired ones)
            const remainingPowers = activePowers.filter(power => !power.expiresAt || new Date(power.expiresAt) > new Date());
            await this.dataStore.setWithExpiry(`active_powers:${sessionId}`, JSON.stringify(remainingPowers), 3600);
            return {
                success: true,
                data: expiredCount
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getPowerEffectForVoting(sessionId, userId) {
        const hasDoubleVotes = await this.isPowerActive(sessionId, userId, CommentPower.DOUBLE_VOTES);
        // Check for chaos event vote multiplier
        const isVoteFrenzy = await this.chaosEventSystem.isEventActive(sessionId, ChaosEffectType.VOTE_MULTIPLIER);
        let voteMultiplier = 1;
        if (isVoteFrenzy) {
            const multiplier = await this.chaosEventSystem.getEventParameter(sessionId, ChaosEffectType.VOTE_MULTIPLIER, 'multiplier');
            voteMultiplier = multiplier || 1;
        }
        return {
            isDoubleVote: hasDoubleVotes,
            voteMultiplier: hasDoubleVotes ? 2 * voteMultiplier : voteMultiplier
        };
    }
    async getExtraTimeForUser(sessionId, userId) {
        const hasExtraTime = await this.isPowerActive(sessionId, userId, CommentPower.EXTRA_TIME);
        return hasExtraTime ? 60 : 0; // 60 seconds extra time
    }
    async canTriggerChaos(sessionId, userId) {
        return await this.isPowerActive(sessionId, userId, CommentPower.CHAOS_TRIGGER);
    }
    initializePowerDefinitions() {
        const definitions = new Map();
        definitions.set(CommentPower.DOUBLE_VOTES, new PowerEffectModel({
            type: CommentPower.DOUBLE_VOTES,
            description: 'Your votes count double in this session',
            karmaCost: 30,
            isActive: false
        }));
        definitions.set(CommentPower.EXTRA_TIME, new PowerEffectModel({
            type: CommentPower.EXTRA_TIME,
            description: 'Get an extra 60 seconds for commenting',
            karmaCost: 25,
            isActive: false
        }));
        definitions.set(CommentPower.CHAOS_TRIGGER, new PowerEffectModel({
            type: CommentPower.CHAOS_TRIGGER,
            description: 'Manually trigger a chaos event',
            karmaCost: 50,
            isActive: false
        }));
        return definitions;
    }
    async validatePowerActivation(request) {
        // Check if session exists
        const sessionData = await this.dataStore.getSession(request.sessionId);
        if (!sessionData) {
            throw new SessionNotFoundError(request.sessionId);
        }
        const session = SessionStateModel.fromJSON(sessionData);
        // Check if user is participant
        if (!session.participants.includes(request.userId)) {
            throw new SessionError(`User ${request.userId} is not a participant in session ${request.sessionId}`);
        }
        // Check if session is in appropriate phase
        if (!session.canAcceptComments() && !session.canAcceptVotes()) {
            throw new SessionError('Powers cannot be activated in current session phase');
        }
        // Check if power is already active for user
        const isAlreadyActive = await this.isPowerActive(request.sessionId, request.userId, request.powerType);
        if (isAlreadyActive) {
            throw new ValidationError(`Power ${request.powerType} is already active for user ${request.userId}`);
        }
        return {
            success: true,
            data: true
        };
    }
    async checkKarmaBalance(userId, requiredKarma) {
        const playerData = await this.dataStore.getPlayer(userId);
        if (!playerData) {
            throw new ValidationError(`Player ${userId} not found`);
        }
        if (playerData.karmaBalance < requiredKarma) {
            throw new InsufficientKarmaError(requiredKarma, playerData.karmaBalance);
        }
        return {
            success: true,
            data: true
        };
    }
    async applyPowerEffects(request, powerDefinition) {
        const effectsApplied = [];
        switch (request.powerType) {
            case CommentPower.DOUBLE_VOTES:
                effectsApplied.push('Votes will count double for this session');
                break;
            case CommentPower.EXTRA_TIME:
                effectsApplied.push('Extra 60 seconds added to commenting time');
                await this.applyExtraTime(request.sessionId, request.userId);
                break;
            case CommentPower.CHAOS_TRIGGER:
                effectsApplied.push('Chaos event will be triggered');
                await this.triggerChaosEvent(request.sessionId, request.userId);
                break;
            default:
                throw new ValidationError(`Unknown power type: ${request.powerType}`);
        }
        return {
            success: true,
            data: { effectsApplied }
        };
    }
    async applyExtraTime(sessionId, userId) {
        // Store user-specific extra time
        const key = `extra_time:${sessionId}:${userId}`;
        await this.dataStore.setWithExpiry(key, '60', 3600); // 60 seconds extra, expires in 1 hour
    }
    async triggerChaosEvent(sessionId, userId) {
        // Trigger a random chaos event
        await this.chaosEventSystem.checkAndTriggerChaosEvent(sessionId);
    }
    async deductKarma(userId, amount) {
        const playerData = await this.dataStore.getPlayer(userId);
        if (playerData) {
            playerData.karmaBalance -= amount;
            await this.dataStore.setPlayer(userId, playerData);
        }
    }
    async storeActivePower(request, powerDefinition, effectResult) {
        const activePower = {
            id: `power_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            userId: request.userId,
            sessionId: request.sessionId,
            powerType: request.powerType,
            activatedAt: new Date(),
            expiresAt: this.getPowerExpiry(request.powerType),
            targetCommentId: request.targetCommentId,
            effectsApplied: effectResult.effectsApplied,
            isActive: true
        };
        // Store in session-wide active powers
        const activePowersResult = await this.getActivePowers(request.sessionId);
        const activePowers = activePowersResult.success ? activePowersResult.data : [];
        activePowers.push(activePower);
        await this.dataStore.setWithExpiry(`active_powers:${request.sessionId}`, JSON.stringify(activePowers), 3600);
        // Also store user-specific active powers
        const userPowersResult = await this.getActivePowers(request.sessionId, request.userId);
        const userPowers = userPowersResult.success ? userPowersResult.data : [];
        userPowers.push(activePower);
        await this.dataStore.setWithExpiry(`active_powers:${request.sessionId}:${request.userId}`, JSON.stringify(userPowers), 3600);
        return activePower;
    }
    getPowerExpiry(powerType) {
        switch (powerType) {
            case CommentPower.DOUBLE_VOTES:
                return undefined; // Lasts for entire session
            case CommentPower.EXTRA_TIME:
                return new Date(Date.now() + 300 * 1000); // 5 minutes
            case CommentPower.CHAOS_TRIGGER:
                return undefined; // One-time effect
            default:
                return undefined;
        }
    }
    async revertPowerEffects(power) {
        switch (power.powerType) {
            case CommentPower.EXTRA_TIME:
                // Remove extra time for user
                const key = `extra_time:${power.sessionId}:${power.userId}`;
                await this.dataStore.del(key);
                break;
            // Other powers don't need explicit reversion
            default:
                break;
        }
    }
    // Utility methods for external systems
    async getPowerStatistics(sessionId) {
        try {
            const activePowersResult = await this.getActivePowers(sessionId);
            if (!activePowersResult.success) {
                return activePowersResult;
            }
            const activePowers = activePowersResult.data;
            const stats = {
                totalActivePowers: activePowers.length,
                powersByType: {},
                powersByUser: {},
                totalKarmaSpent: 0
            };
            activePowers.forEach(power => {
                // Count by type
                stats.powersByType[power.powerType] = (stats.powersByType[power.powerType] || 0) + 1;
                // Count by user
                stats.powersByUser[power.userId] = (stats.powersByUser[power.userId] || 0) + 1;
                // Calculate karma spent
                const powerDef = this.powerDefinitions.get(power.powerType);
                if (powerDef) {
                    stats.totalKarmaSpent += powerDef.karmaCost;
                }
            });
            return {
                success: true,
                data: stats
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getAvailablePowers() {
        return Array.from(this.powerDefinitions.values());
    }
    async getPowerDefinition(powerType) {
        return this.powerDefinitions.get(powerType) || null;
    }
}
