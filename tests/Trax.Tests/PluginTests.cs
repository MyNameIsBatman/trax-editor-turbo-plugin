using System.Threading.Tasks;
using Turbo.Testing;
using Xunit;

namespace Trax.Tests;

public sealed class PluginTests
{
    [Fact]
    public async Task Plugin_loads()
    {
        await using var hotel = TestHotel.Create();

        await hotel.LoadAsync<TraxPlugin>(ct: TestContext.Current.CancellationToken);

        hotel.Logs.Should().HaveNoWarnings();
    }
}
