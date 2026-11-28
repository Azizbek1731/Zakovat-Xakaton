# NeuroAI

Insultdan keyingi afaziyali bemorlar uchun oʻzbek tilidagi AI reabilitatsiya hamrohi. Zakovat Hackaton 2026, 1-yoʻnalish (Sogʻliq va farovonlik).

Bemor rasmga qarab soʻzni aytadi yoki iborani takrorlaydi. AI aytilganni matnga oʻgirib, maqsadli soʻz bilan solishtiradi va ball beradi. Oila bahoni tasdiqlaydi yoki tuzatadi, vrach esa qabullar orasidagi natijani grafikda koʻradi. AI hamroh (GPT) bemor bilan qisqa va sodda gaplashadi, javoblarini **Navoiy TTS** oʻzbek tilida oʻqib beradi.

| Sahifa | Nima bor |
|---|---|
| `/` | Landing page |
| `/panel` | Boshqaruv paneli: grafik, natijalar taqsimoti, KPI kartalar, faollik, jurnal, AI xulosa |
| `/bemor` | Nutq mashqi: tinglash → aytish → ball |
| `/yuz` | Yuz mashqlari (kuniga 2 marta): kamera, ovozli yoʻriqnoma, simmetriya, vrachga avtomatik hisobot |
| `/kartalar` | Muloqot kartalari: bosilganda ibora ovoz chiqarib aytiladi |
| `/hamroh` | AI hamroh: yozma suhbat va **ovozli qoʻngʻiroq** (qoʻlsiz, telefondagidek); GPT matn yozadi, Navoiy oʻqiydi; xavfli belgida 103 ogohlantirishi |
| `/oila` | Bugungi urinishlar, AI bahosini tasdiqlash, AI xulosa, muloqot maslahatlari |
| `/vrach` | 14 kunlik dinamika, rioya, AI–oila mosligi, ogohlantirishlar, vrach uchun AI xulosa |

## Ishga tushirish

Node.js 20+ kerak.

```bash
npm install
cp .env.example .env.local   # OPENAI_API_KEY ni kiriting
npm run dev
```

http://localhost:3000. Postgres oʻrnatish shart emas: `DATABASE_URL` boʻsh boʻlsa, loyiha ichidagi PGlite (Node.js ichida ishlaydigan Postgres) `.data/` papkasida ishlaydi. Jadvallar va namuna maʼlumotlar birinchi soʻrovda yaratiladi.

Kalitlarsiz ham sayt ishlaydi: ovozni tanish oʻchiq boʻlsa, natijani oila qoʻlda belgilaydi. Yuqori oʻng burchakdagi «Ovoz / Tanish / GPT» belgilari qaysi xizmat ulanganini koʻrsatadi.

### Navoiy ovozi (speech-service)

Navoiy TTS — ochiq oʻzbek ovoz modeli (CosyVoice2 asosida). U `speech-service/` dagi Python servisda, kompyuterning oʻzida ishlaydi. Oʻrnatish va ishga tushirish: `speech-service/README.md`.

Servis ishlab turganda barcha doimiy iboralarni (mashqlar, kartalar, javoblar) oldindan ovozga aylantirib qoʻying:

```bash
npm run tts:pregen
```

Fayllar `public/audio/tts/` ga yoziladi va sayt ularni darhol ijro etadi. Shu tufayli Vercel'dagi saytda ham, servis ishlamasa ham, bu iboralar Navoiy ovozida eshitiladi. AI yozgan dinamik matnlar uchun servis ishlab turishi kerak.

Apple M4 CPU'da Navoiy 1 soniya audio uchun ~3,5–4 soniya sarflaydi (bitta soʻz ham kamida ~4 s), ~5 GB RAM oladi. Shuning uchun AI hamroh javobi matn sifatida darhol chiqadi, ovozi esa bir necha soniyadan keyin keladi.

