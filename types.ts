export interface ParsedProductData {
  name: string;
  description: string;
  originalPrice: number;
  currency: string;
  category: string;
  tags: string[];
}

export interface Product extends ParsedProductData {
  id: string;
  image: string; // Base64 string or URL
  sellingPrice: number;
  createdAt: number;
  updatedAt?: number;
}

export interface AppSettings {
  marginPercentage: number;
  currencySymbol: string;
  storeName: string;
  telegramChannelUrl: string;
  autoPublish: boolean; // New: Auto-publish without review
}

export interface AgentLog {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'action';
}

export type ViewMode = 'store' | 'admin' | 'agent' | 'cart';