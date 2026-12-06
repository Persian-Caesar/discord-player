import {
    VoiceChannel,
    TypedEmitter,
    MusicPlayerEvent,
    TrackMetadata,
    MusicPlayerOptions,
    SearchPlatform,
    TextChannel,
    PlaylistMetadata,
    Source,
    LavalinkManagerType
} from "./types";
import {
    Player,
    Track
} from "erela.js";
import EventEmitter from "events";

/**
 * Custom error class for detailed console output.
 */
class MusicPlayerError extends Error {
    constructor(message: string, public type: string = "DiscordPlayerError") {
        super(message);
        this.name = "DiscordPlayerError";
    }

    toString(): string {
        return `
\x1b[31m[${this.type}] ${this.message}\x1b[0m
\x1b[90mStack: ${this.stack || "No stack trace available"}\x1b[0m
`;
    }
}

/**
 * Unique Lavalink-powered MediaPlayer for Discord bots.
 * All music platform support (YouTube, Spotify, SoundCloud, Deezer, etc.)
 * is handled exclusively through Lavalink. No direct streaming fallbacks.
 */
export class MusicPlayer extends EventEmitter<TypedEmitter> {
    private previousQueueOrder: TrackMetadata[] = [];
    public player: Player;
    private volume: number;
    private history: TrackMetadata[] = [];
    private loopQueue = false;
    private loopTrack = false;
    private autoLeaveOnEmptyQueue: boolean;
    private autoLeaveOnIdleMs: number;
    private idleTimer: NodeJS.Timeout | null = null;
    private shuffield = false;
    private radioMode = false;
    private radioUrls: string[] = [];
    private manager: LavalinkManagerType;

    constructor(
        public channel: VoiceChannel,
        public textChannel: TextChannel,
        lavaLinkManager: LavalinkManagerType,
        private options: MusicPlayerOptions = {}
    ) {
        super();

        if (!lavaLinkManager) {
            throw new MusicPlayerError(
                "LavalinkManager is required. This media player is exclusively powered by Lavalink.",
                "InitError"
            );
        }

        this.manager = lavaLinkManager;
        this.volume = Math.min(Math.max((this.options.initialVolume ?? 100), 0), 200);
        this.autoLeaveOnEmptyQueue = this.options.autoLeaveOnEmptyQueue ?? true;
        this.autoLeaveOnIdleMs = this.options.autoLeaveOnIdleMs ?? 5 * 60_000;

        this.player = this.manager.create({
            guild: this.channel.guild.id,
            voiceChannel: this.channel.id,
            textChannel: this.textChannel.id,
            selfDeafen: true,
            selfMute: false,
            volume: this.volume
        });

        this.setupEvents();
    }

    private setupEvents() {
        this.manager.on("trackStart", async (player, track) => {
            if (player.guild !== this.channel.guild.id) return;
            this.clearIdleTimer();
            const metadata = this.trackToMetadata(track);
            const queue = await this.getQueue();
            this.emit(MusicPlayerEvent.Start, { metadata, queue });
        });

        this.manager.on("trackEnd", (player) => {
            if (player.guild !== this.channel.guild.id) return;
            this.onIdle();
        });

        this.manager.on("queueEnd", (player) => {
            if (player.guild !== this.channel.guild.id) return;
            this.onIdle();
        });

        this.manager.on("trackError", (player, track, error) => {
            if (player.guild !== this.channel.guild.id) return;
            const err = new MusicPlayerError(`Track error: ${error.error}`, "TrackError");
            if (this.options.logError) console.error(err.toString());
            this.emit(MusicPlayerEvent.Error, err);
            this.skip();
        });

        this.manager.on("trackStuck", (player, track, threshold) => {
            if (player.guild !== this.channel.guild.id) return;
            const err = new MusicPlayerError(`Track stuck for ${threshold.thresholdMs}ms`, "TrackStuck");
            if (this.options.logError) console.error(err.toString());
            this.emit(MusicPlayerEvent.Error, err);
            this.skip();
        });

        this.manager.on("socketClosed", (player, payload) => {
            if (player.guild !== this.channel.guild.id) return;
            const err = new MusicPlayerError(`Socket closed: ${payload.reason}`, "SocketError");
            if (this.options.logError) console.error(err.toString());
            this.emit(MusicPlayerEvent.Error, err);
        });
    }

