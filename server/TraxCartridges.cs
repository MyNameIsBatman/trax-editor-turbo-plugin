using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Orleans;
using Turbo.Primitives.Furniture.Providers;
using Turbo.Primitives.Orleans;
using Turbo.Primitives.Players;

namespace Trax;

/// <summary>The trax cartridges: the furni <c>sound_set_&lt;n&gt;</c>, which count while in the inventory.</summary>
public sealed class TraxCartridges(IGrainFactory grains, IFurnitureDefinitionProvider definitions)
{
    public static string FurniOf(int pack) => $"sound_set_{pack}";

    /// <summary>What the hotel calls the cartridge; empty when it has no such furni.</summary>
    public string NameOf(int pack) =>
        definitions.TryGetDefinitionByName(FurniOf(pack))?.PublicName ?? "";

    public async Task<HashSet<int>> OwnedByAsync(PlayerId player, CancellationToken ct)
    {
        var items = await grains
            .GetInventoryGrain(player)
            .GetAllItemSnapshotsAsync(ct)
            .ConfigureAwait(false);
        var names = items.Select(x => x.Definition.Name).ToHashSet();

        return [.. Samples.Packs.Where(x => names.Contains(FurniOf(x)))];
    }

    /// <summary>Every cartridge, as a saved song may play one its player no longer has.</summary>
    public async Task<TraxPack[]> ListAsync(PlayerId player, CancellationToken ct)
    {
        var owned = await OwnedByAsync(player, ct).ConfigureAwait(false);

        return
        [
            .. Samples.Packs.Select(x => new TraxPack(x, NameOf(x), owned.Contains(x))),
        ];
    }
}
