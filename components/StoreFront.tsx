import React from 'react';
import { Product, AppSettings } from '../types';
import { ShoppingCart, Tag } from 'lucide-react';

interface StoreFrontProps {
  products: Product[];
  settings: AppSettings;
  addToCart: (product: Product) => void;
}

const StoreFront: React.FC<StoreFrontProps> = ({ products, settings, addToCart }) => {
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-gray-500">
        <div className="bg-gray-100 p-6 rounded-full mb-4">
          <ShoppingCart size={48} className="text-gray-400" />
        </div>
        <h3 className="text-xl font-medium">Каталог пуст</h3>
        <p>Перейдите в панель администратора, чтобы импортировать товары из Telegram.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 p-6">
      {products.map((product) => (
        <div 
          key={product.id} 
          className="group bg-white rounded-2xl shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden border border-gray-100 flex flex-col"
        >
          {/* Image Area */}
          <div className="relative aspect-square overflow-hidden bg-gray-100">
            {product.image ? (
              <img 
                src={product.image} 
                alt={product.name} 
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            ) : (
              <div className="flex items-center justify-center h-full text-gray-400">
                Нет фото
              </div>
            )}
            <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-md text-xs font-semibold uppercase tracking-wide text-gray-800 shadow-sm">
              {product.category}
            </div>
          </div>

          {/* Content Area */}
          <div className="p-5 flex-1 flex flex-col">
            <h3 className="text-lg font-bold text-gray-900 mb-2 line-clamp-2 leading-tight">
              {product.name}
            </h3>
            <p className="text-gray-500 text-sm mb-4 line-clamp-3 flex-1">
              {product.description}
            </p>

            <div className="flex flex-wrap gap-1 mb-4">
              {product.tags.slice(0, 3).map(tag => (
                <span key={tag} className="flex items-center text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded-full">
                  <Tag size={10} className="mr-1" /> {tag}
                </span>
              ))}
            </div>

            {/* Price and Action */}
            <div className="mt-auto flex items-center justify-between pt-4 border-t border-gray-50">
              <div className="flex flex-col">
                <span className="text-xs text-gray-400 font-medium">Цена</span>
                <span className="text-xl font-bold text-gray-900">
                  {product.sellingPrice.toLocaleString()} {settings.currencySymbol}
                </span>
              </div>
              <button 
                onClick={() => addToCart(product)}
                className="bg-black text-white p-3 rounded-xl hover:bg-gray-800 active:scale-95 transition-all shadow-md hover:shadow-lg"
              >
                <ShoppingCart size={20} />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default StoreFront;