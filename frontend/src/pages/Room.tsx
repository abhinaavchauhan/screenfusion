import { useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { socket } from '../lib/socket';
import { Play, Pause, AlertCircle, Settings2, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';

type PlaybackState = {
    isPlaying: boolean;
    currentTime: number;
    timestamp: number;
};

export default function Room() {
    const { roomId } = useParams();
    const [searchParams] = useSearchParams();
    const isHost = searchParams.get('role') === 'host';

    const [deviceIndex, setDeviceIndex] = useState<number | null>(null);
    const [devicesCount, setDevicesCount] = useState<number>(0);
    const [videoUrl, setVideoUrl] = useState<string>('');
    const [playback, setPlayback] = useState<PlaybackState>({ isPlaying: false, currentTime: 0, timestamp: 0 });
    const [error, setError] = useState<string>('');
    const [gridOverride, setGridOverride] = useState<string | null>(null);

    const videoRef = useRef<HTMLVideoElement>(null);
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        if (!roomId) return;

        socket.emit('join_room', { roomId }, (response: { success: boolean; deviceIndex: number; devicesCount: number; videoUrl: string; gridOverride?: string; playback?: PlaybackState; error: string }) => {
            if (response.success) {
                setDeviceIndex(response.deviceIndex);
                setDevicesCount(response.devicesCount);
                setVideoUrl(response.videoUrl);
                if (response.gridOverride !== undefined) setGridOverride(response.gridOverride);
                if (response.playback !== undefined) setPlayback(response.playback);
            } else {
                setError(response.error);
            }
        });

        socket.on('room_updated', (data: { devicesCount: number }) => {
            setDevicesCount(data.devicesCount);
        });

        socket.on('sync_playback', (data: { action: 'play' | 'pause'; currentTime: number; serverTimestamp: number }) => {
            setPlayback({
                isPlaying: data.action === 'play',
                currentTime: data.currentTime,
                timestamp: data.serverTimestamp
            });
            syncVideo(data);
        });

        socket.on('grid_updated', (data: { gridOverride: string }) => {
            setGridOverride(data.gridOverride);
        });

        return () => {
            socket.off('room_updated');
            socket.off('sync_playback');
            socket.off('grid_updated');
        };
    }, [roomId]);

    const togglePlay = () => {
        if (!isHost || !videoRef.current) return;
        const action = playback.isPlaying ? 'pause' : 'play';
        socket.emit('host_control', {
            roomId,
            action,
            currentTime: videoRef.current.currentTime
        });
    };

    const syncVideo = (data: { action: 'play' | 'pause'; currentTime: number }) => {
        if (!videoRef.current) return;
        const { action, currentTime } = data;

        // Force time update if the local time is significantly out of sync with the broadcasted master time
        const localTime = videoRef.current.currentTime;
        if (Math.abs(localTime - currentTime) > 0.3) {
            videoRef.current.currentTime = currentTime;
        }

        if (action === 'play') {
            videoRef.current.play().catch(e => console.error("Auto-play prevented", e));
            setIsReady(true);
        } else if (action === 'pause') {
            videoRef.current.pause();
        }
    };

    // Periodic aggressive syncing while playing
    useEffect(() => {
        if (!isHost || !playback.isPlaying || !videoRef.current) return;

        const interval = setInterval(() => {
            // Host sends continuous time updates specifically for syncing slave video positions
            socket.emit('host_control', {
                roomId,
                action: 'sync',
                currentTime: videoRef.current!.currentTime
            });
        }, 1500);

        return () => clearInterval(interval);
    }, [isHost, playback.isPlaying, roomId]);

    // Calculate Grid Layout dynamically
    const getGridLayout = () => {
        if (gridOverride) {
            const [c, r] = gridOverride.split('x').map(Number);
            return { cols: c, rows: r };
        }

        if (devicesCount <= 1) return { cols: 1, rows: 1 };
        if (devicesCount === 2) return { cols: 2, rows: 2 }; // Requested layout logic
        if (devicesCount === 3) return { cols: 3, rows: 1 };
        if (devicesCount === 4) return { cols: 4, rows: 4 }; // Requested layout logic

        // General formula for > 4
        const cols = Math.ceil(Math.sqrt(devicesCount));
        const rows = Math.ceil(devicesCount / cols);
        return { cols, rows };
    };

    if (error) {
        return (
            <div className="flex h-screen items-center justify-center p-6 text-center text-[#ff3333]">
                <AlertCircle className="w-12 h-12 mb-4 mx-auto" />
                <h2 className="text-xl font-medium">{error}</h2>
            </div>
        );
    }

    const { cols, rows } = getGridLayout();
    const c = deviceIndex !== null ? deviceIndex % cols : 0;
    const r = deviceIndex !== null ? Math.floor(deviceIndex / cols) : 0;

    return (
        <>
            {/* Render Waiting Dashboard / Pre-flight Screen when not ready */}
            {(!playback.isPlaying && !isReady) && (
                <div className="flex min-h-screen flex-col bg-neutral-900 border-t-4 border-[#e50914] p-6 lg:p-12 relative z-50">
                    {/* Abstract background elements */}
                    <div className="absolute top-[-50px] right-[-50px] w-64 h-64 bg-[#e50914] blur-[120px] rounded-full opacity-10 pointer-events-none" />

                    <header className="flex justify-between items-center mb-12 relative z-10">
                        <div className="flex items-center space-x-2">
                            <div className="w-8 h-8 rounded-lg bg-[#e50914] flex items-center justify-center font-bold text-white shadow-lg shadow-[#e50914]/20">
                                {deviceIndex !== null ? deviceIndex + 1 : '-'}
                            </div>
                            <div className="text-sm font-medium text-neutral-400">Position</div>
                        </div>
                        <div className="px-5 py-2.5 bg-neutral-950/50 backdrop-blur-md rounded-xl border border-neutral-800 text-sm tracking-wide shadow-inner flex items-center space-x-2">
                            <span className="text-neutral-500">ROOM ID</span>
                            <span className="font-bold text-white uppercase">{roomId}</span>
                        </div>
                    </header>

                    <div className="flex-1 flex flex-col items-center justify-center relative z-10">
                        <div className="max-w-md w-full text-center space-y-6">

                            <div className="inline-flex h-24 w-24 rounded-full bg-neutral-800/50 border border-neutral-700/50 items-center justify-center mb-6 relative">
                                {/* Spinner */}
                                <div className="absolute inset-0 rounded-full border-t-2 border-[#e50914] animate-spin"></div>
                                <span className="text-4xl">📱</span>
                            </div>

                            <h1 className="text-2xl font-bold text-white">
                                {isHost ? 'Ready to cast' : 'Waiting for Host...'}
                            </h1>

                            <div className="bg-neutral-950/60 p-6 rounded-2xl border border-neutral-800/60 shadow-xl backdrop-blur-sm">
                                <div className="flex items-end justify-between mb-4">
                                    <span className="text-sm font-medium text-neutral-400">Connected Devices</span>
                                    <span className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-neutral-500">{devicesCount}</span>
                                </div>
                                <div className="flex space-x-1">
                                    {Array.from({ length: Math.max(devicesCount, 8) }).map((_, i) => (
                                        <div key={i} className={`h-1.5 flex-1 rounded-full bg-neutral-800 transition-colors duration-500 ${i < devicesCount ? 'bg-[#e50914] shadow-[0_0_8px_rgba(229,9,20,0.4)]' : ''}`} />
                                    ))}
                                </div>
                                <div className="text-xs text-neutral-500 mt-4 flex flex-col md:flex-row items-center justify-between gap-3">
                                    <span className="flex items-center group">
                                        <Settings2 className="w-4 h-4 mr-2" />
                                        <select
                                            value={gridOverride || 'auto'}
                                            onChange={(e) => {
                                                const val = e.target.value === 'auto' ? null : e.target.value;
                                                setGridOverride(val);
                                                socket.emit('update_grid', { roomId, gridOverride: val });
                                            }}
                                            disabled={!isHost}
                                            className="bg-neutral-900 border border-neutral-800 text-neutral-300 font-medium py-1.5 px-3 rounded-lg outline-none cursor-pointer hover:border-neutral-600 transition disabled:opacity-50"
                                        >
                                            <option value="auto">Auto-Grid ({cols}x{rows})</option>
                                            <option value="1x1">1x1 Grid</option>
                                            <option value="2x2">2x2 Grid</option>
                                        </select>
                                    </span>
                                    {isHost && (
                                        <button
                                            onClick={() => setDevicesCount((prev) => prev === 2 ? 1 : prev === 1 ? 4 : 2)}
                                            className="flex items-center text-[#e50914] hover:bg-[#e50914]/20 transition bg-[#e50914]/10 px-3 py-1.5 rounded-full font-medium"
                                        >
                                            <RefreshCw className="w-3 h-3 mr-2" />
                                            Simulate {devicesCount === 1 ? '4' : devicesCount === 4 ? '2' : '1'} Connects
                                        </button>
                                    )}
                                </div>
                            </div>

                            {isHost && (
                                <motion.button
                                    whileHover={{ scale: 1.05 }}
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => {
                                        // Force ready state immediately to mount the video fully, 
                                        // then fire the socket event to sync play
                                        setIsReady(true);
                                        // slight timeout ensures React paints the videoDOM and binds the Ref
                                        setTimeout(() => togglePlay(), 100);
                                    }}
                                    className="w-full bg-[#e50914] text-white rounded-2xl py-5 font-semibold text-lg hover:bg-[#ff1a2b] shadow-[0_4px_30px_rgba(229,9,20,0.3)] transition flex items-center justify-center group"
                                >
                                    <Play className="w-5 h-5 mr-3 group-hover:fill-white" />
                                    Start Merge Playback
                                </motion.button>
                            )}

                            {!isHost && (
                                <p className="text-sm text-neutral-500 animate-pulse">
                                    Keep screen active. Playback will begin automatically.
                                </p>
                            )}

                        </div>
                    </div>

                    {/* Placement Guide overlay for calibration */}
                    <div className="absolute inset-0 pointer-events-none opacity-5 flex flex-col justify-between p-8 z-0">
                        <div className="text-9xl font-black">L</div>
                        <div className="text-9xl font-black text-right">R</div>
                    </div>
                </div>
            )}

            {/* Preload video but pause it if not playing */}
            <div className={`h-screen w-screen bg-black relative overflow-hidden flex items-center justify-center ${(!playback.isPlaying && !isReady) ? 'hidden' : ''}`}>
                {/* 
                  Slicing Logic implemented via inline CSS.
                  The Video container expands to the exact multiple of devices, 
                  and is translated to show only this device's sector.
                */}
                <div
                    className="absolute transition-all duration-700 ease-in-out"
                    style={{
                        width: `${cols * 100}vw`,
                        height: `${rows * 100}vh`,
                        left: `-${c * 100}vw`,
                        top: `-${r * 100}vh`,
                    }}
                >
                    <video
                        ref={videoRef}
                        src={videoUrl}
                        className="w-full h-full object-cover"
                        playsInline
                        muted={!isHost} // Sub-devices often need to be muted to prevent echo syncing, audio usually played from Master
                    />
                </div>

                {/* Development Viewport Grid Line Guide */}
                <div className="bezel-overlay" />
                <div className="absolute text-white bottom-4 left-4 bg-black/50 px-3 py-1 rounded text-xs backdrop-blur font-mono border border-white/10 z-50">
                    R{r + 1} : C{c + 1}
                </div>

                {isHost && (
                    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center space-x-4 bg-neutral-900/80 backdrop-blur border border-neutral-700 p-3 rounded-full z-50 hover:opacity-100 opacity-20 transition-opacity">
                        <button
                            onClick={togglePlay}
                            className="w-12 h-12 bg-white rounded-full flex items-center justify-center hover:bg-neutral-200 transition text-black shadow-lg"
                        >
                            {playback.isPlaying ? <Pause className="w-5 h-5 fill-black" /> : <Play className="w-5 h-5 fill-black" />}
                        </button>
                    </div>
                )}
            </div>
        </>
    );
}
