import { ParsedProductData } from "../types";

// Используем относительный путь. Nginx сам перенаправит запрос на бэкенд.
const API_URL = "/api";

export interface ChannelPost {
  text: string;
  image_url?: string;
  id: string;
}

export const fetchTelegramChannel = async (url: string): Promise<ChannelPost[]> => {
  try {
    const response = await fetch(`${API_URL}/fetch-channel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });

    if (!response.ok) return [];
    return await response.json();
  } catch (error) {
    console.error("Fetch channel error:", error);
    return [];
  }
};

export const parseTelegramPost = async (
  text: string, 
  imageBase64?: string
): Promise<ParsedProductData> => {
  try {
    const response = await fetch(`${API_URL}/parse`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        image_base64: imageBase64,
      }),
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    return data as ParsedProductData;

  } catch (error) {
    console.error("Ошибка при обращении к бэкенду:", error);
    return {
      name: "Ошибка связи",
      description: "Не удалось связаться с сервером AI.",
      originalPrice: 0,
      currency: "RUB",
      category: "Error",
      tags: []
    };
  }
};

export const splitTelegramStream = async (rawStream: string): Promise<string[]> => {
  try {
    const response = await fetch(`${API_URL}/split`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: rawStream
      }),
    });

    if (!response.ok) {
        // Fallback если сервер упал или не понял запрос
        return [rawStream];
    }

    const posts = await response.json();
    return posts as string[];
  } catch (error) {
    console.error("Agent split error:", error);
    return [rawStream];
  }
};