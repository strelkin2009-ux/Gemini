import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Zap, Brain, Heart, Compass, ChevronRight, RotateCcw, 
  Loader2, Info, Smartphone, History as HistoryIcon, 
  Trash2, TrendingUp, TrendingDown, Minus, Sparkles, 
  MessageSquare, SlidersHorizontal, CheckCircle2,
  Wind, Timer, Volume2, Play, Pause, Activity,
  Lightbulb, Flower2, Target, Shield
} from 'lucide-react';
import { GoogleGenAI } from "@google/genai";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

// --- Types ---
type EnergyType = 'body' | 'mental' | 'emotional' | 'spiritual';
type ProtocolType = 'neuro' | 'cbt' | 'mindfulness' | 'productivity' | 'stoicism' | 'somatic';

interface EnergyState {
  body: number;
  mental: number;
  emotional: number;
  spiritual: number;
}

interface HistoryEntry extends EnergyState {
  timestamp: number;
  completedActions?: string[];
  tags?: string[];
  protocol?: ProtocolType;
}

interface Advice {
  type: EnergyType;
  title: string;
  action: string;
  science: string;
  id: string; // For tracking completion
}

// --- Constants ---
const ENERGY_CONFIG = {
  body: { label: 'Тело', icon: Zap, color: '#4ade80', description: 'Физическая энергия, сон, питание, движение.' },
  mental: { label: 'Разум', icon: Brain, color: '#60a5fa', description: 'Фокус, концентрация, когнитивная нагрузка.' },
  emotional: { label: 'Эмоции', icon: Heart, color: '#f472b6', description: 'Настроение, отношения, внутренний покой.' },
  spiritual: { label: 'Смысл', icon: Compass, color: '#a78bfa', description: 'Ценности, цели, связь с чем-то большим.' }
};

const STORAGE_KEY = 'neuro_energy_history';
const AVAILABLE_TAGS = ['☕ Кофе', '🏃 Тренировка', '💻 Созвоны', '😴 Недосып', '🧘 Медитация', '🍔 Плотная еда', '🚶 Прогулка', '📱 Соцсети'];

const PROTOCOLS: Record<ProtocolType, { label: string; description: string; icon: any }> = {
  neuro: { label: 'Нейрофизиология', description: 'Гормоны, дофамин, ритмы', icon: Brain },
  cbt: { label: 'Психология (КПТ)', description: 'Работа с мыслями и эмоциями', icon: Lightbulb },
  mindfulness: { label: 'Осознанность', description: 'Замедление и присутствие', icon: Flower2 },
  productivity: { label: 'Продуктивность', description: 'Микро-шаги и фокус', icon: Target },
  stoicism: { label: 'Стоицизм', description: 'Внутренняя опора и контроль', icon: Shield },
  somatic: { label: 'Соматика', description: 'Снятие телесных зажимов', icon: Activity }
};

// --- Gemini Service ---
const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

const getTimeOfDay = () => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'утро';
  if (hour >= 12 && hour < 17) return 'день';
  if (hour >= 17 && hour < 22) return 'вечер';
  return 'ночь';
};

