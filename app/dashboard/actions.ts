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

export async function updateBusinessProfile(data: {
  name: string;
  description: string;
  phone: string;
  email: string;
}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const name = data.name.trim();
  const description = data.description.trim();
  const phone = data.phone.trim();
  const email = data.email.trim();

  if (!name) {
    throw new Error("Business name is required.");
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Please enter a valid business email.");
  }

  const [updatedBusiness] = await db
    .update(business)
    .set({
      name,
      description: description || null,
      phone: phone || null,
      email: email || null,
    })
    .where(eq(business.userId, session.user.id))
    .returning({ id: business.id });

  if (!updatedBusiness) {
    throw new Error("Business profile not found.");
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings");
  revalidatePath("/");

  return { success: true };
}