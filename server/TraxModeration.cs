using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Orleans;
using Turbo.Primitives.Orleans;
using Turbo.Primitives.Sound;

namespace Trax;

/// <summary>
/// Silences a burned song: its name and track give way to silence of the same length, on every disk
/// of it. The hotel deletes no song that is on a disk.
/// </summary>
public sealed class TraxModeration(
    IServiceScopeFactory scopes,
    IGrainFactory grains,
    TimeProvider time
)
{
    private const string SILENCED = "Silenced";

    /// <summary>False when the burn or its song is gone.</summary>
    public Task<bool> SilenceAsync(int burnId, int staffId, CancellationToken ct) =>
        ChangeAsync(burnId, staffId, ct);

    /// <inheritdoc cref="SilenceAsync"/>
    public Task<bool> RestoreAsync(int burnId, CancellationToken ct) =>
        ChangeAsync(burnId, null, ct);

    private async Task<bool> ChangeAsync(int burnId, int? silencedBy, CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TraxDb>();
        var burn = await db.Burns.FirstOrDefaultAsync(x => x.Id == burnId, ct).ConfigureAwait(false);

        if (burn is null)
            return false;

        if ((burn.SilencedAt is null) == (silencedBy is null))
            return true;

        if (!await RewriteAsync(burn, silencedBy is not null, ct).ConfigureAwait(false))
            return false;

        List<TraxBurnRow> copies = await db
            .Burns.Where(x => x.SongId == burn.SongId)
            .ToListAsync(ct)
            .ConfigureAwait(false);

        foreach (var copy in copies)
        {
            copy.SilencedBy = silencedBy;
            copy.SilencedAt = silencedBy is null ? null : time.GetUtcNow().UtcDateTime;
        }

        var project = await db
            .Projects.FirstOrDefaultAsync(x => x.Id == burn.ProjectId, ct)
            .ConfigureAwait(false);

        if (project is not null)
            project.Blocked =
                silencedBy is not null
                || await db
                    .Burns.AnyAsync(
                        x =>
                            x.ProjectId == project.Id
                            && x.SongId != burn.SongId
                            && x.SilencedAt != null,
                        ct
                    )
                    .ConfigureAwait(false);

        await db.SaveChangesAsync(ct).ConfigureAwait(false);

        return true;
    }

    private async Task<bool> RewriteAsync(TraxBurnRow burn, bool silence, CancellationToken ct)
    {
        var songs = grains.GetSongDirectoryGrain();
        var song = (
            await songs.GetSongsAsync([burn.SongId], ct).ConfigureAwait(false)
        ).FirstOrDefault();

        if (song is null)
            return false;

        var result = await songs
            .UpdateSongAsync(
                song.Id,
                new SongDraft
                {
                    Name = silence ? SILENCED : burn.Name,
                    Author = song.Author,
                    Track = silence
                        ? TrackCodec.Silence(TrackCodec.CellsOf(burn.Track))
                        : burn.Track,
                    LengthSeconds = song.LengthSeconds,
                    Code = song.Code,
                    IsOfficial = song.IsOfficial,
                },
                ct
            )
            .ConfigureAwait(false);

        if (!result.Saved && !result.NotFound)
            throw new InvalidOperationException(result.Error);

        return result.Saved;
    }
}
