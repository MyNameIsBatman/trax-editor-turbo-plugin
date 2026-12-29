import { scheduleOf } from './schedule.ts';
import { type Bars, type Block, CELL_SECONDS, lengthInCells } from './track.ts';

export type PreviewAudio = Pick<AudioContext, 'currentTime' | 'destination' | 'resume' | 'createGain' | 'createBufferSource' | 'decodeAudioData'>;

export interface PreviewOptions {
    bars: Bars;
    /** The page's audio, made on first use: a browser refuses one before the player has clicked. */
    audio: () => PreviewAudio;
    urlOf: (sample: number) => string;
    fetch: typeof fetch;
}

export interface Preview {
    /** Plays a song from a cell on; answers with the samples that did not load. */
    play: (blocks: readonly Block[], fromCell: number) => Promise<{ missing: number[] }>;
    /** Nothing while a song loads or plays: the pointer crossing a sound would call the song off. */
    playSample: (sample: number) => Promise<void>;
    stop: () => void;
    /** Stops a sample played by itself, and never a song. */
    stopSample: () => void;
    /** 0 to 1. */
    setVolume: (volume: number) => void;
    /** The cell the song has got to, always a whole one; `undefined` when none plays. */
    cell: () => number | undefined;
}

export const createPreview = ({ bars, audio: getAudio, urlOf, fetch }: PreviewOptions): Preview => {
    const sounds = new Map<number, Promise<AudioBuffer | undefined>>();
    let gain: GainNode | undefined;
    let volume = 1;
    let sources: AudioBufferSourceNode[] = [];
    let song: { startedAt: number; fromCell: number; length: number } | undefined;
    // A stop, or a newer request, while sounds load makes the older request's turn stale.
    let turn = 0;
    let isSongLoading = false;

    const output = (): GainNode => {
        if (!gain) {
            gain = getAudio().createGain();
            gain.gain.value = volume;
            gain.connect(getAudio().destination);
        }

        return gain;
    };

    const download = async (sample: number): Promise<AudioBuffer | undefined> => {
        try {
            const response = await fetch(urlOf(sample));

            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            return await getAudio().decodeAudioData(await response.arrayBuffer());
        } catch {
            sounds.delete(sample);

            return undefined;
        }
    };

    const load = (sample: number): Promise<AudioBuffer | undefined> => {
        const known = sounds.get(sample);

        if (known) return known;

        const sound = download(sample);

        sounds.set(sample, sound);

        return sound;
    };

    const start = (buffer: AudioBuffer, when: number, offset: number): AudioBufferSourceNode => {
        const source = getAudio().createBufferSource();

        source.buffer = buffer;
        source.connect(output());
        source.start(when, offset);
        sources.push(source);

        return source;
    };

    const stop = () => {
        turn++;
        isSongLoading = false;
        song = undefined;

        for (const source of sources) source.stop();

        sources = [];
    };

    const cell = (): number | undefined => {
        if (!song) return undefined;

        const now = song.fromCell + ((getAudio().currentTime - song.startedAt) / CELL_SECONDS);

        return (now < song.length) ? Math.floor(now) : undefined;
    };

    return {
        stop,
        stopSample: () => {
            if (!song && !isSongLoading) stop();
        },
        play: async (blocks, fromCell) => {
            stop();

            isSongLoading = true;

            const mine = turn;
            const samples = [ ...new Set(blocks.map(block => block.sample)) ];
            const loaded = new Map<number, AudioBuffer | undefined>();

            void getAudio().resume();
            await Promise.all(samples.map(async sample => loaded.set(sample, await load(sample))));

            if (mine !== turn) return { missing: [] };

            isSongLoading = false;

            const now = getAudio().currentTime;

            for (const note of scheduleOf(blocks, bars, fromCell)) {
                const buffer = loaded.get(note.sample);

                if (buffer) start(buffer, now + Math.max(0, note.at), Math.max(0, -note.at)).stop(now + note.until);
            }

            song = { startedAt: now, fromCell, length: lengthInCells(blocks, bars) };

            return { missing: samples.filter(sample => !loaded.get(sample)) };
        },
        playSample: async (sample) => {
            if (isSongLoading || (cell() !== undefined)) return;

            stop();

            const mine = turn;

            void getAudio().resume();

            const buffer = await load(sample);

            if (buffer && (mine === turn)) start(buffer, 0, 0);
        },
        setVolume: (value) => {
            volume = value;

            if (gain) gain.gain.value = value;
        },
        cell,
    };
};
