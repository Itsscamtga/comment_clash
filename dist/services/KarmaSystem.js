import { GameError, ErrorCode } from '../errors/GameErrors';
export class KarmaSystem {
    dataStore;
    earningRules;
    DEFAULT_EARNING_RULES = {
        participation: 10,
        winBonus: 25,
        eloquenceBonus: 15,
        votesReceivedMultiplier: 5,
        streakBonus: 10,
        achievementBonus: 50,
        dailyLoginBonus: 5
    };
    constructor(dataStore, earningRules = this.DEFAULT_EARNING_RULES) {
        this.dataStore = dataStore;
        this.earningRules = earningRules;
    }
    async getKarmaBalance(userId) {
        try {
            const balanceData = await this.dataStore.get(`karma:${userId}`);
            if (!balanceData) {
                // Initialize new karma balance
                const newBalance = {
                    userId,
                    currentBalance: 0,
                    totalEarned: 0,
                    totalSpent: 0,
                    lastUpdated: new Date(),
                    transactions: []
                };
                await this.saveKarmaBalance(newBalance);
                return newBalance;
            }
            return JSON.parse(balanceData);
        }
        catch (error) {
            throw new GameError(ErrorCode.KARMA_RETRIEVAL_FAILED, `Failed to get karma balance: ${error}`);
        }
    }
    async earnKarma(userId, amount, reason, sessionId) {
        try {
            if (amount <= 0) {
                throw new GameError(ErrorCode.INVALID_KARMA_AMOUNT, 'Karma amount must be positive');
            }
            const balance = await this.getKarmaBalance(userId);
            const transaction = {
                id: this.generateTransactionId(),
                userId,
                amount,
                type: 'earned',
                reason,
                sessionId,
                timestamp: new Date(),
                balanceAfter: balance.currentBalance + amount
            };
            // Update balance
            balance.currentBalance += amount;
            balance.totalEarned += amount;
            balance.lastUpdated = new Date();
            balance.transactions.unshift(transaction); // Add to beginning
            balance.transactions = balance.transactions.slice(0, 100); // Keep last 100 transactions
            await this.saveKarmaBalance(balance);
            return transaction;
        }
        catch (error) {
            if (error instanceof GameError)
                throw error;
            throw new GameError(ErrorCode.KARMA_EARN_FAILED, `Failed to earn karma: ${error}`);
        }
    }
    async spendKarma(userId, amount, reason, sessionId) {
        try {
            if (amount <= 0) {
                return { success: false, error: 'Karma amount must be positive' };
            }
            const balance = await this.getKarmaBalance(userId);
            if (balance.currentBalance < amount) {
                return { success: false, error: 'Insufficient karma balance' };
            }
            const transaction = {
                id: this.generateTransactionId(),
                userId,
                amount: -amount,
                type: 'spent',
                reason,
                sessionId,
                timestamp: new Date(),
                balanceAfter: balance.currentBalance - amount
            };
            // Update balance
            balance.currentBalance -= amount;
            balance.totalSpent += amount;
            balance.lastUpdated = new Date();
            balance.transactions.unshift(transaction);
            balance.transactions = balance.transactions.slice(0, 100);
            await this.saveKarmaBalance(balance);
            return { success: true, transaction };
        }
        catch (error) {
            if (error instanceof GameError)
                throw error;
            throw new GameError(ErrorCode.KARMA_SPEND_FAILED, `Failed to spend karma: ${error}`);
        }
    }
    async calculateGameKarma(gameResult) {
        const breakdown = {};
        let totalKarma = 0;
        // Base participation karma
        breakdown.participation = this.earningRules.participation;
        totalKarma += breakdown.participation;
        // Win bonus
        if (gameResult.won) {
            breakdown.winBonus = this.earningRules.winBonus;
            totalKarma += breakdown.winBonus;
        }
        // Eloquence bonus (for scores above 70)
        if (gameResult.eloquenceScore > 70) {
            const eloquenceBonus = Math.floor((gameResult.eloquenceScore - 70) / 10) * this.earningRules.eloquenceBonus;
            breakdown.eloquenceBonus = eloquenceBonus;
            totalKarma += eloquenceBonus;
        }
        // Votes received bonus
        if (gameResult.votesReceived > 0) {
            breakdown.votesBonus = gameResult.votesReceived * this.earningRules.votesReceivedMultiplier;
            totalKarma += breakdown.votesBonus;
        }
        // Streak bonus (for streaks of 3+)
        if (gameResult.currentStreak >= 3) {
            breakdown.streakBonus = Math.floor(gameResult.currentStreak / 3) * this.earningRules.streakBonus;
            totalKarma += breakdown.streakBonus;
        }
        // Achievement bonuses
        if (gameResult.achievements.length > 0) {
            breakdown.achievementBonus = gameResult.achievements.length * this.earningRules.achievementBonus;
            totalKarma += breakdown.achievementBonus;
        }
        return { totalKarma, breakdown };
    }
    async awardGameKarma(gameResult) {
        try {
            const karmaCalculation = await this.calculateGameKarma(gameResult);
            const reason = `Game participation (${Object.entries(karmaCalculation.breakdown)
                .filter(([_, amount]) => amount > 0)
                .map(([type, amount]) => `${type}: ${amount}`)
                .join(', ')})`;
            return await this.earnKarma(gameResult.userId, karmaCalculation.totalKarma, reason, gameResult.sessionId);
        }
        catch (error) {
            if (error instanceof GameError)
                throw error;
            throw new GameError(ErrorCode.KARMA_AWARD_FAILED, `Failed to award game karma: ${error}`);
        }
    }
    async awardDailyLoginBonus(userId) {
        try {
            const lastLoginKey = `last_login:${userId}`;
            const lastLoginData = await this.dataStore.get(lastLoginKey);
            const today = new Date().toDateString();
            if (lastLoginData === today) {
                return null; // Already awarded today
            }
            await this.dataStore.set(lastLoginKey, today);
            return await this.earnKarma(userId, this.earningRules.dailyLoginBonus, 'Daily login bonus');
        }
        catch (error) {
            console.error(`Failed to award daily login bonus for ${userId}:`, error);
            return null;
        }
    }
    async getKarmaLeaderboard(limit = 10) {
        try {
            // This would typically be optimized with a proper leaderboard data structure
            const allBalances = await this.getAllKarmaBalances();
            const leaderboard = allBalances
                .sort((a, b) => b.currentBalance - a.currentBalance)
                .slice(0, limit)
                .map((balance, index) => ({
                userId: balance.userId,
                currentBalance: balance.currentBalance,
                totalEarned: balance.totalEarned,
                rank: index + 1
            }));
            return leaderboard;
        }
        catch (error) {
            throw new GameError(ErrorCode.LEADERBOARD_FAILED, `Failed to get karma leaderboard: ${error}`);
        }
    }
    async getTransactionHistory(userId, limit = 20, type) {
        try {
            const balance = await this.getKarmaBalance(userId);
            let transactions = balance.transactions;
            if (type) {
                transactions = transactions.filter(t => t.type === type);
            }
            return transactions.slice(0, limit);
        }
        catch (error) {
            throw new GameError(ErrorCode.TRANSACTION_HISTORY_FAILED, `Failed to get transaction history: ${error}`);
        }
    }
    async validateKarmaSpending(userId, amount) {
        try {
            const balance = await this.getKarmaBalance(userId);
            if (amount <= 0) {
                return { valid: false, currentBalance: balance.currentBalance, error: 'Amount must be positive' };
            }
            if (balance.currentBalance < amount) {
                return {
                    valid: false,
                    currentBalance: balance.currentBalance,
                    error: `Insufficient balance. Required: ${amount}, Available: ${balance.currentBalance}`
                };
            }
            return { valid: true, currentBalance: balance.currentBalance };
        }
        catch (error) {
            throw new GameError(ErrorCode.KARMA_VALIDATION_FAILED, `Failed to validate karma spending: ${error}`);
        }
    }
    async transferKarma(fromUserId, toUserId, amount, reason) {
        try {
            // Validate sender has sufficient karma
            const validation = await this.validateKarmaSpending(fromUserId, amount);
            if (!validation.valid) {
                return { success: false, error: validation.error };
            }
            // Perform transfer
            const spendResult = await this.spendKarma(fromUserId, amount, `Transfer to user: ${reason}`);
            if (!spendResult.success) {
                return { success: false, error: spendResult.error };
            }
            const earnTransaction = await this.earnKarma(toUserId, amount, `Transfer from user: ${reason}`);
            return {
                success: true,
                transactions: [spendResult.transaction, earnTransaction]
            };
        }
        catch (error) {
            if (error instanceof GameError)
                throw error;
            throw new GameError(ErrorCode.KARMA_TRANSFER_FAILED, `Failed to transfer karma: ${error}`);
        }
    }
    async saveKarmaBalance(balance) {
        await this.dataStore.set(`karma:${balance.userId}`, JSON.stringify(balance));
    }
    async getAllKarmaBalances() {
        // This is a simplified implementation - in production, you'd use a more efficient query
        const keys = await this.dataStore.keys('karma:*');
        const balances = [];
        for (const key of keys) {
            const data = await this.dataStore.get(key);
            if (data) {
                balances.push(JSON.parse(data));
            }
        }
        return balances;
    }
    generateTransactionId() {
        return `txn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}