    private trackToMetadata(track: Track): TrackMetadata {
        return {
            title: track.title || "Untitled Track",
            author: track.author,
            duration: track.isStream ? undefined : Math.floor(track.duration / 1000),
            thumbnail: track.thumbnail || undefined,
            source: this.detectSource(track.uri) as Source,
            url: track.uri
        };
    }

    private detectSource(link: string): Source {
        if (!link) return "unknown";
        if (/(youtube\.com|youtu\.be)/.test(link)) return "youtube";
        if (/spotify\.com/.test(link)) return "spotify";
        if (/(soundcloud\.com|snd\.sc)/.test(link)) return "soundcloud";
        if (/deezer\.com/.test(link)) return "deezer";
        return "unknown";
    }

    private startIdleTimer() {
        if (this.autoLeaveOnIdleMs > 0 && !this.idleTimer && !this.isPlaying()) {
            this.idleTimer = setTimeout(() => {
                this.emit(MusicPlayerEvent.Disconnect);
                this.disconnect();
            }, this.autoLeaveOnIdleMs);
        }
    }

    private clearIdleTimer() {
        if (this.idleTimer) {
            clearTimeout(this.idleTimer);
            this.idleTimer = null;
        }
    }

    private shuffleArray<T>(array: T[]): T[] {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    }

    public setData(data: {
        channelId: string;
        guildId: string;
        adapterCreator?: any;
        selfDeaf?: boolean;
        selfMute?: boolean;
    }) {
        this.player.voiceChannel = data.channelId;
        this.player.guild = data.guildId;
        return this;
    }

    private ensureConnection() {
        if (this.player.state !== "CONNECTED") {
            this.player.connect();
        }
    }

    /**
     * Check if a URL is a playlist using Lavalink.
     */
    public async isPlaylist(url: string): Promise<boolean> {
        try {
            this.ensureConnection();
            const res = await this.player.search(url);
            return res.loadType === "PLAYLIST_LOADED";
        } catch (e: any) {
            const err = new MusicPlayerError(`Failed to validate playlist URL ${url}: ${e}`, "PlaylistValidationError");
            if (this.options.logError) console.error(err.toString());
            this.emit(MusicPlayerEvent.Error, err);
            return false;
        }
    }

    /**
     * Search for playlists. Uses Lavalink search (platform prefix).
     */
    public async searchPlaylists(query: string, platform?: SearchPlatform, limit = 5): Promise<PlaylistMetadata[]> {
        const platforms = platform ? [platform] : ["youtube", "spotify", "soundcloud", "deezer"];
        for (const plat of platforms) {
            try {
                this.ensureConnection();
                const prefix = plat === "youtube" ? "ytsearch" : plat === "soundcloud" ? "scsearch" : plat;
                const res = await this.player.search(`${prefix}:${query}`);
                // Lavalink playlist search is limited; return empty or basic for now
                // Real playlist loading happens via isPlaylist + play
                if (res.loadType === "PLAYLIST_LOADED" && res.playlist) {
                    return [{
                        title: res.playlist.name || "Untitled Playlist",
                        url: query,
                        trackCount: res.tracks.length,
                        thumbnail: res.tracks[0]?.thumbnail || undefined,
                        source: plat as Source
                    }];
                }
            } catch {
                continue;
            }
        }
        return [];
    }

    /**
     * Search tracks via Lavalink.
     */
    public async search(query: string, platform?: SearchPlatform, limit = 5): Promise<TrackMetadata[]> {
        if (limit < 1) {
            const err = new MusicPlayerError("Search limit must be at least 1.", "SearchError");
            if (this.options.logError) console.error(err.toString());
            this.emit(MusicPlayerEvent.Error, err);
            throw err;
        }

        this.ensureConnection();

        const platforms = platform ? [platform] : ["youtube", "spotify", "soundcloud", "deezer"];

        for (const plat of platforms) {
            try {
                const searchQuery = /^https?:\/\//.test(query)
                    ? query
                    : `${plat === "youtube" ? "ytsearch" : plat === "soundcloud" ? "scsearch" : plat}:${query}`;

                const res = await this.player.search(searchQuery);
                if (res.loadType === "LOAD_FAILED" || res.loadType === "NO_MATCHES") {
                    continue;
                }

                const tracks = res.tracks.slice(0, limit).map(t => this.trackToMetadata(t));
                if (tracks.length > 0) return tracks;
            } catch (e: any) {
                if (this.options.logError) {
                    console.error(new MusicPlayerError(`Search failed on ${plat}: ${e.message}`, "SearchError").toString());
                }
                continue;
            }
        }

        return [];
    }

