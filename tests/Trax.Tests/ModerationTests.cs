using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Turbo.Testing;
using Xunit;

namespace Trax.Tests;

public sealed class ModerationTests : IAsyncLifetime
{
    private Workshop _workshop = null!;
    private TestPlayer _staff = null!;
    private int _project;

    public async ValueTask InitializeAsync()
    {
        _workshop = await Workshop.OpenAsync();
        _staff = _workshop
            .Hotel.Player("Staff")
            .WithPermissions("plugin.trax.view", "plugin.trax.silence");
        _project = await _workshop.SavedAsync("Hit");
        await BurnAsync();
    }

    public ValueTask DisposeAsync() => _workshop.DisposeAsync();

    private Task BurnAsync() =>
        _workshop.Alice.SendsAsync(new BurnMessage(Workshop.MACHINE, _project, Workshop.Price), Workshop.Ct);

    private async Task<int> PostAsync(int burn, string action) =>
        (
            await _workshop.Hotel.Admin.PostAsync(
                $"trax/songs/{burn}/{action}",
                null,
                _staff,
                Workshop.Ct
            )
        ).Status;

    private async Task<JsonElement> ListAsync(int page = 0)
    {
        return await GetAsync($"songs?page={page}");
    }

    private async Task<JsonElement> GetAsync(string path)
    {
        var result = await _workshop.Hotel.Admin.GetAsync($"trax/{path}", _staff, Workshop.Ct);

        Assert.Equal(200, result.Status);

        return JsonSerializer.SerializeToElement(result.Value);
    }

    [Fact]
    public async Task Times_are_sent_as_utc()
    {
        await PostAsync(1, "silence");

        var item = Assert.Single((await ListAsync()).GetProperty("items").EnumerateArray());

        Assert.EndsWith("Z", item.GetProperty("burnedAt").GetString());
        Assert.EndsWith("Z", item.GetProperty("silencedAt").GetString());
    }

    [Fact(Timeout = 30_000)]
    public async Task A_song_silenced_while_it_is_charged_makes_no_disk()
    {
        _workshop.ChargeGate = new TaskCompletionSource();
        var burning = BurnAsync();
        Assert.Equal(200, await PostAsync(1, "silence"));

        _workshop.ChargeGate.SetResult();
        await burning;

        Assert.Equal("blocked", _workshop.Alice.Received.OfType<RefusedMessage>().Last().Reason);
        Assert.Single(_workshop.Songs);
        Assert.Single(_workshop.Disks);
        Assert.Equal(75, _workshop.Credits);
    }

    [Fact]
    public async Task Silencing_empties_the_song_everywhere_and_restoring_brings_it_back()
    {
        await BurnAsync();

        Assert.Equal(200, await PostAsync(1, "silence"));
        Assert.Equal(200, await PostAsync(2, "silence"));

        var song = _workshop.Songs.Values.Single();

        Assert.Equal(("Silenced", "Alice", 2), (song.Name, song.Author, song.LengthSeconds));
        Assert.Equal("1:0,1:2:0,1:3:0,1:4:0,1:", song.Track);

        await using (var db = _workshop.Plugin.Db<TraxDb>())
            Assert.All(
                db.Burns,
                x => Assert.Equal((_staff.Id.Value, "Hit"), (x.SilencedBy, x.Name))
            );

        await _workshop.RefusedAsync(
            _workshop.Alice,
            new BurnMessage(Workshop.MACHINE, _project, Workshop.Price),
            "blocked"
        );

        Assert.Equal(200, await PostAsync(2, "restore"));

        song = _workshop.Songs.Values.Single();
        Assert.Equal(("Hit", Workshop.TRACK), (song.Name, song.Track));
        Assert.False(Assert.Single((await _workshop.OpenedAsync()).Projects).Blocked);
    }

    [Fact]
    public async Task A_project_stays_blocked_while_another_of_its_songs_is_silenced()
    {
        await _workshop.SendAsync<ProjectsMessage>(
            _workshop.Alice,
            new SaveMessage(Workshop.MACHINE, _project, "Two", [1, 0, 0, 0], Workshop.TRACK)
        );
        await BurnAsync();
        await PostAsync(1, "silence");
        await PostAsync(2, "silence");
        await PostAsync(1, "restore");

        Assert.True(Assert.Single((await _workshop.OpenedAsync()).Projects).Blocked);
    }

