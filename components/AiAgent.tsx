import React, { useState, useEffect, useRef } from 'react';
import { Bot, Play, Pause, Terminal, Zap, CheckCircle, AlertCircle, ShoppingBag, FileText, Link as LinkIcon, RefreshCw } from 'lucide-react';
import { splitTelegramStream, parseTelegramPost, fetchTelegramChannel, ChannelPost } from '../services/geminiService';
import { Product, AppSettings, AgentLog } from '../types';

interface AiAgentProps {
  settings: AppSettings;
  onAddProduct: (product: Product) => void;
  onUpdateSettings: (newSettings: AppSettings) => void;
}

const DEMO_DATA = `🔥 Nike Air Jordan 1 High
Классика в наличии! Оригинал, любые проверки.
Размеры: 41, 42, 43
Цена: 18000 руб
#кроссовки #nike #обувь`;

// Helper: Вычисляет схожесть двух строк (Коэффициент Жаккара для токенов)
// 1.0 = идентичны, 0.0 = разные
const calculateSimilarity = (str1: string, str2: string): number => {
    const tokenize = (s: string) => s.toLowerCase().replace(/[^\w\sа-яё]/g, '').split(/\s+/).filter(w => w.length > 2);
    const set1 = new Set(tokenize(str1));
    const set2 = new Set(tokenize(str2));
    
    if (set1.size === 0 || set2.size === 0) return 0;
    
    const intersection = new Set([...set1].filter(x => set2.has(x)));
    const union = new Set([...set1, ...set2]);
    
    return intersection.size / union.size;
};

