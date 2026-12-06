# @persian-caesar/discord-player

A **unique, lightweight, type-safe Lavalink-powered media player** for Discord bots, built with TypeScript and Erela.js.  

This package provides a robust `MusicPlayer` class that streams audio **exclusively through Lavalink**. All music platforms (YouTube, SoundCloud, Spotify, Deezer and more) are handled by the Lavalink engine – no direct streaming fallbacks, no extra heavy dependencies.

## Features
- **Pure Lavalink engine** – single reliable audio path
- Multi-platform search & playback (YouTube, Spotify, SoundCloud, Deezer…)
- Playlist detection & loading
- Queue management, shuffle, loop track / loop queue
- Volume control (0–200%)
- Radio mode
- Strongly-typed events
- Auto-disconnect on empty queue / idle
- Full TypeScript support

## Installation

```bash
npm install @persian-caesar/discord-player
```

**Requirements**
- Node.js ≥ 18
- A running Lavalink server
- `discord.js` ≥ 14 (peer dependency)

## Quick Start (TypeScript)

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

client.on('ready', () => console.log(`Logged in as ${client.user?.tag}`));

client.on('messageCreate', async (message) => {
  if (!message.content.startsWith('!') || message.author.bot) return;
  if (!message.guild || !message.member?.voice.channel) return;

  const args = message.content.slice(1).trim().split(/ +/);
  const command = args.shift()?.toLowerCase();

  const voiceChannel = message.member.voice.channel as VoiceChannel;
  const player = new MusicPlayer(voiceChannel, message.channel as TextChannel, manager, {
    autoLeaveOnEmptyQueue: true,
    autoLeaveOnIdleMs: 300_000
  });

  player.on(MusicPlayerEvent.Start, ({ metadata }) => {
    message.channel.send(`▶️ Now playing: **${metadata.title || metadata.url}**`);
  });

  player.on(MusicPlayerEvent.Error, (error) => {
    message.channel.send(`❌ Error: ${error.message}`);
  });

  if (command === 'play') {
    const query = args.join(' ');
    if (!query) return message.channel.send('Provide a URL or search query.');
    await player.play(query);
  }
});

client.login('YOUR_BOT_TOKEN');
```

## API Overview

### MusicPlayer
```typescript
new MusicPlayer(
  channel: VoiceChannel,
  textChannel: TextChannel,
  lavaLinkManager: Manager,          // required
  options?: MusicPlayerOptions
)
```

**Main methods**
- `play(input, radio?)` – play query / URL / TrackMetadata / array
- `search(query, platform?, limit?)` – search tracks
- `searchPlaylists(query, platform?, limit?)` – search playlists
- `isPlaylist(url)` – detect playlist
- `pause()` / `resume()` / `skip()` / `previous()`
- `setVolume(percent)` / `getVolume()`
- `shuffle()` / `undoShuffle()`
- `toggleLoopQueue()` / `toggleLoopTrack()`
- `startRadio(urls)`
- `stop(noLeave?)` / `disconnect()` / `join()`
- `getQueue()` / `isPlaying()` / `isPaused()` / `isConnected()`

### Events (`MusicPlayerEvent`)
`Start`, `QueueAdd`, `Pause`, `Resume`, `Stop`, `Skip`, `Previous`, `Shuffle`, `LoopQueue`, `LoopTrack`, `VolumeChange`, `Finish`, `Disconnect`, `Error`

## Dependencies (minimal)
| Package              | Purpose                          |
|----------------------|----------------------------------|
| `erela.js`           | Lavalink client                  |
| `@discordjs/voice`   | Discord voice connections        |
| `@discordjs/opus`    | Opus encoding                    |
| `libsodium-wrappers` | Encryption                       |

## Support
- Repository: https://github.com/Persian-Caesar/discord-player
- Issues: https://github.com/Persian-Caesar/discord-player/issues
- Community: https://dsc.gg/persian-caesar

## License
MIT © Sobhan-SRZA & Persian Caesar

---

⌨️ Built with ❤️ by **[Sobhan-SRZA](https://github.com/Sobhan-SRZA)** for **[Persian Caesar](https://github.com/Persian-Caesar)**.
