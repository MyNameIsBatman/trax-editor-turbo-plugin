using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Turbo.Primitives.Moderation;
using Turbo.Primitives.Players;
using Turbo.Primitives.Plugins.Messages;

namespace Trax;

/// <summary>The songs players keep in the editor.</summary>
public sealed class TraxProjects(
    IServiceScopeFactory scopes,
    IWordFilter words,
    IOptionsMonitor<TraxSettings> settings
)
{
    private const int MIN_SLOTS = 4;

    public bool IsNameAllowed(string name) =>
        name.Length is > 0 and <= TraxProjectRow.NAME_MAX_LENGTH
        && !name.Any(char.IsControl)
        && words.IsClean(name);

    public async Task<TraxProject[]> ListAsync(PlayerId player, CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();

        return await ListAsync(Db(scope), player, ct).ConfigureAwait(false);
    }

    public async Task<IPluginMessage> SaveAsync(
        PlayerId player,
        SaveMessage message,
        CancellationToken ct
    )
    {
        var name = message.Name.Trim();

        if (!IsNameAllowed(name))
            return new RefusedMessage(Refusals.BAD_NAME);

        if (
            !AreSlots(message.Slots)
            || !TrackCodec.TryRead(
                message.Track,
                settings.CurrentValue.GetMaxCells(),
                out var track,
                out _
            )
            || track!.Packs.Except(message.Slots).Any()
        )
            return new RefusedMessage(Refusals.BAD_TRACK);

        await using var scope = scopes.CreateAsyncScope();
        var db = Db(scope);
        var slots = string.Join(',', message.Slots);
        TraxProjectRow? row;

        if (message.ProjectId == 0)
        {
            var kept = await db
                .Projects.CountAsync(x => x.PlayerId == player.Value, ct)
                .ConfigureAwait(false);

            if (kept >= settings.CurrentValue.MaxProjects)
                return new RefusedMessage(Refusals.TOO_MANY_PROJECTS);

            row = new TraxProjectRow
            {
                PlayerId = player.Value,
                Name = name,
                Slots = slots,
                Track = track.Track,
            };
            db.Projects.Add(row);
        }
        else
        {
            row = await FindAsync(db, player, message.ProjectId, ct).ConfigureAwait(false);

            if (row is null)
                return new RefusedMessage(Refusals.NOT_FOUND);

            row.Name = name;
            row.Slots = slots;
            row.Track = track.Track;
        }

        await db.SaveChangesAsync(ct).ConfigureAwait(false);

        return new ProjectsMessage(
            row.Id,
            await ListAsync(db, player, ct).ConfigureAwait(false)
        );
    }

    public async Task<IPluginMessage> DeleteAsync(PlayerId player, int id, CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = Db(scope);

        if (await FindAsync(db, player, id, ct).ConfigureAwait(false) is not { } row)
            return new RefusedMessage(Refusals.NOT_FOUND);

        db.Projects.Remove(row);
        await db.SaveChangesAsync(ct).ConfigureAwait(false);

        return new ProjectsMessage(0, await ListAsync(db, player, ct).ConfigureAwait(false));
    }

    public static Task<TraxProjectRow?> FindAsync(
        TraxDb db,
        PlayerId player,
        int id,
        CancellationToken ct
    ) => db.Projects.FirstOrDefaultAsync(x => x.Id == id && x.PlayerId == player.Value, ct);

    private static TraxDb Db(AsyncServiceScope scope) =>
        scope.ServiceProvider.GetRequiredService<TraxDb>();

    private static bool AreSlots(int[] slots)
    {
        var packs = slots.Where(x => x != 0).ToList();

        return slots.Length >= MIN_SLOTS
            && slots.Length <= Samples.Packs.Count
            && packs.TrueForAll(Samples.Packs.Contains)
            && packs.Distinct().Count() == packs.Count;
    }

    private static async Task<TraxProject[]> ListAsync(
        TraxDb db,
        PlayerId player,
        CancellationToken ct
    )
    {
        List<TraxProjectRow> rows = await db
            .Projects.AsNoTracking()
            .Where(x => x.PlayerId == player.Value)
            .OrderBy(x => x.Id)
            .ToListAsync(ct)
            .ConfigureAwait(false);

        return [.. rows.Select(ToProject)];
    }

    private static TraxProject ToProject(TraxProjectRow row) =>
        new(
            row.Id,
            row.Name,
            [.. row.Slots.Split(',').Select(int.Parse)],
            row.Track,
            TrackCodec.LengthOf(row.Track),
            row.Blocked
        );
}
