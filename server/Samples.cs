using System.Collections.Generic;
using System.Linq;

namespace Trax;

/// <summary>The samples of the trax cartridges (the furni <c>sound_set_&lt;n&gt;</c>).</summary>
public static class Samples
{
    private static readonly Dictionary<int, (int Pack, int Bars)> BySample = SampleBars
        .Packs.SelectMany(x =>
            x.Bars.Select((bars, index) => (Sample: x.First + index, x.Pack, Bars: bars))
        )
        .ToDictionary(x => x.Sample, x => (x.Pack, x.Bars));

    /// <summary>The cartridges that have samples, by number.</summary>
    public static IReadOnlyList<int> Packs { get; } = [.. SampleBars.Packs.Select(x => x.Pack)];

    /// <summary>Timeline cells the sample lasts; 0 for one no cartridge has.</summary>
    public static int Bars(int sample) => BySample.GetValueOrDefault(sample).Bars;

    /// <summary>The cartridge the sample is in; 0 for none.</summary>
    public static int PackOf(int sample) => BySample.GetValueOrDefault(sample).Pack;
}
