using System;
using System.Collections.Generic;
using System.Linq;
using Turbo.Contracts.Plugins;
using Turbo.Primitives.Settings;

namespace Trax;

/// <summary>The plugin's settings, under <c>Trax</c> on the admin panel's Settings page.</summary>
[PluginSettings("Trax")]
public sealed class TraxSettings
{
    /// <summary>
    /// What a song disk costs to burn, by currency name: <c>{ "credits": 25, "duckets": 10 }</c>
    /// takes both. Empty for free. The names are the hotel's own (<c>currency_types</c>); with one
    /// it does not have, no disk is sold.
    /// </summary>
    public Dictionary<string, int> DiskPrices { get; init; } = new() { ["credits"] = 25 };

    /// <summary>What a disk is offered and sold for: an amount of 0 or less is left out.</summary>
    public TraxCost[] GetPrice() =>
        [.. DiskPrices.Where(x => x.Value > 0).Select(x => new TraxCost(x.Key, x.Value))];

    /// <summary>Songs a player can keep saved.</summary>
    public int MaxProjects { get; init; } = 20;

    /// <summary>
    /// The longest a song can be, in seconds: 300 is five minutes. Disks already burned keep
    /// playing whole.
    /// </summary>
    [LiveSetting]
    public int MaxSongSeconds { get; init; } = 300;

    /// <summary>The longest a song can be, in cells of the timeline.</summary>
    public int GetMaxCells() => Math.Max(1, TrackCodec.CellsIn(MaxSongSeconds));
}
