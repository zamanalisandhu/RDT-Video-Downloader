/**
 * RDT Video Downloader - In-browser muxer
 * Reddit stores video and audio as separate files. This joins them into one MP4
 * (or wraps the audio alone as M4A) by copying the data, without re-encoding.
 * Loaded on demand. Uses Mediabunny (MPL-2.0): https://github.com/Vanilagy/mediabunny
 */
import {
    ALL_FORMATS, BlobSource, BufferTarget, EncodedAudioPacketSource, EncodedPacketSink,
    EncodedVideoPacketSource, Input, Mp4OutputFormat, Output
} from "./vendor/mediabunny-1.66.8.min.js";

async function fetchBlob(url, onBytes) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const reader = response.body.getReader();
    const chunks = [];
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        onBytes(value.length);
    }
    return new Blob(chunks);
}

async function copyPackets(track, source) {
    const meta = { decoderConfig: await track.getDecoderConfig() };
    for await (const packet of new EncodedPacketSink(track).packets()) {
        await source.add(packet, meta);
    }
    source.close();
}

/** Returns an MP4/M4A Blob. Pass only audioUrl for an audio file. */
export async function muxMedia({ videoUrl, audioUrl, onBytes = () => {} }) {
    const [videoBlob, audioBlob] = await Promise.all([
        videoUrl ? fetchBlob(videoUrl, onBytes) : null,
        audioUrl ? fetchBlob(audioUrl, onBytes) : null
    ]);
    const open = blob => new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    const videoTrack = videoBlob && await open(videoBlob).getPrimaryVideoTrack();
    const audioTrack = audioBlob && await open(audioBlob).getPrimaryAudioTrack();
    if ((videoUrl && !videoTrack) || (audioUrl && !audioTrack)) throw new Error("Media track missing");

    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
    const jobs = [];
    if (videoTrack) {
        const source = new EncodedVideoPacketSource(await videoTrack.getCodec());
        output.addVideoTrack(source, { rotation: await videoTrack.getRotation() });
        jobs.push([videoTrack, source]);
    }
    if (audioTrack) {
        const source = new EncodedAudioPacketSource(await audioTrack.getCodec());
        output.addAudioTrack(source);
        jobs.push([audioTrack, source]);
    }
    await output.start();
    await Promise.all(jobs.map(([track, source]) => copyPackets(track, source)));
    await output.finalize();
    return new Blob([target.buffer], { type: videoTrack ? "video/mp4" : "audio/mp4" });
}
