import React, { useState, useEffect, useRef } from 'react';
import {
    CheckCircle2, Key, ShoppingBag, DoorOpen, Zap, Trophy,
    ShieldCheck, Play, Pause, RotateCcw,
    MessageSquare, Music, Save, Heart, Volume2, AlertTriangle, Trash2
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import confetti from 'canvas-confetti';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

// --- MOTOR DE AUDIO ---
const AudioEngine = {
    context: null as AudioContext | null,
    source: null as AudioBufferSourceNode | OscillatorNode | { stop: () => void } | null,
    gainNode: null as GainNode | null,
   
    init() {
        if (!this.context) {
            this.context = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        if (this.context.state === 'suspended') {
            this.context.resume();
        }
    },

    stop() {
        if (this.source) {
            try { this.source.stop(); } catch(e) {}
            this.source = null;
        }
        if (this.gainNode) {
            this.gainNode.disconnect();
            this.gainNode = null;
        }
    },

    playWhiteNoise() {
        this.init();
        if (!this.context) return;
        const bufferSize = 2 * this.context.sampleRate;
        const noiseBuffer = this.context.createBuffer(1, bufferSize, this.context.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = Math.random() * 2 - 1;
        }
        const whiteNoise = this.context.createBufferSource();
        whiteNoise.buffer = noiseBuffer;
        whiteNoise.loop = true;
        this.gainNode = this.context.createGain();
        this.gainNode.gain.setValueAtTime(0.04, this.context.currentTime);
        whiteNoise.connect(this.gainNode);
        this.gainNode.connect(this.context.destination);
        whiteNoise.start();
        this.source = whiteNoise;
    },

    playFrequency(freq: number) {
        this.init();
        if (!this.context) return;
        const oscillator = this.context.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(freq, this.context.currentTime);
        this.gainNode = this.context.createGain();
        this.gainNode.gain.setValueAtTime(0, this.context.currentTime);
        this.gainNode.gain.linearRampToValueAtTime(0.1, this.context.currentTime + 1);
        oscillator.connect(this.gainNode);
        this.gainNode.connect(this.context.destination);
        oscillator.start();
        this.source = oscillator;
    },

    playSoftClassic() {
        this.init();
        if (!this.context) return;
        const osc1 = this.context.createOscillator();
        const osc2 = this.context.createOscillator();
        const filter = this.context.createBiquadFilter();
        osc1.type = 'triangle';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(130.81, this.context.currentTime);
        osc2.frequency.setValueAtTime(164.81, this.context.currentTime);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(400, this.context.currentTime);
        this.gainNode = this.context.createGain();
        this.gainNode.gain.setValueAtTime(0, this.context.currentTime);
        this.gainNode.gain.linearRampToValueAtTime(0.08, this.context.currentTime + 2);
        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(this.gainNode);
        this.gainNode.connect(this.context.destination);
        osc1.start();
        osc2.start();
        this.source = {
            stop: () => { try { osc1.stop(); osc2.stop(); } catch(e) {} }
        };
    }
};

interface VictoryState {
    step1: boolean;
    step2: boolean;
    step3: boolean;
    lastUpdate: string;
    streak: number;
}

interface Note {
    id: number;
    text: string;
    date: string;
}

export default function App() {
    const [activeTab, setActiveTab] = useState('tracker');
    const [showResetConfirm, setShowResetConfirm] = useState(false);
   
    const [victories, setVictories] = useState<VictoryState>(() => {
        const saved = localStorage.getItem('rc_ultra_victories');
        return saved ? JSON.parse(saved) : {
            step1: false, step2: false, step3: false, lastUpdate: new Date().toDateString(), streak: 0
        };
    });
   
    const [notes, setNotes] = useState<Note[]>(() => {
        const saved = localStorage.getItem('rc_ultra_notes');
        return saved ? JSON.parse(saved) : [];
    });
   
    const [timer, setTimer] = useState(300);
    const [isTimerRunning, setIsTimerRunning] = useState(false);
    const [selectedTrigger, setSelectedTrigger] = useState<any>(null);
    const [isPlayingAudio, setIsPlayingAudio] = useState<string | null>(null);
   
    // Persistencia
    useEffect(() => {
        localStorage.setItem('rc_ultra_victories', JSON.stringify(victories));
    }, [victories]);

    useEffect(() => {
        localStorage.setItem('rc_ultra_notes', JSON.stringify(notes));
    }, [notes]);

    const triggerConfetti = () => {
        confetti({
            particleCount: 150,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#4f46e5', '#10b981', '#fbbf24']
        });
    };

    const toggleVictory = (id: keyof Omit<VictoryState, 'lastUpdate' | 'streak'>) => {
        const newState = !victories[id];
        const updatedVictories = { ...victories, [id]: newState };
        const currentlyCompleted = [updatedVictories.step1, updatedVictories.step2, updatedVictories.step3].filter(Boolean).length;
        if (currentlyCompleted === 3 && newState === true) triggerConfetti();
        setVictories(updatedVictories);
    };

    const resetProgress = () => {
        setVictories({
            step1: false,
            step2: false,
            step3: false,
            lastUpdate: new Date().toDateString(),
            streak: 0
        });
        setNotes([]);
        setTimer(300);
        setIsTimerRunning(false);
        AudioEngine.stop();
        setIsPlayingAudio(null);
        setSelectedTrigger(null);
       
        localStorage.removeItem('rc_ultra_victories');
        localStorage.removeItem('rc_ultra_notes');
       
        setShowResetConfirm(false);
    };

    useEffect(() => {
        let interval: any;
        if (isTimerRunning && timer > 0) {
            interval = setInterval(() => setTimer(t => t - 1), 1000);
        } else if (timer === 0) {
            setIsTimerRunning(false);
        }
        return () => clearInterval(interval);
    }, [isTimerRunning, timer]);

    const handleAudioToggle = (id: string) => {
        if (isPlayingAudio === id) {
            AudioEngine.stop();
            setIsPlayingAudio(null);
        } else {
            AudioEngine.stop();
            if (id === 'white') AudioEngine.playWhiteNoise();
            if (id === 'zen') AudioEngine.playFrequency(432);
            if (id === 'classic') AudioEngine.playSoftClassic();
            setIsPlayingAudio(id);
        }
    };

    const addNote = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        const textarea = form.elements.namedItem('note') as HTMLTextAreaElement;
        const text = textarea.value;
        if (!text.trim()) return;
        setNotes([{ id: Date.now(), text, date: new Date().toLocaleString('es-ES') }, ...notes]);
        form.reset();
    };

    const completedSteps = [victories.step1, victories.step2, victories.step3].filter(Boolean).length;
    const progressPercent = Math.round((completedSteps / 3) * 100);

    const TabButton = ({ id, label, icon: Icon }: { id: string, label: string, icon: any }) => (
        <button
            onClick={() => setActiveTab(id)}
            className={cn(
                "flex flex-col items-center justify-center py-5 flex-1 transition-all relative overflow-hidden press-effect",
                activeTab === id ? "text-indigo-600" : "text-slate-400 hover:text-slate-500"
            )}
        >
            <Icon size={20} strokeWidth={activeTab === id ? 2.5 : 2} className={cn("mb-1.5 transition-all duration-300", activeTab === id && "scale-110")} />
            <span className="text-[9px] uppercase font-bold tracking-[0.15em]">{label}</span>
            {activeTab === id && (
                <div className="absolute bottom-0 w-6 h-1 bg-indigo-600 rounded-t-full shadow-[0_-2px_8px_rgba(79,70,229,0.4)]"></div>
            )}
        </button>
    );

    return (
        <div className="bg-[#F8FAFC] text-slate-900 font-sans p-4 sm:p-8 min-h-screen flex items-center justify-center">
            <div className="max-w-md mx-auto bg-white min-h-[750px] shadow-[0_40px_80px_-20px_rgba(15,23,42,0.1)] rounded-[3rem] overflow-hidden flex flex-col border border-slate-100/50 relative w-full">
               
                {/* Header */}
                <div className="animate-gradient-subtle p-8 pb-14 text-white relative overflow-hidden">
                    {/* Decorative elements */}
                    <div className="absolute top-[-10%] right-[-10%] w-40 h-40 bg-white/10 rounded-full blur-3xl"></div>
                    <div className="absolute bottom-[-20%] left-[-10%] w-32 h-32 bg-indigo-400/20 rounded-full blur-2xl"></div>

                    <div className="flex justify-between items-start mb-8 relative z-10">
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight leading-none">RESET PRO</h1>
                            <p className="text-indigo-100/80 text-[10px] uppercase font-semibold tracking-[0.25em] mt-2">Control de Calma</p>
                        </div>
                        <div className="bg-white/15 backdrop-blur-xl px-4 py-2 rounded-2xl flex items-center gap-2 border border-white/10 shadow-sm">
                            <Trophy size={14} className="text-yellow-300" />
                            <span className="text-xs font-semibold">{victories.streak} DÍAS</span>
                        </div>
                    </div>

                    <div className="flex items-center gap-5 bg-white/10 rounded-[2rem] p-5 backdrop-blur-md border border-white/10 relative z-10 shadow-inner">
                        <div className="relative w-14 h-14 flex items-center justify-center">
                            <svg className="w-full h-full -rotate-90">
                                <circle cx="28" cy="28" r="24" stroke="currentColor" strokeWidth="4" fill="transparent" className="text-white/10" />
                                <circle cx="28" cy="28" r="24" stroke="currentColor" strokeWidth="4" fill="transparent" strokeDasharray={2 * Math.PI * 24} strokeDashoffset={2 * Math.PI * 24 * (1 - progressPercent/100)} className="text-white transition-all duration-1000 ease-out" strokeLinecap="round" />
                            </svg>
                            <span className="absolute text-xs font-bold">{progressPercent}%</span>
                        </div>
                        <div>
                            <p className="text-[10px] font-semibold uppercase text-indigo-100/70 tracking-wider">Progreso Diario</p>
                            <p className="text-sm font-medium mt-0.5">{completedSteps === 3 ? 'Calma total alcanzada' : 'Sincronizando rutina...'}</p>
                        </div>
                    </div>
                </div>

                {/* Navegación */}
                <nav className="flex bg-white/90 backdrop-blur-xl border-b border-slate-50 sticky top-0 z-20 px-2">
                    <TabButton id="tracker" label="Rutina" icon={CheckCircle2} />
                    <TabButton id="tools" label="Entrenar" icon={Zap} />
                    <TabButton id="library" label="Relax" icon={Volume2} />
                    <TabButton id="notes" label="Diario" icon={MessageSquare} />
                </nav>

                {/* Contenido */}
                <div className="flex-1 p-6 sm:p-8 overflow-y-auto bg-slate-50/30">
                   
                    {activeTab === 'tracker' && (
                        <div className="space-y-5 fade-in">
                            {[
                                { id: 'step1', title: 'Calma Pasiva', icon: Heart, desc: 'Ignorar demandas de atención.' },
                                { id: 'step2', title: 'Desensibilización', icon: Zap, desc: 'Manipular llaves/bolso sin salir.' },
                                { id: 'step3', title: 'Espacio Seguro', icon: DoorOpen, desc: 'Separación controlada con éxito.' }
                            ].map((step) => (
                                <div
                                    key={step.id}
                                    onClick={() => toggleVictory(step.id as any)}
                                    className={cn(
                                        "card-premium p-6 flex items-center justify-between cursor-pointer press-effect",
                                        victories[step.id as keyof Omit<VictoryState, 'lastUpdate' | 'streak'>] ? "border-emerald-200 bg-emerald-50/30 shadow-emerald-100/50" : ""
                                    )}
                                >
                                    <div className="flex items-center gap-5">
                                        <div className={cn(
                                            "w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-500",
                                            victories[step.id as keyof Omit<VictoryState, 'lastUpdate' | 'streak'>] ? "bg-emerald-500 text-white shadow-lg shadow-emerald-200" : "bg-slate-100 text-slate-400"
                                        )}>
                                            <step.icon size={22} strokeWidth={2.5} />
                                        </div>
                                        <div>
                                            <h4 className={cn("font-semibold text-[15px] transition-colors", victories[step.id as keyof Omit<VictoryState, 'lastUpdate' | 'streak'>] ? "text-emerald-900" : "text-slate-800")}>{step.title}</h4>
                                            <p className="text-[11px] font-medium text-slate-400 mt-0.5">{step.desc}</p>
                                        </div>
                                    </div>
                                    <div className={cn(
                                        "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all duration-300",
                                        victories[step.id as keyof Omit<VictoryState, 'lastUpdate' | 'streak'>] ? "bg-emerald-500 border-emerald-500 scale-110" : "border-slate-200"
                                    )}>
                                        {victories[step.id as keyof Omit<VictoryState, 'lastUpdate' | 'streak'>] && <CheckCircle2 size={14} className="text-white" />}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {activeTab === 'tools' && (
                        <div className="space-y-8 fade-in text-slate-900">
                            <div className="bg-slate-900 rounded-[2.5rem] p-10 text-center shadow-2xl shadow-slate-200 relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-1 bg-white/5">
                                    <div className="h-full bg-indigo-500 transition-all duration-1000 ease-linear" style={{ width: `${(timer/300)*100}%` }}></div>
                                </div>
                                <h4 className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-500 mb-8">Misión de 5 Minutos</h4>
                                <div className="text-7xl font-bold text-white tabular-nums tracking-tight mb-10">
                                    {Math.floor(timer/60)}:{(timer%60).toString().padStart(2, '0')}
                                </div>
                                <div className="flex justify-center gap-8">
                                    <button onClick={() => setIsTimerRunning(!isTimerRunning)} className="bg-indigo-600 text-white w-16 h-16 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-xl shadow-indigo-500/40">
                                        {isTimerRunning ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
                                    </button>
                                    <button onClick={() => { setTimer(300); setIsTimerRunning(false); }} className="bg-slate-800 text-white w-16 h-16 rounded-full flex items-center justify-center hover:bg-slate-700 transition-colors shadow-lg">
                                        <RotateCcw size={24} />
                                    </button>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                {[
                                    { id: 'keys', name: 'Llaves', icon: Key },
                                    { id: 'door', name: 'Puerta', icon: DoorOpen },
                                    { id: 'shoes', name: 'Zapatos', icon: ShoppingBag },
                                    { id: 'shield', name: 'Protocolo', icon: ShieldCheck }
                                ].map(t => (
                                    <button
                                        key={t.id}
                                        onClick={() => setSelectedTrigger(t)}
                                        className={cn(
                                            "p-6 rounded-[2rem] border-2 transition-all flex flex-col items-center gap-3 press-effect shadow-sm",
                                            selectedTrigger?.id === t.id ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100" : "bg-white border-slate-50 text-slate-600 hover:border-indigo-100"
                                        )}
                                    >
                                        <t.icon size={26} strokeWidth={selectedTrigger?.id === t.id ? 2.5 : 2} />
                                        <span className="text-[11px] font-bold uppercase tracking-wider">{t.name}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'library' && (
                        <div className="space-y-6 fade-in">
                            <div className="bg-emerald-500 rounded-[2.5rem] p-8 text-white flex items-center gap-6 shadow-xl shadow-emerald-100 relative overflow-hidden">
                                <div className="absolute top-[-20%] right-[-10%] w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
                                <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-md shadow-inner">
                                    <Music size={32} />
                                </div>
                                <div>
                                    <h4 className="font-bold text-xl tracking-tight">Canine Calm™</h4>
                                    <p className="text-xs text-emerald-100/80 font-medium mt-1">Sintetizador de Audio Relajante</p>
                                </div>
                            </div>

                            <div className="space-y-4 mt-8">
                                {[
                                    { id: 'white', title: 'Ruido Blanco', desc: 'Enmascaramiento acústico profundo.' },
                                    { id: 'zen', title: 'Frecuencia 432Hz', desc: 'Afinación de resonancia natural.' },
                                    { id: 'classic', title: 'Clásica Suave', desc: 'Atmósfera ambiental de baja intensidad.' }
                                ].map(item => (
                                    <div key={item.id} className={cn(
                                        "card-premium p-6 flex items-center justify-between",
                                        isPlayingAudio === item.id ? "border-indigo-200 bg-indigo-50/20 shadow-indigo-100/50" : ""
                                    )}>
                                        <div className="flex-1">
                                            <div className="flex items-center gap-3">
                                                <h5 className="text-[15px] font-semibold text-slate-800">{item.title}</h5>
                                                {isPlayingAudio === item.id && (
                                                    <div className="flex items-end gap-[3px] h-4 mb-1 text-indigo-500">
                                                        <div className="audio-bar" style={{ animationDelay: '0s' }}></div>
                                                        <div className="audio-bar" style={{ animationDelay: '0.2s' }}></div>
                                                        <div className="audio-bar" style={{ animationDelay: '0.4s' }}></div>
                                                    </div>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-slate-400 font-medium mt-0.5">{item.desc}</p>
                                        </div>
                                        <button
                                            onClick={() => handleAudioToggle(item.id)}
                                            className={cn(
                                                "w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 press-effect shadow-sm",
                                                isPlayingAudio === item.id ? "bg-indigo-600 text-white shadow-lg shadow-indigo-200" : "bg-slate-50 text-slate-400 hover:bg-slate-100"
                                            )}
                                        >
                                            {isPlayingAudio === item.id ? <Pause size={20} /> : <Play size={20} className="ml-0.5" />}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'notes' && (
                        <div className="space-y-8 fade-in">
                            <div className="card-premium p-8 border-none shadow-xl shadow-slate-100">
                                <form onSubmit={addNote} className="space-y-5">
                                    <h4 className="text-[11px] font-bold uppercase text-slate-400 tracking-[0.2em]">Registrar Observación</h4>
                                    <textarea name="note" placeholder="¿Qué ha mejorado hoy?..." className="w-full bg-slate-50/50 p-5 rounded-2xl border border-slate-100 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm min-h-[120px] text-slate-700 transition-all placeholder:text-slate-300"></textarea>
                                    <button type="submit" className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold text-xs uppercase tracking-[0.15em] flex items-center justify-center gap-3 hover:bg-black transition-all shadow-xl shadow-slate-200 press-effect">
                                        <Save size={16} /> Guardar en Bitácora
                                    </button>
                                </form>
                            </div>
                            <div className="space-y-6 relative pl-6 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-slate-100">
                                {notes.length === 0 ? (
                                    <div className="text-center py-12">
                                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                                            <MessageSquare size={24} className="text-slate-200" />
                                        </div>
                                        <p className="text-slate-300 text-xs italic">Tu bitácora está vacía</p>
                                    </div>
                                ) : notes.map(note => (
                                    <div key={note.id} className="card-premium p-6 relative">
                                        <div className="absolute -left-[24px] top-7 w-4 h-4 rounded-full bg-white border-[3px] border-indigo-500 shadow-sm"></div>
                                        <p className="text-[10px] font-bold text-indigo-500 uppercase mb-2 tracking-wider">{note.date}</p>
                                        <p className="text-[13px] text-slate-600 font-medium leading-relaxed">{note.text}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer / Reinicio */}
                <div className="px-8 py-6 bg-white/90 backdrop-blur-xl border-t border-slate-50 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center">
                            <ShieldCheck size={16} className="text-indigo-600" />
                        </div>
                        <span className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.3em]">Sistema Seguro</span>
                    </div>
                    <button
                        onClick={() => setShowResetConfirm(true)}
                        className="w-10 h-10 rounded-xl text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-all flex items-center justify-center press-effect"
                        title="Borrado Completo"
                    >
                        <Trash2 size={18} />
                    </button>
                </div>

                {/* Modal de Confirmación */}
                {showResetConfirm && (
                    <div className="absolute inset-0 z-[100] modal-overlay flex items-center justify-center p-8 fade-in">
                        <div className="bg-white rounded-[3rem] p-10 w-full shadow-2xl text-center border border-slate-100">
                            <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto mb-6">
                                <AlertTriangle size={40} />
                            </div>
                            <h3 className="text-xl font-bold text-slate-800 mb-3 tracking-tight">¿Borrar todo?</h3>
                            <p className="text-sm text-slate-500 mb-10 leading-relaxed px-2">Esta acción eliminará tu progreso y bitácora de forma permanente.</p>
                            <div className="flex flex-col gap-4">
                                <button
                                    onClick={resetProgress}
                                    className="bg-rose-600 text-white py-4 rounded-2xl font-bold text-xs uppercase tracking-widest shadow-xl shadow-rose-200 press-effect"
                                >
                                    Confirmar borrado
                                </button>
                                <button
                                    onClick={() => setShowResetConfirm(false)}
                                    className="bg-slate-50 text-slate-500 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-slate-100 transition-colors press-effect"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
