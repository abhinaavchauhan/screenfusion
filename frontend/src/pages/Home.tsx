import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MonitorPlay, Smartphone, QrCode, ArrowRight, UploadCloud, Link as LinkIcon, FileVideo, X, Download, Share2 } from 'lucide-react';
import { socket } from '../lib/socket';

interface BeforeInstallPromptEvent extends Event {
    readonly platforms: Array<string>;
    readonly userChoice: Promise<{
        outcome: 'accepted' | 'dismissed';
        platform: string;
    }>;
    prompt(): Promise<void>;
}

export default function Home() {
    const [uploadMethod, setUploadMethod] = useState<'url' | 'file'>('url');
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const uploadControllerRef = useRef<AbortController | null>(null);

    // PWA Install Prompt State
    const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

    useEffect(() => {
        const handleBeforeInstallPrompt = (e: Event) => {
            e.preventDefault();
            setDeferredPrompt(e as BeforeInstallPromptEvent);
        };
        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    }, []);

    const handleInstallClick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            setDeferredPrompt(null);
        }
    };

    const handleShareClick = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: 'ScreenFusion App',
                    text: 'Join me on ScreenFusion to watch movies across all our phones combined!',
                    url: window.location.href,
                });
            } catch (error) {
                console.log('Error sharing', error);
            }
        } else {
            // Fallback: Copy to clipboard
            navigator.clipboard.writeText(window.location.href);
            alert('App URL copied to clipboard! Paste it in your messaging app.');
        }
    };

    const [videoUrl, setVideoUrl] = useState('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4');
    const [joinId, setJoinId] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [isJoining, setIsJoining] = useState(false);
    const navigate = useNavigate();

    const handleCreateRoom = async (e: React.FormEvent) => {
        e.preventDefault();

        let finalVideoUrl = videoUrl;

        if (uploadMethod === 'file') {
            if (!file) return;
            setIsUploading(true);
            uploadControllerRef.current = new AbortController();
            const formData = new FormData();
            formData.append('video', file);

            try {
                const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || `http://${window.location.hostname}:4000`;
                const res = await fetch(`${BACKEND_URL}/upload`, {
                    method: 'POST',
                    body: formData,
                    signal: uploadControllerRef.current.signal
                });
                const data = await res.json();
                if (data.success) {
                    finalVideoUrl = data.url;
                } else {
                    alert('Upload failed: ' + data.error);
                    setIsUploading(false);
                    return;
                }
            } catch (err: unknown) {
                if (err instanceof Error && err.name === 'AbortError') {
                    console.log('Upload aborted by user');
                } else {
                    alert('Upload error. Please ensure backend is running.');
                }
                setIsUploading(false);
                return;
            }
            setIsUploading(false);
        } else {
            if (!videoUrl) return;
        }

        setIsCreating(true);
        socket.emit('create_room', { videoUrl: finalVideoUrl }, (res: { success: boolean; roomId?: string; error?: string }) => {
            setIsCreating(false);
            if (res.success) {
                navigate(`/room/${res.roomId}?role=host`);
            } else {
                alert('Error creating room');
            }
        });
    };

    const handleJoinRoom = (e: React.FormEvent) => {
        e.preventDefault();
        if (!joinId) return;
        setIsJoining(true);
        navigate(`/room/${joinId.toUpperCase()}`);
    };

    return (
        <div className="relative min-h-screen flex items-center justify-center p-6 bg-gradient-to-br from-[#0a0a0a] via-[#121212] to-[#1a0505]">
            {/* Dynamic Background Glow */}
            <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-[#e50914] rounded-full blur-[150px] opacity-20 animate-pulse pointer-events-none" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-[#ff3333] rounded-full blur-[180px] opacity-10 pointer-events-none" />

            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-12 z-10"
            >
                {/* Left Side: Branding */}
                <div className="flex flex-col justify-center space-y-6">
                    <motion.div
                        initial={{ x: -20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        transition={{ delay: 0.2 }}
                        className="flex items-center space-x-3 mb-2"
                    >
                        <div className="p-3 bg-[#e50914]/10 rounded-xl border border-[#e50914]/20">
                            <MonitorPlay className="w-8 h-8 text-[#e50914]" />
                        </div>
                        <h1 className="text-4xl md:text-5xl font-black tracking-tight text-white drop-shadow-md">
                            Screen<span className="text-[#e50914]">Fusion</span>
                        </h1>
                    </motion.div>
                    <motion.p
                        initial={{ x: -20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        transition={{ delay: 0.3 }}
                        className="text-lg text-neutral-400 font-light max-w-md leading-relaxed"
                    >
                        Merge multiple smartphones into one massive virtual screen. Seamless synchronized playback for the ultimate shared movie experience.
                    </motion.p>

                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.5 }}
                        className="flex space-x-6 mt-8"
                    >
                        <div className="flex flex-col items-center space-y-2">
                            <div className="w-12 h-12 rounded-full border border-neutral-800 bg-neutral-900/50 flex items-center justify-center">
                                <Smartphone className="w-5 h-5 text-neutral-300" />
                            </div>
                            <span className="text-xs text-neutral-500 font-medium">Connect</span>
                        </div>
                        <div className="flex flex-col items-center mt-6 rotate-90 md:rotate-0">
                            <span className="text-neutral-700 font-bold mb-4">→</span>
                        </div>
                        <div className="flex flex-col items-center space-y-2">
                            <div className="w-12 h-12 rounded-full border border-[#e50914]/30 bg-[#e50914]/10 flex items-center justify-center">
                                <QrCode className="w-5 h-5 text-[#e50914]" />
                            </div>
                            <span className="text-xs text-neutral-500 font-medium">Scan</span>
                        </div>
                        <div className="flex flex-col items-center mt-6 rotate-90 md:rotate-0">
                            <span className="text-neutral-700 font-bold mb-4">→</span>
                        </div>
                        <div className="flex flex-col items-center space-y-2">
                            <div className="w-12 h-12 rounded-full border border-neutral-800 bg-neutral-900/50 flex items-center justify-center">
                                <MonitorPlay className="w-5 h-5 text-neutral-300" />
                            </div>
                            <span className="text-xs text-neutral-500 font-medium">Merge</span>
                        </div>
                    </motion.div>

                    {/* App Distribution Actions */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.6 }}
                        className="flex items-center space-x-4 mt-8 pt-8 border-t border-neutral-800/50"
                    >
                        {deferredPrompt && (
                            <button
                                onClick={handleInstallClick}
                                className="flex items-center px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white text-sm font-medium rounded-xl transition shadow-lg"
                            >
                                <Download className="w-4 h-4 mr-2" />
                                Install App
                            </button>
                        )}
                        <button
                            onClick={handleShareClick}
                            className="flex items-center px-4 py-2.5 bg-[#e50914]/10 border border-[#e50914]/20 hover:bg-[#e50914]/20 text-[#e50914] text-sm font-medium rounded-xl transition shadow-lg"
                        >
                            <Share2 className="w-4 h-4 mr-2" />
                            Share App
                        </button>
                    </motion.div>

                </div>

                {/* Right Side: Actions */}
                <div className="flex flex-col space-y-6">
                    {/* Create Room Card */}
                    <motion.div
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.4 }}
                        className="p-8 rounded-3xl bg-neutral-900/60 backdrop-blur-xl border border-neutral-800/80 shadow-2xl relative overflow-hidden group hover:border-neutral-700 transition duration-300"
                    >
                        <div className="absolute top-0 right-0 w-32 h-32 bg-[#e50914] rounded-full blur-[80px] opacity-0 group-hover:opacity-20 transition-opacity duration-700" />
                        <h2 className="text-2xl font-semibold mb-2">Host a Session</h2>
                        <p className="text-neutral-400 text-sm mb-6">Create a new screen merge room</p>
                        <form onSubmit={handleCreateRoom} className="space-y-4 relative z-10">

                            {/* Toggle Upload Method */}
                            <div className="flex bg-neutral-950 p-1 rounded-xl border border-neutral-800 mb-4">
                                <button
                                    type="button"
                                    onClick={() => setUploadMethod('url')}
                                    className={`flex-1 flex items-center justify-center py-2.5 rounded-lg text-sm font-medium transition ${uploadMethod === 'url' ? 'bg-[#e50914] text-white shadow' : 'text-neutral-500 hover:text-neutral-300'}`}
                                >
                                    <LinkIcon className="w-4 h-4 mr-2" />
                                    Web URL
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setUploadMethod('file')}
                                    className={`flex-1 flex items-center justify-center py-2.5 rounded-lg text-sm font-medium transition ${uploadMethod === 'file' ? 'bg-[#e50914] text-white shadow' : 'text-neutral-500 hover:text-neutral-300'}`}
                                >
                                    <UploadCloud className="w-4 h-4 mr-2" />
                                    Upload File
                                </button>
                            </div>

                            {uploadMethod === 'url' ? (
                                <input
                                    type="text"
                                    placeholder="Paste Video URL (MP4, HLS)"
                                    value={videoUrl}
                                    onChange={(e) => setVideoUrl(e.target.value)}
                                    className="w-full bg-neutral-950/50 border border-neutral-800 rounded-xl px-5 py-4 text-sm focus:outline-none focus:border-[#e50914] focus:ring-1 focus:ring-[#e50914]/50 transition placeholder:text-neutral-600"
                                    required={uploadMethod === 'url'}
                                />
                            ) : (
                                <div
                                    className="relative w-full border-2 border-dashed border-neutral-700 hover:border-[#e50914]/50 hover:bg-[#e50914]/5 transition-colors rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer"
                                    onClick={() => !isUploading && fileInputRef.current?.click()}
                                >
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={(e) => setFile(e.target.files ? e.target.files[0] : null)}
                                        accept="video/mp4,video/webm,video/ogg"
                                        className="hidden"
                                    />

                                    {file && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (isUploading) {
                                                    uploadControllerRef.current?.abort();
                                                }
                                                setFile(null);
                                                setIsUploading(false);
                                                if (fileInputRef.current) fileInputRef.current.value = '';
                                            }}
                                            className="absolute top-3 right-3 p-1.5 bg-neutral-800/80 hover:bg-neutral-700 rounded-full text-neutral-400 hover:text-white transition z-20"
                                            title="Cancel upload or remove file"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    )}

                                    <FileVideo className="w-8 h-8 text-neutral-500 mb-3" />
                                    {file ? (
                                        <div className="text-center">
                                            <p className="text-sm font-medium text-white truncate max-w-[200px]">{file.name}</p>
                                            <p className="text-xs text-neutral-500 mt-1">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
                                        </div>
                                    ) : (
                                        <p className="text-sm text-neutral-400">Click to select local video</p>
                                    )}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={isCreating || isUploading || (uploadMethod === 'file' && !file)}
                                className="w-full bg-[#e50914] hover:bg-[#ff1a2b] disabled:opacity-50 text-white font-medium rounded-xl px-5 py-4 flex items-center justify-center space-x-2 transition shadow-[0_0_20px_rgba(229,9,20,0.3)] hover:shadow-[0_0_30px_rgba(229,9,20,0.5)]"
                            >
                                <span>{isUploading ? 'Uploading...' : isCreating ? 'Creating Room...' : 'Create Room'}</span>
                                {(!isCreating && !isUploading) && <ArrowRight className="w-4 h-4 ml-2" />}
                            </button>
                        </form>
                    </motion.div>

                    {/* Join Room Card */}
                    <motion.div
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.5 }}
                        className="p-8 rounded-3xl bg-neutral-900/40 backdrop-blur-xl border border-neutral-800/50 shadow-2xl"
                    >
                        <h2 className="text-xl font-medium mb-2 text-neutral-300">Join a Session</h2>
                        <form onSubmit={handleJoinRoom} className="flex space-x-3 mt-4">
                            <input
                                type="text"
                                placeholder="Enter Room ID"
                                value={joinId}
                                onChange={(e) => setJoinId(e.target.value)}
                                className="flex-1 bg-neutral-950/50 border border-neutral-800 rounded-xl px-5 py-3 text-sm focus:outline-none focus:border-neutral-500 focus:ring-1 focus:ring-neutral-500/50 transition uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal"
                                required
                                maxLength={6}
                            />
                            <button
                                type="submit"
                                disabled={isJoining}
                                className="bg-neutral-800 hover:bg-neutral-700 text-white font-medium rounded-xl px-6 py-3 transition"
                            >
                                {isJoining ? '...' : 'Join'}
                            </button>
                        </form>
                    </motion.div>
                </div>
            </motion.div>
        </div>
    );
}
