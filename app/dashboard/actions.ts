"use server";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/db/drizzle";
import { business } from "@/db/schema";
import { auth } from "@/lib/auth";

export async function updateBusinessPublishing(
  businessId: string,
  published: boolean,
) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const [updatedBusiness] = await db
    .update(business)
    .set({ isPublished: published })
    .where(
      and(eq(business.id, businessId), eq(business.userId, session.user.id)),
    )
    .returning({ isPublished: business.isPublished });

  if (!updatedBusiness) {
    throw new Error("Business not found");
  }

  revalidatePath("/dashboard");

  return updatedBusiness.isPublished;
}
