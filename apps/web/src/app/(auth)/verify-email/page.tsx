export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams;
  const token = params.token ?? '';
  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <p className="text-foreground">Invalid or missing verification token.</p>
      </div>
    );
  }
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background">
      <p className="text-foreground">Verifying…</p>
    </div>
  );
}
