using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using Turbo.Primitives.Action;
using Turbo.Primitives.Orleans;
using Turbo.Primitives.Rooms;
using Turbo.Primitives.Rooms.Events;
using Turbo.Primitives.Rooms.Events.RoomItem;

namespace Trax;

/// <summary>Opens the editor for a player who uses their sound machine.</summary>
public sealed class MachineUseListener(TraxDesk desk, ILogger<MachineUseListener> logger)
    : IRoomEventListener
{
    public Task OnRoomEventAsync(RoomEvent evt, CancellationToken ct)
    {
        // Off the room's turn: the desk asks the room, which waits for this listener.
        if (evt is RoomItemUsedEvent { CausedBy: { Origin: ActionOrigin.Player } user } used)
            Task.Run(
                    () =>
                        desk.InviteAsync(
                            user.PlayerId,
                            used.RoomId,
                            used.ObjectId.Value,
                            CancellationToken.None
                        ),
                    CancellationToken.None
                )
                .LogAndForget(logger, "open the trax editor of player {PlayerId}", user.PlayerId);

        return Task.CompletedTask;
    }
}
