import { useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { socket } from '../lib/socket';
import { Play, Pause, AlertCircle, Settings2, X, Volume2, VolumeX } from 'lucide-react';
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

    const [showControls, setShowControls] = useState(true);
    const [duration, setDuration] = useState(0);
    const [localCurrentTime, setLocalCurrentTime] = useState(0);
    const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const [volume, setVolume] = useState(1);

    const videoRef = useRef<HTMLVideoElement>(null);
    const [isReady, setIsReady] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        if (!roomId) return;

        socket.emit('join_room', { roomId }, (response: { success: boolean; deviceIndex: number; devicesCount: number; videoUrl: string; gridOverride?: string; playback?: PlaybackState; error: string }) => {
            if (response.success) {
                setDeviceIndex(response.deviceIndex);
                setDevicesCount(response.devicesCount);
                setVideoUrl(response.videoUrl);
                if (response.gridOverride !== undefined) setGridOverride(response.gridOverride);
                if (response.playback !== undefined) {
                    setPlayback(response.playback);
                    setLocalCurrentTime(response.playback.currentTime);
                }
            } else {
                setError(response.error);
            }
        });

        socket.on('room_updated', (data: { devicesCount: number }) => {
            setDevicesCount(data.devicesCount);
        });

        socket.on('sync_playback', (data: { action: 'play' | 'pause' | 'sync' | 'seek'; currentTime: number; serverTimestamp: number }) => {
            setPlayback(prev => ({
                isPlaying: data.action === 'play' ? true : data.action === 'pause' ? false : prev.isPlaying,
                currentTime: data.currentTime,
                timestamp: data.serverTimestamp
            }));
            setLocalCurrentTime(data.currentTime);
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

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!isHost || !videoRef.current) return;
        const time = parseFloat(e.target.value);
        setLocalCurrentTime(time);
        socket.emit('host_control', {
            roomId,
            action: 'seek',
            currentTime: time
        });
    };

    const syncVideo = (data: { action: 'play' | 'pause' | 'sync' | 'seek'; currentTime: number }) => {
        if (!videoRef.current) return;
        const { action, currentTime } = data;

        const localTime = videoRef.current.currentTime;
        if (action === 'seek' || Math.abs(localTime - currentTime) > 0.4) {
            videoRef.current.currentTime = currentTime;
        }

        if (action === 'play') {
            videoRef.current.play().catch(e => console.error("Auto-play prevented", e));
            setIsReady(true);
        } else if (action === 'pause') {
            videoRef.current.pause();
        }
    };

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;

        const handleTimeUpdate = () => {
            setLocalCurrentTime(video.currentTime);
        };

        const handleDurationChange = () => {
            setDuration(video.duration);
        };

        video.addEventListener('timeupdate', handleTimeUpdate);
        video.addEventListener('durationchange', handleDurationChange);
        return () => {
            video.removeEventListener('timeupdate', handleTimeUpdate);
            video.removeEventListener('durationchange', handleDurationChange);
        };
    }, [isReady]);

    const resetControlsTimeout = () => {
        setShowControls(true);
        if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
        controlsTimeoutRef.current = setTimeout(() => {
            if (playback.isPlaying) setShowControls(false);
        }, 3000);
    };

    useEffect(() => {
        window.addEventListener('mousemove', resetControlsTimeout);
        window.addEventListener('touchstart', resetControlsTimeout);
        return () => {
            window.removeEventListener('mousemove', resetControlsTimeout);
            window.removeEventListener('touchstart', resetControlsTimeout);
        };
    }, [playback.isPlaying]);

    useEffect(() => {
        if (!isHost || !playback.isPlaying || !videoRef.current) return;

        const interval = setInterval(() => {
            socket.emit('host_control', {
                roomId,
                action: 'sync',
                currentTime: videoRef.current!.currentTime
            });
        }, 1500);

        return () => clearInterval(interval);
    }, [isHost, playback.isPlaying, roomId]);

    const formatTime = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        return [h, m, s]
            .map(v => v < 10 ? "0" + v : v)
            .filter((v, i) => v !== "00" || i > 0)
            .join(":");
    };

    const getGridLayout = () => {
        if (gridOverride) {
            const [cols, rows] = gridOverride.split('x').map(Number);
            return { cols, rows };
        }

        if (devicesCount <= 1) return { cols: 1, rows: 1 };
        if (devicesCount === 2) return { cols: 2, rows: 1 };
        if (devicesCount === 3) return { cols: 3, rows: 1 };
        if (devicesCount === 4) return { cols: 2, rows: 2 };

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
        <div className="h-screen w-screen bg-black relative overflow-hidden flex items-center justify-center font-sans text-white">
            {(!playback.isPlaying && !isReady) && (
                <div className="absolute inset-0 flex flex-col bg-neutral-900 border-t-4 border-[#e50914] p-6 lg:p-12 z-[100]">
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
                                            <option value="2x1">2x1 Grid</option>
                                            <option value="3x1">3x1 (Triple)</option>
                                        </select>
                                    </span>
                                </div>
                            </div>

                            {isHost && (
                                <button
                                    onClick={() => {
                                        setIsReady(true);
                                        setTimeout(() => togglePlay(), 100);
                                    }}
                                    className="w-full bg-[#e50914] text-white rounded-2xl py-5 font-semibold text-lg hover:bg-[#ff1a2b] shadow-[0_4px_30px_rgba(229,9,20,0.3)] transition flex items-center justify-center group"
                                >
                                    <Play className="w-5 h-5 mr-3 group-hover:fill-white" />
                                    Start Merge Playback
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <div
                className="absolute transition-all duration-700 ease-in-out pointer-events-none"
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
                    muted={!isHost}
                />
            </div>

            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: showControls ? 1 : 0 }}
                transition={{ duration: 0.3 }}
                className={`absolute inset-0 z-[60] bg-gradient-to-t from-black/80 via-transparent to-black/60 flex flex-col justify-between p-6 ${!showControls ? 'pointer-events-none' : ''}`}
            >
                <div className="flex justify-between items-center">
                    <button
                        onClick={() => navigate('/')}
                        className="p-3 bg-neutral-900/50 backdrop-blur-md rounded-full border border-white/10 hover:bg-white/10 transition"
                    >
                        <X className="w-6 h-6" />
                    </button>
                    
                    <div className="flex items-center space-x-3">
                        <div className="px-4 py-1.5 bg-[#e50914]/20 border border-[#e50914]/30 rounded-full text-xs font-bold tracking-widest text-[#e50914] flex items-center">
                            <div className="w-2 h-2 rounded-full bg-[#e50914] mr-2 animate-pulse" />
                            LIVE SYNC
                        </div>
                        <div className="px-4 py-1.5 bg-neutral-900/50 rounded-full text-xs font-medium border border-white/5">
                            Device {deviceIndex !== null ? deviceIndex + 1 : '-'}/{devicesCount}
                        </div>
                    </div>
                </div>

                {isHost && (
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                        <motion.button
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.9 }}
                            onClick={togglePlay}
                            className="w-24 h-24 bg-white/10 backdrop-blur-xl border border-white/20 rounded-full flex items-center justify-center hover:bg-white/20 transition-all duration-300 group"
                        >
                            {playback.isPlaying ? (
                                <Pause className="w-10 h-10 text-white fill-white group-hover:scale-110 transition" />
                            ) : (
                                <Play className="w-10 h-10 text-white fill-white group-hover:scale-110 transition ml-2 transition-transform translate-x-1" />
                            )}
                        </motion.button>
                    </div>
                )}

                <div className="space-y-6">
                    {isHost ? (
                        <div className="group relative pt-4">
                            <input
                                type="range"
                                min="0"
                                max={duration || 0}
                                step="0.1"
                                value={localCurrentTime}
                                onChange={handleSeek}
                                className="w-full h-1.5 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-[#e50914] hover:h-2 transition-all"
                            />
                            <div className="flex justify-between mt-3 text-[10px] font-mono text-neutral-400 tracking-tighter">
                                <span>{formatTime(localCurrentTime)}</span>
                                <span>{formatTime(duration)}</span>
                            </div>
                        </div>
                    ) : (
                        <div className="w-full h-1 bg-neutral-800 rounded-full overflow-hidden">
                            <div 
                                className="h-full bg-[#e50914] transition-all duration-500 ease-linear"
                                style={{ width: `${(localCurrentTime / (duration || 1)) * 100}%` }}
                            />
                        </div>
                    )}

                    <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-6">
                            {isHost && (
                                <button onClick={togglePlay} className="hover:text-[#e50914] transition">
                                    {playback.isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current" />}
                                </button>
                            )}
                            
                            <div className="flex items-center space-x-3 group/volume">
                                <button
                                    onClick={() => {
                                        if (volume > 0) {
                                            setVolume(0);
                                            if (videoRef.current) videoRef.current.volume = 0;
                                        } else {
                                            setVolume(1);
                                            if (videoRef.current) videoRef.current.volume = 1;
                                        }
                                    }}
                                    className="hover:scale-110 transition"
                                >
                                    {volume === 0 ? <VolumeX className="w-5 h-5 text-neutral-400" /> : <Volume2 className="w-5 h-5" />}
                                </button>
                                <input
                                    // ...

                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.01"
                                    value={volume}
                                    onChange={(e) => {
                                        const v = parseFloat(e.target.value);
                                        setVolume(v);
                                        if (videoRef.current) videoRef.current.volume = v;
                                    }}
                                    className="w-0 group-hover/volume:w-20 transition-all duration-300 opacity-0 group-hover/volume:opacity-100 h-1 bg-neutral-700 accent-white"
                                />
                            </div>
                        </div>

                        <div className="hidden sm:flex flex-col items-end">
                            <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-500 font-bold">Sync Mode</span>
                            <span className="text-sm font-medium">Aggressive Frame-Lock</span>
                        </div>
                    </div>
                </div>
            </motion.div>

            <div className="absolute inset-0 pointer-events-none opacity-5 flex flex-col justify-between p-12 border-4 border-dashed border-white/20 z-0">
                <div className="text-4xl font-black italic">TOP SECTOR</div>
                <div className="text-4xl font-black italic text-right">BOTTOM SECTOR</div>
            </div>
        </div>
    );
}