    [Fact]
    public async Task A_song_of_a_deleted_project_can_be_silenced()
    {
        await _workshop.Alice.SendsAsync(
            new DeleteMessage(Workshop.MACHINE, _project),
            Workshop.Ct
        );

        Assert.Equal(200, await PostAsync(1, "silence"));
    }

    [Fact]
    public async Task What_is_not_there_is_not_found()
    {
        Assert.Equal(404, await PostAsync(99, "silence"));

        _workshop.Songs.Clear();
        Assert.Equal(404, await PostAsync(1, "silence"));
    }

    [Fact]
    public async Task Staff_need_the_node_of_what_they_do()
    {
        _staff = _workshop.Hotel.Player("Viewer").WithPermissions("plugin.trax.view");

        Assert.Equal(1, (await ListAsync()).GetProperty("total").GetInt32());
        Assert.Equal(403, await PostAsync(1, "silence"));
    }

    [Fact]
    public async Task The_page_lists_the_newest_songs_first()
    {
        await BurnAsync();

        var list = await ListAsync();
        var newest = list.GetProperty("items")[0];

        Assert.Equal(2, list.GetProperty("total").GetInt32());
        Assert.Equal(2, newest.GetProperty("id").GetInt32());
        Assert.Equal("Hit", newest.GetProperty("name").GetString());
        Assert.Equal("Alice", newest.GetProperty("author").GetString());
        Assert.Equal("enabled", newest.GetProperty("status").GetString());
        Assert.Empty((await ListAsync(1)).GetProperty("items").EnumerateArray());
        Assert.Equal(["songs", "song"], _workshop.Hotel.Admin.Pages.Select(x => x.Id));
    }

    [Fact]
    public void The_menu_has_one_entry_as_the_panel_marks_all_of_a_plugins_as_open() =>
        Assert.Single(_workshop.Hotel.Admin.Pages, x => x.Nav);

    [Fact]
    public async Task A_disabled_song_still_shows_what_was_burned()
    {
        Assert.Equal("enabled", (await GetAsync("songs/1")).GetProperty("status").GetString());

        await PostAsync(1, "silence");

        var song = await GetAsync("songs/1");

        Assert.Equal("disabled", song.GetProperty("status").GetString());
        Assert.Equal(Workshop.TRACK, song.GetProperty("track").GetString());
    }

    [Fact]
    public async Task A_song_lists_the_cartridges_it_uses()
    {
        await _workshop.SendAsync<ProjectsMessage>(
            _workshop.Alice,
            new SaveMessage(
                Workshop.MACHINE,
                _project,
                "Mix",
                [2, 1, 0, 0],
                "1:10,2:2:1,1;0,1:3:0,2:4:1,1;0,1:"
            )
        );
        await BurnAsync();

        var list = await GetAsync("songs/2/cartridges?page=0");

        Assert.Equal(
            [("Cartridge 1", "sound_set_1"), ("Cartridge 2", "sound_set_2")],
            list.GetProperty("items")
                .EnumerateArray()
                .Select(x => (x.GetProperty("name").GetString(), x.GetProperty("furni").GetString()))
        );
        Assert.Equal(2, list.GetProperty("total").GetInt32());
        Assert.Equal(
            404,
            (
                await _workshop.Hotel.Admin.GetAsync(
                    "trax/songs/99/cartridges",
                    _staff,
                    Workshop.Ct
                )
            ).Status
        );
    }

    [Fact]
    public async Task What_the_song_page_shows_is_in_its_answer()
    {
        var song = await GetAsync("songs/1");
        var page = _workshop.Hotel.Admin.Pages.Single(x => x.Id == "song");
        var shown = page.Blocks.Single(x => x.Type == "detail").Columns!.Select(x => x.Key);
        var copied = page.Blocks.First(x => x.Type == "form").Fields!.Select(x => x.Key);

        Assert.All(shown.Concat(copied), x => Assert.True(song.TryGetProperty(x, out _), x));
    }
}