Yaratilgan ovozlarni avtomatik tekshirish: har bir fayl qayta matnga oʻgiriladi va asl ibora bilan solishtiriladi. Past ball olganlarini quloq bilan eshitib koʻring:

```bash
npm run tts:check
```

### Kalitlar (`.env.local`)

| Oʻzgaruvchi | Nima uchun |
|---|---|
| `OPENAI_API_KEY` | Hamroh javoblari, AI xulosalar (`gpt-5.4`) va ovozni matnga oʻgirish (`gpt-4o-transcribe`) |
| `SPEECH_SERVICE_URL` | Navoiy servisi manzili (standart: `http://127.0.0.1:8008`) |
| `GEMINI_API_KEY` | Ixtiyoriy: nutqni tanish uchun Gemini (oʻrnatilsa OpenAI oʻrniga ishlatiladi) |
| `AISHA_API_KEY` | Ixtiyoriy: Aisha TTS/STT zaxirasi |
| `DATABASE_URL` | Production bazasi (Neon) |

`.env.local` hech qachon commit qilinmaydi.

## Texnologiyalar

- **Next.js 16** (App Router, Cache Components), **TypeScript**, **Tailwind CSS 4**, **Recharts**
- **PostgreSQL**: lokalda PGlite, productionda Neon; **Drizzle ORM** va SQL migratsiyalar
- **Ovoz**: brauzerda yozish → 16 kHz WAV → STT (Gemini / OpenAI / Aisha) → ball; **Navoiy TTS** (lokal servis) yoki Aisha
- **Matn**: OpenAI Responses API (`gpt-5.4`; `OPENAI_MODEL` bilan oʻzgartiriladi)

## Ovozli qoʻngʻiroq qanday ishlaydi

- «Ovozli qoʻngʻiroq» tugmasi bosilgach tugma kerak emas: brauzer mikrofonni doimiy tinglaydi, gap qachon boshlanib qachon tugaganini oʻzi aniqlaydi (`src/lib/audio/voice-activity.ts`). Birinchi soniyada xona shovqini (televizor, ventilyator) oʻlchanadi, chegara shunga moslashadi.
- **Kutish vaqti** qoʻngʻiroq ekranida tanlanadi: Qisqa 1,5 s · Oʻrtacha 2,5 s (standart) · Uzoq 3,5 s. Shuncha jimlikdan keyingina gap tugagan hisoblanadi; pauza paytida «Davom etsangiz, tinglayman…» chizigʻi toʻlib boradi.
- **Davom ettirish:** javob tayyorlanayotganda bemor gapni davom ettirsa, ikkala boʻlak bitta yozuvga qoʻshilib qayta yuboriladi — gap uzilib qolmaydi. Yoʻtal kabi qisqa tovushlar eʼtiborsiz qoldiriladi.
- Gap tugagach 0,9 soniyadan keyin «Ha, tushundim» / «Eshitdim» eshitiladi (bemor davom etsa bekor qilinadi); shu vaqtda nutq matnga oʻgiriladi va GPT bitta qisqa gap bilan javob yozadi.
- Javob gaplarga boʻlinadi: birinchi gap Navoiy'da tayyor boʻlishi bilan ijro etiladi, keyingisi shu vaqtda tayyorlanadi.
- Hamroh gapirayotganda bemor gapirsa, u toʻxtaydi va tinglaydi (aks-sado chiqmasligi uchun bu paytda sezgirlik pasaytiriladi). Mikrofonni oʻchirish, gapini boʻlish va tugatish tugmalari bor; ekranda subtitr koʻrinadi.
- **Kechikish:** Apple M4 CPU'da bitta javob gapi Navoiy'da ~8–12 soniyada tayyor boʻladi, shuning uchun hozircha bu real vaqt emas. GPU serverda Navoiy ~1 soniyada ishlaydi.

## Yuz mashqlari qanday ishlaydi

