using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using Orleans;
using Turbo.Contracts.Hotel;
using Turbo.Primitives.Action;
using Turbo.Primitives.Furniture.Interactions;
using Turbo.Primitives.Furniture.Providers;
using Turbo.Primitives.Furniture.Snapshots.StuffData;
using Turbo.Primitives.Messages.Outgoing.Room.Engine;
using Turbo.Primitives.Orleans;
using Turbo.Primitives.Players;
using Turbo.Primitives.Plugins.Messages;
using Turbo.Primitives.Rooms;
using Turbo.Primitives.Rooms.Snapshots.Furniture;

namespace Trax;

/// <summary>
/// Where a player's requests are taken: only at a sound machine of their own in the room they are
/// in, and one change at a time, so a double click pays for one disk.
/// </summary>
public sealed class TraxDesk(
    IHotel hotel,
    IGrainFactory grains,
    IFurnitureDefinitionProvider definitions,
    ILogger<TraxDesk> logger
)
{
    // As the client's isSoundMachine (client/src/machines.ts).
    private static readonly HashSet<string> Machines =
    [
        "sound_machine",
        "sound_machine_pro",
        "nouvelle_trax",
        "ads_idol_trax",
        "traxgold",
        "traxsilver",
        "traxbronze",
    ];

    private const string ON = "1";

    private readonly ConcurrentDictionary<PlayerId, bool> _busy = new();
    private readonly ConcurrentDictionary<PlayerId, int> _lit = new();

    public async Task ServeAsync(
        PluginMessageContext ctx,
        int itemId,
        Func<Task<IPluginMessage>> work,
        CancellationToken ct
    ) => await ctx.ReplyAsync(await AnswerAsync(ctx, itemId, work, ct), ct).ConfigureAwait(false);

    /// <summary>Tells a player who used their own machine to open its editor; nothing for any other furni.</summary>
    public async Task InviteAsync(PlayerId player, RoomId room, int itemId, CancellationToken ct)
    {
        if (await IsAtOwnMachineAsync(player, room, itemId, ct).ConfigureAwait(false))
            await hotel
                .Players.SendAsync(player, new UsedMessage(itemId), ct)
                .ConfigureAwait(false);
    }

    /// <summary>
    /// Shows a player's own machine on, to them alone. Their client plays what a machine that is on
    /// holds, and one machine at a time, so one with disks, or beside one that plays, is left as it is.
    /// </summary>
    public async Task LightAsync(PlayerId player, RoomId room, int itemId, CancellationToken ct)
    {
        if (
            await FindOwnMachineAsync(player, room, itemId, ct).ConfigureAwait(false)
                is not { StuffData: LegacyStuffSnapshot off } machine
            || await IsAnyMachineOnAsync(room, ct).ConfigureAwait(false)
        )
            return;

        var disks = await grains
            .GetJukeboxGrain(machine.ObjectId)
            .GetDisksAsync(ct)
            .ConfigureAwait(false);

        if (!disks.IsEmpty)
            return;

        _lit[player] = itemId;
        await ShowAsync(player, machine, off with { Data = ON }, ct).ConfigureAwait(false);
    }

    /// <summary>Shows a machine lit for a player as the room has it again.</summary>
    public async Task UnlightAsync(PlayerId player, RoomId room, int itemId, CancellationToken ct)
    {
        if (
            !_lit.TryRemove(KeyValuePair.Create(player, itemId))
            || await FindOwnMachineAsync(player, room, itemId, ct).ConfigureAwait(false)
                is not { } machine
        )
            return;

        await ShowAsync(player, machine, machine.StuffData, ct).ConfigureAwait(false);

        // A machine going off silences the jukebox too in that client, until it hears what plays.
        await grains
            .GetRoomGrain(room)
            .InteractWithMusicPlayerAsync(
                ActionContext.CreateForPlayer(player, room),
                new RequestNowPlayingInteraction(),
                ct
            )
            .ConfigureAwait(false);
    }

    private async Task ShowAsync(
        PlayerId player,
        RoomFloorItemSnapshot machine,
        StuffDataSnapshot state,
        CancellationToken ct
    ) =>
        await hotel
            .Players.SendAsync(
                player,
                new ObjectDataUpdateMessageComposer
                {
                    ObjectId = machine.ObjectId,
                    StuffData = state,
                },
                ct
            )
            .ConfigureAwait(false);

    private async Task<bool> IsAnyMachineOnAsync(RoomId room, CancellationToken ct)
    {
        var items = await grains
            .GetRoomGrain(room)
            .GetFloorItemSnapshotsAsync(ct)
            .ConfigureAwait(false);

        return items.Any(x => x.StuffData is LegacyStuffSnapshot { Data: ON } && IsMachine(x));
    }

    private async Task<IPluginMessage> AnswerAsync(
        PluginMessageContext ctx,
        int itemId,
        Func<Task<IPluginMessage>> work,
        CancellationToken ct
    )
    {
        if (!_busy.TryAdd(ctx.PlayerId, true))
            return new RefusedMessage(Refusals.BUSY);

        try
        {
            return await IsAtOwnMachineAsync(ctx.PlayerId, ctx.RoomId, itemId, ct)
                .ConfigureAwait(false)
                ? await work().ConfigureAwait(false)
                : new RefusedMessage(Refusals.NOT_YOUR_MACHINE);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "A trax editor request of player {PlayerId} failed", ctx.PlayerId);

            return new RefusedMessage(Refusals.FAILED);
        }
        finally
        {
            _busy.TryRemove(ctx.PlayerId, out _);
        }
    }

    private async Task<bool> IsAtOwnMachineAsync(
        PlayerId player,
        RoomId room,
        int itemId,
        CancellationToken ct
    ) => await FindOwnMachineAsync(player, room, itemId, ct).ConfigureAwait(false) is not null;

    private async Task<RoomFloorItemSnapshot?> FindOwnMachineAsync(
        PlayerId player,
        RoomId room,
        int itemId,
        CancellationToken ct
    )
    {
        if (room.Value <= 0)
            return null;

        var item = await grains
            .GetRoomGrain(room)
            .GetFloorItemSnapshotByIdAsync(itemId, ct)
            .ConfigureAwait(false);

        return item?.OwnerId == player && IsMachine(item) ? item : null;
    }

    private bool IsMachine(RoomFloorItemSnapshot item) =>
        definitions.TryGetDefinition(item.DefinitionId) is { } definition
        && Machines.Contains(definition.Name.Split('*')[0]);
}
