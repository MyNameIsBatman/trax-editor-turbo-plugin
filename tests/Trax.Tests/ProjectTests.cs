using System.Linq;
using System.Threading.Tasks;
using Xunit;

namespace Trax.Tests;

public sealed class ProjectTests : IAsyncLifetime
{
    private static readonly int[] Slots = [1, 0, 0, 0];

    private Workshop _workshop = null!;

    public async ValueTask InitializeAsync() => _workshop = await Workshop.OpenAsync();

    public ValueTask DisposeAsync() => _workshop.DisposeAsync();

    private static SaveMessage Save(
        int id = 0,
        string name = "Song",
        string track = Workshop.TRACK,
        int[]? slots = null
    ) => new(Workshop.MACHINE, id, name, slots ?? Slots, track);

    [Fact]
    public async Task Opening_your_machine_lists_the_cartridges_you_own_with_their_names()
    {
        _workshop.Cartridges.Add("sound_set_75");

        var opened = await _workshop.OpenedAsync();

        Assert.Equal(Workshop.MACHINE, opened.ItemId);
        Assert.Equal([1, 2], opened.Packs.Where(x => x.Owned).Select(x => x.Id));
        Assert.Equal("Cartridge 1", opened.Packs.Single(x => x.Id == 1).Name);
        Assert.Contains(opened.Packs, x => x is { Id: 80, Owned: false });
        Assert.DoesNotContain(opened.Packs, x => x.Id == 75);
        Assert.Equal(40, opened.Volume);
        Assert.Equal(Workshop.Price, opened.Price);
        Assert.Equal(150, opened.MaxCells);
        Assert.Empty(opened.Projects);
    }

    [Theory]
    [InlineData(Workshop.CHAIR)]
    [InlineData(999)]
    public async Task Only_a_sound_machine_of_the_room_opens(int item) =>
        await _workshop.RefusedAsync(_workshop.Alice, new OpenMessage(item), "not_your_machine");

    [Fact]
    public async Task Another_player_or_one_in_no_room_is_refused_everything()
    {
        var bob = _workshop.Hotel.Player("Bob").InRoom(Workshop.ROOM);

        await _workshop.RefusedAsync(bob, new OpenMessage(Workshop.MACHINE), "not_your_machine");
        await _workshop.RefusedAsync(bob, Save(), "not_your_machine");

        _workshop.Alice.LeavesRoom();
        await _workshop.RefusedAsync(
            _workshop.Alice,
            new OpenMessage(Workshop.MACHINE),
            "not_your_machine"
        );
        await _workshop.RefusedAsync(_workshop.Alice, Save(), "not_your_machine");
    }

    [Fact]
    public async Task Saving_creates_then_changes_the_same_project()
    {
        var id = await _workshop.SavedAsync(" First ");
        var saved = await _workshop.SendAsync<ProjectsMessage>(
            _workshop.Alice,
            Save(id, "Second", Workshop.OTHER_TRACK)
        );

        Assert.Equal(id, saved.SavedId);

        var project = Assert.Single((await _workshop.OpenedAsync()).Projects);

        Assert.Equal((id, "Second", false), (project.Id, project.Name, project.Blocked));
        Assert.Equal(Slots, project.Slots);
        Assert.Equal("1:1,1;1,1:2:0,2:3:0,2:4:0,2:", project.Track);
        Assert.Equal(4, project.LengthSeconds);
    }

    [Fact]
    public async Task Projects_are_their_owners_alone()
    {
        var id = await _workshop.SavedAsync();

        // The machine is still Alice's, the project now somebody else's.
        await using var db = _workshop.Plugin.Db<TraxDb>();
        db.Projects.Single().PlayerId = _workshop.Alice.Id.Value + 1;
        await db.SaveChangesAsync(Workshop.Ct);

        Assert.Empty((await _workshop.OpenedAsync()).Projects);
        await _workshop.RefusedAsync(_workshop.Alice, Save(id), "not_found");
        await _workshop.RefusedAsync(
            _workshop.Alice,
            new DeleteMessage(Workshop.MACHINE, id),
            "not_found"
        );
    }

    [Fact]
    public async Task A_name_is_needed_short_and_clean()
    {
        _workshop.BadWords.Add("Rude");

        foreach (var name in new[] { "", "   ", new string('a', 101), "Rude", "two\nlines" })
            await _workshop.RefusedAsync(_workshop.Alice, Save(name: name), "bad_name");
    }

