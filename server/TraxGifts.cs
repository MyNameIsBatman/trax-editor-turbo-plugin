using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Turbo.Contracts.Hotel;
using Turbo.Contracts.Plugins.Admin;
using Turbo.Primitives.Movements;
using Turbo.Primitives.Players;
using Turbo.Primitives.Sound;

namespace Trax;

/// <summary>Disks staff burn in the panel for a player: free, and without the cartridges.</summary>
public sealed class TraxGifts(
    IServiceScopeFactory scopes,
    IHotel hotel,
    TraxProjects projects,
    TraxBurner disks,
    IOptionsMonitor<TraxSettings> settings
)
{
    private const string CAUSE = "trax.gift";
    private const string NO_PLAYER = "There is no player of that name.";
    private const string NO_DISK = "The hotel made no disk. Its log may say why.";

    /// <summary>
    /// A new song, on a disk for the player called <paramref name="to"/>. With no
    /// <paramref name="author"/> it is by the staff member.
    /// </summary>
    public async Task<PluginAdminResult> BurnAsync(
        PlayerId staff,
        string to,
        string name,
        string author,
        string track,
        CancellationToken ct
    )
    {
        if (await hotel.Players.FindAsync(to, ct).ConfigureAwait(false) is not { } player)
            return PluginAdminResult.BadRequest(NO_PLAYER);

        if (!projects.IsNameAllowed(name))
            return PluginAdminResult.BadRequest(
                "The name is empty, too long or has a word the hotel filters."
            );

        if (author.Length > 0 && !projects.IsNameAllowed(author))
            return PluginAdminResult.BadRequest(
                "The author is too long or has a word the hotel filters."
            );

        var maxCells = settings.CurrentValue.GetMaxCells();

        if (!TrackCodec.TryRead(track, maxCells, out var info, out var error))
            return PluginAdminResult.BadRequest(WhyOf(error, maxCells));

        if (await hotel.Players.GetAsync(staff, ct).ConfigureAwait(false) is not { } burner)
            return PluginAdminResult.BadRequest(NO_PLAYER);

        await using var scope = scopes.CreateAsyncScope();
        var made = await disks
            .MakeAsync(
                scope.ServiceProvider.GetRequiredService<TraxDb>(),
                null,
                new SongDraft
                {
                    Name = name,
                    Author = author.Length > 0 ? author : burner.Name,
                    Track = info!.Track,
                    LengthSeconds = info.LengthSeconds,
                    IsOfficial = false,
                },
                staff,
                player.Id,
                MovementCause.New(CAUSE, staff.Value)
            )
            .ConfigureAwait(false);

        return made.Disk is null
            ? PluginAdminResult.BadRequest(made.Error ?? NO_DISK)
            : PluginAdminResult.Ok(new { id = made.BurnId });
    }

    /// <summary>One more disk of a burned song, for the player called <paramref name="to"/>.</summary>
    public async Task<PluginAdminResult> SendAsync(
        PlayerId staff,
        int burnId,
        string to,
        CancellationToken ct
    )
    {
        await using var scope = scopes.CreateAsyncScope();
        var burn = await scope
            .ServiceProvider.GetRequiredService<TraxDb>()
            .Burns.AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == burnId, ct)
            .ConfigureAwait(false);

        if (burn is null)
            return PluginAdminResult.NotFound(TraxAdmin.GONE);

        if (burn.SilencedAt is not null)
            return PluginAdminResult.BadRequest("That song is disabled: enable it first.");

        if (await hotel.Players.FindAsync(to, ct).ConfigureAwait(false) is not { } player)
            return PluginAdminResult.BadRequest(NO_PLAYER);

        if (!await disks.HasSongAsync(burn.SongId, ct).ConfigureAwait(false))
            return PluginAdminResult.NotFound(TraxAdmin.GONE);

        var disk = await disks
            .GrantAsync(player.Id, burn.SongId, MovementCause.New(CAUSE, staff.Value, burnId))
            .ConfigureAwait(false);

        return disk is null
            ? PluginAdminResult.BadRequest(NO_DISK)
            : PluginAdminResult.Ok(new { });
    }

    private static string WhyOf(TrackError error, int maxCells) =>
        error switch
        {
            TrackError.Empty => "The track plays nothing.",
            TrackError.UnknownSample => "The track plays a sample no cartridge has.",
            TrackError.WrongLength => "The track gives a sample a length it does not have.",
            TrackError.TooLong =>
                $"The track is longer than {TrackCodec.SecondsOf(maxCells)} seconds, the hotel's limit.",
            TrackError.TooBig => "The track has more sounds than the game can send.",
            _ => "That is not a track as a song's page shows it.",
        };
}
