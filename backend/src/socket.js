const roomStore = require('./store/RoomStore');

module.exports = (io) => {
    // Initialize Redis if REDIS_URL exists
    roomStore.init();

    io.on('connection', (socket) => {
        console.log(`User connected: ${socket.id}`);

        // Create a new room
        socket.on('create_room', async ({ videoUrl }, callback) => {
            const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
            const roomData = {
                id: roomId,
                hostId: socket.id,
                videoUrl: videoUrl,
                devices: [socket.id],
                gridOverride: null,
                playback: {
                    isPlaying: false,
                    currentTime: 0,
                    timestamp: Date.now()
                },
                deviceSettings: {} // custom configuration for specific devices
            };

            await roomStore.saveRoom(roomId, roomData);
            socket.join(roomId);

            callback({ success: true, roomId, deviceIndex: 0 });
            console.log(`Room created: ${roomId} by host ${socket.id}`);
        });

        // Join a room
        socket.on('join_room', async ({ roomId }, callback) => {
            roomId = roomId.toUpperCase();
            const room = await roomStore.getRoom(roomId);
            if (!room) {
                return callback({ success: false, error: 'Room not found' });
            }

            if (room.devices.length >= 8) {
                return callback({ success: false, error: 'Room is full (max 8 devices)' });
            }

            if (!room.devices.includes(socket.id)) {
                room.devices.push(socket.id);
                await roomStore.saveRoom(roomId, room);
            }

            socket.join(roomId);
            const deviceIndex = room.devices.indexOf(socket.id);

            // Notify others in room
            io.to(roomId).emit('room_updated', {
                devicesCount: room.devices.length,
                devices: room.devices
            });

            callback({
                success: true,
                deviceIndex,
                devicesCount: room.devices.length,
                playback: room.playback,
                videoUrl: room.videoUrl,
                gridOverride: room.gridOverride
            });
            console.log(`User ${socket.id} joined room ${roomId}`);
        });

        // Ping mechanism for latency sync (Drift correction)
        socket.on('ping', (clientTime, callback) => {
            const serverTime = Date.now();
            callback({ clientTime, serverTime });
        });

        // Master controls play, pause, seek
        socket.on('host_control', async ({ roomId, action, currentTime }) => {
            const room = await roomStore.getRoom(roomId);
            if (!room) return;

            if (room.hostId !== socket.id) {
                return; // Only host can control playback
            }

            const serverTimestamp = Date.now();
            room.playback = {
                isPlaying: action === 'play' ? true : action === 'pause' ? false : room.playback.isPlaying,
                currentTime: currentTime,
                timestamp: serverTimestamp
            };

            await roomStore.saveRoom(roomId, room);

            // Broadcast the exact timestamp + exact video time so clients predict actual playback smoothly
            io.to(roomId).emit('sync_playback', {
                action,
                currentTime,
                serverTimestamp
            });
        });

        // Adjust grid layout dynamically
        socket.on('update_grid', async ({ roomId, gridOverride }) => {
            const room = await roomStore.getRoom(roomId);
            if (!room) return;

            if (room.hostId !== socket.id) return;

            room.gridOverride = gridOverride;
            await roomStore.saveRoom(roomId, room);

            io.to(roomId).emit('grid_updated', { gridOverride });
        });

        // Adjust specific device layout settings
        socket.on('update_device_layout', async ({ roomId, deviceIndex, adjustments }) => {
            const room = await roomStore.getRoom(roomId);
            if (!room) return;

            room.deviceSettings[deviceIndex] = { ...room.deviceSettings[deviceIndex], ...adjustments };
            await roomStore.saveRoom(roomId, room);

            io.to(roomId).emit('layout_updated', room.deviceSettings);
        });

        // Disconnect handling
        socket.on('disconnect', async () => {
            console.log(`User disconnected: ${socket.id}`);
            // Find all rooms this socket is in - would be better indexed but fine for demo scale
            if (roomStore.useRedis) {
                // Real implementation would track socket -> room mapped in redis
                // For simplicity we will skip full traversal here if using Redis
                // But for memory let's clean up
            } else {
                for (const [roomId, room] of roomStore.rooms.entries()) {
                    if (room.devices.includes(socket.id)) {
                        room.devices = room.devices.filter(d => d !== socket.id);

                        if (room.devices.length === 0) {
                            await roomStore.deleteRoom(roomId);
                        } else {
                            // Reassign host if host left
                            if (room.hostId === socket.id) {
                                room.hostId = room.devices[0];
                                io.to(room.hostId).emit('host_transferred', { isHost: true });
                            }
                            await roomStore.saveRoom(roomId, room);
                            io.to(roomId).emit('room_updated', {
                                devicesCount: room.devices.length,
                                devices: room.devices
                            });
                        }
                    }
                }
            }
        });

    });
};
