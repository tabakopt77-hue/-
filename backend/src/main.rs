use axum::{
    extract::Json,
    routing::{get, post},
    Router,
};
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use tower_http::cors::CorsLayer;
use dotenv::dotenv;
use std::env;
use scraper::{Html, Selector};

#[tokio::main]
async fn main() {
    dotenv().ok();

    // Разрешаем CORS
    let cors = CorsLayer::permissive();

    let app = Router::new()
        .route("/", get(root))
        .route("/api/parse", post(parse_post))
        .route("/api/split", post(split_stream))
        .route("/api/fetch-channel", post(fetch_channel))
        .layer(cors);

    let addr = SocketAddr::from(([0, 0, 0, 0], 3000));
    println!("Server running on http://{}", addr);
    
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn root() -> &'static str {
    "TeleShop AI Backend is running 🚀"
}

// --- Structures ---

#[derive(Deserialize)]
struct ParseRequest {
    text: String,
    image_base64: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct ParsedProductData {
    name: String,
    description: String,
    originalPrice: f64,
    currency: String,
    category: String,
    tags: Vec<String>,
}

#[derive(Deserialize)]
struct SplitRequest {
    text: String,
}

#[derive(Deserialize)]
struct FetchChannelRequest {
    url: String,
}

#[derive(Serialize)]
struct ChannelPost {
    text: String,
    image_url: Option<String>,
    id: String, // ID сообщения в телеграм (например, 1234)
}

// --- Handlers ---

async fn fetch_channel(Json(payload): Json<FetchChannelRequest>) -> Json<Vec<ChannelPost>> {
    // 1. Нормализуем URL. Нам нужна версия с превью: t.me/s/channelname
    let url = payload.url.replace("t.me/", "t.me/s/");
    
    println!("Fetching Telegram Channel: {}", url);

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36")
        .build()
        .unwrap();

    let resp = client.get(&url).send().await;
    
    match resp {
        Ok(response) => {
            let html_content = response.text().await.unwrap_or_default();
            let document = Html::parse_document(&html_content);
            
            // Селекторы для структуры Telegram Preview
            let message_selector = Selector::parse(".tgme_widget_message_wrap").unwrap();
            let text_selector = Selector::parse(".tgme_widget_message_text").unwrap();
            let image_selector = Selector::parse(".tgme_widget_message_photo_wrap").unwrap();
            
            let mut posts = Vec::new();

            for element in document.select(&message_selector) {
                // Извлекаем текст
                let text = match element.select(&text_selector).next() {
                    Some(el) => el.text().collect::<Vec<_>>().join(" "),
                    None => continue, // Пропускаем посты без текста
                };

                if text.trim().is_empty() { continue; }

                // Извлекаем картинку (background-image style)
                let mut image_url = None;
                if let Some(img_el) = element.select(&image_selector).next() {
                    if let Some(style) = img_el.value().attr("style") {
                        // style="background-image:url('...')"
                        if let Some(start) = style.find("url('") {
                            let rest = &style[start + 5..];
                            if let Some(end) = rest.find("')") {
                                image_url = Some(rest[..end].to_string());
                            }
                        }
                    }
                }
                
                // Генерируем ID поста на основе текста (простой хэш для демо) или берем data-post attribute если бы парсили глубже
                // Для простоты используем snippet текста как ID
                let id = format!("{:x}", md5::compute(text.as_bytes()));

                posts.push(ChannelPost {
                    text,
                    image_url,
                    id: id
                });
            }

            // Возвращаем последние 10 постов
            posts.reverse(); // Чтобы новые были сверху при парсинге, или снизу, зависит от логики. Оставим как есть.
            Json(posts.into_iter().take(10).collect())
        },
        Err(_) => Json(vec![])
    }
}

async fn parse_post(Json(payload): Json<ParseRequest>) -> Json<ParsedProductData> {
    let api_key = env::var("API_KEY").expect("API_KEY must be set");
    
    let prompt = format!(
        "Проанализируй этот сырой пост о товаре из Telegram. \
        Извлеки: название, описание (без спама и смайлов в начале), цену (число), валюту (RUB/USD...), категорию и теги. \
        Верни JSON. \
        Текст: {}", 
        payload.text
    );

    let mut contents = vec![
        serde_json::json!({
            "role": "user",
            "parts": [{ "text": prompt }]
        })
    ];

    if let Some(img) = payload.image_base64 {
        // Если это URL (начинается с http), мы не можем его отправить как inline_data напрямую без скачивания.
        // Для упрощения: сейчас API принимает base64. 
        // В реальном проде нужно скачивать картинку на бэке и кодировать.
        // Для MVP: если это не base64, игнорируем картинку в запросе к Gemini, полагаемся на текст.
        if !img.starts_with("http") {
             let clean_base64 = img.split(',').last().unwrap_or(&img);
             contents[0]["parts"].as_array_mut().unwrap().push(serde_json::json!({
                "inline_data": {
                    "mime_type": "image/jpeg",
                    "data": clean_base64
                }
            }));
        }
    }

    let response = call_gemini_api(&api_key, "gemini-3-flash-preview", contents, true).await;
    
    let parsed: ParsedProductData = serde_json::from_str(&response).unwrap_or_else(|_| ParsedProductData {
        name: "Не распознано".to_string(),
        description: format!("Raw: {}", payload.text.chars().take(50).collect::<String>()),
        originalPrice: 0.0,
        currency: "RUB".to_string(),
        category: "Error".to_string(),
        tags: vec![],
    });

    Json(parsed)
}

async fn split_stream(Json(payload): Json<SplitRequest>) -> Json<Vec<String>> {
    let api_key = env::var("API_KEY").expect("API_KEY must be set");

    let prompt = format!(
        "Раздели этот текст из Telegram на массив отдельных постов. Верни JSON массив строк. Текст: {}",
        payload.text
    );

    let contents = vec![
        serde_json::json!({
            "role": "user",
            "parts": [{ "text": prompt }]
        })
    ];

    let response = call_gemini_api(&api_key, "gemini-3-flash-preview", contents, true).await;
    
    let clean_json = response.trim().trim_start_matches("```json").trim_start_matches("```").trim_end_matches("```");
    let posts: Vec<String> = serde_json::from_str(clean_json).unwrap_or(vec![]);
    
    Json(posts)
}

// --- Helper: Call Gemini REST API ---

async fn call_gemini_api(api_key: &str, model: &str, contents: Vec<serde_json::Value>, enforce_json: bool) -> String {
    let client = reqwest::Client::new();
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model, api_key
    );

    let mut request_body = serde_json::json!({
        "contents": contents
    });

    if enforce_json {
        request_body["generationConfig"] = serde_json::json!({
            "response_mime_type": "application/json"
        });
    }

    let resp = client.post(url)
        .json(&request_body)
        .send()
        .await;

    match resp {
        Ok(r) => {
            let status = r.status();
            let text_resp = r.text().await.unwrap_or_default();
            
            if !status.is_success() {
                println!("Gemini API Error: {}", text_resp);
                return "{}".to_string();
            }

            let json_resp: serde_json::Value = serde_json::from_str(&text_resp).unwrap_or(serde_json::json!({}));
            
            if let Some(candidates) = json_resp.get("candidates") {
                if let Some(first) = candidates.get(0) {
                    if let Some(content) = first.get("content") {
                        if let Some(parts) = content.get("parts") {
                            if let Some(text_part) = parts.get(0) {
                                return text_part["text"].as_str().unwrap_or("").to_string();
                            }
                        }
                    }
                }
            }
            "{}".to_string()
        },
        Err(e) => {
            println!("Network Error: {}", e);
            "{}".to_string()
        },
    }
}
