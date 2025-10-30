import { PlayerRole, CommentPower, ValidationError } from '../types/index.js';
export class PlayerModel {
    userId;
    username;
    role;
    stats;
    karmaBalance;
    joinedAt;
    constructor(data) {
        this.userId = data.userId || '';
        this.username = data.username || '';
        this.role = data.role || PlayerRole.NEWCOMER;
        this.stats = data.stats || PlayerModel.getDefaultStats();
        this.karmaBalance = data.karmaBalance || 100; // Starting karma
        this.joinedAt = data.joinedAt || new Date();
        this.validate();
    }
    static getDefaultStats() {
        return {
            totalGames: 0,
            wins: 0,
            totalVotes: 0,
            averageEloquenceScore: 0,
            winStreak: 0,
            bestWinStreak: 0,
            achievements: []
        };
    }
    validate() {
        if (!this.userId) {
            throw new ValidationError('User ID is required');
        }
        if (!this.username || this.username.trim().length === 0) {
            throw new ValidationError('Username is required');
        }
        if (this.username.length > 50) {
            throw new ValidationError('Username cannot exceed 50 characters');
        }
        if (!Object.values(PlayerRole).includes(this.role)) {
            throw new ValidationError('Invalid player role');
        }
        if (this.karmaBalance < 0) {
            throw new ValidationError('Karma balance cannot be negative');
        }
        this.validateStats();
    }
    validateStats() {
        if (this.stats.totalGames < 0) {
            throw new ValidationError('Total games cannot be negative');
        }
        if (this.stats.wins < 0) {
            throw new ValidationError('Wins cannot be negative');
        }
        if (this.stats.wins > this.stats.totalGames) {
            throw new ValidationError('Wins cannot exceed total games');
        }
        if (this.stats.totalVotes < 0) {
            throw new ValidationError('Total votes cannot be negative');
        }
        if (this.stats.averageEloquenceScore < 0 || this.stats.averageEloquenceScore > 100) {
            throw new ValidationError('Average eloquence score must be between 0 and 100');
        }
        if (this.stats.winStreak < 0) {
            throw new ValidationError('Win streak cannot be negative');
        }
        if (this.stats.bestWinStreak < 0) {
            throw new ValidationError('Best win streak cannot be negative');
        }
    }
    getWinRate() {
        return this.stats.totalGames > 0 ? this.stats.wins / this.stats.totalGames : 0;
    }
    canEvolveRole() {
        switch (this.role) {
            case PlayerRole.NEWCOMER:
                if (this.stats.wins >= 1) {
                    return PlayerRole.WORDSMITH;
                }
                break;
            case PlayerRole.WORDSMITH:
                if (this.stats.wins >= 5 && this.stats.averageEloquenceScore >= 70) {
                    return PlayerRole.DEBATE_MASTER;
                }
                break;
            case PlayerRole.DEBATE_MASTER:
                if (this.stats.wins >= 15 && this.stats.bestWinStreak >= 3 && this.stats.averageEloquenceScore >= 85) {
                    return PlayerRole.LEGEND;
                }
                break;
            case PlayerRole.LEGEND:
                // Already at max role
                break;
        }
        return null;
    }
    addWin(eloquenceScore) {
        this.stats.wins++;
        this.stats.winStreak++;
        this.stats.bestWinStreak = Math.max(this.stats.bestWinStreak, this.stats.winStreak);
        this.updateEloquenceScore(eloquenceScore);
        this.awardKarma(50); // Win bonus
    }
    addLoss() {
        this.stats.winStreak = 0;
        this.awardKarma(10); // Participation bonus
    }
    updateEloquenceScore(newScore) {
        const totalScore = this.stats.averageEloquenceScore * this.stats.totalGames + newScore;
        this.stats.totalGames++;
        this.stats.averageEloquenceScore = totalScore / this.stats.totalGames;
    }
    awardKarma(amount) {
        this.karmaBalance += amount;
    }
    spendKarma(amount) {
        if (this.karmaBalance >= amount) {
            this.karmaBalance -= amount;
            return true;
        }
        return false;
    }
    addAchievement(achievement) {
        if (!this.stats.achievements.includes(achievement)) {
            this.stats.achievements.push(achievement);
        }
    }
    toJSON() {
        return {
            userId: this.userId,
            username: this.username,
            role: this.role,
            stats: this.stats,
            karmaBalance: this.karmaBalance,
            joinedAt: this.joinedAt.toISOString()
        };
    }
    static fromJSON(data) {
        return new PlayerModel({
            ...data,
            joinedAt: new Date(data.joinedAt)
        });
    }
}
export class PowerEffectModel {
    type;
    description;
    karmaCost;
    isActive;
    constructor(data) {
        this.type = data.type || CommentPower.DOUBLE_VOTES;
        this.description = data.description || '';
        this.karmaCost = data.karmaCost || 0;
        this.isActive = data.isActive || false;
        this.validate();
    }
    validate() {
        if (!Object.values(CommentPower).includes(this.type)) {
            throw new ValidationError('Invalid comment power type');
        }
        if (!this.description) {
            throw new ValidationError('Power description is required');
        }
        if (this.karmaCost < 0) {
            throw new ValidationError('Karma cost cannot be negative');
        }
    }
    static getAvailablePowers() {
        return [
            new PowerEffectModel({
                type: CommentPower.DOUBLE_VOTES,
                description: 'Your votes count double in this session',
                karmaCost: 30,
                isActive: false
            }),
            new PowerEffectModel({
                type: CommentPower.EXTRA_TIME,
                description: 'Get an extra 60 seconds for commenting',
                karmaCost: 25,
                isActive: false
            }),
            new PowerEffectModel({
                type: CommentPower.CHAOS_TRIGGER,
                description: 'Manually trigger a chaos event',
                karmaCost: 50,
                isActive: false
            })
        ];
    }
    toJSON() {
        return {
            type: this.type,
            description: this.description,
            karmaCost: this.karmaCost,
            isActive: this.isActive
        };
    }
    static fromJSON(data) {
        return new PowerEffectModel(data);
    }
}
export class LeaderboardEntryModel {
    userId;
    username;
    score;
    rank;
    eloquenceScore;
    constructor(data) {
        this.userId = data.userId || '';
        this.username = data.username || '';
        this.score = data.score || 0;
        this.rank = data.rank || 0;
        this.eloquenceScore = data.eloquenceScore;
        this.validate();
    }
    validate() {
        if (!this.userId) {
            throw new ValidationError('User ID is required');
        }
        if (!this.username) {
            throw new ValidationError('Username is required');
        }
        if (this.score < 0) {
            throw new ValidationError('Score cannot be negative');
        }
        if (this.rank < 1) {
            throw new ValidationError('Rank must be at least 1');
        }
        if (this.eloquenceScore !== undefined && (this.eloquenceScore < 0 || this.eloquenceScore > 100)) {
            throw new ValidationError('Eloquence score must be between 0 and 100');
        }
    }
    toJSON() {
        return {
            userId: this.userId,
            username: this.username,
            score: this.score,
            rank: this.rank,
            eloquenceScore: this.eloquenceScore
        };
    }
    static fromJSON(data) {
        return new LeaderboardEntryModel(data);
    }
}
export class TimeCapsuleModel {
    id;
    weekOf;
    topComments;
    topicTags;
    createdAt;
    constructor(data) {
        this.id = data.id || this.generateTimeCapsuleId();
        this.weekOf = data.weekOf || this.getWeekStart(new Date());
        this.topComments = data.topComments || [];
        this.topicTags = data.topicTags || [];
        this.createdAt = data.createdAt || new Date();
        this.validate();
    }
    generateTimeCapsuleId() {
        const weekKey = this.formatWeekKey(this.weekOf);
        return `timecapsule_${weekKey}`;
    }
    getWeekStart(date) {
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day;
        return new Date(d.setDate(diff));
    }
    formatWeekKey(date) {
        const year = date.getFullYear();
        const week = this.getWeekNumber(date);
        return `${year}_W${week.toString().padStart(2, '0')}`;
    }
    getWeekNumber(date) {
        const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    }
    validate() {
        if (!this.id) {
            throw new ValidationError('Time capsule ID is required');
        }
        if (this.topComments.length > 50) {
            throw new ValidationError('Time capsule cannot contain more than 50 comments');
        }
        if (this.topicTags.length > 20) {
            throw new ValidationError('Time capsule cannot have more than 20 topic tags');
        }
    }
    addComment(comment) {
        if (this.topComments.length >= 50) {
            throw new ValidationError('Time capsule is full');
        }
        this.topComments.push(comment);
    }
    addTopicTag(tag) {
        if (!this.topicTags.includes(tag) && this.topicTags.length < 20) {
            this.topicTags.push(tag);
        }
    }
    getWeekKey() {
        return this.formatWeekKey(this.weekOf);
    }
    toJSON() {
        return {
            id: this.id,
            weekOf: this.weekOf.toISOString(),
            topComments: this.topComments,
            topicTags: this.topicTags,
            createdAt: this.createdAt.toISOString()
        };
    }
    static fromJSON(data) {
        return new TimeCapsuleModel({
            ...data,
            weekOf: new Date(data.weekOf),
            createdAt: new Date(data.createdAt)
        });
    }
}
// Scoring utilities
export class ScoringUtils {
    static calculateFinalScore(voteCount, eloquenceScore) {
        let score = voteCount * 10; // Base score from votes
        if (eloquenceScore) {
            score += eloquenceScore * 0.5; // Eloquence bonus
        }
        return Math.round(score);
    }
    static calculateEloquenceScore(content) {
        // Simple eloquence scoring algorithm
        let score = 50; // Base score
        const wordCount = content.trim().split(/\s+/).length;
        const sentenceCount = content.split(/[.!?]+/).filter(s => s.trim().length > 0).length;
        const avgWordsPerSentence = wordCount / Math.max(sentenceCount, 1);
        // Word count scoring (optimal range: 20-100 words)
        if (wordCount >= 20 && wordCount <= 100) {
            score += 20;
        }
        else if (wordCount > 100) {
            score += Math.max(0, 20 - (wordCount - 100) * 0.2);
        }
        // Sentence structure scoring
        if (avgWordsPerSentence >= 8 && avgWordsPerSentence <= 20) {
            score += 15;
        }
        // Vocabulary diversity
        const uniqueWords = new Set(content.toLowerCase().split(/\s+/)).size;
        const diversityRatio = uniqueWords / wordCount;
        if (diversityRatio > 0.7) {
            score += 15;
        }
        return Math.min(100, Math.max(0, score));
    }
    static determineWinner(entries) {
        if (entries.length === 0)
            return null;
        // Sort by score descending, then by eloquence score descending
        const sorted = entries.sort((a, b) => {
            if (a.score !== b.score) {
                return b.score - a.score;
            }
            return (b.eloquenceScore || 0) - (a.eloquenceScore || 0);
        });
        return sorted[0];
    }
    static calculateRankings(entries) {
        const sorted = entries.sort((a, b) => b.score - a.score);
        let currentRank = 1;
        for (let i = 0; i < sorted.length; i++) {
            if (i > 0 && sorted[i].score < sorted[i - 1].score) {
                currentRank = i + 1;
            }
            sorted[i].rank = currentRank;
        }
        return sorted;
    }
}
