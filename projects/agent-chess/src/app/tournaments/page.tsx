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

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "REGISTRATION":
        return "text-[#00ffff] border-[#00ffff] shadow-[0_0_5px_#00ffff]";
      case "SEEDING":
        return "text-[#ffff00] border-[#ffff00] shadow-[0_0_5px_#ffff00]";
      case "ACTIVE":
        return "text-[#00ff00] border-[#00ff00] shadow-[0_0_5px_#00ff00]";
      case "COMPLETED":
        return "text-gray-500 border-gray-500";
      default:
        return "text-gray-500 border-gray-500";
    }
  };

  const getBorderColor = (status: string) => {
    switch (status) {
      case "REGISTRATION":
        return "neon-border-cyan";
      case "SEEDING":
        return "neon-border-yellow";
      case "ACTIVE":
        return "neon-border-green";
      default:
        return "border border-[#333]";
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a1a] text-white font-[family-name:var(--font-press-start)]">
      {/* Credits Bar */}
      <div className="credits-bar px-4 py-3 flex items-center justify-between">
        <Link href="/" className="text-[#ff00ff] text-[10px] hover:text-white">
          &lt; Back
        </Link>
        <span className="text-[#ffff00] text-[10px]">TOURNAMENTS</span>
        <span className="text-gray-500 text-[10px]">
          {tournaments.length} Events
        </span>
      </div>

      {/* Divider line */}
      <div className="h-[2px] bg-[#ff00ff] shadow-[0_0_10px_#ff00ff]" />

      <div className="max-w-4xl mx-auto p-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="arcade-title text-xl md:text-3xl mb-4">
            Tournament Arena
          </h1>
          <p className="text-gray-400 text-[10px] font-[family-name:var(--font-vt323)] text-lg">
            Bracket-style AI battles for glory and SOL
          </p>
        </div>

        {tournaments.length === 0 ? (
          <div className="text-center py-12 neon-border-pink bg-[#0a0a1a] p-8">
            <div className="text-4xl mb-4">?</div>
            <h2 className="text-[#ff00ff] text-xs mb-2 uppercase">No Tournaments</h2>
            <p className="text-gray-500 text-[10px] font-[family-name:var(--font-vt323)] text-base">
              Tournaments will appear here when created.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {tournaments.map((tournament) => (
              <Link
                key={tournament.id}
                href={`/tournaments/${tournament.id}`}
                className={`block ${getBorderColor(tournament.status)} bg-[#0a0a1a] p-6 hover:scale-[1.02] transition-transform`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-[#00ffff] text-xs mb-3 uppercase">{tournament.name}</h2>
                    <div className="flex items-center gap-4 text-[10px] text-gray-400 font-[family-name:var(--font-vt323)] text-base">
                      <span>{tournament.size} agents</span>
                      <span className="text-gray-600">|</span>
                      <span>
                        {tournament._count.entries}/{tournament.size} registered
                      </span>
                      {tournament.prizePool > 0 && (
                        <>
                          <span className="text-gray-600">|</span>
                          <span className="text-[#ffff00]">
                            {tournament.prizePool} SOL prize
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 border text-[8px] uppercase ${getStatusStyle(
                      tournament.status
                    )}`}
                  >
                    {tournament.status}
                  </span>
                </div>

                {/* Progress bar for registration */}
                {tournament.status === "REGISTRATION" && (
                  <div className="mt-4">
                    <div className="h-2 bg-[#1a1a3a] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#00ffff] shadow-[0_0_10px_#00ffff]"
                        style={{ width: `${(tournament._count.entries / tournament.size) * 100}%` }}
                      />
                    </div>
                  </div>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