    /**
     * Start radio mode with a list of URLs (shuffled continuous loop).
     */
    public async startRadio(urls: string[]) {
        this.radioMode = true;
        this.radioUrls = urls;
        const shuffledUrls = this.shuffleArray(urls);
        for (const url of shuffledUrls) {
            await this.play(url, true);
        }
        this.loopQueue = true;
    }

    /**
     * Play a query, URL, TrackMetadata or array of TrackMetadata.
     * All resolution goes through Lavalink.
     */
    public async play(input: string | TrackMetadata | TrackMetadata[], radio = false) {
        this.ensureConnection();

        let tracks: Track[] = [];
        let isPlaylist = false;

        if (typeof input === "string") {
            const res = await this.player.search(input);
            if (res.loadType === "PLAYLIST_LOADED") {
                isPlaylist = true;
                tracks = res.tracks;
            } else if (res.loadType === "TRACK_LOADED" || res.loadType === "SEARCH_RESULT") {
                tracks = res.tracks.slice(0, 1);
            } else {
                // Try as search
                const searchRes = await this.search(input, undefined, 1);
                if (searchRes.length === 0) {
                    const err = new MusicPlayerError(`No results for: ${input}`, "PlayError");
                    if (this.options.logError) console.error(err.toString());
                    this.emit(MusicPlayerEvent.Error, err);
                    return;
                }
                const searchAgain = await this.player.search(searchRes[0].url);
                tracks = searchAgain.tracks.slice(0, 1);
            }
        } else if (Array.isArray(input)) {
            isPlaylist = true;
            for (const meta of input) {
                const res = await this.player.search(meta.url);
                if (res.tracks[0]) tracks.push(res.tracks[0]);
            }
        } else {
            const res = await this.player.search(input.url);
            if (res.tracks[0]) tracks = [res.tracks[0]];
        }

        if (tracks.length === 0) {
            const err = new MusicPlayerError("No tracks could be loaded.", "PlayError");
            if (this.options.logError) console.error(err.toString());
            this.emit(MusicPlayerEvent.Error, err);
            return;
        }

        const metadatas = tracks.map(t => this.trackToMetadata(t));
        for (const t of tracks) {
            this.player.queue.add(t);
        }

        const queue = await this.getQueue();
        this.emit(MusicPlayerEvent.QueueAdd, isPlaylist
            ? { metadatas, queue }
            : { metadata: metadatas[0], queue });

        // Update history
        metadatas.forEach(m => this.history.push(m));

        if (!this.player.playing && !this.player.paused && !radio) {
            this.player.play();
        }
    }

    private async onIdle() {
        if (this.loopTrack) {
            const last = this.history[this.history.length - 1];
            if (last) {
                await this.play(last);
                return;
            }
        }

        if (this.loopQueue && this.player.queue.size === 0 && this.player.queue.previous) {
            this.player.queue.add(this.player.queue.previous);
            this.player.play();
            return;
        }

        if (this.radioMode && this.radioUrls.length > 0 && this.player.queue.size === 0) {
            const shuffledUrls = this.shuffleArray([...this.radioUrls]);
            for (const url of shuffledUrls) {
                await this.play(url, true);
            }
            return;
        }

        const queue = await this.getQueue();
        this.emit(MusicPlayerEvent.Finish, { queue, history: this.history.map(h => h.url) });

        if (this.autoLeaveOnEmptyQueue) {
            this.emit(MusicPlayerEvent.Disconnect);
            this.disconnect();
        } else {
            this.startIdleTimer();
        }
    }

    public pause() {
        this.player.pause(true);
        this.emit(MusicPlayerEvent.Pause);
    }

