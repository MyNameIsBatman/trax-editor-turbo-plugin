using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Orleans;
using Turbo.Contracts.Hotel;
using Turbo.Primitives.Furniture;
using Turbo.Primitives.Furniture.Providers;
using Turbo.Primitives.Inventory.Snapshots;
using Turbo.Primitives.Movements;
using Turbo.Primitives.Orleans;
using Turbo.Primitives.Players;
using Turbo.Primitives.Players.Enums.Wallet;
using Turbo.Primitives.Players.Providers;
using Turbo.Primitives.Players.Wallet;
using Turbo.Primitives.Plugins.Messages;
using Turbo.Primitives.Sound;
using Turbo.Primitives.Sound.Snapshots;

namespace Trax;

/// <summary>A disk made and the burn staff find it by, or why there is none, when it is known.</summary>
public readonly record struct TraxMade(
    FurnitureItemSnapshot? Disk,
    int BurnId = 0,
    string? Error = null
);

/// <summary>Burns a project on a song disk, for its price.</summary>
public sealed class TraxBurner(
    IServiceScopeFactory scopes,
    IGrainFactory grains,
    IFurnitureDefinitionProvider definitions,
    ICurrencyTypeProvider currencies,
    IHotel hotel,
    TraxProjects projects,
    TraxCartridges cartridges,
    IOptionsMonitor<TraxSettings> settings,
    TimeProvider time,
    ILogger<TraxBurner> logger
)
{
    private const string DISK = "song_disk";

    public async Task<IPluginMessage> BurnAsync(
        PlayerId player,
        int projectId,
        TraxCost[] agreedPrice,
        CancellationToken ct
    )
    {
        var price = settings.CurrentValue.GetPrice();

        if (!price.SequenceEqual(agreedPrice))
            return new RepricedMessage(price);

        if (!TryReadCosts(price, out var costs))
            return new RefusedMessage(Refusals.FAILED);

        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TraxDb>();

        if (
            await TraxProjects.FindAsync(db, player, projectId, ct).ConfigureAwait(false)
            is not { } project
        )
            return new RefusedMessage(Refusals.NOT_FOUND);

        if (project.Blocked)
            return new RefusedMessage(Refusals.BLOCKED);

        if (!projects.IsNameAllowed(project.Name))
            return new RefusedMessage(Refusals.BAD_NAME);

        if (
            !TrackCodec.TryRead(
                project.Track,
                settings.CurrentValue.GetMaxCells(),
                out var track,
                out _
            )
        )
            return new RefusedMessage(Refusals.BAD_TRACK);

        var owned = await cartridges.OwnedByAsync(player, ct).ConfigureAwait(false);
        var missing = track!.Packs.Where(x => !owned.Contains(x)).ToList();

        if (missing.Count > 0)
            return new RefusedMessage(Refusals.MISSING_PACKS, string.Join(',', missing));

        var author = await hotel.Players.GetAsync(player, ct).ConfigureAwait(false);

        if (author is null || definitions.TryGetDefinitionByName(DISK) is null)
        {
            logger.LogError("The hotel has no {Disk} furni, or no player {PlayerId}", DISK, player);

            return new RefusedMessage(Refusals.FAILED);
        }

        var draft = new SongDraft
        {
            Name = project.Name,
            Author = author.Name,
            Track = track.Track,
            LengthSeconds = track.LengthSeconds,
            IsOfficial = false,
        };

        // From here on it is not the client's to give up: a player who leaves still gets the disk.
        var purchase = await grains
            .BuyAsync(
                player,
                costs,
                MovementCause.New("trax.burn", player.Value, projectId),
                async cause =>
                    (
                        await MakeAsync(db, project, draft, player, player, cause)
                            .ConfigureAwait(false)
                    ).Disk,
                logger,
                CancellationToken.None
            )
            .ConfigureAwait(false);

        if (purchase.IsBought)
            return new BurnedMessage(project.Id, project.Name);

        if (project.Blocked)
            return new RefusedMessage(Refusals.BLOCKED);

        if (purchase is { Outcome: PurchaseOutcome.NotCharged, Debit.Failure: { } shortage })
        {
            var at = costs.FindIndex(x => x.CurrencyKind == shortage.CurrencyKind);

            return new RefusedMessage(Refusals.NOT_ENOUGH, at < 0 ? "" : price[at].Currency);
        }

        return new RefusedMessage(Refusals.FAILED);
    }

    /// <summary>False with a currency the hotel does not have, which must not make the disk cheaper.</summary>
    private bool TryReadCosts(TraxCost[] price, out List<WalletDebitRequest> costs)
    {
        costs = [];

        foreach (var (currency, amount) in price)
        {
            if (!currencies.TryGetCurrencyKindByName(currency, out var kind))
            {
                logger.LogError(
                    "Trax:DiskPrices names the currency {Currency}, which this hotel does not have. It has: {Currencies}",
                    currency,
                    string.Join(", ", currencies.GetEnabledCurrencyNames())
                );

                return false;
            }

            costs.Add(new() { CurrencyKind = kind, Amount = amount });
        }

        return true;
    }

    /// <summary>
    /// The song, then its row, then the disk: a disk that exists is always one staff can find. When
    /// the disk is not made, a song made for it is taken back. <paramref name="project"/> is null
    /// for a song burned from none.
    /// </summary>
    public async Task<TraxMade> MakeAsync(
        TraxDb db,
        TraxProjectRow? project,
        SongDraft draft,
        PlayerId author,
        PlayerId owner,
        MovementCause cause
    )
    {
        // Staff may have silenced it while it was being charged.
        if (project is not null)
            await db.Entry(project).ReloadAsync(CancellationToken.None).ConfigureAwait(false);

        if (project is { Blocked: true })
            return default;

        var songs = grains.GetSongDirectoryGrain();
        var earlier = project?.SongId;
        var song = await SongOfAsync(earlier, draft).ConfigureAwait(false);
        var isNew = song is null;

        if (song is null)
        {
            var made = await songs
                .CreateSongAsync(draft, CancellationToken.None)
                .ConfigureAwait(false);

            if (made.Song is null)
            {
                logger.LogWarning(
                    "The song of project {ProjectId} was refused: {Error}",
                    project?.Id,
                    made.Error
                );

                return new(null, Error: made.Error);
            }

            song = made.Song;
        }

        var burn = new TraxBurnRow
        {
            PlayerId = author.Value,
            ProjectId = project?.Id ?? 0,
            SongId = song.Id,
            Name = song.Name,
            Track = song.Track,
            BurnedAt = time.GetUtcNow().UtcDateTime,
        };

        if (project is not null)
            project.SongId = song.Id;

        db.Burns.Add(burn);

        try
        {
            await db.SaveChangesAsync(CancellationToken.None).ConfigureAwait(false);
        }
        catch
        {
            if (isNew)
                await songs
                    .DeleteSongAsync(song.Id, CancellationToken.None)
                    .ConfigureAwait(false);

            throw;
        }

        // A throw leaves the song and its row: the disk may exist all the same.
        var disk = await GrantAsync(owner, song.Id, cause).ConfigureAwait(false);

        if (disk is not null)
            return new(disk, burn.Id);

        db.Burns.Remove(burn);

        if (project is not null)
            project.SongId = earlier;

        await db.SaveChangesAsync(CancellationToken.None).ConfigureAwait(false);

        if (isNew)
            await songs.DeleteSongAsync(song.Id, CancellationToken.None).ConfigureAwait(false);

        return default;
    }

    /// <summary>A disk of the song, in the inventory of <paramref name="owner"/>; null when the hotel made none.</summary>
    public async Task<FurnitureItemSnapshot?> GrantAsync(
        PlayerId owner,
        int songId,
        MovementCause cause
    )
    {
        if (definitions.TryGetDefinitionByName(DISK) is not { } disk)
        {
            logger.LogError("The hotel has no {Disk} furni", DISK);

            return null;
        }

        return await grains
            .GetInventoryGrain(owner)
            .GrantFurnitureAsync(
                disk.Id,
                ProductStuffData.ExtraData(songId.ToString(CultureInfo.InvariantCulture)),
                cause,
                CancellationToken.None
            )
            .ConfigureAwait(false);
    }

    public async Task<bool> HasSongAsync(int songId, CancellationToken ct) =>
        (
            await grains.GetSongDirectoryGrain().GetSongsAsync([songId], ct).ConfigureAwait(false)
        ).Length > 0;

    /// <summary>The song the project was burned as, while it is still the same music and name.</summary>
    private async Task<SongSnapshot?> SongOfAsync(int? songId, SongDraft draft)
    {
        if (songId is not { } id)
            return null;

        var songs = await grains
            .GetSongDirectoryGrain()
            .GetSongsAsync([id], CancellationToken.None)
            .ConfigureAwait(false);

        return songs.FirstOrDefault(x => x.Name == draft.Name && x.Track == draft.Track);
    }
}
