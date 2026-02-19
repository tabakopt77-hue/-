import React, { useState, useEffect } from 'react';
import { ShoppingBag, Settings, PlusCircle, LayoutGrid, AlertCircle, Bot } from 'lucide-react';
import StoreFront from './components/StoreFront';
import AdminImporter from './components/AdminImporter';
import AiAgent from './components/AiAgent';
import { Product, AppSettings, ViewMode } from './types';

const INITIAL_SETTINGS: AppSettings = {
  marginPercentage: 20,
  currencySymbol: '₽',
  storeName: 'ТелеБутик',
  telegramChannelUrl: '',
  autoPublish: true // Включено по умолчанию для новых пользователей
};

const App: React.FC = () => {
  const [view, setView] = useState<ViewMode>('store');
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);
  const [cart, setCart] = useState<Product[]>([]);

  // Load from local storage for persistency demo
  useEffect(() => {
    const savedProducts = localStorage.getItem('products');
    if (savedProducts) setProducts(JSON.parse(savedProducts));
    
    const savedSettings = localStorage.getItem('settings');
    if (savedSettings) {
      // Если настройки есть, используем их, но можем смержить с новыми полями если нужно
      setSettings(JSON.parse(savedSettings));
    }
  }, []);

  const saveProducts = (newProducts: Product[]) => {
    setProducts(newProducts);
    localStorage.setItem('products', JSON.stringify(newProducts));
  };

  const updateSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    localStorage.setItem('settings', JSON.stringify(newSettings));
  };

  const handleAddProduct = (product: Product) => {
    saveProducts([product, ...products]);
  };

  const addToCart = (product: Product) => {
    setCart([...cart, product]);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center gap-3 cursor-pointer" onClick={() => setView('store')}>
              <div className="bg-gradient-to-tr from-indigo-500 to-purple-500 text-white p-2 rounded-lg">
                <ShoppingBag size={24} />
              </div>
              <span className="font-bold text-xl tracking-tight text-gray-900 hidden sm:block">{settings.storeName}</span>
            </div>
            
            <div className="flex items-center gap-2 sm:gap-4">
              <button 
                onClick={() => setView('store')}
                className={`px-3 py-2 sm:px-4 rounded-full text-sm font-medium transition-all ${view === 'store' ? 'bg-gray-100 text-gray-900' : 'text-gray-500 hover:text-gray-900'}`}
              >
                <div className="flex items-center gap-2">
                  <LayoutGrid size={18} /> <span className="hidden sm:inline">Магазин</span>
                </div>
              </button>
              
              <button 
                onClick={() => setView('agent')}
                className={`px-3 py-2 sm:px-4 rounded-full text-sm font-medium transition-all ${view === 'agent' ? 'bg-purple-50 text-purple-700 ring-1 ring-purple-200' : 'text-gray-500 hover:text-gray-900'}`}
              >
                 <div className="flex items-center gap-2">
                  <Bot size={18} /> <span className="hidden sm:inline">AI Агент</span>
                </div>
              </button>

              <button 
                onClick={() => setView('admin')}
                className={`px-3 py-2 sm:px-4 rounded-full text-sm font-medium transition-all ${view === 'admin' ? 'bg-indigo-50 text-indigo-700' : 'text-gray-500 hover:text-gray-900'}`}
              >
                 <div className="flex items-center gap-2">
                  <PlusCircle size={18} /> <span className="hidden sm:inline">Ручной импорт</span>
                </div>
              </button>

              <div className="relative ml-2">
                 <button className="p-2 text-gray-600 hover:bg-gray-100 rounded-full relative">
                    <ShoppingBag size={20} />
                    {cart.length > 0 && (
                      <span className="absolute top-0 right-0 bg-red-500 text-white text-[10px] w-4 h-4 flex items-center justify-center rounded-full font-bold">
                        {cart.length}
                      </span>
                    )}
                 </button>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full">
        {view === 'store' && (
          <StoreFront 
            products={products} 
            settings={settings} 
            addToCart={addToCart} 
          />
        )}
        
        {view === 'admin' && (
          <AdminImporter 
            settings={settings} 
            onAddProduct={(p) => { handleAddProduct(p); setView('store'); }} 
            onUpdateSettings={updateSettings}
          />
        )}

        {view === 'agent' && (
          <AiAgent 
            settings={settings} 
            onAddProduct={handleAddProduct}
            onUpdateSettings={updateSettings}
          />
        )}
      </main>

      {/* Warning/Footer */}
      <footer className="bg-white border-t border-gray-100 py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-6 text-center text-gray-400 text-sm">
          <p className="flex items-center justify-center gap-2 mb-2">
            <AlertCircle size={14} /> 
            Калькулятор наценки на базе ИИ
          </p>
          <p>&copy; {new Date().getFullYear()} {settings.storeName}. Работает на Google Gemini.</p>
        </div>
      </footer>
    </div>
  );
};

export default App;