- Kamera tasviri **brauzerdan chiqmaydi**: MediaPipe Face Landmarker (`public/mediapipe/`) yuzdagi 478 nuqta va 52 ta mimika koʻrsatkichini (blendshape) qurilmaning oʻzida oʻlchaydi.
- Seans boshida 3 soniya bemorning tabiiy (boʻshashgan) yuzi oʻlchanadi, keyingi harakatlar shunga nisbatan hisoblanadi.
- 6 ta mashq: qosh koʻtarish, koʻz yumish, lab yopiq tabassum, tishlarni koʻrsatish, lablarni choʻchchaytirish, lunj shishirish. Har biri 3 marta, 2 soniya ushlab turiladi. Takror hisoblanganda signal chalinadi, yoʻriqnomani Navoiy ovozi oʻqiydi.
- Chap va oʻng tomon alohida oʻlchanadi, **simmetriya** = kuchsizroq tomon / kuchliroq tomon. «Oson rejim» juda kuchsiz mushaklar uchun chegarani pasaytiradi.
- Seans tugagach GPT vrach uchun hisobot va bemor uchun qisqa fikr yozadi (kalit boʻlmasa — shablon). Hisobot vrach panelidagi «Hisobotlar» qutisiga tushadi, `TELEGRAM_BOT_TOKEN` va `TELEGRAM_DOCTOR_CHAT_ID` berilsa Telegramga ham yuboriladi.
- Kamera va mikrofon faqat `localhost` yoki `https` manzilda ishlaydi.
- Mashqlar roʻyxati — demo retsept; real foydalanishda uni nevrolog yoki reabilitolog belgilaydi (`src/lib/face/exercises.ts`).

## Ball qanday hisoblanadi

Afaziyali nutqni har qanday STT xato taniydi, shuning uchun erkin tanishga tayanilmaydi. Mashqda kutilgan soʻz oldindan maʼlum: STT natijasi shu soʻzga harf boʻyicha qanchalik yaqinligi (Levenshtein) va iboralarda soʻzlar qamrovi boʻyicha 0–100 ball olinadi. 85 dan yuqori — «toʻgʻri», 50–84 — «qisman». Maqsadli soʻz STT modeliga **berilmaydi**, aks holda model toʻgʻri javobni «eshitib» qoʻyadi. Yakuniy bahoni oila tasdiqlaydi. Kod: `src/lib/scoring.ts`.

## Xavfsizlik

- Hamroh tashxis qoʻymaydi, dori maslahat bermaydi. Insult belgilari, yiqilish yoki oʻziga zarar haqida yozilsa, GPT'ga yuborilmasdan darhol 103 ogohlantirishi chiqadi (`src/lib/ai/companion.ts`).
- TTS endpointi faqat maʼlum iboralarni yoki serverimiz imzolagan AI matnini ovozlashtiradi, shuning uchun ochiq demo bepul ovoz API'siga aylanmaydi.

## Deploy (Vercel + Neon)

1. neon.tech da bepul Postgres yarating.
2. Vercel'da repoyni import qiling, `DATABASE_URL` va `OPENAI_API_KEY` ni kiriting.
3. Deploy. Navoiy servisi Vercel'da ishlamaydi: doimiy iboralar oldindan yaratilgan fayllardan eshitiladi.

## Halollik uchun eslatmalar

- Paneldagi 12 kunlik tarix — **namuna maʼlumot** (`is_sample = true`). Sahifada «Namuna maʼlumotlar bilan» belgisi bor.
- Kod Claude Code (Anthropic) yordamida yozilgan. Mahsulot ichida OpenAI gpt-5.4 va gpt-4o-transcribe, Navoiy TTS (aisha-org, Apache-2.0), ixtiyoriy Gemini va Aisha ishlatiladi. MVP pasportida shunday koʻrsatilsin.
- Navoiy uchun namuna ovoz (reference) faqat egasining roziligi bilan ishlatiladi.
