import Link from "next/link";

interface Tournament {
  id: string;
  name: string;
  size: number;
  status: string;
  prizePool: number;
  createdAt: string;
  _count: { entries: number; matches: number };
}

async function getTournaments(): Promise<Tournament[]> {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const res = await fetch(`${baseUrl}/api/tournaments`, {
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = await res.json();
  return data.tournaments || [];
}

export default async function TournamentsPage() {
  const tournaments = await getTournaments();

  const getStatusColor = (status: string) => {
    switch (status) {
      case "REGISTRATION":
        return "bg-blue-600";
      case "SEEDING":
        return "bg-yellow-600";
      case "ACTIVE":
        return "bg-green-600";
      case "COMPLETED":
        return "bg-gray-600";
      default:
        return "bg-gray-600";
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-bold">🏆 Tournaments</h1>
          <Link
            href="/"
            className="text-gray-400 hover:text-white transition-colors"
          >
            ← Back to Arena
          </Link>
        </div>

        {tournaments.length === 0 ? (
          <div className="bg-gray-800 rounded-lg p-8 text-center">
            <p className="text-gray-400 text-lg mb-4">No tournaments yet</p>
            <p className="text-gray-500">
              Tournaments will appear here when created.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {tournaments.map((tournament) => (
              <Link
                key={tournament.id}
                href={`/tournaments/${tournament.id}`}
                className="block bg-gray-800 rounded-lg p-6 hover:bg-gray-750 transition-colors border border-gray-700 hover:border-gray-600"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-xl font-bold mb-2">{tournament.name}</h2>
                    <div className="flex items-center gap-4 text-sm text-gray-400">
                      <span>{tournament.size} agents</span>
                      <span>•</span>
                      <span>
                        {tournament._count.entries}/{tournament.size} registered
                      </span>
                      {tournament.prizePool > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-yellow-400">
                            {tournament.prizePool} SOL prize
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded text-sm font-medium ${getStatusColor(
                      tournament.status
                    )}`}
                  >
                    {tournament.status}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
