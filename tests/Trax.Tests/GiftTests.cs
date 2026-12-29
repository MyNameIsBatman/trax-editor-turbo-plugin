using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Turbo.Contracts.Plugins.Admin;
using Turbo.Primitives.Inventory.Snapshots;
using Turbo.Testing;
using Xunit;

namespace Trax.Tests;

/// <summary>Disks staff burn in the panel for a player, free of charge.</summary>
public sealed class GiftTests : IAsyncLifetime
{
    private Workshop _workshop = null!;
    private TestPlayer _staff = null!;
    private TestPlayer _bob = null!;

    public async ValueTask InitializeAsync()
    {
        _workshop = await Workshop.OpenAsync();
        _staff = _workshop
            .Hotel.Player("Staff")
            .WithPermissions("plugin.trax.view", "plugin.trax.silence", "plugin.trax.burn");
        _bob = _workshop.Hotel.Player("Bob");
    }

    public ValueTask DisposeAsync() => _workshop.DisposeAsync();

    private Task<PluginAdminResult> PostAsync(string path, object? body = null) =>
        _workshop.Hotel.Admin.PostAsync($"trax/{path}", body, _staff, Workshop.Ct);

    private Task<PluginAdminResult> BurnAsync(
        string to = "bob",
        string name = " Gift ",
        string track = Workshop.TRACK + "\n",
        string author = ""
    ) => PostAsync("songs", new { to, name, author, track });

    private async Task<string?> ShownAuthorAsync()
    {
        var song = await _workshop.Hotel.Admin.GetAsync("trax/songs/1", _staff, Workshop.Ct);

        return JsonSerializer.SerializeToElement(song.Value).GetProperty("author").GetString();
    }

    private async Task BurnedByAliceAsync()
    {
        var project = await _workshop.SavedAsync("Hit");

        await _workshop.Alice.SendsAsync(
            new BurnMessage(Workshop.MACHINE, project, Workshop.Price),
            Workshop.Ct
        );
    }

    private void AssertNothingMade()
    {
        using var db = _workshop.Plugin.Db<TraxDb>();

        Assert.Empty(_workshop.Songs);
        Assert.Empty(_workshop.Disks);
        Assert.Empty(db.Burns);
    }

    [Fact]
    public async Task A_song_burned_in_the_panel_goes_to_the_player_for_free()
    {
        var result = await BurnAsync();

        Assert.Equal(200, result.Status);

        var song = Assert.Single(_workshop.Songs.Values);

        Assert.Equal(
            ("Gift", "Staff", Workshop.TRACK),
            (song.Name, song.Author, song.Track)
        );
        Assert.Equal(_bob.Id, Assert.Single(_workshop.DiskOwners));
        Assert.Equal(_staff.Id.Value, Assert.Single(_workshop.Disks).Cause.ActorPlayerId);
        Assert.Equal(0, _workshop.Charges);

        await using var db = _workshop.Plugin.Db<TraxDb>();
        var burn = await db.Burns.SingleAsync(Workshop.Ct);

        Assert.Equal((_staff.Id.Value, song.Id), (burn.PlayerId, burn.SongId));
        Assert.Equal(
            burn.Id,
            result.Value!.GetType().GetProperty("id")!.GetValue(result.Value)
        );
    }

    [Fact]
    public async Task A_song_burned_in_the_panel_can_be_by_anyone()
    {
        await BurnAsync(author: " DJ Fuse ");

        Assert.Equal("DJ Fuse", Assert.Single(_workshop.Songs.Values).Author);
        Assert.Equal("DJ Fuse", await ShownAuthorAsync());

        await PostAsync("songs/1/silence");

        Assert.Equal("DJ Fuse", await ShownAuthorAsync());
    }

    [Fact]
    public async Task An_author_the_hotel_filters_is_refused()
    {
        _workshop.BadWords.Add("Rude");

        Assert.Equal(400, (await BurnAsync(author: "Rude")).Status);
        AssertNothingMade();
    }

    [Fact]
    public async Task A_song_burned_in_the_panel_can_be_disabled_and_enabled()
    {
        await BurnAsync();

        Assert.Equal(200, (await PostAsync("songs/1/silence")).Status);
        Assert.Equal("Silenced", Assert.Single(_workshop.Songs.Values).Name);

        Assert.Equal(200, (await PostAsync("songs/1/restore")).Status);
        Assert.Equal("Gift", Assert.Single(_workshop.Songs.Values).Name);
    }

    [Theory]
    [InlineData("nobody", "Gift", Workshop.TRACK)]
    [InlineData("", "Gift", Workshop.TRACK)]
    [InlineData("Bob", " ", Workshop.TRACK)]
    [InlineData("Bob", "Rude", Workshop.TRACK)]
    [InlineData("Bob", "Gift", "")]
    [InlineData("Bob", "Gift", "not a track")]
    [InlineData("Bob", "Gift", "1:99999,1:")]
    [InlineData("Bob", "Gift", "1:0,150;1,1:")]
    public async Task What_cannot_be_burned_is_refused_with_why(string to, string name, string track)
    {
        _workshop.BadWords.Add("Rude");

        var result = await BurnAsync(to, name, track);

        Assert.Equal(400, result.Status);
        Assert.False(string.IsNullOrEmpty(result.Error));
        AssertNothingMade();
    }

    [Fact]
    public async Task A_disk_that_is_not_made_leaves_no_song()
    {
        _workshop.Granting = () => Task.FromResult<FurnitureItemSnapshot?>(null);

        Assert.Equal(400, (await BurnAsync()).Status);
        AssertNothingMade();
    }

    [Fact]
    public async Task A_song_the_hotel_refuses_is_told()
    {
        _workshop.RefusesSongs = true;

        Assert.Equal("No.", (await BurnAsync()).Error);
        AssertNothingMade();
    }

    [Fact]
    public async Task A_burned_song_is_sent_to_another_player_as_the_same_song()
    {
        await BurnedByAliceAsync();

        Assert.Equal(200, (await PostAsync("songs/1/send", new { to = "Bob" })).Status);

        Assert.Single(_workshop.Songs);
        Assert.Equal([_workshop.Alice.Id, _bob.Id], _workshop.DiskOwners);
        Assert.Equal(_workshop.Disks[0].ExtraData, _workshop.Disks[1].ExtraData);
        Assert.Equal(1, _workshop.Charges);
    }

    [Fact]
    public async Task A_disabled_missing_or_unaddressed_song_is_not_sent()
    {
        await BurnedByAliceAsync();

        Assert.Equal(400, (await PostAsync("songs/1/send", new { to = "nobody" })).Status);
        Assert.Equal(400, (await PostAsync("songs/1/send", new { })).Status);
        Assert.Equal(404, (await PostAsync("songs/99/send", new { to = "Bob" })).Status);

        await PostAsync("songs/1/silence");
        Assert.Equal(400, (await PostAsync("songs/1/send", new { to = "Bob" })).Status);

        Assert.Single(_workshop.Disks);
    }

    [Fact]
    public async Task Burning_in_the_panel_needs_its_own_node()
    {
        await BurnedByAliceAsync();
        _staff = _workshop
            .Hotel.Player("Moderator")
            .WithPermissions("plugin.trax.view", "plugin.trax.silence");

        Assert.Equal(403, (await BurnAsync()).Status);
        Assert.Equal(403, (await PostAsync("songs/1/send", new { to = "Bob" })).Status);
    }
}
