using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Options;
using Orleans;
using Turbo.Primitives.Orleans;
using Turbo.Primitives.Plugins.Messages;

namespace Trax;

public sealed class OpenHandler(
    TraxDesk desk,
    TraxCartridges cartridges,
    TraxProjects projects,
    IGrainFactory grains,
    IOptionsMonitor<TraxSettings> settings
) : IPluginMessageHandler<OpenMessage>
{
    public async ValueTask HandleAsync(
        OpenMessage message,
        PluginMessageContext ctx,
        CancellationToken ct
    ) =>
        await desk.ServeAsync(
                ctx,
                message.ItemId,
                async () =>
                    new OpenedMessage(
                        message.ItemId,
                        await cartridges.ListAsync(ctx.PlayerId, ct).ConfigureAwait(false),
                        (
                            await grains
                                .GetPlayerSettingsGrain(ctx.PlayerId)
                                .GetSettingsAsync(ct)
                                .ConfigureAwait(false)
                        ).TraxVolume,
                        settings.CurrentValue.GetMaxCells(),
                        settings.CurrentValue.GetPrice(),
                        await projects.ListAsync(ctx.PlayerId, ct).ConfigureAwait(false)
                    ),
                ct
            )
            .ConfigureAwait(false);
}

public sealed class EditingHandler(TraxDesk desk) : IPluginMessageHandler<EditingMessage>
{
    public async ValueTask HandleAsync(
        EditingMessage message,
        PluginMessageContext ctx,
        CancellationToken ct
    ) =>
        await (
            message.IsOpen
                ? desk.LightAsync(ctx.PlayerId, ctx.RoomId, message.ItemId, ct)
                : desk.UnlightAsync(ctx.PlayerId, ctx.RoomId, message.ItemId, ct)
        ).ConfigureAwait(false);
}

public sealed class SaveHandler(TraxDesk desk, TraxProjects projects)
    : IPluginMessageHandler<SaveMessage>
{
    public async ValueTask HandleAsync(
        SaveMessage message,
        PluginMessageContext ctx,
        CancellationToken ct
    ) =>
        await desk.ServeAsync(
                ctx,
                message.ItemId,
                () => projects.SaveAsync(ctx.PlayerId, message, ct),
                ct
            )
            .ConfigureAwait(false);
}

public sealed class DeleteHandler(TraxDesk desk, TraxProjects projects)
    : IPluginMessageHandler<DeleteMessage>
{
    public async ValueTask HandleAsync(
        DeleteMessage message,
        PluginMessageContext ctx,
        CancellationToken ct
    ) =>
        await desk.ServeAsync(
                ctx,
                message.ItemId,
                () => projects.DeleteAsync(ctx.PlayerId, message.ProjectId, ct),
                ct
            )
            .ConfigureAwait(false);
}

public sealed class BurnHandler(TraxDesk desk, TraxBurner burner)
    : IPluginMessageHandler<BurnMessage>
{
    public async ValueTask HandleAsync(
        BurnMessage message,
        PluginMessageContext ctx,
        CancellationToken ct
    ) =>
        await desk.ServeAsync(
                ctx,
                message.ItemId,
                () => burner.BurnAsync(ctx.PlayerId, message.ProjectId, message.Price, ct),
                ct
            )
            .ConfigureAwait(false);
}
