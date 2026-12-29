using System.Linq;
using System.Threading.Tasks;
using Turbo.Primitives.Furniture.Interactions;
using Turbo.Primitives.Furniture.Snapshots.StuffData;
using Turbo.Primitives.Messages.Outgoing.Room.Engine;
using Turbo.Primitives.Sound.Snapshots;
using Turbo.Testing;
using Xunit;

namespace Trax.Tests;

public sealed class LightTests : IAsyncLifetime
{
    private Workshop _workshop = null!;

    public async ValueTask InitializeAsync() => _workshop = await Workshop.OpenAsync();

    public ValueTask DisposeAsync() => _workshop.DisposeAsync();

    [Fact]
    public async Task The_machine_looks_on_to_its_player_alone_until_the_editor_closes()
    {
        var bob = _workshop.Hotel.Player("Bob").InRoom(Workshop.ROOM);

        await EditAsync(_workshop.Alice, Workshop.MACHINE, true);
        Assert.Equal([(Workshop.MACHINE, "1")], Shown(_workshop.Alice));

        await EditAsync(_workshop.Alice, Workshop.MACHINE, false);
        Assert.Equal([(Workshop.MACHINE, "1"), (Workshop.MACHINE, "0")], Shown(_workshop.Alice));
        Assert.Empty(Shown(bob));
    }

    [Fact]
    public async Task Closing_shows_the_machine_as_the_room_has_it_by_then()
    {
        await EditAsync(_workshop.Alice, Workshop.MACHINE, true);
        _workshop.States[Workshop.MACHINE] = "1";
        await EditAsync(_workshop.Alice, Workshop.MACHINE, false);

        Assert.Equal((Workshop.MACHINE, "1"), Shown(_workshop.Alice).Last());
    }

    [Fact]
    public async Task The_jukebox_is_heard_again_once_a_lit_machine_goes_off()
    {
        await EditAsync(_workshop.Alice, Workshop.MACHINE, true);
        Assert.Empty(_workshop.MusicRequests);

        await EditAsync(_workshop.Alice, Workshop.MACHINE, false);
        await EditAsync(_workshop.Alice, Workshop.MACHINE, false);

        var (player, request) = Assert.Single(_workshop.MusicRequests);
        Assert.Equal(_workshop.Alice.Id, player);
        Assert.IsType<RequestNowPlayingInteraction>(request);
    }

    [Theory]
    [InlineData(Workshop.MACHINE)]
    [InlineData(Workshop.OTHER_MACHINE)]
    public async Task Nothing_changes_while_a_machine_of_the_room_plays(int playing)
    {
        _workshop.States[playing] = "1";

        await AssertUntouchedAsync(_workshop.Alice, Workshop.MACHINE);
    }

    [Fact]
    public async Task A_machine_with_disks_stays_as_it_is()
    {
        _workshop.MachineDisks = [new SongDiskSnapshot { DiskId = 70, SongId = 1 }];

        await AssertUntouchedAsync(_workshop.Alice, Workshop.MACHINE);
    }

    [Fact]
    public async Task Nothing_but_a_machine_of_the_players_own_changes()
    {
        var bob = _workshop.Hotel.Player("Bob").InRoom(Workshop.ROOM);

        await AssertUntouchedAsync(bob, Workshop.MACHINE);
        await AssertUntouchedAsync(_workshop.Alice, Workshop.CHAIR);
    }

    private async Task AssertUntouchedAsync(TestPlayer player, int itemId)
    {
        await EditAsync(player, itemId, true);
        await EditAsync(player, itemId, false);

        Assert.Empty(Shown(player));
        Assert.Empty(_workshop.MusicRequests);
    }

    private static async Task EditAsync(TestPlayer player, int itemId, bool isOpen) =>
        await player.SendsAsync(new EditingMessage(itemId, isOpen), Workshop.Ct);

    private static (int, string)[] Shown(TestPlayer player) =>
        [
            .. player
                .Received.OfType<ObjectDataUpdateMessageComposer>()
                .Select(x => (x.ObjectId.Value, ((LegacyStuffSnapshot)x.StuffData).Data)),
        ];
}
