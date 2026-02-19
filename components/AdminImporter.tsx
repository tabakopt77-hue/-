import React, { useState, useRef } from 'react';
import { Sparkles, Upload, ArrowRight, Loader2, Save, X, ExternalLink, Settings as SettingsIcon } from 'lucide-react';
import { parseTelegramPost } from '../services/geminiService';
import { Product, AppSettings } from '../types';

interface AdminImporterProps {
  settings: AppSettings;
  onAddProduct: (product: Product) => void;
  onUpdateSettings: (newSettings: AppSettings) => void;
}

const AdminImporter: React.FC<AdminImporterProps> = ({ settings, onAddProduct, onUpdateSettings }) => {
  const [rawText, setRawText] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle Image Upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Process with Gemini
  const handleProcess = async () => {
    if (!rawText && !selectedImage) return;
    
    setIsProcessing(true);
    setPreviewProduct(null);

    try {
      const parsedData = await parseTelegramPost(rawText, selectedImage || undefined);
      
      const calculatedSellingPrice = Math.ceil(
        parsedData.originalPrice * (1 + settings.marginPercentage / 100)
      );

      const newProduct: Product = {
        id: Date.now().toString(),
        ...parsedData,
        image: selectedImage || '',
        sellingPrice: calculatedSellingPrice,
        createdAt: Date.now()
      };

      setPreviewProduct(newProduct);
    } catch (error) {
      console.error("Failed to process", error);
      alert("Ошибка обработки ИИ. Проверьте API ключ или попробуйте снова.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Confirm and Save
  const handleSave = () => {
    if (previewProduct) {
      onAddProduct(previewProduct);
      setPreviewProduct(null);
      setRawText('');
      setSelectedImage(null);
    }
  };

  const handleSettingsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    onUpdateSettings({
      ...settings,
      [name]: name === 'marginPercentage' ? parseFloat(value) : value
    });
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="mb-8 p-6 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl text-white shadow-lg">
        <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
          <SettingsIcon size={24} /> Настройки Магазина
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
           <div>
            <label className="block text-xs font-medium mb-1 opacity-80">Ссылка на Telegram канал</label>
            <div className="flex gap-2">
              <input 
                type="text" 
                name="telegramChannelUrl"
                value={settings.telegramChannelUrl || ''}
                onChange={handleSettingsChange}
                placeholder="https://t.me/ваш_канал"
                className="bg-white/20 border border-white/30 text-white placeholder-indigo-200 rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-white/50 text-sm"
              />
              {settings.telegramChannelUrl && (
                <a 
                  href={settings.telegramChannelUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  className="bg-white/20 hover:bg-white/30 border border-white/30 text-white rounded-lg px-3 flex items-center justify-center transition-colors"
                  title="Открыть канал"
                >
                  <ExternalLink size={16} />
                </a>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 opacity-80">Процент наценки (%)</label>
            <input 
              type="number" 
              name="marginPercentage"
              value={settings.marginPercentage}
              onChange={handleSettingsChange}
              className="bg-white/20 border border-white/30 text-white rounded-lg px-3 py-2 w-full focus:outline-none focus:ring-2 focus:ring-white/50 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1 opacity-80">Валюта</label>
            <input 
              type="text" 
              name="currencySymbol"
              value={settings.currencySymbol}
              onChange={handleSettingsChange}
              className="bg-white/20 border border-white/30 text-white rounded-lg px-3 py-2 w-24 focus:outline-none focus:ring-2 focus:ring-white/50 text-sm"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Input Column */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-800 mb-2 flex items-center justify-between">
              <span>1. Импорт из Telegram</span>
              {settings.telegramChannelUrl && (
                 <a 
                  href={settings.telegramChannelUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800 flex items-center gap-1 bg-indigo-50 px-2 py-1 rounded-full"
                 >
                   Открыть канал <ExternalLink size={10} />
                 </a>
              )}
            </h3>
            <p className="text-xs text-gray-500 mb-4">Скопируйте текст поста и сохраните картинку из канала, затем вставьте сюда.</p>
            
            <textarea
              className="w-full h-40 p-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none transition-all text-sm"
              placeholder="Вставьте текст поста здесь... например: '🔥 Новые кроссовки, размер 42, цена 2000...'"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
            />

            <div className="mt-4">
              <input 
                type="file" 
                ref={fileInputRef}
                className="hidden" 
                accept="image/*"
                onChange={handleImageUpload}
              />
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-gray-300 rounded-xl text-gray-500 hover:border-indigo-500 hover:text-indigo-500 transition-colors"
              >
                <Upload size={18} />
                {selectedImage ? "Изменить фото" : "Загрузить фото из поста"}
              </button>
            </div>

            {selectedImage && (
              <div className="mt-4 relative group rounded-xl overflow-hidden">
                <img src={selectedImage} alt="Preview" className="w-full h-48 object-cover rounded-xl" />
                <button 
                  onClick={() => setSelectedImage(null)}
                  className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            <button
              onClick={handleProcess}
              disabled={isProcessing || (!rawText && !selectedImage)}
              className={`mt-6 w-full py-3 rounded-xl flex items-center justify-center gap-2 font-semibold text-white transition-all shadow-md
                ${isProcessing ? 'bg-gray-400 cursor-not-allowed' : 'bg-black hover:bg-gray-800 active:scale-95'}
              `}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="animate-spin" size={20} /> Обработка ИИ...
                </>
              ) : (
                <>
                  <Sparkles size={20} /> Создать карточку товара
                </>
              )}
            </button>
          </div>
        </div>

        {/* Output Column */}
        <div className="space-y-6">
          <div className={`bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-full ${!previewProduct ? 'opacity-50 pointer-events-none' : ''}`}>
            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center">
              2. Проверка и публикация
            </h3>

            {previewProduct ? (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-gray-400 uppercase">Название товара</label>
                  <input 
                    type="text" 
                    value={previewProduct.name}
                    onChange={(e) => setPreviewProduct({...previewProduct, name: e.target.value})}
                    className="w-full mt-1 p-2 border rounded-lg font-medium text-gray-900"
                  />
                </div>
                
                <div className="flex gap-4">
                  <div className="flex-1">
                     <label className="text-xs font-semibold text-gray-400 uppercase">Исходная цена</label>
                     <div className="mt-1 p-2 bg-gray-100 rounded-lg text-gray-600">
                        {previewProduct.originalPrice}
                     </div>
                  </div>
                  <div className="flex-1">
                     <label className="text-xs font-semibold text-indigo-600 uppercase">Цена продажи (+{settings.marginPercentage}%)</label>
                     <input 
                      type="number" 
                      value={previewProduct.sellingPrice}
                      onChange={(e) => setPreviewProduct({...previewProduct, sellingPrice: Number(e.target.value)})}
                      className="w-full mt-1 p-2 border-2 border-indigo-100 rounded-lg font-bold text-indigo-700 bg-indigo-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-400 uppercase">Описание от ИИ</label>
                  <textarea 
                    value={previewProduct.description}
                    onChange={(e) => setPreviewProduct({...previewProduct, description: e.target.value})}
                    className="w-full mt-1 p-2 border rounded-lg text-sm text-gray-700 h-24 resize-none"
                  />
                </div>

                <div className="flex gap-2 flex-wrap">
                  {previewProduct.tags.map((tag, idx) => (
                    <span key={idx} className="bg-gray-100 text-gray-600 px-2 py-1 rounded text-xs">{tag}</span>
                  ))}
                </div>

                <button
                  onClick={handleSave}
                  className="w-full py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-green-200 transition-all active:scale-95"
                >
                  <Save size={20} /> Опубликовать в магазине
                </button>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 border-2 border-dashed border-gray-100 rounded-xl min-h-[300px]">
                <ArrowRight size={32} className="mb-2 opacity-20" />
                <p>Ожидание анализа ИИ...</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminImporter;