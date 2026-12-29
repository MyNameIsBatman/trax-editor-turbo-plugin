using System;
using System.Linq;
using System.Threading.Tasks;
using Turbo.Primitives.Furniture;
using Turbo.Primitives.Inventory.Snapshots;
using Turbo.Primitives.Players.Enums.Wallet;
using Xunit;

namespace Trax.Tests;

public sealed class BurnTests : IAsyncLifetime
{
    private Workshop _workshop = null!;

    public async ValueTask InitializeAsync() => _workshop = await Workshop.OpenAsync();

    public ValueTask DisposeAsync() => _workshop.DisposeAsync();

    private static BurnMessage Burn(int project, params TraxCost[] price) =>
        new(Workshop.MACHINE, project, price.Length > 0 ? price : Workshop.Price);

    private Task<BurnedMessage> BurnedAsync(int project, params TraxCost[] price) =>
        _workshop.SendAsync<BurnedMessage>(_workshop.Alice, Burn(project, price));

    private int Burns()
    {
        using var db = _workshop.Plugin.Db<TraxDb>();

        return db.Burns.Count();
    }

    [Fact]
    public async Task Burning_charges_makes_the_song_and_hands_over_its_disk()
    {
        var id = await _workshop.SavedAsync("Hit");

        Assert.Equal(new BurnedMessage(id, "Hit"), await BurnedAsync(id));

        var song = Assert.Single(_workshop.Songs).Value;

        Assert.Equal(("Hit", "Alice", Workshop.TRACK), (song.Name, song.Author, song.Track));
        Assert.Equal((2, false, ""), (song.LengthSeconds, song.IsOfficial, song.Code));
        Assert.Equal(75, _workshop.Credits);

        var (extraData, cause) = Assert.Single(_workshop.Disks);

        Assert.Equal(ProductStuffData.ExtraData(song.Id.ToString()), extraData);
        Assert.NotNull(cause.Charge);

        await using var db = _workshop.Plugin.Db<TraxDb>();
        var burn = Assert.Single(db.Burns);

        Assert.Equal((id, song.Id, "Hit"), (burn.ProjectId, burn.SongId, burn.Name));
        Assert.Equal((_workshop.Alice.Id.Value, Workshop.TRACK), (burn.PlayerId, burn.Track));
        Assert.Null(burn.SilencedAt);
    }

    [Fact]
    public async Task The_same_song_is_burned_again_and_a_changed_one_is_a_new_song()
    {
        var id = await _workshop.SavedAsync();

        await BurnedAsync(id);
        await BurnedAsync(id);
        Assert.Single(_workshop.Songs);
        Assert.Equal(2, _workshop.Disks.Count);

        await _workshop.SendAsync<ProjectsMessage>(
            _workshop.Alice,
            new SaveMessage(Workshop.MACHINE, id, "Renamed", [1, 0, 0, 0], Workshop.TRACK)
        );
        await BurnedAsync(id);
        Assert.Equal(["Renamed", "Song"], _workshop.Songs.Values.Select(x => x.Name).Order());
        Assert.Equal(25, _workshop.Credits);
    }

    [Fact]
    public async Task Without_the_credits_nothing_is_made()
    {
        var id = await _workshop.SavedAsync();
        _workshop.Credits = 24;

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "not_enough");