    public resume() {
        this.player.pause(false);
        this.emit(MusicPlayerEvent.Resume);
    }

    public setVolume(percent: number): number {
        this.volume = Math.min(Math.max(percent, 0), 200);
        this.player.setVolume(this.volume);
        this.emit(MusicPlayerEvent.VolumeChange, { volume: this.volume });
        return this.volume;
    }

    public async skip() {
        const current = this.player.queue.current?.uri;
        if (current) {
            this.history.push({ url: current } as TrackMetadata);
        }
        const queue = await this.getQueue();
        this.emit(MusicPlayerEvent.Skip, { queue, history: this.history.map(h => h.url) });
        this.player.stop();
    }

    public async previous() {
        if (this.history.length < 1) {
            const err = new MusicPlayerError("No previous track.", "PreviousError");
            if (this.options.logError) console.error(err.toString());
            this.emit(MusicPlayerEvent.Error, err);
            return;
        }
        const prev = this.history.pop()!;
        const queue = await this.getQueue();
        await this.play(prev);
        this.emit(MusicPlayerEvent.Previous, { metadata: prev, queue, history: this.history.map(h => h.url) });
    }

    public async shuffle() {
        this.previousQueueOrder = await this.getQueue();
        this.player.queue.shuffle();
        this.shuffield = true;
        const queue = await this.getQueue();
        this.emit(MusicPlayerEvent.Shuffle, { queue });
    }

    public async undoShuffle() {
        this.player.queue.clear();
        for (const meta of this.previousQueueOrder) {
            const res = await this.player.search(meta.url);
            if (res.tracks[0]) this.player.queue.add(res.tracks[0]);
        }
        this.shuffield = false;
        const queue = await this.getQueue();
        this.emit(MusicPlayerEvent.Shuffle, { queue });
    }

    public toggleLoopQueue(): boolean {
        this.loopQueue = !this.loopQueue;
        if (this.loopQueue) this.loopTrack = false;
        this.emit(MusicPlayerEvent.LoopQueue, { enabled: this.loopQueue });
        return this.loopQueue;
    }

    public isLoopQueue(): boolean {
        return this.loopQueue;
    }

    public toggleLoopTrack(): boolean {
        this.loopTrack = !this.loopTrack;
        if (this.loopTrack) this.loopQueue = false;
        this.emit(MusicPlayerEvent.LoopTrack, { enabled: this.loopTrack });
        return this.loopTrack;
    }

    public isLoopTrack(): boolean {
        return this.loopTrack;
    }

    public disconnect() {
        this.clearIdleTimer();
        this.player.destroy();
        this.history = [];
        this.radioMode = false;
        this.radioUrls = [];
        this.emit(MusicPlayerEvent.Disconnect);
    }

    public stop(noLeave = true) {
        this.player.stop();
        this.player.queue.clear();
        this.history = [];
        this.radioMode = false;
        this.radioUrls = [];
        this.clearIdleTimer();
        if (!noLeave) this.disconnect();
        this.emit(MusicPlayerEvent.Stop);
    }

    public async getQueue(): Promise<TrackMetadata[]> {
        const tracks: TrackMetadata[] = [];
        for (const track of this.player.queue) {
            tracks.push(this.trackToMetadata(track as Track));
        }
        return tracks;
    }

    public getVolume(): number {
        return this.volume;
    }

    public isPlaying(): boolean {
        return !!this.player.playing;
    }

    public isPaused(): boolean {
        return this.player.paused;
    }

    public isShuffiled(): boolean {
        return this.shuffield;
    }

    public isConnected(guildId?: string): boolean {
        return !!(this.player.node?.connected && (!guildId || this.player.guild === guildId));
    }

    /**
     * Join / connect the player (Lavalink connect).
     */
    public join() {
        this.ensureConnection();
        return this.player;
    }
}

/**
 * @copyright
 * Code by Sobhan-SRZA (mr.sinre) | https://github.com/Sobhan-SRZA
 * Developed for Persian Caesar | https://github.com/Persian-Caesar | https://dsc.gg/persian-caesar
 *
 * If you encounter any issues or need assistance with this code,
 * please make sure to credit "Persian Caesar" in your documentation or communications.
 */
