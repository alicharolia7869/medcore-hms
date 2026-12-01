import { Suspense } from 'react';
import PatientDetail from '@/components/patient-detail';

export default async function PatientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const resolved = await params;
  return (
    <Suspense fallback={<div className="text-foreground">Loading…</div>}>
      <PatientDetail patientId={resolved.id} />
    </Suspense>
  );
}