const AiAgent: React.FC<AiAgentProps> = ({ settings, onAddProduct, onUpdateSettings }) => {
  const [streamInput, setStreamInput] = useState('');
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [isWorking, setIsWorking] = useState(false);
  const [isAutoSync, setIsAutoSync] = useState(false); // Авто-парсинг
  const [progress, setProgress] = useState(0);
  const logsEndRef = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<number | null>(null);

  // Auto-scroll logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  // Logic for Auto-Sync
  useEffect(() => {
    if (isAutoSync && settings.telegramChannelUrl) {
        addLog(`🔄 Запущен авто-мониторинг канала: ${settings.telegramChannelUrl}`, 'action');
        
        const runSync = async () => {
             if (isWorking) return; // Don't overlap
             await handleFetchAndProcess();
        };

        runSync(); // Run immediately
        intervalRef.current = window.setInterval(runSync, 30000); // Run every 30 seconds
    } else {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    }

    return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
    }
  }, [isAutoSync]);

  const addLog = (message: string, type: AgentLog['type'] = 'info') => {
    setLogs(prev => [...prev.slice(-49), { // Keep last 50 logs
      id: Date.now().toString() + Math.random(),
      timestamp: new Date().toLocaleTimeString(),
      message,
      type
    }]);
  };

  const handleLoadDemo = () => {
    setStreamInput(DEMO_DATA);
    addLog("Загружены тестовые данные", 'info');
  };

  // Проверка дубликатов и обновление
  const upsertProduct = (newProduct: Product) => {
    // Получаем текущие товары из localStorage (так как пропсы могут быть устаревшими в замыкании интервала)
    const currentProducts: Product[] = JSON.parse(localStorage.getItem('products') || '[]');
    
    let existingProductIndex = -1;
    let maxSimilarity = 0;

    // Ищем похожий товар
    for (let i = 0; i < currentProducts.length; i++) {
        const p = currentProducts[i];
        // Сравниваем комбинацию названия и описания
        const simName = calculateSimilarity(p.name, newProduct.name);
        const simDesc = calculateSimilarity(p.description, newProduct.description);
        
        // Среднее взвешенное: имя важнее
        const totalSim = (simName * 0.7) + (simDesc * 0.3);
        
        if (totalSim > maxSimilarity) {
            maxSimilarity = totalSim;
            existingProductIndex = i;
        }
    }

    if (maxSimilarity > 0.90 && existingProductIndex !== -1) {
        // ЭТО ДУБЛИКАТ
        const existing = currentProducts[existingProductIndex];
        
        if (existing.sellingPrice !== newProduct.sellingPrice) {
            // Цена изменилась!
            addLog(`🔄 Товар "${newProduct.name}" уже есть (сходство ${(maxSimilarity*100).toFixed(0)}%). Обновляем цену: ${existing.sellingPrice} -> ${newProduct.sellingPrice}`, 'action');
            
            existing.sellingPrice = newProduct.sellingPrice;
            existing.originalPrice = newProduct.originalPrice;
            existing.updatedAt = Date.now(); // Optional field
            
            currentProducts[existingProductIndex] = existing;
            localStorage.setItem('products', JSON.stringify(currentProducts));
            // Force update parent if needed via reload or complex state management. 
            // For MVP: onAddProduct usually just appends, so we need to be careful.
            // Let's hack: re-save all products.
            window.location.reload(); // Simple refresh to show updated price in Store view if needed, or better:
            // Since we can't easily update parent state from here without a setProducts prop, 
            // relying on localStorage is okay, but UI won't update instantly in Store tab.
        } else {
             addLog(`ℹ️ Товар "${newProduct.name}" уже актуален. Пропуск.`, 'info');
        }
    } else {
        // НОВЫЙ ТОВАР
        onAddProduct(newProduct);
        addLog(`✅ Новый товар опубликован: ${newProduct.name}`, 'success');
    }
  };

  const handleFetchAndProcess = async () => {
    if (!settings.telegramChannelUrl) {
        addLog("Ошибка: Не указана ссылка на канал в настройках.", 'error');
        setIsAutoSync(false);
        return;
    }

    setIsWorking(true);
    setProgress(10);
    addLog("📡 Скачивание последних постов из канала...", 'action');

    try {
        const channelPosts = await fetchTelegramChannel(settings.telegramChannelUrl);
        
        if (channelPosts.length === 0) {
            addLog("Нет доступных постов или канал закрыт.", 'error');
            setIsWorking(false);
            return;
        }

        addLog(`Найдено ${channelPosts.length} постов. Анализ...`, 'info');
        
        let processed = 0;
        for (const post of channelPosts) {
            processed++;
            setProgress(10 + Math.round((processed / channelPosts.length) * 80));

            // Parse
            const parsedData = await parseTelegramPost(post.text, post.image_url);
            
            // Если ИИ вернул ерунду
            if (parsedData.name === "Не распознано" || parsedData.originalPrice === 0) {
                continue;
            }

            const calculatedPrice = Math.ceil(
                parsedData.originalPrice * (1 + settings.marginPercentage / 100)
            );

            const newProduct: Product = {
                id: post.id, // Use telegram ID hash
                ...parsedData,
                image: post.image_url || '', 
                sellingPrice: calculatedPrice,
                createdAt: Date.now()
            };

            upsertProduct(newProduct);
            
            // Задержка чтобы не спамить backend
            await new Promise(r => setTimeout(r, 1000));
        }

        addLog("🏁 Цикл синхронизации завершен.", 'success');

    } catch (e) {
        addLog(`Ошибка синхронизации: ${e}`, 'error');
    } finally {
        setIsWorking(false);
        setProgress(0);
    }
  };

  const handleManualProcess = async () => {
      // Существующая логика для ручного текста
      if (!streamInput.trim()) return;
      setIsWorking(true);
      addLog("Ручная обработка текста...", 'action');
      try {
        const posts = await splitTelegramStream(streamInput);
        for (const postText of posts) {
             const parsedData = await parseTelegramPost(postText);
             const calculatedPrice = Math.ceil(parsedData.originalPrice * (1 + settings.marginPercentage / 100));
             const newProduct: Product = {
                id: Date.now().toString() + Math.random(),
                ...parsedData,
                image: '',
                sellingPrice: calculatedPrice,
                createdAt: Date.now()
            };
            upsertProduct(newProduct);
        }
      } catch (e) {
          addLog("Ошибка: " + e, 'error');
      } finally {
          setIsWorking(false);
      }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 h-[calc(100vh-80px)] flex flex-col gap-4">
      
      {/* Header / Config */}
      <div className="bg-gray-900 text-white p-4 md:p-6 rounded-2xl shadow-xl flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="flex items-center gap-4 w-full md:w-auto">
            <div className={`p-3 rounded-xl transition-all ${isAutoSync ? 'bg-green-500 animate-pulse' : 'bg-indigo-600'}`}>
                <Bot size={32} />
            </div>
            <div>
                <h2 className="text-xl md:text-2xl font-bold">AI Агент 2.0</h2>
                <p className="text-gray-400 text-xs md:text-sm flex items-center gap-2">
                    {isAutoSync ? '🔴 Мониторинг активен' : '⚪ Ожидание команд'}
                </p>
            </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 bg-gray-800 p-2 rounded-lg w-full md:w-auto">
            <div className="flex items-center gap-2 bg-black/30 px-3 py-2 rounded-md flex-1">
                 <LinkIcon size={14} className="text-gray-400" />
                 <input 
                    type="text" 
                    value={settings.telegramChannelUrl} 
                    onChange={(e) => onUpdateSettings({...settings, telegramChannelUrl: e.target.value})}
                    placeholder="https://t.me/s/my_shop"
                    className="bg-transparent border-none focus:outline-none text-sm text-white w-full min-w-[150px]"
                 />
            </div>
            
            <button 
                onClick={() => setIsAutoSync(!isAutoSync)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm transition-all whitespace-nowrap
                    ${isAutoSync 
                        ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-900/50' 
                        : 'bg-green-500 hover:bg-green-600 text-white shadow-lg'}
                `}
            >
                {isAutoSync ? <><Pause size={16} /> Стоп</> : <><RefreshCw size={16} /> Авто-Синхронизация</>}
            </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
        
        {/* Input Area (Manual) */}
        <div className="flex-1 bg-white rounded-2xl shadow-sm border border-gray-200 flex flex-col overflow-hidden">
            <div className="p-3 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                <span className="font-semibold text-gray-700 flex items-center gap-2 text-sm">
                    <Terminal size={16} /> Ручной ввод
                </span>
                <button onClick={handleLoadDemo} className="text-xs text-indigo-600 bg-indigo-50 px-2 py-1 rounded">
                  Пример
                </button>
            </div>
            <textarea 
                value={streamInput}
                onChange={(e) => setStreamInput(e.target.value)}
                placeholder="Вставьте текст вручную, если не используете авто-синхронизацию..."
                className="flex-1 w-full p-4 resize-none focus:outline-none text-sm font-mono text-gray-800"
                disabled={isWorking}
            />
            <div className="p-3">
                <button
                    onClick={handleManualProcess}
                    disabled={isWorking || !streamInput}
                    className="w-full py-3 bg-gray-900 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-gray-800 disabled:opacity-50"
                >
                    <Play size={18} /> Обработать вручную
                </button>
            </div>
        </div>

        {/* Logs / Console Area */}
        <div className="flex-[1.5] bg-black rounded-2xl shadow-xl overflow-hidden flex flex-col border border-gray-800">
            <div className="p-3 bg-gray-900 border-b border-gray-800 flex items-center justify-between">
                <span className="text-green-400 font-mono text-xs flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full bg-green-500 ${isWorking ? 'animate-ping' : ''}`}></span>
                    LIVE LOGS
                </span>
                {isWorking && <span className="text-indigo-400 text-xs font-mono">{progress}%</span>}
            </div>
            
            <div className="flex-1 p-4 overflow-y-auto font-mono text-xs md:text-sm space-y-2 custom-scrollbar bg-black/90">
                {logs.length === 0 && (
                    <div className="text-gray-600 text-center mt-20 flex flex-col items-center">
                        <RefreshCw size={32} className="mb-4 opacity-20" />
                        <p>Нажмите "Авто-Синхронизация" для мониторинга канала...</p>
                    </div>
                )}
                
                {logs.map((log) => (
                    <div key={log.id} className="flex gap-3 border-l-2 border-transparent hover:border-gray-700 pl-2 py-1">
                        <span className="text-gray-600 min-w-[60px]">{log.timestamp}</span>
                        <div className="break-all">
                            {log.type === 'action' && <span className="text-blue-400 font-bold">» </span>}
                            {log.type === 'success' && <span className="text-green-400 font-bold">✔ </span>}
                            {log.type === 'error' && <span className="text-red-500 font-bold">✖ </span>}
                            <span className={`
                                ${log.type === 'action' ? 'text-blue-300' : ''}
                                ${log.type === 'success' ? 'text-green-300' : ''}
                                ${log.type === 'error' ? 'text-red-400' : ''}
                                ${log.type === 'info' ? 'text-gray-400' : ''}
                            `}>
                                {log.message}
                            </span>
                        </div>
                    </div>
                ))}
                <div ref={logsEndRef} />
            </div>
        </div>
      </div>
    </div>
  );
};

export default AiAgent;