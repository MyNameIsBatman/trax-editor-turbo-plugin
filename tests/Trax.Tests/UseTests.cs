using System;
using System.Linq;
using System.Threading.Tasks;
using Turbo.Primitives.Action;
using Turbo.Primitives.Rooms;
using Turbo.Primitives.Rooms.Events.RoomItem;
using Turbo.Testing;
using Xunit;

namespace Trax.Tests;

public sealed class UseTests
{
    [Fact]
    public async Task Using_your_own_machine_opens_the_editor()
    {
        await using var workshop = await Workshop.OpenAsync();
        RoomId room = Workshop.ROOM;

        await workshop
            .Plugin.Create<MachineUseListener>()
            .OnRoomEventAsync(
                new RoomItemUsedEvent
                {
                    RoomId = room,
                    ObjectId = Workshop.MACHINE,
                    CausedBy = ActionContext.CreateForPlayer(workshop.Alice.Id, room),
                },
                Workshop.Ct
            );

        // The listener answers off the room's turn.
        for (var tries = 0; tries < 100 && !Invitations(workshop.Alice).Any(); tries++)
            await Task.Delay(TimeSpan.FromMilliseconds(20), Workshop.Ct);

        Assert.Equal([new UsedMessage(Workshop.MACHINE)], Invitations(workshop.Alice));
    }

    [Fact]
    public async Task Another_players_machine_or_another_furni_does_not()
    {
        await using var workshop = await Workshop.OpenAsync();
        var desk = workshop.Plugin.Service<TraxDesk>();
        var bob = workshop.Hotel.Player("Bob").InRoom(Workshop.ROOM);

        await desk.InviteAsync(bob, Workshop.ROOM, Workshop.MACHINE, Workshop.Ct);
        await desk.InviteAsync(workshop.Alice, Workshop.ROOM, Workshop.CHAIR, Workshop.Ct);

        Assert.Empty(Invitations(bob));
        Assert.Empty(Invitations(workshop.Alice));
    }

    private static UsedMessage[] Invitations(TestPlayer player) =>
        [.. player.Received.OfType<UsedMessage>()];
}
