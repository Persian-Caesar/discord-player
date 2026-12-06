# @persian-caesar/discord-player

یک **پخش‌کننده رسانه منحصر به فرد، سبک و تایپ‌سیف** برای بات‌های دیسکورد، ساخته‌شده با TypeScript و Erela.js.

این بسته کلاس قدرتمند `MusicPlayer` را ارائه می‌دهد که صوت را **منحصراً از طریق Lavalink** پخش می‌کند. تمام پلتفرم‌های موسیقی (یوتیوب، ساندکلاد، اسپاتیفای، دیزر و ...) توسط موتور Lavalink مدیریت می‌شوند – بدون پخش مستقیم fallback و بدون وابستگی‌های سنگین اضافی.

## ویژگی‌ها
- **موتور خالص Lavalink** – یک مسیر صوتی قابل اعتماد
- جستجو و پخش چندپلتفرمی
- پشتیبانی از لیست پخش
- مدیریت صف، به‌هم‌ریختن، حلقه آهنگ / حلقه صف
- کنترل صدا (۰–۲۰۰٪)
- حالت رادیو
- رویدادهای تایپ‌شده قوی
- قطع خودکار در صف خالی یا بی‌فعالی
- پشتیبانی کامل TypeScript

## نصب

```bash
npm install @persian-caesar/discord-player
```

**نیازمندی‌ها**
- Node.js ≥ ۱۸
- یک سرور Lavalink در حال اجرا
- `discord.js` ≥ ۱۴

## نمونه سریع

```typescript
import { Client, GatewayIntentBits, TextChannel, VoiceChannel } from 'discord.js';
import { MusicPlayer, MusicPlayerEvent, LavalinkManager } from '@persian-caesar/discord-player';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const manager = LavalinkManager(client, {
  nodes: [
    {
      host: "your-lavalink-host",
      port: 2333,
      password: "youshallnotpass",
      secure: false
    }
  ]
});

// ... (مشابه نمونه انگلیسی)
```

## وابستگی‌ها (حداقلی)
| بسته                 | هدف                          |
|----------------------|------------------------------|
| `erela.js`           | کلاینت Lavalink              |
| `@discordjs/voice`   | اتصالات صوتی دیسکورد         |
| `@discordjs/opus`    | کدگذاری Opus                 |
| `libsodium-wrappers` | رمزنگاری                     |

## پشتیبانی
- مخزن: https://github.com/Persian-Caesar/discord-player
- مسائل: https://github.com/Persian-Caesar/discord-player/issues
- جامعه: https://dsc.gg/persian-caesar

## مجوز
MIT © Sobhan-SRZA & Persian Caesar

---

⌨️ ساخته‌شده با ❤️ توسط **[Sobhan-SRZA](https://github.com/Sobhan-SRZA)** برای **[Persian Caesar](https://github.com/Persian-Caesar)**.
