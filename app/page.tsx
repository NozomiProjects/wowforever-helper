import { getSession } from "@/lib/session";
import Dashboard from "@/components/Dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getSession();
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <header className="mb-8 flex items-center justify-between border-b border-white/10 pb-4">
        <h1 className="text-2xl font-bold tracking-wide text-gold">WoW Forever Helper</h1>
        {session ? (
          <a href="/api/auth/logout" className="rounded border border-white/20 px-4 py-2 text-sm hover:bg-white/10">Cerrar sesión</a>
        ) : null}
      </header>
      {session ? (
        <Dashboard />
      ) : (
        <div className="mt-24 text-center">
          <p className="mb-6 text-lg text-white/70">Inicia sesión para ver tus personajes y tu plan diario.</p>
          <a href="/api/auth/login" className="rounded bg-[#148eff] px-6 py-3 font-semibold text-white hover:bg-[#0f7ae0]">Iniciar sesión con Battle.net</a>
        </div>
      )}
    </main>
  );
}
