# speech-service: Navoiy TTS (lokal)

Ochiq oʻzbekcha nutq sintezi modeli [Navoiy TTS](https://huggingface.co/aisha-org/navoiy-tts) (Apache-2.0) uchun kichik lokal HTTP servis. Model shu kompyuterning oʻzida ishlaydi: hech qanday tashqi API yoki Hugging Face Space chaqirilmaydi. Next.js ilovasi uni `http://127.0.0.1:8008` orqali chaqiradi.

Ichida: CosyVoice (`074ca6dc` kommiti) + CosyVoice2-0.5B bazaviy modeli + Navoiy LLM checkpointi (`emotion_600h_joint.pt`). Matn avval `uztts.normalize` bilan normallashtiriladi (raqamlar, sanalar, kirill → lotin).

## Oʻrnatish

`uv` va `git` kerak. Taxminan 6 GB yuklab olinadi va diskda ~7 GB joy egallaydi (`.vendor/`, `.venv/`). CosyVoice talablari macOS arm64 CPU uchun moslangan: `requirements-macos.txt` (CUDA paketlari olib tashlangan), aniq versiyalar `requirements-lock.txt` da.

```bash
cd speech-service
./setup.sh
```

Skriptni qayta ishga tushirish xavfsiz: faqat yetishmayotgan qismlar yuklanadi.

## Ishga tushirish

```bash
./start.sh            # 127.0.0.1:8008
PORT=9000 ./start.sh  # boshqa port
```

Model ishga tushishda bir marta yuklanadi: importlar ~8 s, model ~15–18 s, sinov sintezi (warm-up) ~5 s. Port taxminan 30 soniyadan keyin, model tayyor boʻlgach ochiladi. Xotira: ~5 GB RAM.

| Oʻzgaruvchi | Standart | Maʼnosi |
|---|---|---|
| `PORT` | `8008` | HTTP port (faqat 127.0.0.1) |
| `NAVOIY_REFERENCE` | `.vendor/models/navoiy-tts/demo/warm_agent.wav` | Ovoz namunasi (reference WAV) |
| `NAVOIY_DEVICE` | `cpu` | `cpu` yoki `mps` (tajribaviy) |
| `NAVOIY_SEED` | `1986` | Har soʻrovda bir xil natija uchun seed |
| `NAVOIY_THREADS` | `6` | CPU oqimlari soni (M4 da 6 va 10 bir xil tez) |
| `NAVOIY_WARMUP` | `1` | `0` boʻlsa, ishga tushishdagi sinov sintezi oʻtkazib yuboriladi |
| `NAVOIY_FLOW_STEPS` | `5` | Ovoz modeli (flow matching) qadamlari. CosyVoice standarti 10; M4 da 5 qadam ~26% tezroq, tushunarlilik deyarli bir xil (95 va 97). Doimiy iboralarni oldindan yaratishda `10` qoʻying |

## Endpointlar

`GET /health`

```json
{"ok": true, "tts": "navoiy", "device": "cpu"}
```

`POST /tts`, JSON tanasi:

```json
{"text": "Assalomu alaykum, Karim aka.", "emotion": "warm", "speed": 0.9}
```

- `text`: majburiy, 1–400 belgi. Boʻsh yoki 400 dan uzun boʻlsa `400` qaytadi.
- `emotion`: standart `warm`. Mumkin: `calm`, `happy`, `sad`, `angry`, `nervous`, `surprised`, `whisper`, `warm`, `tired`, `sarcastic` (yoki oʻzbekcha nomi: `mehribon`, `xotirjam`, …).
- `speed`: standart `0.9`, 0.5–2.0 oraligʻida.

Javob: `audio/wav`, mono, 16-bit PCM, 24 kHz. Qoʻshimcha sarlavhalar: `X-Audio-Duration`, `X-Synthesis-Seconds` (soniya). Xatolarda `400` va `{"ok": false, "error": "..."}`.

```bash
curl -s http://127.0.0.1:8008/health
curl -s -X POST http://127.0.0.1:8008/tts -H 'Content-Type: application/json' \
  -d '{"text":"Barakalla! Juda yaxshi."}' -o barakalla.wav
```

## Tezlik (Apple Silicon)

CUDA yoʻq, shuning uchun model Apple M4 CPU da fp32 rejimida ishlaydi. Bu GPU dan ancha sekin:

| Matn | Audio uzunligi | Sintez vaqti |
|---|---|---|
| «Assalomu alaykum, Karim aka.» | 2,4 s | ~8–10 s |
| «Barakalla! Juda yaxshi.» | 2,3 s | ~7–9 s |
| «Suv» | 0,8 s | ~4,5 s |

Oʻrtacha 1 soniya audio uchun 3,5–4 soniya ketadi; bitta soʻz uchun ham kamida ~4 s (model reference ovozni ham qayta ishlaydi). Kompyuter band boʻlsa (brauzer, swap), 2–3 baravar sekinlashadi. `NAVOIY_DEVICE=mps` (Apple GPU) ishlaydi, lekin CPU dan ~1,5 baravar sekinroq, shuning uchun standart `cpu`.

Soʻrovlar navbat bilan bajariladi (bir vaqtda bitta sintez). Ilovada tez-tez ishlatiladigan iboralarni oldindan sintez qilib, keshlab qoʻyish tavsiya etiladi.

## Ovoz namunasi va rozilik

Model reference WAV dagi ovozga oʻxshatib gapiradi. Standart namuna `demo/warm_agent.wav` Navoiy TTS reposi bilan birga Apache-2.0 litsenziyasida tarqatiladi. Boshqa odamning ovozini `NAVOIY_REFERENCE` sifatida **faqat oʻsha odamning roziligi bilan** ishlating. Roziliksiz birovning ovozini klonlash mumkin emas.

## Cheklovlar

- Model ismlar, oʻzlashma soʻzlar, qisqartmalar va gʻalati raqamlarni xato talaffuz qilishi, soʻzni takrorlashi yoki tushirib qoldirishi mumkin (model mualliflari ogohlantirishi).
- Juda qisqa matn (bitta soʻz) ham ishlaydi, lekin intonatsiya tabiiyroq boʻlishi uchun toʻliq gap yaxshiroq.