        Assert.Empty(_workshop.Songs);
        Assert.Empty(_workshop.Disks);
        Assert.Equal(24, _workshop.Credits);
        Assert.Equal(0, Burns());
    }

    [Fact]
    public async Task A_song_the_hotel_refuses_gives_the_credits_back()
    {
        var id = await _workshop.SavedAsync();
        _workshop.RefusesSongs = true;

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "failed");

        Assert.Equal(100, _workshop.Credits);
        Assert.Empty(_workshop.Disks);
        Assert.Equal(0, Burns());
    }

    [Fact]
    public async Task A_disk_that_is_not_made_gives_the_credits_back_and_leaves_no_song()
    {
        var id = await _workshop.SavedAsync();
        _workshop.Granting = () => Task.FromResult<FurnitureItemSnapshot?>(null);

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "failed");

        Assert.Equal(100, _workshop.Credits);
        Assert.Empty(_workshop.Songs);
        Assert.Equal(0, Burns());

        _workshop.Granting = null;
        await BurnedAsync(id);
        Assert.Single(_workshop.Songs);
    }

    [Fact]
    public async Task A_second_disk_that_is_not_made_keeps_the_song_of_the_first()
    {
        var id = await _workshop.SavedAsync();
        await BurnedAsync(id);
        _workshop.Granting = () => Task.FromResult<FurnitureItemSnapshot?>(null);

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "failed");

        Assert.Single(_workshop.Songs);
        Assert.Equal(1, Burns());
    }

    [Fact]
    public async Task A_disk_made_whose_answer_was_lost_is_a_disk_burned()
    {
        var id = await _workshop.SavedAsync();
        _workshop.Granting = () => throw new TimeoutException();
        _workshop.RefundAnswer = ChargeRefundResult.NothingToRefund;

        await BurnedAsync(id);

        Assert.Single(_workshop.Songs);
        Assert.Equal(75, _workshop.Credits);
        Assert.Equal(1, Burns());
    }

    [Fact]
    public async Task A_disk_that_failed_is_told_to_the_player_and_refunded()
    {
        var id = await _workshop.SavedAsync();
        _workshop.Granting = () => throw new TimeoutException();

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "failed");

        Assert.Equal(100, _workshop.Credits);
    }

    [Fact]
    public async Task Every_cartridge_the_song_plays_is_needed()
    {
        var id = await _workshop.SavedAsync();
        _workshop.Cartridges.Remove("sound_set_1");
        _workshop.Cartridges.Remove("sound_set_1");

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "missing_packs");

        Assert.Equal("1", _workshop.Alice.Received.OfType<RefusedMessage>().Last().Detail);
        Assert.Equal(100, _workshop.Credits);
    }

    [Fact]
    public async Task The_name_is_checked_again_and_a_blocked_or_missing_project_is_refused()
    {
        var id = await _workshop.SavedAsync("Later rude");
        _workshop.BadWords.Add("Later rude");
        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "bad_name");
        _workshop.BadWords.Clear();

        await using (var db = _workshop.Plugin.Db<TraxDb>())
        {
            db.Projects.Single().Blocked = true;
            await db.SaveChangesAsync(Workshop.Ct);
        }

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "blocked");
        await _workshop.RefusedAsync(_workshop.Alice, Burn(id + 1), "not_found");
        Assert.Equal(100, _workshop.Credits);
    }

    [Fact(Timeout = 30_000)]
    public async Task A_double_click_burns_one_disk()
    {
        var id = await _workshop.SavedAsync();
        _workshop.ChargeGate = new TaskCompletionSource();

        var first = _workshop.Alice.SendsAsync(Burn(id), Workshop.Ct);
        await _workshop.RefusedAsync(_workshop.Alice, Burn(id), "busy");

        _workshop.ChargeGate.SetResult();
        await first;

        Assert.Equal(1, _workshop.Charges);
        Assert.Single(_workshop.Disks);
        await BurnedAsync(id);
    }

    [Fact]
    public async Task Only_the_price_the_player_agreed_to_is_charged()
    {
        var id = await _workshop.SavedAsync();
        TraxCost[] price = [new("credits", 25), new("duckets", 10)];
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:credits", 25);
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:duckets", 10);

        var repriced = await _workshop.SendAsync<RepricedMessage>(_workshop.Alice, Burn(id));

        Assert.Equal(price, repriced.Price);
        Assert.Equal((100, 100), (_workshop.Credits, _workshop.Purse["duckets"]));
        Assert.Empty(_workshop.Disks);

        await BurnedAsync(id, price);
        Assert.Equal((75, 90), (_workshop.Credits, _workshop.Purse["duckets"]));
        Assert.Equal(1, _workshop.Charges);
    }

    [Fact]
    public async Task A_price_can_be_in_another_currency_alone()
    {
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:Duckets", 40);
        var id = await _workshop.SavedAsync();

        await BurnedAsync(id, (await _workshop.OpenedAsync()).Price);

        Assert.Equal((100, 60), (_workshop.Credits, _workshop.Purse["duckets"]));
    }

    [Fact]
    public async Task Short_of_one_currency_none_is_taken_and_the_player_is_told_which()
    {
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:credits", 25);
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:duckets", 101);
        var id = await _workshop.SavedAsync();
        var price = (await _workshop.OpenedAsync()).Price;

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id, price), "not_enough");

        Assert.Equal("duckets", _workshop.Alice.Received.OfType<RefusedMessage>().Last().Detail);
        Assert.Equal((100, 100), (_workshop.Credits, _workshop.Purse["duckets"]));
        Assert.Empty(_workshop.Disks);
    }

    [Fact]
    public async Task A_disk_that_is_not_made_gives_every_currency_back()
    {
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:credits", 25);
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:duckets", 10);
        var id = await _workshop.SavedAsync();
        var price = (await _workshop.OpenedAsync()).Price;
        _workshop.Granting = () => Task.FromResult<FurnitureItemSnapshot?>(null);

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id, price), "failed");

        Assert.Equal((100, 100), (_workshop.Credits, _workshop.Purse["duckets"]));
    }

    [Fact]
    public async Task With_a_currency_the_hotel_does_not_have_no_disk_is_sold()
    {
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:credits", 25);
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:dukets", 10);
        var id = await _workshop.SavedAsync();
        var price = (await _workshop.OpenedAsync()).Price;

        await _workshop.RefusedAsync(_workshop.Alice, Burn(id, price), "failed");

        Assert.Equal(100, _workshop.Credits);
        Assert.Empty(_workshop.Disks);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    public async Task A_disk_can_be_free(int price)
    {
        _workshop.Hotel.Settings.Set("Trax:DiskPrices:credits", price);
        var id = await _workshop.SavedAsync();

        Assert.Empty((await _workshop.OpenedAsync()).Price);
        await _workshop.SendAsync<BurnedMessage>(
            _workshop.Alice,
            new BurnMessage(Workshop.MACHINE, id, [])
        );

        Assert.Equal(0, _workshop.Charges);
        Assert.Single(_workshop.Disks);
    }
}
