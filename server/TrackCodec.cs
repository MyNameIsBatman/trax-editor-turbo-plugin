using System;
using System.Collections.Generic;
using System.Collections.Immutable;
using System.Globalization;
using System.Linq;

namespace Trax;

/// <summary>A song the editor wrote. <see cref="Track"/> is the same text for the same music.</summary>
public sealed record TrackInfo(string Track, int Cells, ImmutableArray<int> Packs)
{
    public int LengthSeconds => TrackCodec.SecondsOf(Cells);
}

public enum TrackError
{
    None,
    Malformed,
    UnknownSample,
    WrongLength,
    TooLong,
    TooBig,
    Empty,
}

/// <summary>
/// Reads a song as clients play it: <c>&lt;channel&gt;:&lt;sample&gt;,&lt;cells&gt;;...:</c>, channels 1 to 4,
/// sample 0 being silence. The client drops a sample given fewer cells than it lasts, so such a
/// song is refused.
/// </summary>
public static class TrackCodec
{
    public const int CHANNELS = 4;

    /// <summary>What a packet can carry: a string's length is a signed short.</summary>
    public const int MAX_TEXT = short.MaxValue;

    // "1,1;"
    private const int SHORTEST_BLOCK = 4;

    private const int SILENCE = 0;

    // The client starts a cell every 88000 frames of 44.1 kHz.
    private const int CELL_FRAMES = 88_000;
    private const int FRAMES_PER_SECOND = 44_100;

    public static int SecondsOf(int cells) =>
        (int)(((long)cells * CELL_FRAMES + FRAMES_PER_SECOND - 1) / FRAMES_PER_SECOND);

    /// <summary>The cells a song of at most <paramref name="seconds"/> has room for.</summary>
    public static int CellsIn(int seconds) => (int)((long)seconds * FRAMES_PER_SECOND / CELL_FRAMES);

    /// <summary>A song of <paramref name="cells"/> cells with nothing in it.</summary>
    public static string Silence(int cells) => Write(new List<(int, int)>[CHANNELS], cells);

    /// <summary>Cells of a song this wrote.</summary>
    public static int CellsOf(string track) =>
        TryRead(track, int.MaxValue, out var info, out _) ? info!.Cells : 0;

    /// <summary>Cartridges of a song this wrote, by number.</summary>
    public static ImmutableArray<int> PacksOf(string track) =>
        TryRead(track, int.MaxValue, out var info, out _) ? info!.Packs : [];

    public static int LengthOf(string track) => SecondsOf(CellsOf(track));

    public static bool TryRead(string track, int maxCells, out TrackInfo? info, out TrackError error)
    {
        info = null;
        error = Read(track, maxCells, out var channels, out var cells);

        if (error != TrackError.None)
            return false;

        var text = Write(channels, cells);

        if (text.Length > MAX_TEXT)
        {
            error = TrackError.TooBig;

            return false;
        }

        var packs = channels
            .Where(x => x is not null)
            .SelectMany(x => x)
            .Select(x => Samples.PackOf(x.Sample))
            .Distinct()
            .Order();

        info = new TrackInfo(text, cells, [.. packs]);

        return true;
    }

    private static TrackError Read(
        string track,
        int maxCells,
        out List<(int Sample, int Start)>[] channels,
        out int cells
    )
    {
        channels = new List<(int, int)>[CHANNELS];
        cells = 0;

        if (track.Length == 0)
            return TrackError.Empty;

        if (track.Length > MAX_TEXT)
            return TrackError.TooBig;

        var parts = track.Split(':');

        if (parts.Length % 2 == 0 || parts[^1].Length > 0)
            return TrackError.Malformed;

        for (var i = 0; i + 1 < parts.Length; i += 2)
        {
            if (
                !TryNumber(parts[i], out var channel)
                || channel is < 1 or > CHANNELS
                || channels[channel - 1] is not null
            )
                return TrackError.Malformed;

            var blocks = channels[channel - 1] = [];
            var at = 0;

            foreach (var item in parts[i + 1].Split(';'))
            {
                var values = item.Split(',');

                if (
                    values.Length != 2
                    || !TryNumber(values[0], out var sample)
                    || !TryNumber(values[1], out var length)
                    || length == 0
                )
                    return TrackError.Malformed;

                if (length > maxCells - at)
                    return TrackError.TooLong;

                if (sample != SILENCE)
                {
                    var bars = Samples.Bars(sample);

                    if (bars == 0)
                        return TrackError.UnknownSample;

                    if (length % bars != 0)
                        return TrackError.WrongLength;

                    // "1,2000000000" is short to send and would fill the memory here.
                    if (blocks.Count + length / bars > MAX_TEXT / SHORTEST_BLOCK)
                        return TrackError.TooBig;

                    for (var start = at; start < at + length; start += bars)
                        blocks.Add((sample, start));

                    cells = Math.Max(cells, at + length);
                }

                at += length;
            }
        }

        return cells == 0 ? TrackError.Empty : TrackError.None;
    }

    private static string Write(List<(int Sample, int Start)>?[] channels, int cells) =>
        string.Concat(
            channels.Select(
                (blocks, index) => $"{index + 1}:{string.Join(';', Items(blocks ?? [], cells))}:"
            )
        );

    private static IEnumerable<string> Items(List<(int Sample, int Start)> blocks, int cells)
    {
        var at = 0;

        foreach (var (sample, start) in blocks)
        {
            if (start > at)
                yield return $"{SILENCE},{start - at}";

            yield return $"{sample},{Samples.Bars(sample)}";

            at = start + Samples.Bars(sample);
        }

        if (at < cells)
            yield return $"{SILENCE},{cells - at}";
    }

    private static bool TryNumber(string text, out int value) =>
        int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out value);
}
