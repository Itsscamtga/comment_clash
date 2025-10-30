import { ValidationError, SessionError, SessionNotFoundError } from '../types/index.js';
import { SessionStateModel } from '../models/SessionModels.js';
import { ErrorHandler } from '../errors/GameErrors.js';
export var ChaosEffectType;
(function (ChaosEffectType) {
    ChaosEffectType["TIME_EXTENSION"] = "time_extension";
    ChaosEffectType["TIME_REDUCTION"] = "time_reduction";
    ChaosEffectType["VOTE_MULTIPLIER"] = "vote_multiplier";
    ChaosEffectType["COMMENT_LIMIT_CHANGE"] = "comment_limit_change";
    ChaosEffectType["ANONYMOUS_MODE"] = "anonymous_mode";
    ChaosEffectType["REVERSE_SCORING"] = "reverse_scoring";
    ChaosEffectType["POWER_BOOST"] = "power_boost";
    ChaosEffectType["RANDOM_ELIMINATION"] = "random_elimination";
    ChaosEffectType["DOUBLE_TROUBLE"] = "double_trouble";
    ChaosEffectType["WORD_LIMIT_CHAOS"] = "word_limit_chaos";
})(ChaosEffectType || (ChaosEffectType = {}));
export class ChaosEventSystem {
    dataStore;
    chaosEvents;
    constructor(dataStore) {
        this.dataStore = dataStore;
        this.chaosEvents = this.initializeChaosEvents();
    }
    async checkAndTriggerChaosEvent(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            // Check if chaos event should trigger (25% probability)
            const shouldTrigger = Math.random() < session.config.chaosRoundProbability;
            if (!shouldTrigger) {
                return {
                    success: true,
                    data: {
                        triggered: false,
                        notifications: []
                    }
                };
            }
            // Select random chaos event
            const availableEvents = await this.getAvailableEvents(sessionId);
            if (availableEvents.length === 0) {
                return {
                    success: true,
                    data: {
                        triggered: false,
                        notifications: ['No chaos events available']
                    }
                };
            }
            const selectedEvent = this.selectRandomEvent(availableEvents);
            const result = await this.triggerChaosEvent(sessionId, selectedEvent.id);
            return result;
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
    async triggerChaosEvent(sessionId, eventId, triggeredBy) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            const eventDefinition = this.chaosEvents.find(e => e.id === eventId);
            if (!eventDefinition) {
                throw new ValidationError(`Chaos event ${eventId} not found`);
            }
            // Check if event can be triggered
            const canTrigger = await this.canTriggerEvent(sessionId, eventDefinition);
            if (!canTrigger) {
                throw new SessionError(`Chaos event ${eventId} cannot be triggered at this time`);
            }
            // Store previous config
            const previousConfig = { ...session.config };
            // Apply chaos effect
            const effectResult = await this.applyChaosEffect(session, eventDefinition);
            // Create active chaos event
            const activeEvent = {
                event: eventDefinition,
                triggeredAt: new Date(),
                expiresAt: eventDefinition.duration ? new Date(Date.now() + eventDefinition.duration * 1000) : undefined,
                triggeredBy,
                sessionId,
                isActive: true
            };
            // Store active event
            await this.storeActiveEvent(sessionId, activeEvent);
            // Update session with new config
            await this.dataStore.setSession(sessionId, session.toJSON());
            // Generate notifications
            const notifications = this.generateEventNotifications(activeEvent, previousConfig, session.config);
            return {
                success: true,
                data: {
                    triggered: true,
                    event: activeEvent,
                    previousConfig,
                    newConfig: session.config,
                    notifications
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
    async getActiveEvents(sessionId) {
        try {
            const eventsData = await this.dataStore.get(`chaos_events:${sessionId}`);
            if (!eventsData) {
                return {
                    success: true,
                    data: []
                };
            }
            const events = JSON.parse(eventsData);
            // Filter out expired events
            const activeEvents = events.filter(event => {
                if (!event.expiresAt)
                    return true;
                return new Date(event.expiresAt) > new Date();
            });
            return {
                success: true,
                data: activeEvents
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
    async expireEvents(sessionId) {
        try {
            const activeEventsResult = await this.getActiveEvents(sessionId);
            if (!activeEventsResult.success) {
                return activeEventsResult;
            }
            const activeEvents = activeEventsResult.data;
            let expiredCount = 0;
            for (const event of activeEvents) {
                if (event.expiresAt && new Date(event.expiresAt) <= new Date()) {
                    await this.revertChaosEffect(sessionId, event);
                    expiredCount++;
                }
            }
            // Update stored events (remove expired ones)
            const remainingEvents = activeEvents.filter(event => !event.expiresAt || new Date(event.expiresAt) > new Date());
            await this.dataStore.setWithExpiry(`chaos_events:${sessionId}`, JSON.stringify(remainingEvents), 3600);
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
    initializeChaosEvents() {
        return [
            {
                id: 'time_warp_extend',
                name: 'Time Warp - Extension',
                description: 'Commenting time extended by 2 minutes!',
                probability: 0.15,
                effect: ChaosEffectType.TIME_EXTENSION,
                parameters: { additionalSeconds: 120 },
                duration: undefined // Permanent for session
            },
            {
                id: 'time_crunch',
                name: 'Time Crunch',
                description: 'Commenting time reduced by 1 minute!',
                probability: 0.10,
                effect: ChaosEffectType.TIME_REDUCTION,
                parameters: { reductionSeconds: 60 },
                duration: undefined
            },
            {
                id: 'vote_frenzy',
                name: 'Vote Frenzy',
                description: 'All votes count double for the next 3 minutes!',
                probability: 0.20,
                effect: ChaosEffectType.VOTE_MULTIPLIER,
                parameters: { multiplier: 2 },
                duration: 180
            },
            {
                id: 'word_limit_chaos',
                name: 'Word Limit Chaos',
                description: 'Comment word limit changed to 15 words maximum!',
                probability: 0.12,
                effect: ChaosEffectType.WORD_LIMIT_CHAOS,
                parameters: { newWordLimit: 15 },
                duration: undefined
            },
            {
                id: 'anonymous_mode',
                name: 'Anonymous Mode',
                description: 'All comments are now anonymous for 5 minutes!',
                probability: 0.08,
                effect: ChaosEffectType.ANONYMOUS_MODE,
                parameters: {},
                duration: 300
            },
            {
                id: 'reverse_scoring',
                name: 'Reverse Psychology',
                description: 'Lowest voted comment wins for this round!',
                probability: 0.05,
                effect: ChaosEffectType.REVERSE_SCORING,
                parameters: {},
                duration: undefined
            },
            {
                id: 'power_boost',
                name: 'Power Surge',
                description: 'Comment power probability increased to 50% for 2 minutes!',
                probability: 0.15,
                effect: ChaosEffectType.POWER_BOOST,
                parameters: { newPowerProbability: 0.50 },
                duration: 120
            },
            {
                id: 'double_trouble',
                name: 'Double Trouble',
                description: 'Users can submit a second comment!',
                probability: 0.10,
                effect: ChaosEffectType.DOUBLE_TROUBLE,
                parameters: { allowSecondComment: true },
                duration: undefined
            },
            {
                id: 'random_elimination',
                name: 'Random Elimination',
                description: 'One random comment will be eliminated from voting!',
                probability: 0.05,
                effect: ChaosEffectType.RANDOM_ELIMINATION,
                parameters: {},
                duration: undefined,
                canTriggerMultiple: false
            }
        ];
    }
    async getAvailableEvents(sessionId) {
        const activeEventsResult = await this.getActiveEvents(sessionId);
        const activeEvents = activeEventsResult.success ? activeEventsResult.data : [];
        const activeEventIds = activeEvents.map(ae => ae.event.id);
        return this.chaosEvents.filter(event => {
            // Don't trigger events that are already active (unless they allow multiple)
            if (activeEventIds.includes(event.id) && !event.canTriggerMultiple) {
                return false;
            }
            return true;
        });
    }
    selectRandomEvent(events) {
        // Weighted random selection based on probability
        const totalWeight = events.reduce((sum, event) => sum + event.probability, 0);
        let random = Math.random() * totalWeight;
        for (const event of events) {
            random -= event.probability;
            if (random <= 0) {
                return event;
            }
        }
        // Fallback to last event
        return events[events.length - 1];
    }
    async canTriggerEvent(sessionId, event) {
        const sessionData = await this.dataStore.getSession(sessionId);
        if (!sessionData)
            return false;
        const session = SessionStateModel.fromJSON(sessionData);
        // Check if session is in appropriate phase
        if (!session.canAcceptComments() && !session.canAcceptVotes()) {
            return false;
        }
        // Check if event is already active and doesn't allow multiples
        const activeEventsResult = await this.getActiveEvents(sessionId);
        if (activeEventsResult.success) {
            const activeEventIds = activeEventsResult.data.map(ae => ae.event.id);
            if (activeEventIds.includes(event.id) && !event.canTriggerMultiple) {
                return false;
            }
        }
        return true;
    }
    async applyChaosEffect(session, event) {
        switch (event.effect) {
            case ChaosEffectType.TIME_EXTENSION:
                session.config.commentTimeLimit += event.parameters.additionalSeconds;
                break;
            case ChaosEffectType.TIME_REDUCTION:
                session.config.commentTimeLimit = Math.max(60, session.config.commentTimeLimit - event.parameters.reductionSeconds);
                break;
            case ChaosEffectType.VOTE_MULTIPLIER:
                // This would be handled in the voting system
                break;
            case ChaosEffectType.COMMENT_LIMIT_CHANGE:
                session.config.maxParticipants = event.parameters.newLimit;
                break;
            case ChaosEffectType.POWER_BOOST:
                session.config.commentPowerProbability = event.parameters.newPowerProbability;
                break;
            case ChaosEffectType.WORD_LIMIT_CHAOS:
                // This would be handled in comment validation
                break;
            case ChaosEffectType.DOUBLE_TROUBLE:
                // This would be handled in comment submission logic
                break;
            case ChaosEffectType.RANDOM_ELIMINATION:
                await this.eliminateRandomComment(session.id);
                break;
            // Other effects would be handled by their respective systems
            default:
                break;
        }
    }
    async revertChaosEffect(sessionId, activeEvent) {
        const sessionData = await this.dataStore.getSession(sessionId);
        if (!sessionData)
            return;
        const session = SessionStateModel.fromJSON(sessionData);
        const event = activeEvent.event;
        // Revert effects that can be reverted
        switch (event.effect) {
            case ChaosEffectType.POWER_BOOST:
                session.config.commentPowerProbability = 0.20; // Reset to default
                break;
            // Most effects are permanent for the session or handled elsewhere
            default:
                break;
        }
        await this.dataStore.setSession(sessionId, session.toJSON());
    }
    async eliminateRandomComment(sessionId) {
        const commentsData = await this.dataStore.getComments(sessionId);
        const commentIds = Object.keys(commentsData);
        if (commentIds.length > 0) {
            const randomIndex = Math.floor(Math.random() * commentIds.length);
            const eliminatedCommentId = commentIds[randomIndex];
            // Mark comment as eliminated (don't delete, just mark)
            const commentData = commentsData[eliminatedCommentId];
            commentData.eliminated = true;
            commentData.eliminatedBy = 'chaos_event';
            await this.dataStore.addComment(sessionId, eliminatedCommentId, commentData);
        }
    }
    async storeActiveEvent(sessionId, event) {
        const activeEventsResult = await this.getActiveEvents(sessionId);
        const activeEvents = activeEventsResult.success ? activeEventsResult.data : [];
        activeEvents.push(event);
        await this.dataStore.setWithExpiry(`chaos_events:${sessionId}`, JSON.stringify(activeEvents), 3600 // 1 hour expiry
        );
    }
    generateEventNotifications(event, previousConfig, newConfig) {
        const notifications = [];
        notifications.push(`🌪️ CHAOS EVENT: ${event.event.name}`);
        notifications.push(event.event.description);
        // Add specific change notifications
        switch (event.event.effect) {
            case ChaosEffectType.TIME_EXTENSION:
                notifications.push(`⏰ Commenting time extended from ${previousConfig.commentTimeLimit}s to ${newConfig.commentTimeLimit}s`);
                break;
            case ChaosEffectType.TIME_REDUCTION:
                notifications.push(`⏰ Commenting time reduced from ${previousConfig.commentTimeLimit}s to ${newConfig.commentTimeLimit}s`);
                break;
            case ChaosEffectType.POWER_BOOST:
                notifications.push(`⚡ Comment power probability increased from ${(previousConfig.commentPowerProbability * 100).toFixed(0)}% to ${(newConfig.commentPowerProbability * 100).toFixed(0)}%`);
                break;
            default:
                break;
        }
        if (event.expiresAt) {
            const duration = Math.round((event.expiresAt.getTime() - event.triggeredAt.getTime()) / 1000);
            notifications.push(`⏳ This effect will last for ${duration} seconds`);
        }
        else {
            notifications.push(`♾️ This effect is permanent for this session`);
        }
        return notifications;
    }
    // Utility methods for external systems
    async isEventActive(sessionId, eventType) {
        const activeEventsResult = await this.getActiveEvents(sessionId);
        if (!activeEventsResult.success)
            return false;
        return activeEventsResult.data.some(event => event.event.effect === eventType && event.isActive);
    }
    async getEventParameter(sessionId, eventType, parameterName) {
        const activeEventsResult = await this.getActiveEvents(sessionId);
        if (!activeEventsResult.success)
            return null;
        const activeEvent = activeEventsResult.data.find(event => event.event.effect === eventType && event.isActive);
        return activeEvent?.event.parameters[parameterName] || null;
    }
    async getChaosEventHistory(sessionId) {
        try {
            const historyData = await this.dataStore.get(`chaos_history:${sessionId}`);
            const history = historyData ? JSON.parse(historyData) : [];
            return {
                success: true,
                data: history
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
}
