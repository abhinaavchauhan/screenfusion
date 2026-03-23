// Abstract over Redis and Memory for Room management
const redis = require('redis');

class RoomStore {
    constructor() {
        this.rooms = new Map(); // Memory fallback
        this.useRedis = false;
        this.redisClient = null;
    }

    async init() {
        if (process.env.REDIS_URL) {
            try {
                this.redisClient = redis.createClient({ url: process.env.REDIS_URL });
                await this.redisClient.connect();
                this.useRedis = true;
                console.log('Redis connected successfully.');
            } catch (err) {
                console.warn('Redis connection failed, falling back to memory store:', err.message);
                this.useRedis = false;
            }
        } else {
            console.log('REDIS_URL not provided, using memory store.');
        }
    }

    async getRoom(roomId) {
        if (this.useRedis) {
            const data = await this.redisClient.get(`room:${roomId}`);
            return data ? JSON.parse(data) : null;
        }
        return this.rooms.get(roomId) || null;
    }

    async saveRoom(roomId, roomData) {
        if (this.useRedis) {
            await this.redisClient.set(`room:${roomId}`, JSON.stringify(roomData));
        } else {
            this.rooms.set(roomId, roomData);
        }
    }

    async deleteRoom(roomId) {
        if (this.useRedis) {
            await this.redisClient.del(`room:${roomId}`);
        } else {
            this.rooms.delete(roomId);
        }
    }
}

module.exports = new RoomStore();