    [Theory]
    [InlineData("")]
    [InlineData("nonsense")]
    [InlineData("1:9999,1:")]
    [InlineData("1:10,2:")]
    [InlineData("1:0,151:")]
    public async Task A_track_must_play_with_the_cartridges_in_its_slots(string track) =>
        await _workshop.RefusedAsync(_workshop.Alice, Save(track: track), "bad_track");

    [Theory]
    [InlineData(new[] { 1, 0, 0 })]
    [InlineData(new[] { 1, 1, 0, 0 })]
    [InlineData(new[] { 1, 75, 0, 0 })]
    [InlineData(new[] { 1, -1, 0, 0 })]
    public async Task Slots_hold_different_cartridges_or_nothing_and_are_four_at_least(int[] slots) =>
        await _workshop.RefusedAsync(_workshop.Alice, Save(slots: slots), "bad_track");

    [Fact]
    public async Task A_song_can_have_every_cartridge()
    {
        int[] all = [.. Samples.Packs];

        await _workshop.SendAsync<ProjectsMessage>(_workshop.Alice, Save(slots: all));

        Assert.Equal(all, Assert.Single((await _workshop.OpenedAsync()).Projects).Slots);
        await _workshop.RefusedAsync(_workshop.Alice, Save(slots: [.. all, 0]), "bad_track");
    }

    [Fact]
    public void The_database_has_room_for_every_cartridge()
    {
        using var db = _workshop.Plugin.Db<TraxDb>();
        var column = db.Model.FindEntityType(typeof(TraxProjectRow))!.FindProperty("Slots")!;

        Assert.True(column.GetMaxLength() >= string.Join(',', Samples.Packs).Length);
    }

    [Fact]
    public async Task A_cartridge_sold_since_does_not_keep_a_song_from_being_saved()
    {
        _workshop.Cartridges.Clear();

        Assert.NotEqual(0, await _workshop.SavedAsync());
    }

    [Theory]
    [InlineData(300, 150)]
    [InlineData(20, 10)]
    [InlineData(7200, 3608)]
    [InlineData(0, 1)]
    [InlineData(-5, 1)]
    public async Task The_hotel_sets_how_long_a_song_can_be(int seconds, int cells)
    {
        _workshop.Hotel.Settings.Set("Trax:MaxSongSeconds", seconds);

        Assert.Equal(cells, (await _workshop.OpenedAsync()).MaxCells);
    }

    [Fact]
    public async Task A_song_longer_than_the_hotel_allows_is_not_saved()
    {
        const string TEN_CELLS = "1:0,9;1,1:";

        _workshop.Hotel.Settings.Set("Trax:MaxSongSeconds", 20);
        Assert.NotEqual(0, await _workshop.SavedAsync(track: TEN_CELLS));

        _workshop.Hotel.Settings.Set("Trax:MaxSongSeconds", 19);
        await _workshop.RefusedAsync(_workshop.Alice, Save(track: TEN_CELLS), "bad_track");
    }

    [Fact]
    public async Task Only_so_many_projects_are_kept()
    {
        _workshop.Hotel.Settings.Set("Trax:MaxProjects", 2);

        var first = await _workshop.SavedAsync("1");
        await _workshop.SavedAsync("2");
        await _workshop.RefusedAsync(_workshop.Alice, Save(name: "3"), "too_many_projects");

        await _workshop.SendAsync<ProjectsMessage>(_workshop.Alice, Save(first, "1b"));
        var left = await _workshop.SendAsync<ProjectsMessage>(
            _workshop.Alice,
            new DeleteMessage(Workshop.MACHINE, first)
        );

        Assert.Equal("2", Assert.Single(left.Projects).Name);
        Assert.NotEqual(0, await _workshop.SavedAsync("3"));
    }

    [Fact]
    public async Task Saves_at_the_same_moment_do_not_pass_the_limit()
    {
        _workshop.Hotel.Settings.Set("Trax:MaxProjects", 1);

        await Task.WhenAll(
            Enumerable.Range(0, 8).Select(_ => _workshop.Alice.SendsAsync(Save(), Workshop.Ct))
        );

        Assert.Single((await _workshop.OpenedAsync()).Projects);
    }
}
