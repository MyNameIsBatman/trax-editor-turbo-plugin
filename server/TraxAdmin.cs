using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Orleans;
using Turbo.Contracts.Hotel;
using Turbo.Contracts.Plugins.Admin;
using Turbo.Primitives.Orleans;
using Turbo.Primitives.Players;

namespace Trax;

/// <summary>The panel's pages of the songs players burned, where staff disable, enable and give them.</summary>
public sealed class TraxAdmin(
    IServiceScopeFactory scopes,
    IHotel hotel,
    TraxModeration moderation,
    TraxGifts gifts,
    TraxCartridges cartridges,
    IGrainFactory grains
) : IPluginAdmin
{
    private const int PAGE_SIZE = 25;
    private const string ENABLED = "enabled";
    private const string DISABLED = "disabled";
    public const string GONE = "That song is gone.";

    public void Configure(IPluginAdminBuilder admin)
    {
        var view = admin.Node("view", "Trax: see the songs players burned");
        var silence = admin.Node("silence", "Trax: disable and enable songs");
        var burn = admin.Node("burn", "Trax: burn disks for players, for free");

        admin.Map("GET", "songs", view, ListAsync);
        admin.Map("GET", "songs/{id}", view, GetAsync);
        admin.Map("GET", "songs/{id}/cartridges", view, CartridgesAsync);
        admin.Map(
            "POST",
            "songs/{id}/silence",
            silence,
            (request, ct) => ChangeAsync(moderation.SilenceAsync(IdOf(request), request.PlayerId, ct))
        );
        admin.Map(
            "POST",
            "songs/{id}/restore",
            silence,
            (request, ct) => ChangeAsync(moderation.RestoreAsync(IdOf(request), ct))
        );

        admin.Map(
            "POST",
            "songs",
            burn,
            (request, ct) =>
                gifts.BurnAsync(
                    new PlayerId(request.PlayerId),
                    TextOf(request, "to"),
                    TextOf(request, "name"),
                    TextOf(request, "author"),
                    TextOf(request, "track"),
                    ct
                )
        );
        admin.Map(
            "POST",
            "songs/{id}/send",
            burn,
            (request, ct) =>
                gifts.SendAsync(
                    new PlayerId(request.PlayerId),
                    IdOf(request),
                    TextOf(request, "to"),
                    ct
                )
        );

        admin.Page(
            new PluginAdminPage(
                "songs",
                "Trax songs",
                view,
                [
                    new PluginAdminBlock(
                        "table",
                        "Burned songs",
                        Endpoint: "songs",
                        Columns:
                        [
                            new PluginAdminColumn("name", "Song"),
                            new PluginAdminColumn("author", "Author"),
                            new PluginAdminColumn("burnedAt", "Burned", "time"),
                            new PluginAdminColumn("status", "Status", "badge"),
                        ],
                        ItemPage: "song"
                    ),
                    // Not a page of its own: the panel's menu marks every page of a plugin as open at once.
                    new PluginAdminBlock(
                        "form",
                        "Burn a disk",
                        Fields:
                        [
                            new PluginAdminField(
                                "to",
                                "Player",
                                Required: true,
                                Hint: "Gets the disk in their inventory. Nobody is charged."
                            ),
                            new PluginAdminField("name", "Song name", Required: true),
                            new PluginAdminField(
                                "author",
                                "Author",
                                Hint: "Any name. Left empty, it is yours."
                            ),
                            new PluginAdminField(
                                "track",
                                "Track",
                                "textarea",
                                Required: true,
                                Hint: "As a song's page shows it."
                            ),
                        ],
                        Submit: new PluginAdminAction("Burn disk", "POST", "songs", Then: "open:song")
                    ),
                ],
                "The songs players composed and burned on disks, newest first.",
                Icon: "music"
            )
        );
        admin.Page(
            new PluginAdminPage(
                "song",
                "Trax song",
                view,
                [
                    new PluginAdminBlock(
                        "detail",
                        Endpoint: "songs/{id}",
                        // The panel draws a detail's Columns, though the contract's doc says Fields.
                        Columns:
                        [
                            new PluginAdminColumn("name", "Song"),
                            new PluginAdminColumn("author", "Author"),
                            new PluginAdminColumn("songId", "Song id", "number"),
                            new PluginAdminColumn("burnedAt", "Burned", "time"),
                            new PluginAdminColumn("status", "Status", "badge"),
                            new PluginAdminColumn("silencedBy", "Disabled by"),
                            new PluginAdminColumn("silencedAt", "Disabled", "time"),
                        ]
                    ),
                    // A form with no Submit: the only block whose long text wraps and is easy to copy.
                    new PluginAdminBlock(
                        "form",
                        "Content",
                        Fields:
                        [
                            new PluginAdminField(
                                "track",
                                "Track",
                                "textarea",
                                Hint: "The song as it was burned, to copy. Editing it here changes nothing."
                            ),
                        ]
                    ),
                    new PluginAdminBlock(
                        "table",
                        "Cartridges used",
                        Endpoint: "songs/{id}/cartridges",
                        Columns:
                        [
                            new PluginAdminColumn("name", "Cartridge"),
                            new PluginAdminColumn("furni", "Furni"),
                        ]
                    ),
                    new PluginAdminBlock(
                        "form",
                        "Send a disk",
                        Fields:
                        [
                            new PluginAdminField(
                                "to",
                                "Player",
                                Required: true,
                                Hint: "Gets a disk of this song in their inventory, for free."
                            ),
                        ],
                        Submit: new PluginAdminAction("Send disk", "POST", "songs/{id}/send")
                    ),
                    new PluginAdminBlock(
                        "actions",
                        Actions:
                        [
                            new PluginAdminAction(
                                "Disable",
                                "POST",
                                "songs/{id}/silence",
                                "Every disk of this song plays silence, and its project burns no more disks. You can enable it again.",
                                true,
                                silence,
                                When: $"status={ENABLED}"
                            ),
                            new PluginAdminAction(
                                "Enable",
                                "POST",
                                "songs/{id}/restore",
                                "The song gets its name and music back.",
                                Node: silence,
                                When: $"status={DISABLED}"
                            ),
                        ]
                    ),
                ],
                Nav: false
            )
        );
    }

    private static string TextOf(PluginAdminRequest request, string key) =>
        request.Body is { ValueKind: JsonValueKind.Object } body
        && body.TryGetProperty(key, out var value)
        && value.ValueKind == JsonValueKind.String
            ? value.GetString()!.Trim()
            : "";

    private static int IdOf(PluginAdminRequest request) => NumberOf(request.Route, "id", 0);

    private static int NumberOf(IReadOnlyDictionary<string, string> values, string key, int none) =>
        int.TryParse(
            values.GetValueOrDefault(key),
            NumberStyles.None,
            CultureInfo.InvariantCulture,
            out var value
        )
            ? value
            : none;

    private static async Task<PluginAdminResult> ChangeAsync(Task<bool> change) =>
        await change.ConfigureAwait(false)
            ? PluginAdminResult.Ok(new { })
            : PluginAdminResult.NotFound(GONE);

    private async Task<PluginAdminResult> ListAsync(PluginAdminRequest request, CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TraxDb>();
        var page = Math.Clamp(NumberOf(request.Query, "page", 0), 0, int.MaxValue / PAGE_SIZE);
        var total = await db.Burns.CountAsync(ct).ConfigureAwait(false);
        List<TraxBurnRow> rows = await db
            .Burns.AsNoTracking()
            .OrderByDescending(x => x.Id)
            .Skip(page * PAGE_SIZE)
            .Take(PAGE_SIZE)
            .ToListAsync(ct)
            .ConfigureAwait(false);
        var items = await ToItemsAsync(rows, ct).ConfigureAwait(false);

        return PluginAdminResult.Ok(
            new
            {
                items,
                total,
                pageSize = PAGE_SIZE,
            }
        );
    }

    private async Task<PluginAdminResult> GetAsync(PluginAdminRequest request, CancellationToken ct)
    {
        var row = await FindAsync(IdOf(request), ct).ConfigureAwait(false);

        return row is null
            ? PluginAdminResult.NotFound(GONE)
            : PluginAdminResult.Ok((await ToItemsAsync([row], ct).ConfigureAwait(false))[0]);
    }

    private async Task<PluginAdminResult> CartridgesAsync(
        PluginAdminRequest request,
        CancellationToken ct
    )
    {
        var row = await FindAsync(IdOf(request), ct).ConfigureAwait(false);

        if (row is null)
            return PluginAdminResult.NotFound(GONE);

        var packs = TrackCodec.PacksOf(row.Track);

        return PluginAdminResult.Ok(
            new
            {
                items = packs
                    .Select(x => new
                    {
                        name = cartridges.NameOf(x),
                        furni = TraxCartridges.FurniOf(x),
                    })
                    .ToList(),
                total = packs.Length,
                pageSize = Samples.Packs.Count,
            }
        );
    }

    private async Task<TraxBurnRow?> FindAsync(int id, CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();

        return await scope
            .ServiceProvider.GetRequiredService<TraxDb>()
            .Burns.AsNoTracking()
            .FirstOrDefaultAsync(x => x.Id == id, ct)
            .ConfigureAwait(false);
    }

    private async Task<List<object>> ToItemsAsync(List<TraxBurnRow> rows, CancellationToken ct)
    {
        var names = await hotel
            .Players.NamesAsync(
                [
                    .. rows.SelectMany(x => new[] { x.PlayerId, x.SilencedBy ?? 0 })
                        .Where(x => x > 0)
                        .Distinct()
                        .Select(x => new PlayerId(x)),
                ],
                ct
            )
            .ConfigureAwait(false);

        // Only a song burned in the panel can name an author who is not the player who burned it.
        var songs = await grains
            .GetSongDirectoryGrain()
            .GetSongsAsync(
                [.. rows.Where(x => x.ProjectId == 0).Select(x => x.SongId).Distinct()],
                ct
            )
            .ConfigureAwait(false);
        var authors = songs.ToDictionary(x => x.Id, x => x.Author);

        return
        [
            .. rows.Select(x =>
                ToItem(x, authors.GetValueOrDefault(x.SongId) ?? NameOf(x.PlayerId, names), names)
            ),
        ];
    }

    private static object ToItem(
        TraxBurnRow row,
        string author,
        IReadOnlyDictionary<PlayerId, string> names
    ) =>
        new
        {
            id = row.Id,
            name = row.Name,
            author,
            songId = row.SongId,
            burnedAt = row.BurnedAt,
            status = row.SilencedAt is null ? ENABLED : DISABLED,
            track = row.Track,
            silencedBy = row.SilencedBy is { } staff ? NameOf(staff, names) : null,
            silencedAt = row.SilencedAt,
        };

    private static string NameOf(int player, IReadOnlyDictionary<PlayerId, string> names) =>
        names.GetValueOrDefault(new PlayerId(player)) ?? $"#{player}";
}
