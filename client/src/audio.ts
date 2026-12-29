import { useApi } from '@nitrodevco/client-module-sdk';

import { createPreview } from './preview.ts';
import bars from './samples.json';
import type { Bars } from './track.ts';

export const BARS: Bars = bars;

let context: AudioContext | undefined;

const openAudio = (): AudioContext => {
    // The samples' own rate, as the client's jukebox asks for; a browser that refuses it gets its default.
    try {
        return new AudioContext({ sampleRate: 44100 });
    } catch {
        return new AudioContext();
    }
};

const urlOf = (sample: number): string => {
    const { config } = useApi();

    return `${String(config.get('flash.dynamic.download.url'))}${String(config.get('flash.dynamic.download.samples.template'))}`.replace('%typeid%', String(sample));
};

export const preview = createPreview({
    bars: BARS,
    audio: () => (context ??= openAudio()),
    urlOf,
    fetch: (...request) => fetch(...request),
});

export const closeAudio = (): void => {
    preview.stop();
    void context?.close();
    context = undefined;
};
