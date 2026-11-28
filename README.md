# NeuroAI

Insultdan keyingi afaziyali bemorlar uchun oʻzbek tilidagi ovozli mashq hamrohi. Zakovat Hackaton 2026, 1-yoʻnalish (Sogʻliq va farovonlik).

Bemor rasmga qarab soʻzni aytadi yoki iborani takrorlaydi. AI aytilganni matnga oʻgirib, maqsadli soʻz bilan solishtiradi va ball beradi. Oila bahoni tasdiqlaydi yoki tuzatadi, vrach esa qabullar orasidagi natijani grafikda koʻradi.

| Sahifa | Kim uchun | Nima bor |
|---|---|---|
| `/bemor` | Bemor | Mashq (tinglash → aytish → ball) va muloqot kartalari |
| `/oila` | Oila aʼzosi | Bugungi urinishlar, AI bahosini tasdiqlash, muloqot maslahatlari |
| `/vrach` | Vrach, logoped | 14 kunlik grafik, rioya, AI va oila mosligi, ogohlantirishlar |

## Ishga tushirish

Node.js 20 yoki undan yangi versiya kerak.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Sayt http://localhost:3000 da ochiladi. Postgres oʻrnatish shart emas: `DATABASE_URL` boʻsh boʻlsa, loyiha ichidagi PGlite (Node.js ichida ishlaydigan Postgres) `.data/` papkasida ishlaydi. Birinchi soʻrovda jadvallar va namuna maʼlumotlar avtomatik yaratiladi.

API kalitlarisiz ham sayt ishlaydi: ovozni tanish oʻchiq boʻlsa, natijani oila qoʻlda belgilaydi.

### API kalitlari (`.env.local`)

| Oʻzgaruvchi | Nima uchun | Qayerdan olinadi |
|---|---|---|
| `GEMINI_API_KEY` | Ovozni matnga oʻgirish (asosiy) | aistudio.google.com |
| `AISHA_API_KEY` | Oʻzbekcha ovoz sintezi va zaxira STT | voicelab.uz |
| `DATABASE_URL` | Production bazasi | neon.tech |

`.env.local` hech qachon commit qilinmaydi.

## Texnologiyalar

- **Next.js 16** (App Router, Cache Components), **TypeScript**, **Tailwind CSS 4**
- **PostgreSQL**: lokalda PGlite, productionda Neon; **Drizzle ORM** va SQL migratsiyalar (`drizzle/`)
- **Ovoz**: brauzerda yozib, 16 kHz WAV'ga oʻgirish → Gemini yoki Aisha STT → ball; javob ovozi Aisha TTS (Gulnoza, sekinlashtirilgan)
- **Recharts**: vrach panelidagi grafik

## Ball qanday hisoblanadi

Afaziyali nutqni har qanday STT xato taniydi, shuning uchun erkin tanishga tayanilmaydi. Mashqda kutilgan soʻz oldindan maʼlum: STT natijasi shu soʻzga harf boʻyicha qanchalik yaqinligi (Levenshtein) va iboralarda soʻzlar qamrovi boʻyicha 0–100 ball olinadi. 85 dan yuqori — «toʻgʻri», 50–84 — «qisman». Maqsadli soʻz STT modeliga **berilmaydi**, aks holda model toʻgʻri javobni «eshitib» qoʻyadi. Yakuniy bahoni oila tasdiqlaydi. Kod: `src/lib/scoring.ts`.

## Deploy (Vercel + Neon)

1. neon.tech da bepul Postgres yarating va connection string'ni oling.
2. Vercel'da repoyni import qiling va `DATABASE_URL`, `GEMINI_API_KEY`, `AISHA_API_KEY` ni kiriting.
3. Deploy. Migratsiya va namuna maʼlumotlar birinchi soʻrovda yaratiladi.

## Halollik uchun eslatmalar

- Vrach panelidagi 12 kunlik tarix — **namuna maʼlumot** (`is_sample = true`), haqiqiy bemor emas. Sahifada «Namuna maʼlumotlar bilan» belgisi koʻrinadi.
- Kod Claude Code (Anthropic) yordamida yozilgan. Mahsulot ichida Google Gemini (STT) va Aisha (TTS, STT) ishlatiladi. MVP pasportida shunday koʻrsatilsin.
- Tashxis qoʻymaydi va davolashni oʻzgartirmaydi.

## Loyiha tuzilishi

```
src/
  app/            sahifalar (bemor, oila, vrach) va API (stt, tts, attempts)
  components/     UI va sahifa komponentlari
  db/             sxema, ulanish, namuna maʼlumotlar
  lib/            ball hisoblash, ovoz (STT/TTS), soʻrovlar
drizzle/          SQL migratsiyalar
intervyu/         dala intervyulari qoʻllanmasi
```
