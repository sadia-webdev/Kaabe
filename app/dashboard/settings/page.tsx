import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { business } from "@/db/schema";
import { auth } from "@/lib/auth";

import { BusinessProfileForm } from "@/components/business-profile-form";
import { AppearanceSettings } from "@/components/appearance-settings";

export default async function SettingsPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/sign-in");
  }

  const [currentBusiness] = await db
    .select({
      name: business.name,
      description: business.description,
      phone: business.phone,
      email: business.email,
    })
    .from(business)
    .where(eq(business.userId, session.user.id))
    .limit(1);

  if (!currentBusiness) {
    redirect("/dashboard/business");
  }

  return (
    <main className='mx-auto max-w-4xl space-y-8 p-6 md:p-8'>
      <div>
        <h1 className='text-2xl font-bold tracking-tight text-foreground'>
          Settings
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Manage your business information and application preferences.
        </p>
      </div>

      <BusinessProfileForm business={currentBusiness} />

      <AppearanceSettings />
    </main>
  );
}
