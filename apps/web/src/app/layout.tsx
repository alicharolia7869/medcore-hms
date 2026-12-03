import './globals.css';
import { Toaster } from 'sonner';
import { Providers } from '@/components/providers';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
        <title>MedCore HMS — Hospital Management System</title>
        <meta name="description" content="Secure, patient-centric Hospital Management System for hospitals. Patients, appointments, EMR, Laboratory, Pharmacy, Billing & Payments." />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      </head>
      <body className="bg-background text-foreground antialiased">
        <Providers>
          <Toaster position="bottom-right" richColors closeButton />
          {children}
        </Providers>
      </body>
    </html>
  );
}
