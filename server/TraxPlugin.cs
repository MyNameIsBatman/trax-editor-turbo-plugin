using Microsoft.Extensions.DependencyInjection;
using Turbo.Contracts.Plugins;
using Turbo.Contracts.Plugins.Admin;

namespace Trax;

/// <summary>
/// The plugin's services, for its routes, tasks, commands and handlers to take by constructor. The
/// rest is found as it loads: its key and version in manifest.json, its settings, commands,
/// permission nodes, messages, handlers, routes and tasks in the assembly, and its client module,
/// built by the hotel from client/src. All of it goes when it unloads.
/// </summary>
public sealed class TraxPlugin : TurboPlugin
{
    protected override void Services(IServiceCollection services) =>
        services
            .AddSingleton<TraxDesk>()
            .AddSingleton<TraxCartridges>()
            .AddSingleton<TraxProjects>()
            .AddSingleton<TraxBurner>()
            .AddSingleton<TraxGifts>()
            .AddSingleton<TraxModeration>()
            .AddSingleton<IPluginAdmin, TraxAdmin>();
}