const parseEnergyFromText = async (text: string): Promise<EnergyState | null> => {
  const model = "gemini-3-flash-preview";
  const prompt = `
    Проанализируй текст пользователя о его текущем состоянии и оцени 4 типа энергии по шкале от 1 до 10.
    Текст: "${text}"
    
    Верни строго JSON объект:
    {
      "body": число (1-10),
      "mental": число (1-10),
      "emotional": число (1-10),
      "spiritual": число (1-10)
    }
    Если данных для какой-то категории недостаточно, поставь среднее значение (5).
  `;

  try {
    const result = await genAI.models.generateContent({
      model,
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(result.text || 'null');
  } catch (error) {
    console.error("Gemini Parse Error:", error);
    return null;
  }
};

const getNeuroAdvice = async (state: EnergyState, history: HistoryEntry[], tags: string[] = [], protocol: ProtocolType = 'neuro'): Promise<Advice[]> => {
  const model = "gemini-3-flash-preview";
  const timeOfDay = getTimeOfDay();
  
  const historyContext = history.length > 0 
    ? `История последних замеров: ${history.slice(-3).map(h => 
        `[Т:${h.body}, Р:${h.mental}, Э:${h.emotional}, С:${h.spiritual}]`
      ).join(', ')}.`
    : "Истории замеров пока нет.";

  const tagsContext = tags.length > 0 ? `Контекст (теги текущего состояния): ${tags.join(', ')}.` : "";

  const protocolContexts: Record<ProtocolType, string> = {
    neuro: "Ты — эксперт по нейрофизиологии и биохакингу. Учитывай циркадные ритмы (утром - запуск кортизола/дофамина, вечером - парасимпатика/мелатонин). Дай советы, основанные на нейрофизиологии (гормоны, нейромедиаторы, нервная система).",
    cbt: "Ты — эксперт по когнитивно-поведенческой терапии (КПТ) и психологии. Дай советы, направленные на работу с мыслями, когнитивными искажениями и эмоциональной регуляцией.",
    mindfulness: "Ты — мастер дзен и практик осознанности (mindfulness). Дай советы, направленные на замедление, присутствие в моменте, дыхание и принятие.",
    productivity: "Ты — эксперт по продуктивности и executive function. Дай советы, направленные на микро-шаги, устранение трения, тайм-менеджмент и фокус.",
    stoicism: "Ты — философ-стоик. Дай советы, опирающиеся на стоицизм: разделение того, что мы контролируем и нет, развитие внутренней опоры и жизнестойкости.",
    somatic: "Ты — эксперт по телесно-ориентированной терапии (соматике). Дай советы, направленные на снятие мышечных панцирей, работу с блуждающим нервом и высвобождение эмоций через тело."
  };

  const prompt = `
    ${protocolContexts[protocol]}
    Сейчас ${timeOfDay}.
    
    Пользователь оценил свои уровни энергии (от 1 до 10):
    - Тело: ${state.body}
    - Разум: ${state.mental}
    - Эмоции: ${state.emotional}
    - Смысл: ${state.spiritual}

    ${tagsContext}
    ${historyContext}

    Определи 1-2 самых приоритетных показателя для улучшения. 
    Дай по одному ОЧЕНЬ БЫСТРОМУ (до 5 минут) совету для каждого, строго в рамках твоего подхода (${PROTOCOLS[protocol].label}).
    
    Верни ответ строго в формате JSON:
    [
      {
        "type": "body" | "mental" | "emotional" | "spiritual",
        "title": "Короткий заголовок",
        "action": "Что конкретно сделать прямо сейчас",
        "science": "Краткое объяснение, почему это работает в рамках твоего подхода",
        "id": "уникальный_id_строка_на_английском"
      }
    ]
    Отвечай на русском языке.
  `;

  try {
    const result = await genAI.models.generateContent({
      model,
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(result.text || '[]');
  } catch (error) {
    console.error("Gemini Error:", error);
    return [];
  }
};

// --- Components ---

const CircularEnergy = ({ level, color, size = 48, strokeWidth = 4 }: { level: number, color: string, size?: number, strokeWidth?: number }) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (level / 10) * circumference;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg className="transform -rotate-90 w-full h-full">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(255,255,255,0.05)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ type: "spring", bounce: 0, duration: 1 }}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 8px ${color}60)` }}
        />
      </svg>
      <div className="absolute text-sm font-display font-bold" style={{ color, textShadow: `0 0 10px ${color}40` }}>
        {level}
      </div>
    </div>
  );
};

const CustomSlider = ({ value, onChange, color }: { value: number, onChange: (v: number) => void, color: string }) => {
  return (
    <div className="relative w-full h-10 flex items-center group cursor-pointer touch-none" 
         onPointerDown={(e) => {
           const rect = e.currentTarget.getBoundingClientRect();
           const update = (clientX: number) => {
             const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
             const pct = x / rect.width;
             const val = Math.round(pct * 9) + 1; // 1 to 10
             if (val !== value) {
               onChange(val);
               if (navigator.vibrate) navigator.vibrate(10);
             }
           };
           update(e.clientX);
           const handleMove = (e: PointerEvent) => update(e.clientX);
           const handleUp = () => {
             window.removeEventListener('pointermove', handleMove);
             window.removeEventListener('pointerup', handleUp);
           };
           window.addEventListener('pointermove', handleMove);
           window.addEventListener('pointerup', handleUp);
         }}>
      <div className="absolute w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
        <motion.div 
          className="h-full"
          style={{ backgroundColor: color }}
          animate={{ width: `${(value - 1) / 9 * 100}%` }}
          transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
        />
      </div>
      <motion.div 
        className="absolute w-6 h-6 bg-white rounded-full flex items-center justify-center shadow-[0_0_15px_rgba(255,255,255,0.5)]"
        style={{ boxShadow: `0 0 20px ${color}80` }}
        animate={{ left: `calc(${(value - 1) / 9 * 100}% - 12px)` }}
        transition={{ type: 'spring', bounce: 0, duration: 0.4 }}
      >
        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
      </motion.div>
    </div>
  );
};

const TrendIcon = ({ current, previous }: { current: number; previous?: number }) => {
  if (previous === undefined) return <Minus size={14} className="text-[#8E9299]" />;
  if (current > previous) return <TrendingUp size={14} className="text-[#4ade80]" />;
  if (current < previous) return <TrendingDown size={14} className="text-[#f87171]" />;
  return <Minus size={14} className="text-[#8E9299]" />;
};

const ToolsView = ({ onBack, mentalEnergy }: { onBack: () => void, mentalEnergy: number }) => {
  const [activeTool, setActiveTool] = useState<'breathing' | 'timer' | null>(null);
  const [timeLeft, setTimeLeft] = useState(mentalEnergy * 5 * 60);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRunning && timeLeft > 0) {
      interval = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
    } else if (timeLeft === 0) {
      setIsRunning(false);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
    return () => clearInterval(interval);
  }, [isRunning, timeLeft]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <motion.main 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex-1 flex flex-col gap-6"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-display font-bold">Нейро-Инструменты</h2>
      </div>

      {!activeTool ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button onClick={() => setActiveTool('breathing')} className="p-6 rounded-3xl glass-panel text-left group hover:bg-white/10 transition-colors">
            <div className="flex items-center gap-4 mb-3">
              <div className="p-3 rounded-2xl bg-[#60a5fa]/20 text-[#60a5fa]">
                <Wind size={24} />
              </div>
              <div>
                <h3 className="font-display font-bold text-lg">Квадратное дыхание</h3>
                <p className="text-xs text-[#8E9299]">Снижение кортизола (4-4-4-4)</p>
              </div>
            </div>
          </button>
          
          <button onClick={() => { setActiveTool('timer'); setTimeLeft(mentalEnergy * 5 * 60); setIsRunning(false); }} className="p-6 rounded-3xl glass-panel text-left group hover:bg-white/10 transition-colors">
            <div className="flex items-center gap-4 mb-3">
              <div className="p-3 rounded-2xl bg-[#f472b6]/20 text-[#f472b6]">
                <Timer size={24} />
              </div>
              <div>
                <h3 className="font-display font-bold text-lg">Смарт-Таймер Фокуса</h3>
                <p className="text-xs text-[#8E9299]">Адаптивно: {mentalEnergy * 5} мин (на базе разума)</p>
              </div>
            </div>
          </button>
        </div>
      ) : activeTool === 'breathing' ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 glass-panel rounded-3xl relative overflow-hidden">
          <h3 className="text-xl font-display font-bold mb-12">Вдох - Пауза - Выдох - Пауза</h3>
          <div className="relative w-48 h-48 flex items-center justify-center">
            <motion.div 
              className="absolute w-full h-full rounded-full border-4 border-[#60a5fa]/30"
              animate={{ scale: [1, 1.5, 1.5, 1, 1], opacity: [0.5, 1, 1, 0.5, 0.5] }}
              transition={{ duration: 16, repeat: Infinity, ease: "linear", times: [0, 0.25, 0.5, 0.75, 1] }}
            />
            <motion.div 
              className="w-24 h-24 rounded-full bg-[#60a5fa] blur-md"
              animate={{ scale: [1, 1.5, 1.5, 1, 1] }}
              transition={{ duration: 16, repeat: Infinity, ease: "linear", times: [0, 0.25, 0.5, 0.75, 1] }}
            />
          </div>
          <button onClick={() => setActiveTool(null)} className="mt-16 px-6 py-2 rounded-full glass-button text-sm">Завершить</button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-8 glass-panel rounded-3xl">
          <h3 className="text-xl font-display font-bold mb-8">Фокус</h3>
          <div className="text-6xl font-mono font-bold tracking-tighter mb-12 text-transparent bg-clip-text bg-gradient-to-b from-white to-white/50">
            {formatTime(timeLeft)}
          </div>
          <div className="flex gap-4">
            <button onClick={() => setIsRunning(!isRunning)} className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.3)]">
              {isRunning ? <Pause size={24} /> : <Play size={24} className="ml-1" />}
            </button>
            <button onClick={() => { setIsRunning(false); setTimeLeft(mentalEnergy * 5 * 60); }} className="w-16 h-16 rounded-full glass-button flex items-center justify-center">
              <RotateCcw size={20} />
            </button>
          </div>
          <button onClick={() => setActiveTool(null)} className="mt-12 px-6 py-2 rounded-full glass-button text-sm">Назад</button>
        </div>
      )}

      {!activeTool && (
        <div className="mt-auto pt-6 flex justify-center">
          <button onClick={onBack} className="w-full md:w-96 py-4 rounded-2xl bg-white text-black font-bold active:scale-95 transition-transform">
            Назад к замеру
          </button>
        </div>
      )}
    </motion.main>
  );
};

export default function App() {
  const [state, setState] = useState<EnergyState>({ body: 5, mental: 5, emotional: 5, spiritual: 5 });
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [parsingText, setParsingText] = useState(false);
  const [advice, setAdvice] = useState<Advice[] | null>(null);
  const [view, setView] = useState<'main' | 'history' | 'tools'>('main');
  const [inputMode, setInputMode] = useState<'manual' | 'smart'>('manual');
  const [smartText, setSmartText] = useState('');
  const [completedActions, setCompletedActions] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedProtocol, setSelectedProtocol] = useState<ProtocolType>('neuro');

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { setHistory(JSON.parse(saved)); } catch (e) { console.error(e); }
    }
  }, []);

  const saveToHistory = (newState: EnergyState, actions: string[] = [], tags: string[] = [], protocol: ProtocolType = 'neuro') => {
    const entry: HistoryEntry = { ...newState, timestamp: Date.now(), completedActions: actions, tags, protocol };
    const updatedHistory = [...history, entry].slice(-50);
    setHistory(updatedHistory);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedHistory));
  };

  const updateLastHistoryEntry = (actionId: string) => {
    if (history.length === 0) return;
    const newHistory = [...history];
    const lastIdx = newHistory.length - 1;
    const currentActions = newHistory[lastIdx].completedActions || [];
    
    if (!currentActions.includes(actionId)) {
      newHistory[lastIdx] = {
        ...newHistory[lastIdx],
        completedActions: [...currentActions, actionId]
      };
      setHistory(newHistory);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newHistory));
    }
  };

  const clearHistory = () => {
    if (window.confirm('Очистить всю историю замеров?')) {
      setHistory([]);
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  const handleRating = (type: EnergyType, value: number) => {
    setState(prev => ({ ...prev, [type]: value }));
  };

  const handleSmartParse = async () => {
    if (!smartText.trim()) return;
    setParsingText(true);
    const parsedState = await parseEnergyFromText(smartText);
    if (parsedState) {
      setState(parsedState);
      setInputMode('manual'); // Switch back to show the sliders with parsed values
    }
    setParsingText(false);
  };

  const handleAnalyze = async () => {
    setLoading(true);
    const result = await getNeuroAdvice(state, history, selectedTags, selectedProtocol);
    saveToHistory(state, [], selectedTags, selectedProtocol);
    setAdvice(result);
    setCompletedActions([]);
    setLoading(false);
  };

  const markAsDone = (id: string) => {
    if (!completedActions.includes(id)) {
      setCompletedActions(prev => [...prev, id]);
      updateLastHistoryEntry(id);
    }
  };

  const reset = () => {
    setAdvice(null);
    setSmartText('');
    setSelectedTags([]);
    setState({ body: 5, mental: 5, emotional: 5, spiritual: 5 });
  };

  const lastEntry = history.length > 0 ? history[history.length - 1] : undefined;

  // Prepare chart data
  const chartData = history.slice(-10).map(h => ({
    time: new Date(h.timestamp).toLocaleDateString('ru-RU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
    body: h.body,
    mental: h.mental,
    emotional: h.emotional,
    spiritual: h.spiritual
  }));

  const lowestEnergyColor = useMemo(() => {
    const min = Math.min(state.body, state.mental, state.emotional, state.spiritual);
    if (state.body === min) return ENERGY_CONFIG.body.color;
    if (state.mental === min) return ENERGY_CONFIG.mental.color;
    if (state.emotional === min) return ENERGY_CONFIG.emotional.color;
    return ENERGY_CONFIG.spiritual.color;
  }, [state]);

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#030305] text-white font-sans selection:bg-white/20">
      {/* Dynamic Background Glow */}
      <motion.div 
        className="absolute top-[-20%] left-[-10%] w-[70vw] h-[70vw] rounded-full blur-[120px] opacity-10 pointer-events-none"
        animate={{ backgroundColor: lowestEnergyColor }}
        transition={{ duration: 2 }}
      />
      <motion.div 
        className="absolute bottom-[-20%] right-[-10%] w-[60vw] h-[60vw] rounded-full blur-[100px] opacity-5 pointer-events-none"
        animate={{ backgroundColor: lowestEnergyColor }}
        transition={{ duration: 2, delay: 0.5 }}
      />
      
      <div className="relative z-10 w-full max-w-5xl mx-auto px-6 py-8 flex flex-col gap-8 min-h-screen select-none">
        {/* Header */}
      <header className="flex justify-between items-center">
        <div onClick={() => setView('main')} className="cursor-pointer">
          <h1 className="text-3xl font-display font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">
            NeuroEnergy
          </h1>
          <p className="text-[10px] font-mono text-[#8E9299] uppercase tracking-[0.2em] mt-1">
            Battery Monitor v2.0
          </p>
        </div>
        <div className="flex gap-2">
          <button 
            onClick={() => setView(view === 'tools' ? 'main' : 'tools')}
            className={`p-2.5 rounded-full transition-all duration-300 ${view === 'tools' ? 'bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.5)]' : 'glass-button text-[#8E9299]'}`}
          >
            <Wind size={18} />
          </button>
          <button 
            onClick={() => setView(view === 'history' ? 'main' : 'history')}
            className={`p-2.5 rounded-full transition-all duration-300 ${view === 'history' ? 'bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.5)]' : 'glass-button text-[#8E9299]'}`}
          >
            <HistoryIcon size={18} />
          </button>
        </div>
      </header>

      {view === 'history' ? (
        <motion.main 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex-1 flex flex-col gap-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-display font-bold">Тренды энергии</h2>
            {history.length > 0 && (
              <button onClick={clearHistory} className="p-2 text-red-400 hover:bg-red-400/10 rounded-full transition-colors">
                <Trash2 size={18} />
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 glass-panel rounded-3xl border-dashed">
              <HistoryIcon size={48} className="text-white/10 mb-4" />
              <p className="text-[#8E9299] text-sm">История пока пуста. Сделайте первый замер.</p>
            </div>
          ) : (
            <>
              <div className="glass-panel p-5 rounded-3xl h-[300px] w-full relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/40 pointer-events-none" />
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="time" stroke="#8E9299" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#8E9299" fontSize={10} tickLine={false} axisLine={false} domain={[0, 10]} />
                    <Tooltip 
                      contentStyle={{ background: 'rgba(10,10,15,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '16px', backdropFilter: 'blur(20px)', boxShadow: '0 10px 40px rgba(0,0,0,0.5)' }}
                      itemStyle={{ fontSize: '12px', fontFamily: 'JetBrains Mono', fontWeight: 500 }}
                      labelStyle={{ color: '#8E9299', fontSize: '10px', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '1px' }}
                    />
                    <Line type="monotone" dataKey="body" stroke={ENERGY_CONFIG.body.color} strokeWidth={3} dot={false} activeDot={{ r: 6, strokeWidth: 0 }} />
                    <Line type="monotone" dataKey="mental" stroke={ENERGY_CONFIG.mental.color} strokeWidth={3} dot={false} activeDot={{ r: 6, strokeWidth: 0 }} />
                    <Line type="monotone" dataKey="emotional" stroke={ENERGY_CONFIG.emotional.color} strokeWidth={3} dot={false} activeDot={{ r: 6, strokeWidth: 0 }} />
                    <Line type="monotone" dataKey="spiritual" stroke={ENERGY_CONFIG.spiritual.color} strokeWidth={3} dot={false} activeDot={{ r: 6, strokeWidth: 0 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 overflow-y-auto no-scrollbar max-h-[50vh] pb-4">
                {[...history].reverse().map((entry, idx) => (
                  <motion.div 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    key={entry.timestamp} 
                    className="p-5 rounded-3xl glass-panel flex flex-col gap-4 relative overflow-hidden group"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="flex justify-between items-center text-[10px] font-mono text-[#8E9299] relative z-10">
                      <span className="tracking-wider">{new Date(entry.timestamp).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })} • {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <div className="flex items-center gap-3">
                        {entry.completedActions && entry.completedActions.length > 0 && (
                          <span className="flex items-center gap-1.5 text-[#4ade80] bg-[#4ade80]/10 px-2 py-0.5 rounded-full">
                            <CheckCircle2 size={10} /> {entry.completedActions.length}
                          </span>
                        )}
                        <span className="uppercase tracking-widest bg-white/5 px-2 py-0.5 rounded-full">Замер #{history.length - idx}</span>
                      </div>
                    </div>
                    <div className="flex justify-between items-center relative z-10">
                      {(Object.keys(ENERGY_CONFIG) as EnergyType[]).map(type => (
                        <div key={type} className="flex flex-col items-center gap-2">
                          <CircularEnergy level={entry[type]} color={ENERGY_CONFIG[type].color} size={36} strokeWidth={3} />
                        </div>
                      ))}
                    </div>
                    {entry.tags && entry.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 relative z-10 mt-1">
                        {entry.protocol && (
                          <span className="text-[9px] px-2 py-1 rounded-full bg-[#a78bfa]/10 text-[#a78bfa] border border-[#a78bfa]/20">
                            {PROTOCOLS[entry.protocol]?.label || entry.protocol}
                          </span>
                        )}
                        {entry.tags.map(tag => (
                          <span key={tag} className="text-[9px] px-2 py-1 rounded-full bg-white/5 text-[#8E9299] border border-white/5">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>
            </>
          )}

          <div className="mt-auto pt-6 flex justify-center">
            <button 
              onClick={() => setView('main')}
              className="w-full md:w-96 py-4 rounded-2xl bg-white text-black font-bold active:scale-95 transition-transform"
            >
              Назад к замеру
            </button>
          </div>
        </motion.main>
      ) : view === 'tools' ? (
        <ToolsView onBack={() => setView('main')} mentalEnergy={state.mental} />
      ) : !advice ? (
        <main className="flex-1 flex flex-col gap-6">
          
          {/* Input Mode Toggle */}
          <div className="flex p-1 glass-panel rounded-full">
            <button 
              onClick={() => setInputMode('manual')}
              className={`flex-1 py-2 text-xs font-medium rounded-full flex items-center justify-center gap-2 transition-all ${inputMode === 'manual' ? 'bg-white/10 text-white shadow-sm' : 'text-[#8E9299] hover:text-white'}`}
            >
              <SlidersHorizontal size={14} /> Ручной ввод
            </button>
            <button 
              onClick={() => setInputMode('smart')}
              className={`flex-1 py-2 text-xs font-medium rounded-full flex items-center justify-center gap-2 transition-all ${inputMode === 'smart' ? 'bg-white/10 text-white shadow-sm' : 'text-[#8E9299] hover:text-white'}`}
            >
              <Sparkles size={14} className={inputMode === 'smart' ? 'text-[#a78bfa]' : ''} /> Умный ввод
            </button>
          </div>

          <AnimatePresence mode="wait">
            {inputMode === 'smart' ? (
              <motion.div 
                key="smart"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col gap-4"
              >
                <div className="glass-panel rounded-3xl p-1 flex flex-col relative overflow-hidden">
                  <textarea 
                    value={smartText}
                    onChange={(e) => setSmartText(e.target.value)}
                    placeholder="Опишите ваше состояние своими словами. Как вы спали? Что чувствуете?"
                    className="w-full h-36 bg-transparent p-5 text-sm text-white placeholder:text-white/30 focus:outline-none resize-none relative z-10"
                  />
                  <div className="px-2 pb-2 relative z-10">
                    <button 
                      onClick={handleSmartParse}
                      disabled={parsingText || !smartText.trim()}
                      className="w-full py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium flex items-center justify-center gap-2 transition-all disabled:opacity-50 border border-white/5"
                    >
                      {parsingText ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} className="text-[#a78bfa]" />}
                      <span>Распознать энергию</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="manual"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col gap-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(Object.keys(ENERGY_CONFIG) as EnergyType[]).map((type) => {
                    const config = ENERGY_CONFIG[type];
                    const Icon = config.icon;
                    return (
                      <div key={type} className="p-5 rounded-3xl glass-panel flex flex-col gap-5 relative overflow-hidden group">
                        <div className="absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity duration-500" style={{ background: `radial-gradient(circle at center, ${config.color}, transparent 70%)` }} />
                        
                        <div className="flex justify-between items-center relative z-10">
                          <div className="flex items-center gap-4">
                            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 shadow-inner">
                              <Icon size={22} style={{ color: config.color }} />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="font-display font-bold text-lg tracking-tight">{config.label}</h3>
                                <TrendIcon current={state[type]} previous={lastEntry?.[type]} />
                              </div>
                              <p className="text-[11px] text-[#8E9299] mt-1 leading-tight">{config.description}</p>
                            </div>
                          </div>
                          <CircularEnergy level={state[type]} color={config.color} size={54} strokeWidth={4} />
                        </div>
                        
                        <div className="relative z-10 mt-2">
                          <CustomSlider value={state[type]} onChange={(v) => handleRating(type, v)} color={config.color} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2">
                  <h3 className="text-xs font-mono text-[#8E9299] uppercase tracking-widest mb-3 px-2">Контекст (Теги)</h3>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 px-2">
                    {AVAILABLE_TAGS.map(tag => (
                      <button 
                        key={tag}
                        onClick={() => setSelectedTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])}
                        className={`px-4 py-2 rounded-full text-xs whitespace-nowrap transition-all duration-300 border ${
                          selectedTags.includes(tag) 
                            ? 'bg-white text-black border-white shadow-[0_0_15px_rgba(255,255,255,0.3)]' 
                            : 'bg-white/5 text-[#8E9299] border-white/10 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-2">
                  <h3 className="text-xs font-mono text-[#8E9299] uppercase tracking-widest mb-3 px-2">Режим (Линза)</h3>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 px-2">
                    {(Object.keys(PROTOCOLS) as ProtocolType[]).map(p => {
                      const config = PROTOCOLS[p];
                      const Icon = config.icon;
                      const isSelected = selectedProtocol === p;
                      return (
                        <button
                          key={p}
                          onClick={() => setSelectedProtocol(p)}
                          className={`flex-shrink-0 flex flex-col gap-2 p-3 rounded-2xl border transition-all duration-300 w-36 text-left ${
                            isSelected 
                              ? 'bg-white/10 border-white/30 shadow-[0_0_15px_rgba(255,255,255,0.1)]' 
                              : 'bg-white/5 border-white/5 hover:bg-white/10'
                          }`}
                        >
                          <div className={`p-2 rounded-xl w-fit ${isSelected ? 'bg-white text-black' : 'bg-white/10 text-white'}`}>
                            <Icon size={16} />
                          </div>
                          <div>
                            <div className={`text-sm font-bold ${isSelected ? 'text-white' : 'text-white/80'}`}>{config.label}</div>
                            <div className="text-[10px] text-[#8E9299] mt-1 leading-tight">{config.description}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-4 flex justify-center">
            <button 
              onClick={handleAnalyze}
              disabled={loading || (inputMode === 'smart' && parsingText)}
              className="w-full md:w-96 py-4 rounded-2xl bg-white text-black font-bold flex items-center justify-center gap-2 active:scale-95 transition-transform disabled:opacity-50 shadow-[0_0_20px_rgba(255,255,255,0.3)]"
            >
              {loading ? (
                <>
                  <Loader2 className="animate-spin" size={20} />
                  <span>Анализирую нейроны...</span>
                </>
              ) : (
                <>
                  <span>Сгенерировать протокол</span>
                  <ChevronRight size={20} />
                </>
              )}
            </button>
          </div>
        </main>
      ) : (
        <motion.main 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex-1 flex flex-col gap-6"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-display font-bold">Протокол</h2>
              <p className="text-xs text-[#8E9299] mt-1 capitalize">{getTimeOfDay()}ная оптимизация</p>
            </div>
            <button onClick={reset} className="p-2 rounded-full glass-button text-[#8E9299]">
              <RotateCcw size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {advice.map((item, idx) => {
              const config = ENERGY_CONFIG[item.type];
              const Icon = config.icon;
              const isDone = completedActions.includes(item.id);

              return (
                <motion.div 
                  key={idx}
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: idx * 0.15, type: "spring", bounce: 0.4 }}
                  className={`p-6 rounded-3xl glass-panel relative overflow-hidden transition-all duration-500 ${isDone ? 'opacity-50 scale-[0.98]' : ''}`}
                >
                  <div className="absolute top-0 left-0 w-full h-1" style={{ backgroundColor: config.color, boxShadow: `0 0 20px ${config.color}` }} />
                  
                  <div className="flex items-center justify-between mb-5">
                    <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                      <Icon size={14} style={{ color: config.color }} />
                      <span className="text-[10px] font-mono uppercase tracking-widest" style={{ color: config.color }}>
                        {config.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => {
                          if ('speechSynthesis' in window) {
                            window.speechSynthesis.cancel();
                            const utterance = new SpeechSynthesisUtterance(`${item.title}. ${item.action}. ${item.science}`);
                            utterance.lang = 'ru-RU';
                            window.speechSynthesis.speak(utterance);
                          }
                        }}
                        className="p-1.5 rounded-full bg-white/5 text-[#8E9299] hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <Volume2 size={16} />
                      </button>
                      {isDone && (
                        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-[#4ade80] bg-[#4ade80]/10 p-1.5 rounded-full">
                          <CheckCircle2 size={16} />
                        </motion.div>
                      )}
                    </div>
                  </div>

                  <h3 className="text-xl font-display font-bold mb-3 tracking-tight">{item.title}</h3>
                  <p className="text-[15px] text-white/90 mb-6 leading-relaxed">{item.action}</p>
                  
                  <div className="p-4 rounded-2xl bg-black/40 border border-white/5 flex gap-3 items-start mb-6">
                    <Info size={16} className="mt-0.5 shrink-0 text-[#8E9299]" />
                    <p className="text-xs text-[#8E9299] italic leading-relaxed">
                      {item.science}
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      markAsDone(item.id);
                      if (navigator.vibrate) navigator.vibrate(50);
                    }}
                    disabled={isDone}
                    className={`w-full py-3.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all duration-300 ${
                      isDone 
                        ? 'bg-transparent text-[#4ade80] border border-[#4ade80]/30' 
                        : 'bg-white text-black hover:bg-gray-200 shadow-[0_0_20px_rgba(255,255,255,0.2)]'
                    }`}
                  >
                    <CheckCircle2 size={18} />
                    {isDone ? 'Выполнено' : 'Отметить как выполненное'}
                  </button>
                </motion.div>
              );
            })}
          </div>

          <div className="mt-auto pt-6 flex justify-center">
            <button 
              onClick={reset}
              className="w-full md:w-96 py-4 rounded-2xl glass-button text-white font-medium flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <RotateCcw size={18} />
              <span>Завершить сеанс</span>
            </button>
          </div>
        </motion.main>
      )}

      <footer className="text-center">
        <p className="text-[10px] text-[#8E9299] font-mono tracking-widest opacity-50">
          © 2026 NEURO-BATTERY LABS
        </p>
      </footer>
      </div>
    </div>
  );
}

